import {usePacks,writePacks} from '../features/content-packs/store';
import { useArchetypes, writeArchetypes } from '../features/character-creation/archetypeStore';
import { useCharactersStore } from '../store/charactersStore';
import { useResourcesStore } from '../store/resourcesStore';
import { usePersonalLibraryStore } from '../features/power-library/personalLibraryStore';
import { PERSONAL_LIBRARY_KEY, serializePersonalLibrary } from '../features/power-library/personalPowerModel';
import { preferenceWrites, preferenceKeys } from './transferPreferences';
import { captureDraftRollback, replaceDraftMulti, saveDraftMulti } from './storage/characterDraftStorage';
import { captureResourceRollback } from './storage/resourceRollback';
import { withImportedPortraits } from './portraitBundle';
import { I18nError } from './character-file/errors';
import { missingLinks, type DataSet } from './dataTransfer';
import { migrateLegacyEquipmentToResources } from '../shared/lib/resourceMigration';
import { HIDDEN_TABS_STORAGE_KEY } from '../features/sheet-core/tabSessionStore';

const stale = () => new I18nError('transfer.stale');
const failed = () => new I18nError('draft.error.storageWrite');
export function currentData() {
  const { tabs, activeCharacterId } = useCharactersStore.getState();
  return {
    tabs,
    activeId: activeCharacterId,
    resources: useResourcesStore.getState().resources,
    packs:usePacks.getState().items,
    archetypes: useArchetypes.getState().items,
    models: usePersonalLibraryStore.getState().models,
    portraits: [],
    preferences: {},
  } satisfies DataSet;
}
export function captureLocal() {
  const base = currentData();
  const packSource=usePacks.getState().source;
  const archetypeSource = useArchetypes.getState().source;
  let prefs: (string | null)[] | undefined;
  try {
    prefs = preferenceKeys.map((k) => localStorage.getItem(k));
  } catch {
    /* The sheet can still be downloaded without storage. */
  }
  return {
    base,
    packSource,archetypeSource,
    check: (wroteArchetypes = false) => {
      const current = currentData();
      // The autosave acknowledgement changes tab wrappers but not their contents.
      const edited =
        base.tabs.length !== current.tabs.length ||
        base.tabs.some(
          (t, i) =>
            t.id !== current.tabs[i].id ||
            t.character !== current.tabs[i].character ||
            t.label !== current.tabs[i].label,
        );
      if (
        edited ||
        base.resources !== current.resources ||
        (!wroteArchetypes && (base.archetypes !== current.archetypes||base.packs!==current.packs)) ||
        base.models !== current.models ||
        base.activeId !== current.activeId ||
        (prefs && preferenceKeys.some((k, i) => localStorage.getItem(k) !== prefs?.[i]))
      )
        throw stale();
    },
  };
}
export function checkLibraries(
  models: boolean,
  resources: boolean,
  mode: 'export-partial' | 'write' = 'write',
) {
  const library = usePersonalLibraryStore.getState();
  const store = useResourcesStore.getState();
  if (
    models &&
    (library.error === 'personalLibrary.readError' ||
      library.source !== localStorage.getItem(PERSONAL_LIBRARY_KEY))
  )
    throw stale();
  if (resources) {
    const sourceChanged = store.lastSavedSource !== localStorage.getItem('mm3e-resource-library');
    const blocked =
      mode === 'write'
        ? Boolean(store.loadError || store.quarantined.length)
        : Boolean(store.loadError && store.loadError !== 'resources.storage.recovered');
    if (blocked || sourceChanged) throw stale();
  }
}
export function writeBatch(values: Map<string, string | null>) {
  const undo: (() => void)[] = [];
  const put = (k: string, v: string | null) =>
    v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v);
  const rollback = () => {
    for (const revert of undo.reverse()) revert();
  };
  try {
    for (const [k, v] of values) {
      const old = localStorage.getItem(k);
      if (old === v) continue;
      put(k, v);
      undo.push(() => {
        if (localStorage.getItem(k) === v) put(k, old);
      });
      if (localStorage.getItem(k) !== v) throw failed();
    }
  } catch (error) {
    rollback();
    throw error;
  }
  return rollback;
}
export async function commitTransfer(
  snapshot: ReturnType<typeof captureLocal>,
  data: DataSet,
  scope: DataSet,
  kind: 'merge' | 'full' | 'legacy',
) {
  const full = kind === 'full';
  const restore = kind !== 'merge';
  const changed = (key: 'tabs' | 'resources' | 'models') =>
    data[key].length !== snapshot.base[key].length ||
    data[key].some((item, i) => item !== snapshot.base[key][i]);
  const models = full || changed('models');
  const reload = Object.keys(data.preferences).length > 0;
  let nextTabs = data.tabs;
  let nextResources = data.resources;
  let migratedEquipment = false;
  if ((restore || changed('tabs')) && !reload) {
    const results = data.tabs.map((tab) => ({
      tab,
      migration: migrateLegacyEquipmentToResources(tab.character),
    }));
    const created = results.flatMap((result) => result.migration.resources);
    if (created.length > 0) {
      migratedEquipment = true;
      nextTabs = results.map(({ tab, migration }) =>
        migration.resources.length > 0 ? { ...tab, character: migration.character } : tab,
      );
      const resourceMap = new Map(data.resources.map((resource) => [resource.id, resource]));
      for (const resource of created) {
        if (!resourceMap.has(resource.id)) resourceMap.set(resource.id, resource);
      }
      nextResources = [...resourceMap.values()];
    }
  }
  const resources = restore || changed('resources') || migratedEquipment;
  const tabs = restore || changed('tabs');
  const previous = useCharactersStore.getState();
  const verify = (wroteArchetypes = false) => {
    snapshot.check(wroteArchetypes);
    checkLibraries(models || !!scope.models.length, resources || tabs || !!scope.resources.length);
    if (!previous.isDraftHydrated || previous.draftLoadError) throw stale();
  };
  verify();
  const missing = new Set(
    missingLinks({ tabs: nextTabs, activeId: data.activeId, resources: nextResources }),
  );
  if (
    restore
      ? missing.size
      : scope.tabs.some((t) => t.character.resourceLinks?.some((l) => missing.has(l.resourceId)))
  )
    throw new I18nError('transfer.missing');
  const writes = preferenceWrites(data.preferences, full);
  if (models) writes.set(PERSONAL_LIBRARY_KEY, serializePersonalLibrary(data.models));
  if ((reload || restore) && !saveDraftMulti(previous.tabs, previous.activeCharacterId)) throw failed();
  if (restore) {
    writes.set(HIDDEN_TABS_STORAGE_KEY, null);
    const prior = JSON.stringify({
      exportedAt: new Date().toISOString(),
      draft: localStorage.getItem('mm3e-draft-characters'),
      resources: localStorage.getItem('mm3e-resource-library'),
      models: localStorage.getItem(PERSONAL_LIBRARY_KEY),
      preferences: preferenceKeys.map((k) => [k, localStorage.getItem(k)]),
    });
    writes.set('mm3e-draft-import-backup-v1', prior);
  }
  const clear = full
    ? nextTabs.flatMap((t) =>
        t.character.characterId && !data.portraits.some((p) => p.characterId === t.character.characterId)
          ? [t.character.characterId]
          : [],
      )
    : [];
  // Older full backups have no archetype collection. Leave the local one intact.
  const replaceModels = data.archetypes && (full || (scope.archetypes?.length ?? 0) > 0);
  await withImportedPortraits(
    data.portraits,
    async () => {
      verify();
      const rollbackModels = replaceModels
        ? await writeArchetypes(data.archetypes!, snapshot.archetypeSource)
        : undefined;
      let rollbackPacks:(()=>Promise<void>)|undefined
      try {
        if(full && data.packs)rollbackPacks=await writePacks(data.packs,snapshot.packSource)
        if (replaceModels||rollbackPacks) verify(true);
        const undoDraft = captureDraftRollback();
        const resource = captureResourceRollback();
        const undoExtra = writeBatch(writes);
        try {
          if (resources) {
            if (!useResourcesStore.getState().replaceResources(nextResources)) throw failed();
            resource.markWritten();
          }
          if (tabs) {
            if (!replaceDraftMulti(nextTabs, data.activeId)) throw failed();
            previous.loadTabs(nextTabs, data.activeId);
          }
          if (models) usePersonalLibraryStore.getState().reload();
        } catch (error) {
          useCharactersStore.setState(previous);
          try {
            undoExtra();
          } finally {
            try {
              resource.rollback();
            } finally {
              undoDraft();
            }
          }
          throw error;
        }
      } catch (error) {
        try{await rollbackPacks?.()}finally{await rollbackModels?.()}
        throw error;
      }
    },
    clear,
  );
  return reload;
}
