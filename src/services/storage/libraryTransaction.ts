import { I18nError } from '../character-file/errors';
function open(name: string) {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('library');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
}

// Compare and write in one transaction so an older editor cannot overwrite another tab.
export async function accessLibrary(name: string, expected?: string | null, next?: string | null) {
  const db = await open(name);
  try {
    return await new Promise<string | null>((resolve, reject) => {
      const tx = db.transaction('library', next === undefined ? 'readonly' : 'readwrite');
      const store = tx.objectStore('library');
      const read = store.get('data');
      tx.oncomplete = () => resolve(read.result ?? null);
      tx.onabort = () => reject(tx.error ?? new I18nError('transfer.stale'));
      read.onsuccess = () => {
        if (expected !== undefined && (read.result ?? null) !== expected) tx.abort();
        else if (next === null) store.delete('data');
        else if (next !== undefined) store.put(next, 'data');
      };
    });
  } finally {
    db.close();
  }
}
