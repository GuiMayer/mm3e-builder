import {installedSchema,type Installed} from '../features/content-packs/model';
import { ARCHETYPE_FORMAT, parseArchetypes, serializeArchetypes, type PersonalArchetype } from '../features/character-creation/personalArchetypes';
import { getActiveValidationRules } from '../shared/lib/validationRules';
import { z } from 'zod';
import {
  parseDraftBundle,
  serializeDraftBundle,
  parseResourceLibrary,
  serializeResourceLibrary,
  type DraftBundle,
} from './draftTransfer';
import {
  BUNDLE_LIMITS,
  createPortraitBundle,
  prepareBundlePortraits,
  readPortraitBundle,
  type LocalPortrait,
} from './portraitBundle';
import {
  parsePersonalLibrary,
  serializePersonalLibrary,
  PERSONAL_LIBRARY_FORMAT,
  type PersonalPowerModel,
} from '../features/power-library/personalPowerModel';
import { parsePreferences, type Preferences } from './transferPreferences';
import { remapPowerUsage, resourcePowerUsageKey } from '../shared/lib/powerUsageKeys';
import { getResourcePowers } from '../shared/lib/resourcePowers';
import { createId } from '../shared/lib/identity';
import { serializeCharacterJSON } from './character-file/exportCharacter';
import { sanitizeFileName } from './downloadHelper';
import { I18nError } from './character-file/errors';
import { parseDraftStorageSnapshot } from './storage/draftUpdateBackup';
import { readRawBackupArchive } from './storage/rawBackupArchive';

export interface DataSet extends DraftBundle {
  packs?:Installed[];
  archetypes?: PersonalArchetype[];
  models: PersonalPowerModel[];
  preferences: Preferences;
  portraits: LocalPortrait[];
}
export interface Transfer extends DataSet {
  kind: 'partial' | 'full' | 'legacy';
  date?: string;
}
export const emptyData = (): DataSet => ({
  tabs: [],
  activeId: null,
  resources: [],
  models: [],
  preferences: {},
  portraits: [],
});
export type Selection = {
  tabs: string[];
  resources: string[];
  archetypes?: string[];
  models: string[];
  preferences: string[];
  portraits: boolean;
};
export function linkedIds(tabs: DraftBundle['tabs']) {
  return new Set(tabs.flatMap((t) => t.character.resourceLinks?.map((l) => l.resourceId) ?? []));
}
export function subset(data: DataSet, s: Selection): DataSet {
  const tabs = data.tabs.filter((t) => s.tabs.includes(t.id));
  const required = linkedIds(tabs);
  const preferences = Object.fromEntries(
    Object.entries(data.preferences).filter(([k]) => s.preferences.includes(k)),
  );
  if (preferences.theme === 'custom') preferences.palette = data.preferences.palette ?? null;
  return {
    tabs,
    activeId: tabs.find((t) => t.id === data.activeId)?.id ?? tabs[0]?.id ?? null,
    resources: data.resources.filter((r) => required.has(r.id) || s.resources.includes(r.id)),
    portraits: s.portraits
      ? data.portraits.filter((p) => tabs.some((t) => t.character.characterId === p.characterId))
      : [],
    archetypes: data.archetypes?.filter(m=>s.archetypes?.includes(m.id)),
    models: data.models.filter((m) => s.models.includes(m.id)),
    preferences,
  };
}
export function missingLinks(data: DraftBundle) {
  const existing = new Set(data.resources.map((r) => r.id));
  return [...linkedIds(data.tabs)].filter((id) => !existing.has(id));
}
const envelope = z
  .object({
    version: z.literal(1),
    appVersion: z.string(),
    date: z.string().datetime(),
    kind: z.enum(['partial', 'full']),
    draft: z.string(),
    models: z.string(),
    packs: z.string().optional(),
    archetypes: z.string().optional(),
    preferences: z.unknown(),
  })
  .strict();
export function encodeTransfer(data: DataSet, full: boolean) {
  const draft = serializeDraftBundle(data.tabs, data.activeId, data.resources);
  parseDraftBundle(draft);
  const preferences = { ...data.preferences };
  if (!full && preferences.characterGroups) {
    // A groups-only export shares the roster structure without any character IDs.
    const selected = new Set(data.tabs.map((tab) => tab.character.characterId || tab.id));
    preferences.characterGroups = preferences.characterGroups
      .map((group) => ({ ...group, characterIds: group.characterIds.filter((id) => selected.has(id)) }))
      .filter((group) => !selected.size || group.characterIds.length > 0);
  }
  return JSON.stringify({
    version: 1,
    appVersion: typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'test',
    date: new Date().toISOString(),
    kind: full ? 'full' : 'partial',
    draft,
    packs: full && data.packs ? JSON.stringify(data.packs):undefined,
    archetypes: data.archetypes && (full || data.archetypes.length) ? serializeArchetypes(data.archetypes) : undefined,
    models: serializePersonalLibrary(data.models),
    preferences,
  });
}
export function decodeTransfer(text: string): Transfer {
  const raw = envelope.parse(JSON.parse(text));
  const preferences = parsePreferences(raw.preferences);
  if (
    raw.kind === 'full' &&
    ![
      'theme',
      'language',
      'validationRules',
      'units',
      'palette',
      'favorites',
      'useLegacyPdfExporter',
      'dice',
      'history',
    ].every((k) => Object.hasOwn(preferences, k))
  )
    throw new I18nError('bundle.invalid');
  const draft = parseDraftBundle(raw.draft);
  // Resolve legacy rules before the user can deselect the app preferences.
  if (preferences.validationRules) {
    for (const tab of draft.tabs) {
      tab.character.validationRules ??= { ...preferences.validationRules };
    }
  }
  return {
    ...draft,
    packs:raw.packs===undefined?undefined:installedSchema.parse(JSON.parse(raw.packs)),
    archetypes: raw.archetypes===undefined ? undefined : parseArchetypes(raw.archetypes),
    models: parsePersonalLibrary(raw.models),
    preferences,
    kind: raw.kind,
    date: raw.date,
    portraits: [],
  };
}
function singleType(d: DataSet, full: boolean) {
  if (full || Object.keys(d.preferences).length) return 'package';
  if (d.archetypes?.length) return d.tabs.length || d.resources.length || d.models.length ? 'package' : 'archetypes';
  if (!d.tabs.length && !d.models.length) return 'resources';
  if (!d.tabs.length && !d.resources.length) return 'models';
  if (d.tabs.length === 1 && !d.models.length && d.resources.every((r) => linkedIds(d.tabs).has(r.id)))
    return 'character';
  return 'package';
}
export function extension(d: DataSet, full: boolean) {
  const type = singleType(d, full);
  return type === 'package' || d.portraits.length ? 'zip' : type === 'resources' ? 'jsonl' : 'json';
}
export async function makeDownload(d: DataSet, full: boolean, language: string) {
  const type = singleType(d, full);
  const stamp = new Date().toISOString().slice(0, 10);
  if (type === 'resources')
    return {
      blob: new Blob([serializeResourceLibrary(d.resources)], { type: 'application/x-ndjson' }),
      name: 'mm3e-resources-' + stamp + '.jsonl',
    };
  if (type === 'archetypes') return {blob:new Blob([serializeArchetypes(d.archetypes!)],{type:'application/json'}), name:'archetypes.json'};
  if (type === 'models')
    return {
      blob: new Blob([serializePersonalLibrary(d.models)], { type: 'application/json' }),
      name: 'power-models.json',
    };
  if (type === 'character') {
    const character = d.tabs[0].character;
    const json = serializeCharacterJSON(character, language, d.resources);
    return {
      blob: d.portraits.length ? await createPortraitBundle(json, 'character', d.portraits) : json,
      name: sanitizeFileName(character.header.name) + '.' + extension(d, false),
    };
  }
  const text = encodeTransfer(d, full);
  decodeTransfer(text);
  return {
    blob: await createPortraitBundle(new Blob([text]), 'transfer', d.portraits),
    name: 'mm3e-' + (full ? 'backup' : 'selection') + '-' + stamp + '.zip',
  };
}
export async function identicalPhotos(photos: LocalPortrait[]) {
  const matches = new Set<string>();
  if (!photos.length) return matches;
  const { getPortrait } = await import('./storage/portraitStorage');
  for (const { characterId, media } of photos) {
    const current = await getPortrait(characterId).catch(() => undefined);
    if (!current || current.image.size !== media.image.size || current.image.type !== media.image.type)
      continue;
    const bytes = new Uint8Array(await current.image.arrayBuffer());
    const other = new Uint8Array(await media.image.arrayBuffer());
    if (bytes.every((value, i) => value === other[i])) matches.add(characterId);
  }
  return matches;
}
export async function readTransfer(file: File) {
  if (/\.zip$/i.test(file.name)) {
    const rawArchive = await readRawBackupArchive(file);
    if (rawArchive) {
      return {
        type: 'raw-snapshot' as const,
        snapshot: rawArchive.snapshot,
        text: rawArchive.text,
        portraits: rawArchive.portraits,
        warnings: rawArchive.warnings,
      };
    }
  }
  const archive = /\.zip$/i.test(file.name) ? await readPortraitBundle(file) : undefined;
  if (archive?.manifest.kind === 'character') return { type: 'character' } as const;
  const source = archive?.data ?? file;
  if (source.size > BUNDLE_LIMITS.data) throw new I18nError('bundle.tooLarge');
  const text = await source.text();
  let data: Transfer = { ...emptyData(), kind: 'partial' };
  if (archive?.manifest.kind === 'transfer') data = decodeTransfer(text);
  else if (!archive && parseDraftStorageSnapshot(text)) return { type: 'snapshot', text } as const;
  else {
    let head;
    try {
      head = JSON.parse(text);
    } catch {
      head = JSON.parse(text.trim().split(/\r?\n/, 1)[0]);
    }
    if (archive || head.format === 'mm3e-draft')
      data = { ...data, ...parseDraftBundle(text), kind: 'legacy', date: head.exportedAt };
    else if (head.format === 'mm3e-resources') data.resources = parseResourceLibrary(text);
    else if (head.format === ARCHETYPE_FORMAT) data.archetypes = parseArchetypes(text);
    else if (head.format === PERSONAL_LIBRARY_FORMAT) data.models = parsePersonalLibrary(text);
    else return { type: 'character' } as const;
  }
  if (archive)
    data.portraits = await prepareBundlePortraits(
      archive,
      data.tabs.map((t) => t.character),
    );
  return { type: 'selection', data, text, samePhotos: await identicalPhotos(data.portraits) } as const;
}

export type Choice = 'copy' | 'keep' | 'replace';
export type Decisions = Record<string, Choice>;
export interface Conflict {
  key: string;
  name: string;
  category: 'tabs' | 'models' | 'resources' | 'archetypes';
}
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b))
    return false;
  const keys = (x: object) => Object.keys(x).filter((k) => Reflect.get(x, k) !== undefined);
  return (
    keys(a).length === keys(b).length &&
    keys(a).every((k) => Object.hasOwn(b, k) && same(Reflect.get(a, k), Reflect.get(b, k)))
  );
}
// Resolve resources before characters so each shared copy has just one new identity.
export function mergeData(
  base: DataSet,
  incoming: DataSet,
  choices: Decisions = {},
  samePhotos: ReadonlySet<string> = new Set(),
) {
  const conflicts: Conflict[] = [];
  const remap = new Map<string, string>();
  const decide = (category: Conflict['category'], id: string, name: string) => {
    const key = category + ':' + id;
    conflicts.push({ key, name, category });
    return choices[key] ?? 'copy';
  };
  function combine<T extends { id: string; name: string }>(
    category: 'models' | 'resources' | 'archetypes',
    local: T[],
    items: T[],
  ) {
    const map = new Map(local.map((r) => [r.id, r]));
    for (const item of items) {
      const original = map.get(item.id);
      if (!original) {
        map.set(item.id, item);
        continue;
      }
      if (same(original, item)) continue;
      const choice = decide(category, item.id, item.name);
      if (choice === 'replace') map.set(item.id, item);
      if (choice === 'copy') {
        const id = createId();
        if (category === 'resources') remap.set(item.id, id);
        map.set(id, { ...item, id });
      }
    }
    return [...map.values()];
  }
  const resources = combine('resources', base.resources, incoming.resources);
  const archetypes = combine('archetypes', base.archetypes ?? [], incoming.archetypes ?? []);
  const models = combine('models', base.models, incoming.models);
  const usageKeys = new Map<string, string>();
  for (const item of incoming.resources) {
    const nextId = remap.get(item.id);
    if (nextId)
      for (const { power } of getResourcePowers(item))
        usageKeys.set(resourcePowerUsageKey(item.id, power.id), resourcePowerUsageKey(nextId, power.id));
  }
  const tabs = [...base.tabs];
  const groupMemberIds = new Map<string, string>();
  const portraits: LocalPortrait[] = [];
  let activeId = base.activeId;
  for (const tab of incoming.tabs) {
    const character = structuredClone(tab.character);
    for (const link of character.resourceLinks ?? [])
      link.resourceId = remap.get(link.resourceId) ?? link.resourceId;
    if (character.powerUsage && usageKeys.size)
      character.powerUsage = remapPowerUsage(character.powerUsage, usageKeys);
    const id = character.characterId || createId();
    const index = tabs.findIndex((t) => t.character.characterId === id);
    const portrait = incoming.portraits.find((p) => p.characterId === id);
    let target = -1;
    if (index >= 0) {
      const local = tabs[index].character;
      if (
        (!portrait || samePhotos.has(id)) &&
        same(
          { ...local, validationRules: getActiveValidationRules(local.validationRules ?? base.preferences.validationRules), equipment: local.equipment ?? [] },
          { ...character, validationRules: getActiveValidationRules(character.validationRules ?? incoming.preferences.validationRules ?? base.preferences.validationRules), equipment: character.equipment ?? [] },
        )
      )
        continue;
      const choice = decide('tabs', tab.id, character.header.name || tab.label);
      if (choice === 'keep') continue;
      if (choice === 'replace') target = index;
    }
    character.characterId = index >= 0 && target < 0 ? createId() : id;
    const oldGroupKey = tab.character.characterId || tab.id;
    if (oldGroupKey !== character.characterId) groupMemberIds.set(oldGroupKey, character.characterId);
    if (portrait) portraits.push({ ...portrait, characterId: character.characterId });
    const next = { ...tab, id: target >= 0 ? tabs[target].id : createId(), character };
    if (target >= 0) tabs[target] = next;
    else tabs.push(next);
    if (!base.activeId && incoming.activeId === tab.id) activeId = next.id;
  }
  // Remap only incoming memberships. Local originals retain their own groups.
  const preferences = { ...incoming.preferences };
  if (preferences.characterGroups && groupMemberIds.size) {
    preferences.characterGroups = preferences.characterGroups.map((group) => ({
      ...group,
      characterIds: group.characterIds.map((id) => groupMemberIds.get(id) ?? id),
    }));
  }
  return {
    conflicts,
    data: {
      tabs,
      activeId: activeId ?? tabs[0]?.id ?? null,
      resources,
      models,
      archetypes,
      portraits,
      preferences,
    },
  };
}
