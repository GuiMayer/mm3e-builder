import { z } from 'zod';
import { I18nError } from '../character-file/errors';
import { BUNDLE_LIMITS, type LocalPortrait } from '../portraitBundle';
import { MAX_PORTRAIT_BYTES, preparePortrait } from '../portraits/portraitImages';
import {
  parseDraftStorageSnapshot,
  serializeDraftStorageSnapshot,
  type DraftStorageSnapshot,
} from './draftUpdateBackup';
import { readAllLocalPortraitsRaw } from './portraitStorage';

export const RAW_BACKUP_FORMAT = 'mm3e-raw-backup';
const RAW_BACKUP_DATA_FILE = 'snapshot.jsonl';
const MANIFEST_RESERVE_BYTES = 1024 * 1024;
const MIME_EXTENSIONS: Record<string, string> = {
  'image/webp': 'webp',
  'image/png': 'png',
  'image/jpeg': 'jpg',
};

const RawPortraitEntrySchema = z.object({
  characterId: z.string().min(1).max(256),
  path: z.string(),
  mime: z.enum(['image/webp', 'image/png', 'image/jpeg']),
}).strict();

const RawBackupManifestSchema = z.object({
  format: z.literal(RAW_BACKUP_FORMAT),
  version: z.literal(1),
  kind: z.literal('raw-snapshot'),
  appVersion: z.string(),
  exportedAt: z.string(),
  dataFile: z.literal(RAW_BACKUP_DATA_FILE),
  portraits: z.array(RawPortraitEntrySchema).max(BUNDLE_LIMITS.entries - 2),
  schemaMarker: z.string().optional(),
  warnings: z.array(z.string()).optional(),
}).strict();

export type RawBackupManifest = z.infer<typeof RawBackupManifestSchema>;

export interface RawBackupArchiveResult {
  blob: Blob;
  fileName: string;
  format: 'zip' | 'jsonl';
  portraitCount: number;
  warnings: string[];
}

export interface ParsedRawBackupArchive {
  manifest: RawBackupManifest;
  snapshot: DraftStorageSnapshot;
  text: string;
  portraits: LocalPortrait[];
  warnings: string[];
}

type ZipEntries = Record<string, [Uint8Array, { level: 0 | 6 }]>;

export interface BuildRawBackupOptions {
  filePrefix?: string;
  readPortraits?: typeof readAllLocalPortraitsRaw;
  createZip?: (entries: ZipEntries) => Promise<Uint8Array<ArrayBuffer>>;
  maxExpandedBytes?: number;
}

const invalid = () => new I18nError('bundle.invalid');
const tooLarge = () => new I18nError('bundle.tooLarge');

function hasValidImageSignature(bytes: Uint8Array, mime: string): boolean {
  if (mime === 'image/png') {
    return [137, 80, 78, 71, 13, 10, 26, 10].every((byte, i) => bytes[i] === byte);
  }
  if (mime === 'image/jpeg') {
    return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  }
  if (mime === 'image/webp') {
    return String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF'
      && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
  }
  return false;
}

async function defaultCreateZip(entries: ZipEntries): Promise<Uint8Array<ArrayBuffer>> {
  const { zip } = await import('fflate');
  return await new Promise<Uint8Array<ArrayBuffer>>((resolve, reject) => {
    zip(entries, (error, value) => (error ? reject(error) : resolve(new Uint8Array(value))));
  });
}

/**
 * Packages the raw localStorage snapshot plus best-effort raw local portraits
 * into a ZIP archive. Guarantees a downloadable `.jsonl` fallback if IndexedDB,
 * fflate, or ZIP limits fail.
 */
export async function buildRawBackupArchive(
  snapshot: DraftStorageSnapshot,
  options?: BuildRawBackupOptions,
): Promise<RawBackupArchiveResult> {
  const dateStamp = snapshot.exportedAt.slice(0, 10) || new Date().toISOString().slice(0, 10);
  const filePrefix = options?.filePrefix ?? `mm3e-backup-${dateStamp}`;
  const warnings = [...(snapshot.warnings ?? [])];
  const jsonl = serializeDraftStorageSnapshot(snapshot);
  const fallback = (reason: string): RawBackupArchiveResult => ({
    blob: new Blob([jsonl], { type: 'application/x-ndjson' }),
    fileName: `${filePrefix}.jsonl`,
    format: 'jsonl',
    portraitCount: 0,
    warnings: [...warnings, reason],
  });

  const snapshotBytes = new TextEncoder().encode(jsonl);
  if (snapshotBytes.byteLength > BUNDLE_LIMITS.data) {
    return fallback('backup.dataTooLargeForZip');
  }

  let portraits: LocalPortrait[] = [];
  try {
    const readPortraits = options?.readPortraits ?? readAllLocalPortraitsRaw;
    const result = await readPortraits();
    portraits = result.portraits;
    warnings.push(...result.warnings);
  } catch {
    warnings.push('portraits.readFailed');
  }

  try {
    const maxExpanded = options?.maxExpandedBytes ?? BUNDLE_LIMITS.expanded;
    const portraitBudget = maxExpanded - MANIFEST_RESERVE_BYTES;
    const entries: ZipEntries = {
      [RAW_BACKUP_DATA_FILE]: [snapshotBytes, { level: 6 }],
    };
    const metadata: RawBackupManifest['portraits'] = [];
    const seen = new Set<string>();
    let runningSize = snapshotBytes.byteLength;
    let nextIndex = 1;

    for (const portrait of portraits) {
      if (seen.has(portrait.characterId)) continue;
      if (metadata.length + 2 >= BUNDLE_LIMITS.entries) {
        warnings.push('portraits.entryLimitReached');
        break;
      }
      const image = portrait.media?.image;
      const ext = image ? MIME_EXTENSIONS[image.type] : undefined;
      if (!image || !ext || !image.size || image.size > MAX_PORTRAIT_BYTES) {
        warnings.push(`portraits.skipped:${portrait.characterId}`);
        continue;
      }
      if (runningSize + image.size > portraitBudget) {
        warnings.push(`portraits.budgetExceeded:${portrait.characterId}`);
        continue;
      }
      try {
        const bytes = new Uint8Array(await image.arrayBuffer());
        if (!bytes.byteLength || bytes.byteLength > MAX_PORTRAIT_BYTES || runningSize + bytes.byteLength > portraitBudget) {
          warnings.push(`portraits.skipped:${portrait.characterId}`);
          continue;
        }
        const path = `portraits/portrait-${nextIndex}.${ext}`;
        nextIndex += 1;
        seen.add(portrait.characterId);
        runningSize += bytes.byteLength;
        entries[path] = [bytes, { level: 0 }];
        metadata.push({
          characterId: portrait.characterId,
          path,
          mime: image.type as 'image/webp' | 'image/png' | 'image/jpeg',
        });
      } catch {
        warnings.push(`portraits.skipped:${portrait.characterId}`);
      }
    }

    const manifestObj: RawBackupManifest = {
      format: RAW_BACKUP_FORMAT,
      version: 1,
      kind: 'raw-snapshot',
      appVersion: snapshot.appVersion,
      exportedAt: snapshot.exportedAt,
      dataFile: RAW_BACKUP_DATA_FILE,
      portraits: metadata,
      ...(snapshot.schemaMarker ? { schemaMarker: snapshot.schemaMarker } : {}),
      ...(warnings.length > 0 ? { warnings } : {}),
    };
    const manifestBytes = new TextEncoder().encode(JSON.stringify(manifestObj, null, 2));
    if (manifestBytes.byteLength > MANIFEST_RESERVE_BYTES || runningSize + manifestBytes.byteLength > maxExpanded) {
      return fallback('backup.manifestTooLargeForZip');
    }
    entries['manifest.json'] = [manifestBytes, { level: 6 }];

    const createZip = options?.createZip ?? defaultCreateZip;
    const zipped = await createZip(entries);
    if (zipped.byteLength > BUNDLE_LIMITS.archive) {
      return fallback('backup.archiveTooLarge');
    }

    return {
      blob: new Blob([zipped], { type: 'application/zip' }),
      fileName: `${filePrefix}.zip`,
      format: 'zip',
      portraitCount: metadata.length,
      warnings,
    };
  } catch {
    return fallback('backup.zipFallback');
  }
}

/**
 * Reads and strictly validates a raw backup ZIP archive.
 * Returns null when the ZIP uses a different app bundle format (e.g., portrait bundle or TransferCenter archive).
 */
export async function readRawBackupArchive(file: File): Promise<ParsedRawBackupArchive | null> {
  if (file.size > BUNDLE_LIMITS.archive) throw tooLarge();
  const tail = new Uint8Array(await file.slice(-65557).arrayBuffer());
  const view = new DataView(tail.buffer);
  let end = -1;
  for (let i = tail.length - 22; i >= 0; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50 && i + 22 + view.getUint16(i + 20, true) === tail.length) {
      end = i;
      break;
    }
  }
  if (end < 0 || view.getUint16(end + 4, true) !== 0 || view.getUint16(end + 6, true) !== 0) throw invalid();
  const entryCount = view.getUint16(end + 10, true);
  if (entryCount > BUNDLE_LIMITS.entries) throw tooLarge();

  const { Unzip, UnzipInflate, strFromU8 } = await import('fflate');
  const files = new Map<string, Uint8Array<ArrayBuffer>>();
  const names = new Set<string>();
  let expanded = 0;
  let otherAppBundle = false;

  const unzip = new Unzip((entry) => {
    if (otherAppBundle) return;
    if (entry.name === 'transfer.json' || entry.name === 'character.json' || entry.name === 'draft.jsonl') {
      otherAppBundle = true;
      return;
    }
    if (
      names.has(entry.name)
      || !/^(manifest\.json|snapshot\.jsonl|portraits\/portrait-[1-9]\d*\.(png|jpg|webp))$/.test(entry.name)
    ) {
      throw invalid();
    }
    names.add(entry.name);
    if (names.size > BUNDLE_LIMITS.entries) throw tooLarge();
    const limit = entry.name === 'manifest.json'
      ? MANIFEST_RESERVE_BYTES
      : entry.name.startsWith('portraits/')
        ? MAX_PORTRAIT_BYTES
        : BUNDLE_LIMITS.data;
    if (entry.originalSize !== undefined && entry.originalSize > limit) throw tooLarge();
    if (entry.compression !== 0 && entry.compression !== 8) throw invalid();

    const chunks: Uint8Array[] = [];
    let size = 0;
    entry.ondata = (error, bytes, final) => {
      if (error) throw invalid();
      size += bytes.length;
      expanded += bytes.length;
      if (size > limit || expanded > BUNDLE_LIMITS.expanded) throw tooLarge();
      chunks.push(bytes);
      if (final) {
        const combined = new Uint8Array(size);
        let offset = 0;
        for (const chunk of chunks) {
          combined.set(chunk, offset);
          offset += chunk.length;
        }
        files.set(entry.name, combined);
      }
    };
    entry.start();
  });
  unzip.register(UnzipInflate);

  const reader = file.stream().getReader();
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        unzip.push(new Uint8Array(), true);
        break;
      }
      for (let offset = 0; offset < value.length; offset += 16384) {
        unzip.push(value.subarray(offset, offset + 16384));
        if (otherAppBundle) return null;
      }
    }
    if (otherAppBundle) return null;
    if (files.size !== names.size || names.size !== entryCount) throw invalid();
    const manifestBytes = files.get('manifest.json');
    if (!manifestBytes) throw invalid();

    const parsedManifestJson: unknown = JSON.parse(strFromU8(manifestBytes));
    if (
      parsedManifestJson
      && typeof parsedManifestJson === 'object'
      && 'format' in parsedManifestJson
      && (parsedManifestJson as { format?: unknown }).format !== RAW_BACKUP_FORMAT
    ) {
      return null;
    }

    const manifest = RawBackupManifestSchema.parse(parsedManifestJson);
    const ids = new Set<string>();
    const paths = new Set<string>();
    for (const entry of manifest.portraits) {
      if (
        !/^portraits\/portrait-[1-9]\d*\.(png|jpg|webp)$/.test(entry.path)
        || ids.has(entry.characterId)
        || paths.has(entry.path)
        || !files.get(entry.path)?.length
        || !entry.path.endsWith(`.${MIME_EXTENSIONS[entry.mime]}`)
      ) {
        throw invalid();
      }
      ids.add(entry.characterId);
      paths.add(entry.path);
    }

    const payload = files.get(manifest.dataFile);
    if (!payload || files.size !== paths.size + 2) throw invalid();

    const text = strFromU8(payload);
    const snapshot = parseDraftStorageSnapshot(text);
    if (!snapshot) throw invalid();

    const portraits: LocalPortrait[] = [];
    for (const entry of manifest.portraits) {
      const bytes = files.get(entry.path)!;
      if (!hasValidImageSignature(bytes, entry.mime)) throw invalid();
      const media = await preparePortrait(new Blob([bytes], { type: entry.mime }), true);
      portraits.push({ characterId: entry.characterId, media });
    }

    return {
      manifest,
      snapshot,
      text,
      portraits,
      warnings: [...new Set([...(manifest.warnings ?? []), ...(snapshot.warnings ?? [])])],
    };
  } catch (error) {
    throw error instanceof I18nError ? error : invalid();
  } finally {
    await reader.cancel();
  }
}
