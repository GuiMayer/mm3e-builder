import { afterEach, expect, it, vi } from 'vitest';
import { createDefaultCharacter } from '../entities/characterDefaults';
import type { CharacterTab } from '../entities/characterTab';
import { characterDraftStorageKeys, saveDraftMulti } from '../services/storage/characterDraftStorage';
import { useAutoLoadDraftMulti } from '../shared/hooks/useAutoLoadDraftMulti';

const mock = vi.hoisted(() => ({
  loadTabs: vi.fn(),
  setDraftHydrated: vi.fn(),
  setDraftLoadError: vi.fn(),
}));

vi.mock('react', () => ({
  useRef: (current: unknown) => ({ current }),
  useEffect: (effect: () => void) => effect(),
}));
vi.mock('../shared/ui/appDialogContext', () => ({
  useAppDialog: () => ({ reviewModifierSources: async () => null }),
}));
vi.mock('../store/charactersStore', () => ({
  useCharactersStore: (select: (state: unknown) => unknown) => select(mock),
}));
vi.mock('../store/resourcesStore', () => ({
  useResourcesStore: { getState: () => ({ resources: [] }) },
}));

afterEach(() => vi.unstubAllGlobals());

it('loads the saved draft when local storage cannot accept an extra write', async () => {
  const tab: CharacterTab = {
    id: 'hero', label: 'Hero', lastModified: 1, isDirty: false,
    character: createDefaultCharacter({ characterId: '79fc67cc-4db4-4ec6-8c83-6bc34a1cf11a', notes: 'Saved draft' }),
  };
  const values = new Map<string, string>();
  const setItem = vi.fn((key: string, value: string) => { values.set(key, value); });
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem,
    removeItem: (key: string) => values.delete(key),
  });
  expect(saveDraftMulti([tab], tab.id)).toBe(true);
  const saved = values.get(characterDraftStorageKeys.draft);
  setItem.mockClear().mockImplementation(() => { throw new DOMException('Storage full', 'QuotaExceededError'); });

  expect(() => useAutoLoadDraftMulti()).not.toThrow();
  await vi.waitFor(() => expect(mock.loadTabs).toHaveBeenCalledWith([
    expect.objectContaining({ id: tab.id, character: expect.objectContaining({ notes: 'Saved draft' }) }),
  ], tab.id));
  expect(mock.setDraftHydrated).toHaveBeenCalledWith(true);
  expect(mock.setDraftLoadError).toHaveBeenCalledWith(null);
  expect(setItem).not.toHaveBeenCalled();
  expect(values.get(characterDraftStorageKeys.draft)).toBe(saved);
});
