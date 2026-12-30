import { create } from 'zustand';
import { parseArchetypes, serializeArchetypes, type PersonalArchetype } from './personalArchetypes';
import { I18nError } from '../../services/character-file/errors';

import {accessLibrary} from '../../services/storage/libraryTransaction';
const access=accessLibrary.bind(null,'mm3e-archetypes');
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
