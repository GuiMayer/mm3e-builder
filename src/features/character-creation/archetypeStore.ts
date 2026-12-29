import { create } from 'zustand';
import { parseArchetypes, serializeArchetypes, type PersonalArchetype } from './personalArchetypes';
import { I18nError } from '../../services/character-file/errors';

function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('mm3e-archetypes', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('library');
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
  });
}

// Compare and write in one transaction so an older editor cannot overwrite another tab.
async function access(expected?: string | null, next?: string | null) {
  const db = await open();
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
export const useArchetypes = create<{ items: PersonalArchetype[]; source?: string | null }>(() => ({
  items: [],
}));
export async function loadArchetypes() {
  const source = await access();
  if (source !== useArchetypes.getState().source)
    useArchetypes.setState({ source, items: source === null ? [] : parseArchetypes(source) });
}
export async function clearArchetypes() {
  if (typeof indexedDB !== 'undefined') await access(undefined, null);
  useArchetypes.setState({ items: [], source: null });
}
export async function writeArchetypes(items: PersonalArchetype[], expected: string | null | undefined) {
  if (expected === undefined) throw new I18nError('transfer.stale');
  const next = serializeArchetypes(items);
  const checked = parseArchetypes(next);
  await access(expected, next);
  useArchetypes.setState({ source: next, items: checked });
  return async () => {
    await access(next, expected);
    useArchetypes.setState({ source: expected, items: expected === null ? [] : parseArchetypes(expected) });
  };
}
