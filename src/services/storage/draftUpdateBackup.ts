import { z } from 'zod';
import { I18nError } from '../character-file/errors';
import {
  STORAGE_SCHEMA_MARKER,
  shouldPromptPreUpdateBackup,
} from './storageSchemaVersion';

export const DRAFT_UPDATE_NOTICE_KEY = 'mm3e-draft-export-notice-version';

const SNAPSHOT_FORMAT = 'mm3e-draft-storage-snapshot';
const SNAPSHOT_VERSION = 1;

const CORE_STORAGE_KEYS = [
  'mm3e-draft-characters',
  'mm3e-draft-metadata',
  'mm3e-draft-character',
  'mm3e-draft-character-metadata',
  'mm3e-resource-library',
  'mm3e-resources-before-1.18-v1',
  'mm3e-resource-recovery-v1',
  'mm3e-resource-library-import-backup-v1',
  'mm3e-draft-recovery-v1',
  'mm3e-draft-character-recovery-v1',
  'mm3e-campaign-migration-backup-v1',
] as const;

const EXTENDED_STORAGE_KEYS = [
  'mm3e-personal-power-library',
  'mm3e-character-groups-v1',
  'mm3e-hidden-tabs',
  'mm3e-character-roster-view',
  'mm3e-character-roster-sort',
  'mm3e-character-tabs-collapsed',
  'mm3e-app-preferences',
  'mm3e-custom-theme-v1',
  'mm3e-reference-favorites',
  'mm3e-reference-measurement-system',
  'mm3e-dice-preferences',
  'mm3e-pdf-customization-options',
] as const;

const STORAGE_KEYS = [...CORE_STORAGE_KEYS, ...EXTENDED_STORAGE_KEYS] as const;

type SnapshotKey = (typeof STORAGE_KEYS)[number];
type StorageReader = Pick<Storage, 'getItem'>;
type StorageWriter = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const SnapshotKeySchema = z.enum(STORAGE_KEYS);
const SnapshotManifestSchema = z.object({
  type: z.literal('manifest'),
  format: z.literal(SNAPSHOT_FORMAT),
  version: z.literal(SNAPSHOT_VERSION),
  exportedAt: z.string(),
  appVersion: z.string(),
  schemaMarker: z.string().optional(),
  scope: z.enum(['core', 'full-raw']).optional(),
  warnings: z.array(z.string()).optional(),
});
const SnapshotEntrySchema = z.object({
  type: z.literal('local-storage-entry'),
  key: SnapshotKeySchema,
  value: z.string(),
});

export interface DraftStorageSnapshot {
  version: 1;
  exportedAt: string;
  appVersion: string;
  entries: Array<{ key: SnapshotKey; value: string }>;
  schemaMarker?: string;
  scope?: 'core' | 'full-raw';
  warnings?: string[];
}

function parsedCollectionHasItems(value: string, field: 'characters' | 'items'): boolean {
  try {
    const parsed = JSON.parse(value) as Record<string, unknown>;
    return !Array.isArray(parsed[field]) || parsed[field].length > 0;
  } catch {
    // Invalid data is still user data and must be offered for recovery.
    return true;
  }
}

function parsedGroupsHaveItems(value: string): boolean {
  try {
    const parsed = JSON.parse(value) as { state?: { groups?: unknown } };
    const groups = parsed?.state?.groups;
    return !Array.isArray(groups) || groups.length > 0;
  } catch {
    return true;
  }
}

function containsUserData(entries: DraftStorageSnapshot['entries']): boolean {
  return entries.some(({ key, value }) => {
    if (key === 'mm3e-draft-characters') return parsedCollectionHasItems(value, 'characters');
    if (key === 'mm3e-resource-library') return parsedCollectionHasItems(value, 'items');
    if (key === 'mm3e-personal-power-library') return parsedCollectionHasItems(value, 'items');
    if (key === 'mm3e-character-groups-v1') return parsedGroupsHaveItems(value);
    if (key === 'mm3e-custom-theme-v1') return value.trim().length > 0;
    if (
      key === 'mm3e-draft-metadata'
      || key === 'mm3e-draft-character-metadata'
      || key === 'mm3e-hidden-tabs'
      || key === 'mm3e-character-roster-view'
      || key === 'mm3e-character-roster-sort'
      || key === 'mm3e-character-tabs-collapsed'
      || key === 'mm3e-app-preferences'
      || key === 'mm3e-reference-favorites'
      || key === 'mm3e-reference-measurement-system'
      || key === 'mm3e-dice-preferences'
      || key === 'mm3e-pdf-customization-options'
    ) {
      return false;
    }
    return value.trim().length > 0;
  });
}

/** Captures the exact persisted bytes without parsing or migrating character data. */
export function captureDraftStorageSnapshot(
  appVersion: string,
  storage: StorageReader = localStorage,
  options?: { schemaMarker?: string },
): DraftStorageSnapshot | null {
  const entries: DraftStorageSnapshot['entries'] = [];
  const warnings: string[] = [];

  for (const key of STORAGE_KEYS) {
    try {
      const value = storage.getItem(key);
      if (value !== null) entries.push({ key, value });
    } catch (error) {
      console.error(`[draftUpdateBackup] Could not read ${key}:`, error);
      warnings.push(`localStorage.readFailed:${key}`);
    }
  }

  if (!containsUserData(entries) && warnings.length === 0) return null;
  if (!containsUserData(entries) && entries.length === 0) return null;
  if (!containsUserData(entries)) return null;

  return {
    version: SNAPSHOT_VERSION,
    exportedAt: new Date().toISOString(),
    appVersion,
    entries,
    schemaMarker: options?.schemaMarker ?? STORAGE_SCHEMA_MARKER,
    scope: 'full-raw',
    ...(warnings.length > 0 ? { warnings } : {}),
  };
}

/**
 * Captures at most once per schema marker / forced backup milestone (or whenever
 * a pending migration is detected). Pure UI patch releases stay silent.
 */
export function capturePendingDraftUpdateSnapshot(
  appVersion: string,
  storage: StorageReader = localStorage,
  options?: {
    noticeMarker?: string;
    hasPendingMigration?: boolean;
  },
): DraftStorageSnapshot | null {
  let storedNotice: string | null = null;
  try {
    storedNotice = storage.getItem(DRAFT_UPDATE_NOTICE_KEY);
  } catch {
    return null;
  }

  const shouldPrompt = options?.noticeMarker !== undefined
    ? Boolean(options.hasPendingMigration) || storedNotice !== options.noticeMarker
    : shouldPromptPreUpdateBackup(storedNotice, {
        hasPendingMigration: options?.hasPendingMigration,
      });

  if (!shouldPrompt) return null;
  return captureDraftStorageSnapshot(appVersion, storage);
}

export function serializeDraftStorageSnapshot(snapshot: DraftStorageSnapshot): string {
  const manifest: Record<string, unknown> = {
    type: 'manifest',
    format: SNAPSHOT_FORMAT,
    version: SNAPSHOT_VERSION,
    exportedAt: snapshot.exportedAt,
    appVersion: snapshot.appVersion,
  };
  if (snapshot.schemaMarker) manifest.schemaMarker = snapshot.schemaMarker;
  if (snapshot.scope) manifest.scope = snapshot.scope;
  if (snapshot.warnings?.length) manifest.warnings = snapshot.warnings;

  const records = [
    manifest,
    ...snapshot.entries.map((entry) => ({ type: 'local-storage-entry', ...entry })),
  ];
  return `${records.map((record) => JSON.stringify(record)).join('\n')}\n`;
}

/** Returns null when the input is another supported Draft JSONL format. */
export function parseDraftStorageSnapshot(text: string): DraftStorageSnapshot | null {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (!lines.length) return null;

  let first: unknown;
  try {
    first = JSON.parse(lines[0]);
  } catch {
    return null;
  }
  if (!first || typeof first !== 'object' || (first as { format?: unknown }).format !== SNAPSHOT_FORMAT) {
    return null;
  }

  const manifest = SnapshotManifestSchema.safeParse(first);
  if (!manifest.success) throw new I18nError('draft.error.invalidSnapshot');

  const entries: DraftStorageSnapshot['entries'] = [];
  const seen = new Set<SnapshotKey>();
  for (let index = 1; index < lines.length; index += 1) {
    let record: unknown;
    try {
      record = JSON.parse(lines[index]);
    } catch {
      throw new I18nError('draft.error.invalidJson', { line: String(index + 1) });
    }
    const parsed = SnapshotEntrySchema.safeParse(record);
    if (!parsed.success || seen.has(parsed.data.key)) {
      throw new I18nError('draft.error.invalidSnapshot');
    }
    seen.add(parsed.data.key);
    entries.push({ key: parsed.data.key, value: parsed.data.value });
  }
  if (!containsUserData(entries)) throw new I18nError('draft.error.emptySnapshot');

  return {
    version: SNAPSHOT_VERSION,
    exportedAt: manifest.data.exportedAt,
    appVersion: manifest.data.appVersion,
    entries,
    ...(manifest.data.schemaMarker ? { schemaMarker: manifest.data.schemaMarker } : {}),
    ...(manifest.data.scope ? { scope: manifest.data.scope } : {}),
    ...(manifest.data.warnings?.length ? { warnings: manifest.data.warnings } : {}),
  };
}

/** Restores only the allow-listed application keys for the snapshot scope and rolls back on failure. */
export function restoreDraftStorageSnapshot(
  snapshot: DraftStorageSnapshot,
  storage: StorageWriter = localStorage,
): boolean {
  const managedKeys: SnapshotKey[] = snapshot.scope === 'full-raw'
    ? [...STORAGE_KEYS]
    : [...new Set<SnapshotKey>([
        ...CORE_STORAGE_KEYS,
        ...snapshot.entries.map((entry) => entry.key),
      ])];

  const previous = managedKeys.map((key) => ({ key, value: storage.getItem(key) }));
  try {
    for (const key of managedKeys) storage.removeItem(key);
    for (const entry of snapshot.entries) storage.setItem(entry.key, entry.value);
    if (snapshot.entries.some((entry) => storage.getItem(entry.key) !== entry.value)) {
      throw new Error('Snapshot verification failed.');
    }
    return true;
  } catch (error) {
    console.error('[draftUpdateBackup] Could not restore snapshot:', error);
    try {
      for (const key of managedKeys) storage.removeItem(key);
      for (const entry of previous) {
        if (entry.value !== null) storage.setItem(entry.key, entry.value);
      }
    } catch (rollbackError) {
      console.error('[draftUpdateBackup] Could not roll back snapshot restore:', rollbackError);
    }
    return false;
  }
}

export const draftStorageSnapshotKeys = STORAGE_KEYS;
export const draftStorageCoreSnapshotKeys = CORE_STORAGE_KEYS;
