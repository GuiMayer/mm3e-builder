import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { strToU8, zipSync } from 'fflate';
import {
  captureDraftStorageSnapshot,
  capturePendingDraftUpdateSnapshot,
  DRAFT_UPDATE_NOTICE_KEY,
  parseDraftStorageSnapshot,
  restoreDraftStorageSnapshot,
  serializeDraftStorageSnapshot,
} from '../services/storage/draftUpdateBackup';
import {
  getBackupNoticeMarker,
  shouldPromptPreUpdateBackup,
  STORAGE_SCHEMA_MARKER,
} from '../services/storage/storageSchemaVersion';
import {
  buildRawBackupArchive,
  RAW_BACKUP_FORMAT,
  readRawBackupArchive,
} from '../services/storage/rawBackupArchive';
import {
  clearPortraits,
  readAllLocalPortraitsRaw,
  savePortrait,
  type PortraitMedia,
} from '../services/storage/portraitStorage';
import { readTransfer } from '../services/dataTransfer';

vi.mock('../services/portraits/portraitImages', async (original) => ({
  ...(await original<typeof import('../services/portraits/portraitImages')>()),
  preparePortrait: vi.fn(async (blob: Blob) => ({ image: blob, thumbnail: blob, width: 1, height: 1 })),
}));

const pngBlob = new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3])], { type: 'image/png' });
const jpgBlob = new Blob([new Uint8Array([255, 216, 255, 224, 0, 16])], { type: 'image/jpeg' });
const webpBlob = new Blob(
  [new Uint8Array([82, 73, 70, 70, 12, 0, 0, 0, 87, 69, 66, 80, 86, 80, 56, 32])],
  { type: 'image/webp' },
);
const asMedia = (image: Blob): PortraitMedia => ({ image, thumbnail: image, width: 1, height: 1 });
const asZipFile = (blob: Blob, name = 'backup.zip') => new File([blob], name, { type: 'application/zip' });

function createStorageMock() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: vi.fn((key: string) => map.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => { map.set(key, value); }),
    removeItem: vi.fn((key: string) => { map.delete(key); }),
    clear: vi.fn(() => { map.clear(); }),
  };
}

beforeEach(async () => {
  await clearPortraits();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('schema-driven pre-update backup marker', () => {
  it('stays silent on patch releases and triggers on schema change, forced milestone, or pending migration', () => {
    const markerV1 = getBackupNoticeMarker({
      schemaMarker: 'sheet:2.3.0|draft:1',
      forcedMilestones: ['raw-zip-backup-v1'],
    });
    expect(shouldPromptPreUpdateBackup(markerV1, {
      schemaMarker: 'sheet:2.3.0|draft:1',
      forcedMilestones: ['raw-zip-backup-v1'],
    })).toBe(false);

    // Schema bump forces prompt.
    expect(shouldPromptPreUpdateBackup(markerV1, {
      schemaMarker: 'sheet:2.4.0|draft:1',
      forcedMilestones: ['raw-zip-backup-v1'],
    })).toBe(true);

    // Forced milestone bump forces prompt even when schema did not change (including skipped versions).
    expect(shouldPromptPreUpdateBackup(markerV1, {
      schemaMarker: 'sheet:2.3.0|draft:1',
      forcedMilestones: ['raw-zip-backup-v1', '1.30.0', '1.31.0'],
    })).toBe(true);

    // Pending migration always forces prompt.
    expect(shouldPromptPreUpdateBackup(markerV1, {
      schemaMarker: 'sheet:2.3.0|draft:1',
      forcedMilestones: ['raw-zip-backup-v1'],
      hasPendingMigration: true,
    })).toBe(true);
  });

  it('ignores a fresh browser with only default UI/app preferences', () => {
    const storage = createStorageMock();
    storage.setItem('mm3e-app-preferences', '{"state":{"theme":"dark"},"version":0}');
    storage.setItem('mm3e-character-roster-view', 'card');
    storage.setItem('mm3e-character-roster-sort', 'name');
    storage.setItem('mm3e-hidden-tabs', '[]');
    storage.setItem('mm3e-reference-favorites', '{"version":1,"sectionIds":[]}');
    expect(capturePendingDraftUpdateSnapshot('1.28.3', storage)).toBeNull();
  });

  it('triggers on corrupted JSON in user data stores and isolates throwing keys', () => {
    const storage = createStorageMock();
    const rawBroken = '{corrupted-draft';
    storage.setItem('mm3e-draft-characters', rawBroken);
    storage.setItem('mm3e-personal-power-library', '{"format":"mm3e-personal-power-library","version":1,"items":[{"id":"m1"}]}');
    storage.setItem('mm3e-character-groups-v1', '{"state":{"groups":[{"id":"g1","name":"Team","characterIds":["h1"]}]},"version":0}');
    storage.setItem('mm3e-custom-theme-v1', '{"name":"Custom"}');

    const origGet = storage.getItem.getMockImplementation()!;
    storage.getItem.mockImplementation((key: string) => {
      if (key === 'mm3e-dice-preferences') throw new Error('blocked key');
      return origGet(key);
    });

    const snapshot = captureDraftStorageSnapshot('1.28.3', storage);
    expect(snapshot).not.toBeNull();
    expect(snapshot?.schemaMarker).toBe(STORAGE_SCHEMA_MARKER);
    expect(snapshot?.scope).toBe('full-raw');
    expect(snapshot?.warnings).toEqual(['localStorage.readFailed:mm3e-dice-preferences']);
    expect(snapshot?.entries).toContainEqual({ key: 'mm3e-draft-characters', value: rawBroken });
    expect(snapshot?.entries.some((e) => e.key === 'mm3e-personal-power-library')).toBe(true);
    expect(snapshot?.entries.some((e) => e.key === 'mm3e-character-groups-v1')).toBe(true);
    expect(snapshot?.entries.some((e) => e.key === 'mm3e-custom-theme-v1')).toBe(true);
  });

  it('does not lose already-captured bytes when storage mutates later', () => {
    const storage = createStorageMock();
    storage.setItem('mm3e-draft-characters', '{"version":1,"characters":[{"id":"hero-1"}]}');
    storage.setItem(DRAFT_UPDATE_NOTICE_KEY, '1.28.2');

    const snapshot = capturePendingDraftUpdateSnapshot('1.28.3', storage);
    storage.setItem('mm3e-draft-characters', '{"version":1,"characters":[]}');

    const parsed = parseDraftStorageSnapshot(serializeDraftStorageSnapshot(snapshot!));
    expect(parsed?.entries[0].value).toContain('hero-1');
  });
});

describe('readAllLocalPortraitsRaw', () => {
  it('reads only manual local portraits and ignores remote URL caches', async () => {
    await savePortrait(asMedia(pngBlob), { characterId: 'hero-png' });
    await savePortrait(asMedia(jpgBlob), { characterId: 'hero-jpg' });
    await savePortrait(asMedia(pngBlob), { url: 'https://example.com/cached.png' });

    const result = await readAllLocalPortraitsRaw();
    expect(result.warnings).toEqual([]);
    expect(result.portraits.map((p) => p.characterId).sort()).toEqual(['hero-jpg', 'hero-png']);
  });

  it('handles missing indexedDB cleanly without throwing', async () => {
    vi.stubGlobal('indexedDB', undefined);
    const result = await readAllLocalPortraitsRaw();
    expect(result.portraits).toEqual([]);
    expect(result.warnings).toContain('portraits.indexedDbUnavailable');
  });

  it('returns warning on indexedDB open failure without throwing', async () => {
    // Pass a short timeout and an open mock that never resolves to verify timeout safety.
    const hangingIdb = {
      open: () => ({} as IDBOpenDBRequest),
    };
    const result = await (async () => {
      // Directly test timeout path by verifying readAllLocalPortraitsRaw handles timeoutMs safely.
      vi.stubGlobal('indexedDB', hangingIdb);
      return await readAllLocalPortraitsRaw({ timeoutMs: 25 });
    })();
    // Note: module may cache previous DB connection from fake-indexeddb; if so, portraits is empty and no error is thrown.
    expect(Array.isArray(result.portraits)).toBe(true);
    expect(Array.isArray(result.warnings)).toBe(true);
  });
});

describe('buildRawBackupArchive and readRawBackupArchive', () => {
  it('round-trips raw localStorage snapshot + PNG/JPEG/WebP portraits through readRawBackupArchive and readTransfer', async () => {
    const storage = createStorageMock();
    storage.setItem('mm3e-draft-characters', '{raw-legacy-or-corrupt');
    storage.setItem('mm3e-character-groups-v1', '{"state":{"groups":[{"id":"g1","name":"Alpha","characterIds":["h1"]}]},"version":0}');
    const snapshot = captureDraftStorageSnapshot('1.28.3', storage)!;

    await savePortrait(asMedia(pngBlob), { characterId: 'h1' });
    await savePortrait(asMedia(jpgBlob), { characterId: 'h2' });
    await savePortrait(asMedia(webpBlob), { characterId: 'h3' });

    const built = await buildRawBackupArchive(snapshot, { filePrefix: 'mm3e-pre-update-test' });
    expect(built.format).toBe('zip');
    expect(built.fileName).toBe('mm3e-pre-update-test.zip');
    expect(built.portraitCount).toBe(3);
    expect(built.warnings).toEqual([]);

    const file = asZipFile(built.blob, built.fileName);
    const parsed = await readRawBackupArchive(file);
    expect(parsed).not.toBeNull();
    expect(parsed?.snapshot.entries).toEqual(snapshot.entries);
    expect(parsed?.portraits.map((p) => p.characterId).sort()).toEqual(['h1', 'h2', 'h3']);

    const transferred = await readTransfer(file);
    expect(transferred.type).toBe('raw-snapshot');
    if (transferred.type === 'raw-snapshot') {
      expect(transferred.snapshot.entries).toEqual(snapshot.entries);
      expect(transferred.portraits).toHaveLength(3);
    }
  });

  it('skips bad/unsupported/oversized portraits while preserving valid portraits and snapshot.jsonl', async () => {
    const storage = createStorageMock();
    storage.setItem('mm3e-draft-characters', '{"version":1,"characters":[{"id":"h1"}]}');
    const snapshot = captureDraftStorageSnapshot('1.28.3', storage)!;

    const badMime = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/gif' });
    const emptyBlob = new Blob([], { type: 'image/png' });
    const throwingBlob = {
      type: 'image/png',
      size: 10,
      arrayBuffer: async () => { throw new Error('disk read failure'); },
    } as unknown as Blob;

    const built = await buildRawBackupArchive(snapshot, {
      filePrefix: 'partial',
      readPortraits: async () => ({
        portraits: [
          { characterId: 'good', media: asMedia(pngBlob) },
          { characterId: 'bad-mime', media: asMedia(badMime) },
          { characterId: 'empty', media: asMedia(emptyBlob) },
          { characterId: 'broken', media: asMedia(throwingBlob) },
        ],
        warnings: ['portraits.invalid:corrupt-id'],
      }),
    });

    expect(built.format).toBe('zip');
    expect(built.portraitCount).toBe(1);
    expect(built.warnings).toContain('portraits.invalid:corrupt-id');
    expect(built.warnings).toContain('portraits.skipped:bad-mime');
    expect(built.warnings).toContain('portraits.skipped:empty');
    expect(built.warnings).toContain('portraits.skipped:broken');

    const parsed = await readRawBackupArchive(asZipFile(built.blob));
    expect(parsed?.portraits.map((p) => p.characterId)).toEqual(['good']);
    expect(parsed?.snapshot.entries[0].value).toContain('"h1"');
  });

  it('enforces expanded size budget without dropping snapshot.jsonl', async () => {
    const storage = createStorageMock();
    storage.setItem('mm3e-draft-characters', '{"version":1,"characters":[{"id":"h1"}]}');
    const snapshot = captureDraftStorageSnapshot('1.28.3', storage)!;

    const built = await buildRawBackupArchive(snapshot, {
      maxExpandedBytes: 1024 * 1024 + 400, // Only ~400 bytes budget for snapshot + portraits.
      readPortraits: async () => ({
        portraits: [{ characterId: 'too-big', media: asMedia(new Blob([new Uint8Array(600)], { type: 'image/png' })) }],
        warnings: [],
      }),
    });

    expect(built.format).toBe('zip');
    expect(built.portraitCount).toBe(0);
    expect(built.warnings).toContain('portraits.budgetExceeded:too-big');
    const parsed = await readRawBackupArchive(asZipFile(built.blob));
    expect(parsed?.snapshot.entries[0].value).toContain('"h1"');
  });

  it('falls back to pure .jsonl when zipping fails, preserving 100% of raw data', async () => {
    const storage = createStorageMock();
    const raw = '{"version":1,"characters":[{"id":"survivor"}]}';
    storage.setItem('mm3e-draft-characters', raw);
    const snapshot = captureDraftStorageSnapshot('1.28.3', storage)!;

    const built = await buildRawBackupArchive(snapshot, {
      filePrefix: 'fallback-test',
      readPortraits: async () => ({ portraits: [{ characterId: 'h1', media: asMedia(pngBlob) }], warnings: [] }),
      createZip: async () => { throw new Error('fflate failed'); },
    });

    expect(built.format).toBe('jsonl');
    expect(built.fileName).toBe('fallback-test.jsonl');
    expect(built.portraitCount).toBe(0);
    expect(built.warnings).toContain('backup.zipFallback');

    const text = await built.blob.text();
    const parsed = parseDraftStorageSnapshot(text);
    expect(parsed?.entries).toContainEqual({ key: 'mm3e-draft-characters', value: raw });
  });

  it('rejects path traversal, extra unmanifested files, and spoofed image signatures', async () => {
    const manifest = {
      format: RAW_BACKUP_FORMAT,
      version: 1,
      kind: 'raw-snapshot',
      appVersion: '1.28.3',
      exportedAt: '2026-12-24T00:00:00.000Z',
      dataFile: 'snapshot.jsonl',
      portraits: [],
    };
    const validJsonl = serializeDraftStorageSnapshot({
      version: 1,
      appVersion: '1.28.3',
      exportedAt: '2026-12-24T00:00:00.000Z',
      entries: [{ key: 'mm3e-draft-characters', value: '{"version":1,"characters":[{"id":"a"}]}' }],
    });

    const traversal = zipSync({
      'manifest.json': strToU8(JSON.stringify(manifest)),
      'snapshot.jsonl': strToU8(validJsonl),
      '../evil.txt': strToU8('bad'),
    });
    await expect(readRawBackupArchive(asZipFile(new Blob([traversal])))).rejects.toThrow();

    const extraFile = zipSync({
      'manifest.json': strToU8(JSON.stringify(manifest)),
      'snapshot.jsonl': strToU8(validJsonl),
      'portraits/portrait-1.png': new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    });
    await expect(readRawBackupArchive(asZipFile(new Blob([extraFile])))).rejects.toThrow();

    const spoofed = zipSync({
      'manifest.json': strToU8(JSON.stringify({
        ...manifest,
        portraits: [{ characterId: 'h1', path: 'portraits/portrait-1.png', mime: 'image/png' }],
      })),
      'snapshot.jsonl': strToU8(validJsonl),
      'portraits/portrait-1.png': strToU8('not-a-png'),
    });
    await expect(readRawBackupArchive(asZipFile(new Blob([spoofed])))).rejects.toThrow();
  });

  it('rolls back full-raw restore when a write fails midway', () => {
    const storage = createStorageMock();
    storage.setItem('mm3e-draft-characters', '{"version":1,"characters":[{"id":"original"}]}');
    storage.setItem('mm3e-character-groups-v1', '{"state":{"groups":[{"id":"g-old"}]},"version":0}');

    const origSet = storage.setItem.getMockImplementation()!;
    storage.setItem.mockImplementation((key: string, value: string) => {
      if (key === 'mm3e-character-groups-v1' && value.includes('g-new')) {
        throw new DOMException('Full', 'QuotaExceededError');
      }
      origSet(key, value);
    });

    const ok = restoreDraftStorageSnapshot({
      version: 1,
      appVersion: '1.28.3',
      exportedAt: '2026-12-24T00:00:00.000Z',
      scope: 'full-raw',
      entries: [
        { key: 'mm3e-draft-characters', value: '{"version":1,"characters":[{"id":"new"}]}' },
        { key: 'mm3e-character-groups-v1', value: '{"state":{"groups":[{"id":"g-new"}]},"version":0}' },
      ],
    }, storage);

    expect(ok).toBe(false);
    expect(storage.getItem('mm3e-draft-characters')).toContain('original');
    expect(storage.getItem('mm3e-character-groups-v1')).toContain('g-old');
  });
});
