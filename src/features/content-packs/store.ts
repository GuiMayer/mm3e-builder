import { create } from 'zustand';
import { useEffect } from 'react';
import { accessLibrary } from '../../services/storage/libraryTransaction';
import { installedSchema, type Installed } from './model';
const access = accessLibrary.bind(null, 'mm3e-packs');
export const usePacks = create<{ items: Installed[]; source?: string | null; failed: boolean; file?: File }>(
  () => ({ items: [], failed: false }),
);
function set(source: string | null, items: Installed[]) {
  usePacks.setState({ source, items, failed: false });
}
export async function loadPacks() {
  const before = usePacks.getState().source;
  try {
    const source = await access();
    if (usePacks.getState().source === before && source !== before)
      set(source, source === null ? [] : installedSchema.parse(JSON.parse(source)));
  } catch (e) {
    usePacks.setState({ failed: true });
    throw e;
  }
}
export function useInstalled() {
  const s = usePacks();
  useEffect(() => {
    if (s.source === undefined && !s.failed) void loadPacks().catch(() => {});
  }, [s.source, s.failed]);
  return s;
}
export async function clearPacks() {
  if (typeof indexedDB !== 'undefined') await access(undefined, null);
  set(null, []);
}
export async function writePacks(items: Installed[], expected: string | null | undefined) {
  if (expected === undefined) throw Error('storage');
  const parsed = installedSchema.parse(items),
    source = JSON.stringify(parsed);
  await access(expected, source);
  set(source, parsed);
  return async () => {
    await access(source, expected);
    set(expected, expected === null ? [] : installedSchema.parse(JSON.parse(expected)));
  };
}
