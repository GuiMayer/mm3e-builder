import 'fake-indexeddb/auto';
import { it, expect, describe, vi, afterEach } from 'vitest';
import { createDefaultCharacter } from '../entities/characterDefaults';
import {
  createPersonalModel,
  serializePersonalLibrary,
  PERSONAL_LIBRARY_KEY,
} from '../features/power-library/personalPowerModel';
import { serializeDraftBundle, serializeResourceLibrary } from '../services/draftTransfer';
import {
  identicalPhotos,
  emptyData,
  subset,
  mergeData,
  readTransfer,
  makeDownload,
  decodeTransfer,
  encodeTransfer,
  missingLinks,
  type DataSet,
} from '../services/dataTransfer';
import { parsePreferences, readPreferences, preferenceWrites } from '../services/transferPreferences';
import { captureLocal, checkLibraries, commitTransfer, writeBatch } from '../services/transferStorage';
import { useAppStore } from '../store/appStore';
import { DEFAULT_VALIDATION_RULES } from '../shared/lib/validationRules';
import { getPortrait, savePortrait } from '../services/storage/portraitStorage';
import { createPortraitBundle, withImportedPortraits } from '../services/portraitBundle';
import { useCharactersStore } from '../store/charactersStore';
import { useResourcesStore } from '../store/resourcesStore';
import { loadDraftMulti } from '../services/storage/characterDraftStorage';
import { usePersonalLibraryStore } from '../features/power-library/personalLibraryStore';
import { serializeDraftStorageSnapshot } from '../services/storage/draftUpdateBackup';
import { importCharacterJSON } from '../services/fileService';

function storage() {
  const map = new Map<string, string>();
  const memory = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => map.delete(k),
  };
  vi.stubGlobal('localStorage', memory);
  return memory;
}
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
function sample(): DataSet {
  const power = {
    id: 'pulse',
    name: 'Pulse',
    components: [{ id: 'main', effectId: 'damage', ranks: 4, modifiers: [] }],
    notes: '',
    alternateEffects: [],
  };
  const resources = ['Shared', 'Other', 'Free'].map((name) => ({
    name,
    id: crypto.randomUUID(),
    power,
    type: 'gear' as const,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    notes: '',
    costMode: 'equipment' as const,
  }));
  const tabs = ['A', 'B', 'C'].map((label, i) => {
    const resourceId = resources[i === 2 ? 1 : 0].id;
    const character = createDefaultCharacter({
      characterId: crypto.randomUUID(),
      notes: 'notes',
      campaignMode: true,
      resourceLinks: [{ id: crypto.randomUUID(), resourceId, isFree: true, alternateActive: false }],
      powerUsage: { ['resource:' + resourceId + ':pulse']: { enabled: false } },
    });
    character.header.name = label;
    return { id: crypto.randomUUID(), character, label, isDirty: false, lastModified: 1 };
  });
  return { ...emptyData(), tabs, resources, models: [createPersonalModel(power)], activeId: tabs[2].id };
}
const media = (name: string) => {
  const image = new Blob([name], { type: 'image/png' });
  return { image, thumbnail: image, width: 1, height: 1 };
};
describe('portable backups and selective transfer', () => {
  it('resolves legacy preferences before selective import while preserving explicit sheet rules', () => {
    const data = sample();
    data.preferences.validationRules = { ...DEFAULT_VALIDATION_RULES, enforcePPBudget: false };
    data.tabs[1].character.validationRules = { ...DEFAULT_VALIDATION_RULES };
    const decoded = decodeTransfer(encodeTransfer(data, false));
    const selected = subset(decoded, {
      tabs: data.tabs.map(t => t.id), resources: [], preferences: [], models: [], portraits: false,
    });
    expect(selected.preferences).toEqual({});
    expect(selected.tabs.map(t => t.character.validationRules?.enforcePPBudget)).toEqual([false, true, false]);
    expect(mergeData(data, decoded).conflicts).toEqual([]);
    decoded.tabs[1].character.validationRules!.enforcePPBudget = false;
    expect(mergeData(data, decoded).conflicts).toHaveLength(1);
  });
  it('limits the appendix to unique dependencies plus explicitly selected extras', () => {
    const d = sample();
    const s = subset(d, {
      tabs: d.tabs.slice(0, 2).map((t) => t.id),
      resources: [d.resources[2].id],
      preferences: [],
      models: [],
      portraits: false,
    });
    expect(s.resources).toEqual([d.resources[0], d.resources[2]]);
    expect(s.activeId).toBe(d.tabs[0].id);
    expect(s.models).toEqual([]);
    expect(missingLinks({ ...s, resources: [] })).toEqual([d.resources[0].id]);
  });
  it('writes the existing single-character JSON with linked resources and campaign data', async () => {
    const d = sample();
    const s = subset(d, {
      tabs: [d.tabs[0].id],
      resources: [],
      models: [],
      preferences: [],
      portraits: false,
    });
    s.tabs[0].character.validationRules = { ...DEFAULT_VALIDATION_RULES, enforcePLLimits: false };
    const { blob, name } = await makeDownload(s, false, 'en');
    const file = new File([blob], name);
    expect((await readTransfer(file)).type).toBe('character');
    expect((await importCharacterJSON(file)).validationRules?.enforcePLLimits).toBe(false);
    expect((await importCharacterJSON(file)).resourceLinks?.[0].alternateActive).toBe(false);
    expect(JSON.parse(await file.text()).appendix.resources.items).toHaveLength(1);
  });
  it('recognizes legacy JSONL, resources, models and original portrait ZIPs', async () => {
    const d = sample();
    const text = serializeDraftBundle(d.tabs, d.activeId, d.resources);
    expect(await readTransfer(new File([text], 'draft.jsonl'))).toMatchObject({
      type: 'selection',
      data: { kind: 'legacy', activeId: d.activeId },
    });
    expect(
      await readTransfer(new File([serializeResourceLibrary(d.resources)], 'items.jsonl')),
    ).toMatchObject({ type: 'selection', data: { kind: 'partial', resources: d.resources } });
    expect(await readTransfer(new File([serializePersonalLibrary(d.models)], 'models.json'))).toMatchObject({
      type: 'selection',
      data: { models: d.models },
    });
    const archive = await createPortraitBundle(new Blob(['{}']), 'character', [
      { characterId: d.tabs[0].character.characterId!, media: media('x') },
    ]);
    expect(await readTransfer(new File([archive], 'old.zip'))).toEqual({ type: 'character' });
  });
  it('routes older recovery snapshots to their dedicated restoration flow', async () => {
    const original = serializeDraftStorageSnapshot({
      version: 1,
      appVersion: '1.23.5',
      exportedAt: new Date().toISOString(),
      entries: [{ key: 'mm3e-draft-characters', value: '{}' }],
    });
    expect(await readTransfer(new File([original], 'old.jsonl'))).toEqual({
      type: 'snapshot',
      text: original,
    });
  });
  it('recognizes duplicate portrait bytes and avoids creating redundant characters', async () => {
    const d = sample();
    const characterId = d.tabs[0].character.characterId!;
    await savePortrait(media('same'), { characterId });
    d.portraits = [{ characterId, media: media('same') }];
    const matches = await identicalPhotos(d.portraits);
    expect(mergeData(d, d, {}, matches).conflicts).toHaveLength(0);
    expect((await identicalPhotos([{ characterId, media: media('diff') }])).size).toBe(0);
  });
  it('leaves the local consent alone and stores a custom selection as a non-destructive ZIP', async () => {
    storage();
    const data = { ...emptyData(), preferences: { units: 'metric' as const } };
    const download = await makeDownload(data, false, 'en');
    expect(await readTransfer(new File([download.blob], download.name))).toMatchObject({
      type: 'selection',
      data: { kind: 'partial', preferences: data.preferences },
    });
    expect(preferenceWrites(data.preferences, false).has('mm3e-app-preferences')).toBe(false);
  });
  it('round trips a full ZIP without images and keeps validation preferences and active tab', async () => {
    storage();
    const d = { ...sample(), preferences: readPreferences() };
    const file = await makeDownload(d, true, 'en');
    const result = await readTransfer(new File([file.blob], file.name));
    if (result.type !== 'selection') throw Error('selection expected');
    expect(result.data.kind).toBe('full');
    expect(result.data.activeId).toBe(d.activeId);
    expect(result.data.preferences).toEqual(d.preferences);
    expect(result.data.models).toEqual(d.models);
    expect(result.data.tabs[0].character.campaign).toEqual(d.tabs[0].character.campaign);
    expect(result.data.tabs[0].character.resourceLinks).toEqual(d.tabs[0].character.resourceLinks);
    expect(mergeData(d, result.data).conflicts).toEqual([]);
  });
  it('rejects unknown versions, incomplete full packages and injected settings', () => {
    const raw = JSON.parse(encodeTransfer(sample(), false));
    expect(() => decodeTransfer(JSON.stringify({ ...raw, version: 2 }))).toThrow();
    expect(() => decodeTransfer(JSON.stringify({ ...raw, kind: 'full' }))).toThrow();
    expect(() => parsePreferences({ analyticsEnabled: false })).toThrow();
    expect(() => parsePreferences({ validationRules: { bogus: true } })).toThrow();
    expect(() => parsePreferences({ history: [{}] })).toThrow();
  });
  it('copies a conflicting resource once and rekeys power usage on both imported sheets', () => {
    const d = sample();
    const base = { ...emptyData(), resources: [{ ...d.resources[0], name: 'Local' }] };
    const { data, conflicts } = mergeData(base, d);
    expect(conflicts).toHaveLength(1);
    const copied = data.resources.find((r) => r.name === 'Shared')!;
    expect(copied.id).not.toBe(base.resources[0].id);
    for (const t of data.tabs.slice(0, 2)) {
      expect(t.character.resourceLinks?.[0].resourceId).toBe(copied.id);
      expect(t.character.powerUsage).toEqual({ ['resource:' + copied.id + ':pulse']: { enabled: false } });
    }
    expect(d.tabs[0].character.resourceLinks?.[0].resourceId).toBe(base.resources[0].id);
  });
  it('preserves local identities on replace and remaps copied portraits', () => {
    const d = sample();
    const incoming = structuredClone(d);
    incoming.tabs[0].character.notes = 'Changed';
    incoming.portraits = [{ characterId: d.tabs[0].character.characterId!, media: media('new') }];
    const key = 'tabs:' + d.tabs[0].id;
    const copy = mergeData(d, incoming, { [key]: 'copy' }).data;
    expect(copy.tabs).toHaveLength(4);
    expect(copy.portraits[0].characterId).toBe(copy.tabs[3].character.characterId);
    expect(copy.portraits[0].characterId).not.toBe(d.tabs[0].character.characterId);
    expect(mergeData(d, incoming, { [key]: 'keep' }).data.portraits).toEqual([]);
    const replaced = mergeData(d, incoming, { [key]: 'replace' }).data;
    expect(replaced.tabs[0].id).toBe(d.tabs[0].id);
    expect(replaced.tabs[0].character.notes).toBe('Changed');
  });
  it('merges or replaces models by identity, not name', () => {
    const d = sample();
    const incoming = structuredClone(d);
    incoming.models[0].description = 'incoming';
    const key = 'models:' + d.models[0].id;
    expect(mergeData(d, incoming, { [key]: 'keep' }).data.models).toEqual(d.models);
    expect(mergeData(d, incoming, { [key]: 'replace' }).data.models).toEqual(incoming.models);
    const copied = mergeData(d, incoming).data.models;
    expect(copied).toHaveLength(2);
    expect(copied[1].id).not.toBe(copied[0].id);
  });
  it('does not roll back a newer write made by another tab', () => {
    const s = storage();
    s.setItem('a', 'original');
    const rollback = writeBatch(
      new Map([
        ['a', 'mine'],
        ['b', 'mine'],
      ]),
    );
    s.setItem('a', 'newer');
    rollback();
    expect(s.getItem('a')).toBe('newer');
    expect(s.getItem('b')).toBeNull();
  });
  it('merges favorites without changing unrelated settings', () => {
    const s = storage();
    s.setItem('mm3e-reference-favorites', JSON.stringify({ version: 1, sectionIds: ['one'] }));
    writeBatch(preferenceWrites({ favorites: ['two', 'one'] }, false));
    expect(readPreferences().favorites).toEqual(['one', 'two']);
    expect(s.getItem('mm3e-app-preferences')).toBeNull();
  });
  it('restores a previous portrait when clearing its association fails mid-restore', async () => {
    const id = crypto.randomUUID();
    await savePortrait(media('old'), { characterId: id });
    await expect(
      withImportedPortraits(
        [],
        () => {
          throw new Error('failed');
        },
        [id],
      ),
    ).rejects.toThrow();
    expect(await (await getPortrait(id))?.image.text()).toBe('old');
  });
  it('rolls back resources, models, preferences and portraits on a late draft error', async () => {
    const s = storage();
    const d = sample();
    d.preferences = { units: 'metric' };
    const id = d.tabs[0].character.characterId!;
    d.portraits = [{ characterId: id, media: media('new') }];
    await savePortrait(media('old'), { characterId: id });
    loadDraftMulti();
    useCharactersStore.getState().setDraftHydrated(true);
    usePersonalLibraryStore.getState().reload();
    const snap = captureLocal();
    const original = s.setItem;
    vi.spyOn(s, 'setItem').mockImplementation((key, value) => {
      if (key === 'mm3e-draft-metadata') throw Error('quota');
      original(key, value);
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await expect(commitTransfer(snap, mergeData(snap.base, d).data, d, 'merge')).rejects.toThrow();
    expect(s.getItem(PERSONAL_LIBRARY_KEY)).toBeNull();
    expect(s.getItem('mm3e-reference-measurement-system')).toBeNull();
    expect(s.getItem('mm3e-resource-library')).toBeNull();
    expect(s.getItem('mm3e-draft-characters')).toBeNull();
    expect(useResourcesStore.getState().resources).toEqual([]);
    expect(await (await getPortrait(id))?.image.text()).toBe('old');
  });
  it('reads degraded legacy local preferences without failing while keeping imports strict', () => {
    const s = storage();
    useAppStore.setState({
      theme: 'custom',
      language: 'legacy-lang',
      validationRules: { ...DEFAULT_VALIDATION_RULES, obsoleteRule: true } as typeof DEFAULT_VALIDATION_RULES,
    });
    s.setItem('mm3e-custom-theme-v1', '{not-json');
    s.setItem('mm3e-reference-favorites', '{"version":1,"sectionIds":"bad"}');
    try {
      const prefs = readPreferences();
      expect(prefs.theme).toBe('dark-knight');
      expect(prefs.palette).toBeNull();
      expect(prefs.language).toBe('en');
      expect(prefs.favorites).toEqual([]);
      expect(prefs.validationRules).toEqual(DEFAULT_VALIDATION_RULES);
      expect(s.getItem('mm3e-custom-theme-v1')).toBe('{not-json');
      const writes = preferenceWrites({ favorites: ['ref-1'] }, false);
      expect(JSON.parse(writes.get('mm3e-reference-favorites')!)).toEqual({
        version: 1,
        sectionIds: ['ref-1'],
      });
      expect(() => parsePreferences({ validationRules: { obsoleteRule: true } })).toThrow();
    } finally {
      useAppStore.setState({
        theme: 'dark-knight',
        language: 'en',
        validationRules: DEFAULT_VALIDATION_RULES,
      });
    }
  });
  it('allows partial export when unrelated resources are quarantined, while blocking writes and unreadable libraries', () => {
    const s = storage();
    const raw = '{"version":2,"items":[],"quarantined":[{"bad":true}]}';
    s.setItem('mm3e-resource-library', raw);
    useResourcesStore.setState({
      resources: [],
      quarantined: [{ bad: true }],
      loadError: 'resources.storage.recovered',
      source: raw,
      lastSavedSource: raw,
    });
    try {
      expect(() => checkLibraries(false, true, 'export-partial')).not.toThrow();
      expect(() => checkLibraries(false, true, 'write')).toThrow();
      useResourcesStore.setState({ loadError: 'resources.storage.unreadable' });
      expect(() => checkLibraries(false, true, 'export-partial')).toThrow();
    } finally {
      useResourcesStore.setState({
        resources: [],
        quarantined: [],
        loadError: null,
        source: null,
        lastSavedSource: null,
      });
    }
  });
  it('does not report a false conflict when local equipment is explicitly undefined', () => {
    const d = sample();
    const local = structuredClone(d);
    const incoming = structuredClone(d);
    local.tabs[0].character.equipment = undefined;
    incoming.tabs[0].character.equipment = [];
    expect(mergeData(local, incoming).conflicts).toEqual([]);
    expect(mergeData(incoming, local).conflicts).toEqual([]);
  });
  it('migrates legacy character.equipment immediately when restoring a draft without reload', async () => {
    const s = storage();
    loadDraftMulti();
    useCharactersStore.getState().setDraftHydrated(true);
    usePersonalLibraryStore.getState().reload();
    const legacyChar = createDefaultCharacter({
      characterId: crypto.randomUUID(),
      equipment: [
        {
          id: 'belt',
          name: 'Utility Belt',
          notes: '',
          components: [{ id: 'c1', effectId: 'damage', ranks: 3, modifiers: [] }],
          alternateEffects: [],
        },
      ],
    });
    const incoming: DataSet = {
      ...emptyData(),
      tabs: [{ id: crypto.randomUUID(), character: legacyChar, label: 'Legacy', isDirty: false, lastModified: 1 }],
      activeId: null,
    };
    const snap = captureLocal();
    const reload = await commitTransfer(snap, incoming, incoming, 'legacy');
    expect(reload).toBe(false);
    const savedTab = useCharactersStore.getState().tabs[0];
    expect(savedTab.character.equipment).toEqual([]);
    expect(savedTab.character.resourceLinks).toHaveLength(1);
    expect(useResourcesStore.getState().resources).toHaveLength(1);
    expect(s.getItem('mm3e-resource-library')).toContain('Utility Belt');
  });
  it('assigns copied characters to their imported groups without moving local originals or mutating the source', () => {
    const s = storage();
    const local = sample();
    const incoming = structuredClone(local);
    const [a, b, c] = incoming.tabs.map((tab) => tab.character.characterId!);
    const home = { id: 'home', name: 'Local group', characterIds: [a] };
    s.setItem('mm3e-character-groups-v1', JSON.stringify({ version: 0, state: { groups: [home] } }));
    incoming.tabs[0].character.notes = 'Imported A';
    incoming.tabs[1].character.notes = 'Imported B';
    incoming.preferences.characterGroups = [
      { id: 'other', name: 'Visiting group', characterIds: [a, b, c] },
    ];
    const choices = {
      ['tabs:' + incoming.tabs[0].id]: 'copy',
      ['tabs:' + incoming.tabs[1].id]: 'copy',
    } as const;
    const { data } = mergeData(local, incoming, choices);
    const copies = data.tabs.slice(local.tabs.length).map((tab) => tab.character.characterId!);
    expect(copies).toHaveLength(2);
    expect(incoming.preferences.characterGroups[0].characterIds).toEqual([a, b, c]);
    writeBatch(preferenceWrites(data.preferences, false));
    expect(readPreferences().characterGroups).toEqual([
      home,
      { id: 'other', name: 'Visiting group', characterIds: [...copies, c] },
    ]);
  });
  it('includes only selected group members in a shared ZIP and preserves the full backup', async () => {
    storage();
    const d = sample();
    const [a, b, c] = d.tabs.map((tab) => tab.character.characterId!);
    const groups = [
      { id: 'g1', name: 'First', characterIds: [a, b] },
      { id: 'g2', name: 'Second', characterIds: [c] },
      { id: 'g3', name: 'Empty', characterIds: [] },
    ];
    d.preferences = { ...readPreferences(), characterGroups: groups };
    const selection = { resources: [], models: [], portraits: false, preferences: ['characterGroups'] };
    const partial = subset(d, { ...selection, tabs: [d.tabs[1].id] });
    const { blob, name } = await makeDownload(partial, false, 'en');
    const transfer = await readTransfer(new File([blob], name));
    if (transfer.type !== 'selection') throw Error('Expected a transfer bundle');
    expect(transfer.data.preferences.characterGroups).toEqual([{ ...groups[0], characterIds: [b] }]);
    expect(transfer.text).not.toContain(a);
    expect(transfer.text).not.toContain(c);
    const structure = subset(d, { ...selection, tabs: [] });
    expect(decodeTransfer(encodeTransfer(structure, false)).preferences.characterGroups)
      .toEqual(groups.map((group) => ({ ...group, characterIds: [] })));
    expect(decodeTransfer(encodeTransfer(d, true)).preferences.characterGroups).toEqual(groups);
    expect(groups[0].characterIds).toEqual([a, b]);
  });
  it('restores all groups from a full ZIP when the roster exceeds 200 groups', async () => {
    const s = storage();
    const d = sample();
    const groups = Array.from({ length: 250 }, (_, i) => ({
      id: 'group-' + i,
      name: 'Team ' + i,
      characterIds: i === 249 ? d.tabs.map((tab) => tab.character.characterId!) : [],
    }));
    s.setItem('mm3e-character-groups-v1', JSON.stringify({ version: 0, state: { groups } }));
    d.preferences = readPreferences();
    const { blob, name } = await makeDownload(d, true, 'en');
    s.removeItem('mm3e-character-groups-v1');
    const transfer = await readTransfer(new File([blob], name));
    if (transfer.type !== 'selection') throw Error('Expected a transfer bundle');
    expect(transfer.data.kind).toBe('full');
    writeBatch(preferenceWrites(transfer.data.preferences, true));
    expect(readPreferences().characterGroups).toEqual(groups);
  });
  it('round-trips and merges characterGroups safely and clears hidden tabs on full restore', async () => {
    const s = storage();
    s.setItem('mm3e-character-groups-v1', JSON.stringify({
      version: 0,
      state: { groups: [{ id: 'g1', name: 'Avengers', characterIds: ['c1', 'c2'] }] },
    }));
    s.setItem('mm3e-hidden-tabs', JSON.stringify(['hidden-1']));

    const prefs = readPreferences();
    expect(prefs.characterGroups).toEqual([{ id: 'g1', name: 'Avengers', characterIds: ['c1', 'c2'] }]);

    // Merging preserves existing local assignment and deduplicates members.
    const mergeWrites = preferenceWrites({
      characterGroups: [
        { id: 'g1', name: 'Avengers', characterIds: ['c2', 'c3'] },
        { id: 'g2', name: 'Defenders', characterIds: ['c1', 'c4'] },
      ],
    }, false);
    const mergedPayload = JSON.parse(mergeWrites.get('mm3e-character-groups-v1')!) as {
      state: { groups: Array<{ id: string; characterIds: string[] }> };
    };
    expect(mergedPayload.state.groups).toEqual([
      { id: 'g1', name: 'Avengers', characterIds: ['c1', 'c2', 'c3'] },
      { id: 'g2', name: 'Defenders', characterIds: ['c4'] },
    ]);

    expect(() => parsePreferences({ characterGroups: [{ id: '', name: 'Bad', characterIds: [] }] })).toThrow();

    // Full restore clears mm3e-hidden-tabs so restored characters are visible.
    loadDraftMulti();
    useCharactersStore.getState().setDraftHydrated(true);
    useResourcesStore.setState({ resources: [], quarantined: [], loadError: null, source: null, lastSavedSource: null });
    usePersonalLibraryStore.getState().reload();
    const d = sample();
    const snap = captureLocal();
    const reload = await commitTransfer(snap, { ...d, preferences: { characterGroups: [] } }, d, 'full');
    expect(reload).toBe(true);
    expect(s.getItem('mm3e-hidden-tabs')).toBeNull();
  });
});
