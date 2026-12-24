/** Portrait bytes never enter the character store or its JSON serializers. */
export interface PortraitMedia {
  image: Blob;
  thumbnail: Blob;
  width: number;
  height: number;
}

const DATABASE = 'mm3e-portraits';
export const PORTRAIT_DB_VERSION = 1;
const STORES = ['media', 'local', 'remote'] as const;
let database: Promise<IDBDatabase> | undefined;
let revision = 0;
const listeners = new Set<() => void>();
export const portraitRevision = () => revision;
export function subscribePortraits(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
function notify() { revision++; listeners.forEach(listener => listener()); }

function openDatabase(): Promise<IDBDatabase> {
  if (!database) {
    database = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DATABASE, PORTRAIT_DB_VERSION);
      request.onupgradeneeded = () => STORES.forEach(name => request.result.createObjectStore(name));
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('portrait.storageBlocked'));
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => { db.close(); database = undefined; };
        resolve(db);
      };
    }).catch(error => { database = undefined; throw error; });
  }
  return database;
}

function read<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
function complete(transaction: IDBTransaction): Promise<void> {
  const result = new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error('portrait.storageError'));
    transaction.onerror = () => reject(transaction.error);
  });
  // A failed individual request can reject before its transaction is awaited.
  // Keep that abort handled while preserving rejection for callers awaiting it.
  void result.catch(() => undefined);
  return result;
}
function validMedia(value: unknown): value is PortraitMedia {
  if (!value || typeof value !== 'object') return false;
  const media = value as PortraitMedia;
  return media.image instanceof Blob && media.thumbnail instanceof Blob &&
    typeof media.width === 'number' && typeof media.height === 'number' && media.width > 0 && media.height > 0 && Number.isFinite(media.width * media.height);
}

export async function getPortrait(characterId?: string, url?: string): Promise<PortraitMedia | undefined> {
  if (!url && !characterId) return;
  const db = await openDatabase();
  const tx = db.transaction([...STORES], 'readonly');
  const done = complete(tx);
  const key: unknown = url
    ? await read(tx.objectStore('remote').get(url))
    : await read(tx.objectStore('local').get(characterId!));
  const media: unknown = typeof key === 'string' ? await read(tx.objectStore('media').get(key)) : undefined;
  await done;
  return validMedia(media) ? media : undefined;
}

export async function savePortrait(media: PortraitMedia, target: { characterId: string } | { url: string }): Promise<void> {
  if (!validMedia(media)) throw new Error('portrait.invalidImage');
  const db = await openDatabase();
  const tx = db.transaction([...STORES], 'readwrite');
  const done = complete(tx);
  const key = crypto.randomUUID();
  tx.objectStore('media').put(media, key);
  if ('url' in target) tx.objectStore('remote').put(key, target.url);
  else tx.objectStore('local').put(key, target.characterId);
  await done;
  notify();
}

/** Shared media has separate associations, so replacing a copy is independent. */
export async function copyLocalPortrait(sourceId?: string, targetId?: string): Promise<void> {
  if (!sourceId || !targetId || sourceId === targetId) return;
  const db = await openDatabase();
  const tx = db.transaction('local', 'readwrite');
  const done = complete(tx);
  const key: unknown = await read(tx.objectStore('local').get(sourceId));
  if (typeof key === 'string') tx.objectStore('local').put(key, targetId);
  await done;
  if (key) notify();
}

export async function removeLocalPortrait(characterId: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction('local', 'readwrite');
  const done = complete(tx);
  tx.objectStore('local').delete(characterId);
  await done;
  notify();
}

/** Collect replaced media only; retain associations for closed/reimportable sheets. */
export async function collectUnusedPortraitMedia(): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction([...STORES], 'readwrite');
  const done = complete(tx);
  const [local, remote, keys] = await Promise.all([
    read(tx.objectStore('local').getAll()), read(tx.objectStore('remote').getAll()), read(tx.objectStore('media').getAllKeys()),
  ]);
  const used = new Set([...local, ...remote]);
  keys.forEach(key => { if (!used.has(key)) tx.objectStore('media').delete(key); });
  await done;
}

export async function clearPortraits(): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction([...STORES], 'readwrite');
  const done = complete(tx);
  STORES.forEach(name => tx.objectStore(name).clear());
  await done;
  notify();
}

/** One IDB transaction for all imported associations; old media stays available for rollback. */
export async function applyLocalPortraitBatch(items: readonly { characterId: string; media: PortraitMedia }[], clear: readonly string[] = []): Promise<() => Promise<void>> {
  if (!items.length && !clear.length) return async () => {};
  if (items.some(item => !item.characterId || !validMedia(item.media)) || new Set(items.map(item => item.characterId)).size !== items.length) throw new Error('portrait.invalidImage');
  const db = await openDatabase();
  const tx = db.transaction(['media', 'local'], 'readwrite');
  const done = complete(tx);
  const previous: { id: string; key: unknown; newKey: string }[] = [];
  try {
    for (const id of new Set(clear)) {
      const key: unknown = await read(tx.objectStore('local').get(id));
      if (typeof key !== 'string') continue;
      previous.push({ id, key, newKey: '' });
      tx.objectStore('local').delete(id);
    }
    for (const item of items) {
      const key: unknown = await read(tx.objectStore('local').get(item.characterId));
      const newKey = crypto.randomUUID();
      previous.push({ id: item.characterId, key, newKey });
      tx.objectStore('media').put(item.media, newKey);
      tx.objectStore('local').put(newKey, item.characterId);
    }
    await done;
  } catch (error) {
    try { tx.abort(); } catch { /* Already aborted by the failed request. */ }
    await done.catch(() => {});
    throw error;
  }
  notify();
  return async () => {
    const undo = db.transaction([...STORES], 'readwrite');
    const finished = complete(undo);
    for (const item of previous) {
      const current = await read(undo.objectStore('local').get(item.id));
      if (current !== (item.newKey || undefined)) continue;
      if (typeof item.key === 'string') undo.objectStore('local').put(item.key, item.id);
      else undo.objectStore('local').delete(item.id);
    }
    const [local, remote] = await Promise.all([
      read(undo.objectStore('local').getAll()), read(undo.objectStore('remote').getAll()),
    ]);
    const used = new Set([...local, ...remote]);
    previous.forEach(item => { if (item.newKey && !used.has(item.newKey)) undo.objectStore('media').delete(item.newKey); });
    await finished;
    notify();
  };
}

/**
 * Best-effort read-only dump of every manual local portrait in IndexedDB.
 * Does not require parsed characters, never reads remote URL caches, and never throws.
 */
export async function readAllLocalPortraitsRaw(options?: {
  timeoutMs?: number;
}): Promise<{ portraits: Array<{ characterId: string; media: PortraitMedia }>; warnings: string[] }> {
  const warnings: string[] = [];
  if (typeof indexedDB === 'undefined') {
    return { portraits: [], warnings: ['portraits.indexedDbUnavailable'] };
  }

  const timeoutMs = options?.timeoutMs ?? 5000;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const task = (async () => {
    const db = await openDatabase();
    const tx = db.transaction(['local', 'media'], 'readonly');
    const done = complete(tx);
    const localStore = tx.objectStore('local');
    const mediaStore = tx.objectStore('media');

    const [keys, mediaKeys] = await Promise.all([
      read(localStore.getAllKeys()),
      read(localStore.getAll()),
    ]);

    const portraits: Array<{ characterId: string; media: PortraitMedia }> = [];
    for (let index = 0; index < keys.length; index += 1) {
      const rawId = keys[index];
      const characterId = typeof rawId === 'string' ? rawId : '';
      const mediaKey = mediaKeys[index];
      if (!characterId || typeof mediaKey !== 'string') {
        warnings.push(`portraits.invalid:${String(rawId)}`);
        continue;
      }
      try {
        const media: unknown = await read(mediaStore.get(mediaKey));
        if (!validMedia(media)) {
          warnings.push(`portraits.invalid:${characterId}`);
          continue;
        }
        portraits.push({ characterId, media });
      } catch {
        warnings.push(`portraits.invalid:${characterId}`);
      }
    }

    await done;
    return { portraits, warnings };
  })();

  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('portraits.timeout')), timeoutMs);
  });

  try {
    return await Promise.race([task, timeout]);
  } catch (error) {
    // Keep any late rejection from the losing promise handled.
    void task.catch(() => undefined);
    const message = error instanceof Error && error.message === 'portraits.timeout'
      ? 'portraits.timeout'
      : 'portraits.readFailed';
    return { portraits: [], warnings: [message] };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
