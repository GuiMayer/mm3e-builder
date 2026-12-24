import { create } from 'zustand';
import type { CharacterTab } from '../../entities/characterTab';

export const HIDDEN_TABS_STORAGE_KEY = 'mm3e-hidden-tabs';

function parseHiddenTabIds(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter((item): item is string => typeof item === 'string'))];
  } catch {
    return [];
  }
}

function readHiddenTabIds(): string[] {
  try {
    if (typeof localStorage !== 'undefined') {
      const stored = localStorage.getItem(HIDDEN_TABS_STORAGE_KEY);
      if (stored !== null) return parseHiddenTabIds(stored);
    }
  } catch {
    // Fall back to sessionStorage below.
  }

  try {
    if (typeof sessionStorage !== 'undefined') {
      const legacy = sessionStorage.getItem(HIDDEN_TABS_STORAGE_KEY);
      if (legacy !== null) {
        const migrated = parseHiddenTabIds(legacy);
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem(HIDDEN_TABS_STORAGE_KEY, JSON.stringify(migrated));
          }
          sessionStorage.removeItem(HIDDEN_TABS_STORAGE_KEY);
        } catch {
          // Keep migrated values in memory when storage writes are blocked.
        }
        return migrated;
      }
    }
  } catch {
    return [];
  }

  return [];
}

function writeHiddenTabIds(ids: readonly string[]): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(HIDDEN_TABS_STORAGE_KEY, JSON.stringify(ids));
    }
  } catch {
    // Keep the preference in memory when localStorage is unavailable.
  }
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(HIDDEN_TABS_STORAGE_KEY);
    }
  } catch {
    // Ignore sessionStorage cleanup failures.
  }
}

export interface TabSessionStoreState {
  hiddenTabIds: string[];
  hideTab: (id: string) => void;
  showTab: (id: string) => void;
  showTabs: (ids: readonly string[]) => void;
  showAllTabs: () => void;
  pruneHiddenTabs: (validIds: ReadonlySet<string>) => void;
}

export const useTabSessionStore = create<TabSessionStoreState>()((set) => ({
  hiddenTabIds: readHiddenTabIds(),

  hideTab: (id) =>
    set((state) => {
      if (state.hiddenTabIds.includes(id)) return state;
      const next = [...state.hiddenTabIds, id];
      writeHiddenTabIds(next);
      return { hiddenTabIds: next };
    }),

  showTab: (id) =>
    set((state) => {
      if (!state.hiddenTabIds.includes(id)) return state;
      const next = state.hiddenTabIds.filter((item) => item !== id);
      writeHiddenTabIds(next);
      return { hiddenTabIds: next };
    }),

  showTabs: (ids) =>
    set((state) => {
      if (ids.length === 0 || state.hiddenTabIds.length === 0) return state;
      const toShow = new Set(ids);
      const next = state.hiddenTabIds.filter((item) => !toShow.has(item));
      if (next.length === state.hiddenTabIds.length) return state;
      writeHiddenTabIds(next);
      return { hiddenTabIds: next };
    }),

  showAllTabs: () =>
    set((state) => {
      if (state.hiddenTabIds.length === 0) return state;
      writeHiddenTabIds([]);
      return { hiddenTabIds: [] };
    }),

  pruneHiddenTabs: (validIds) =>
    set((state) => {
      const next = state.hiddenTabIds.filter((id) => validIds.has(id));
      if (next.length === state.hiddenTabIds.length) return state;
      writeHiddenTabIds(next);
      return { hiddenTabIds: next };
    }),
}));

export function resolveOpenCharacter(
  tabs: readonly CharacterTab[],
  activeCharacterId: string | null,
  hiddenTabIds: readonly string[],
): {
  visibleTabs: CharacterTab[];
  openTab: CharacterTab | undefined;
  hasOpenCharacter: boolean;
} {
  const hiddenSet = new Set(hiddenTabIds);
  const visibleTabs = tabs.filter((tab) => !hiddenSet.has(tab.id));
  const openTab =
    activeCharacterId && !hiddenSet.has(activeCharacterId)
      ? tabs.find((tab) => tab.id === activeCharacterId)
      : undefined;
  return {
    visibleTabs,
    openTab,
    hasOpenCharacter: Boolean(openTab),
  };
}

let openEventListenerRegistered = false;

export function registerOpenCharacterTabListener(): () => void {
  if (typeof window === 'undefined') return () => {};
  const handleOpen = (event: Event) => {
    const id = (event as CustomEvent<unknown>).detail;
    if (typeof id === 'string' && id) {
      useTabSessionStore.getState().showTab(id);
    }
  };
  window.addEventListener('mm3e:open-character-tab', handleOpen);
  return () => window.removeEventListener('mm3e:open-character-tab', handleOpen);
}

if (typeof window !== 'undefined' && !openEventListenerRegistered) {
  openEventListenerRegistered = true;
  registerOpenCharacterTabListener();
}
