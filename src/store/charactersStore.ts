import { useAppStore } from './appStore';
import { getActiveValidationRules } from '../shared/lib/validationRules';
import { create } from 'zustand';
import { devtools } from 'zustand/middleware';
import type { ICharacter } from '../entities/types';
import { createDefaultCharacter } from '../entities/characterDefaults';
import {
  duplicateCharacterWithNewIds,
  getDuplicateCharacterName,
} from '../entities/characterOperations';
import {
  areCharactersEqual,
  CHARACTER_HISTORY_LIMIT,
  createCharacterHistory,
  recordCharacterHistory,
  redoCharacterHistory,
  undoCharacterHistory,
} from '../entities/characterHistory';
import type { CharacterHistory, CharacterHistoryOptions } from '../entities/characterHistory';
import type { CharacterTab } from '../entities/characterTab';
import { createId } from '../shared/lib/identity';
import { clearUnavailableVariableAllocations } from '../shared/lib/powerUsage';
import { useResourcesStore } from './resourcesStore';
export type { CharacterTab } from '../entities/characterTab';

interface ClosedTabHistoryEntry {
  tab: CharacterTab;
  index: number;
  characterHistory: CharacterHistory;
}

interface ClosedTabHistory {
  past: ClosedTabHistoryEntry[];
  future: ClosedTabHistoryEntry[];
}

function createClosedTabHistory(): ClosedTabHistory {
  return { past: [], future: [] };
}

function clearClosedTabHistory(): ClosedTabHistory {
  return createClosedTabHistory();
}

function getRevision(tab: CharacterTab): number {
  return tab.revision ?? (tab.isDirty ? 1 : 0);
}

function getPersistedRevision(tab: CharacterTab): number {
  return tab.persistedRevision ?? (tab.isDirty ? 0 : getRevision(tab));
}

// Freeze inherited rules at the point a sheet enters the workspace.
function withSheetRules(character: ICharacter): ICharacter {
  return { ...character, validationRules: getActiveValidationRules(character.validationRules ?? useAppStore.getState().validationRules) };
}

function normalizeTabRuntimeState(tab: CharacterTab): CharacterTab {
  const revision = getRevision(tab);
  const persistedRevision = getPersistedRevision(tab);
  return { ...tab, character: withSheetRules(tab.character), revision, persistedRevision, isDirty: revision !== persistedRevision };
}

function markTabDirty(tab: CharacterTab): CharacterTab {
  const revision = getRevision(tab) + 1;
  return { ...tab, revision, persistedRevision: getPersistedRevision(tab), isDirty: true };
}

/* ================================================
   Characters Store — Multi-Character Management
   Manages multiple character tabs simultaneously.
   Each tab contains a character, dirty state, and metadata.
   ================================================ */

export interface CharactersStoreState {
  tabs: CharacterTab[];
  activeCharacterId: string | null;
  /** Runtime boundary for passive sheet loads, including imports into the current tab. */
  sheetLoadVersion: number;
  /** Autosave is disabled until persisted data was loaded or conclusively absent. */
  isDraftHydrated: boolean;
  /** Explains why autosave is intentionally blocked after a protected load failure. */
  draftLoadError: string | null;
  /** Runtime-only history keyed by tab ID. It is deliberately not persisted. */
  historyByTabId: Record<string, CharacterHistory>;
  /** Recently closed tabs are reversible only during the current browser session. */
  closedTabHistory: ClosedTabHistory;

  // Core operations
  addCharacter: (character?: Partial<ICharacter>) => string;
  removeCharacter: (id: string) => void;
  setActiveCharacter: (id: string) => void;
  updateCharacter: (
    id: string,
    updates: Partial<ICharacter>,
    historyOptions?: CharacterHistoryOptions
  ) => void;
  /** Complete replacement for a reviewed import; absent optional fields stay absent. */
  replaceCharacter: (id: string, character: ICharacter) => boolean;
  duplicateCharacter: (id: string) => string;
  reorderTabs: (newOrder: string[]) => void;

  // History operations
  undoCharacter: (id: string) => void;
  redoCharacter: (id: string) => void;
  clearCharacterHistory: (id: string) => void;
  canUndoCharacter: (id: string) => boolean;
  canRedoCharacter: (id: string) => boolean;
  undoClosedTab: () => void;
  redoClosedTab: () => void;
  canUndoClosedTab: () => boolean;
  canRedoClosedTab: () => boolean;

  // Bulk operations
  loadCharacters: (tabs: CharacterTab[], activeId: string | null) => void;
  loadTabs: (tabs: CharacterTab[], activeId: string | null) => void;
  clearAllCharacters: () => void;
  setDraftHydrated: (hydrated: boolean) => void;
  setDraftLoadError: (error: string | null) => void;

  // Dirty state management
  markCharacterDirty: (id: string) => void;
  markCharacterClean: (id: string) => void;
  acknowledgePersisted: (revisions: ReadonlyArray<{ id: string; revision: number }>) => void;

  // Helpers
  getCharacterById: (id: string) => CharacterTab | undefined;
  getActiveCharacter: () => CharacterTab | undefined;
}

export const createCharactersStore = (getResources = () => useResourcesStore.getState().resources) => create<CharactersStoreState>()(
  devtools(
    (set, get) => ({
      tabs: [],
      activeCharacterId: null,
      sheetLoadVersion: 0,
      isDraftHydrated: false,
      draftLoadError: null,
      historyByTabId: {},
      closedTabHistory: createClosedTabHistory(),

      addCharacter: (character) => {
        const newId = createId();
        const baseCharacter = withSheetRules(createDefaultCharacter(character));

        // Ensure character has characterId for cross-device sync
        // If already exists (from import), preserve it
        // If not (new tab created by user), generate new UUID
        if (!baseCharacter.characterId) {
          baseCharacter.characterId = newId;
        }

        const newTab: CharacterTab = {
          id: newId,
          character: baseCharacter,
          isDirty: true, // New characters should be auto-saved immediately
          label: baseCharacter.header?.name || 'Unnamed Character',
          lastModified: Date.now(),
          revision: 1,
          persistedRevision: 0,
        };

        set((state) => ({
          tabs: [...state.tabs, newTab],
          activeCharacterId: newId,
          historyByTabId: {
            ...state.historyByTabId,
            [newId]: createCharacterHistory(),
          },
          closedTabHistory: clearClosedTabHistory(),
        }));

        return newId;
      },

      removeCharacter: (id) => {
        set((state) => {
          const tabIndex = state.tabs.findIndex((tab) => tab.id === id);
          if (tabIndex === -1) return {};

          const closedTab = state.tabs[tabIndex];
          const newTabs = state.tabs.filter((tab) => tab.id !== id);
          const historyByTabId = { ...state.historyByTabId };
          delete historyByTabId[id];
          let newActiveId = state.activeCharacterId;

          // If removed tab was active, select first remaining tab
          if (state.activeCharacterId === id) {
            newActiveId = newTabs.length > 0 ? newTabs[0].id : null;
          }

          const closedEntry: ClosedTabHistoryEntry = {
            tab: closedTab,
            index: tabIndex,
            characterHistory: state.historyByTabId[id] ?? createCharacterHistory(),
          };
          const past = [...state.closedTabHistory.past, closedEntry]
            .slice(-CHARACTER_HISTORY_LIMIT);

          return {
            tabs: newTabs,
            activeCharacterId: newActiveId,
            historyByTabId,
            closedTabHistory: { past, future: [] },
          };
        });
      },

      setActiveCharacter: (id) => {
        const tab = get().tabs.find((t) => t.id === id);
        if (tab) {
          set({ activeCharacterId: id });
        }
      },

      updateCharacter: (id, updates, historyOptions) => {
        set((state) => {
          const tab = state.tabs.find((candidate) => candidate.id === id);
          if (!tab) return {};

          const mergedCharacter = {
            ...tab.character,
            ...updates,
            // Deep merge nested objects
            header: updates.header
              ? { ...tab.character.header, ...updates.header }
              : tab.character.header,
            abilities: updates.abilities
              ? { ...tab.character.abilities, ...updates.abilities }
              : tab.character.abilities,
            defenses: updates.defenses
              ? { ...tab.character.defenses, ...updates.defenses }
              : tab.character.defenses,
          };
          const changedSources = updates.powerUsage || updates.powers || updates.equipment || updates.resourceLinks || updates.abilities || updates.absentAbilities;
          const updatedCharacter = changedSources
            ? clearUnavailableVariableAllocations(mergedCharacter, getResources())
            : mergedCharacter;

          if (areCharactersEqual(tab.character, updatedCharacter)) return {};

          const history = recordCharacterHistory(
            state.historyByTabId[id] ?? createCharacterHistory(),
            tab.character,
            updatedCharacter,
            historyOptions
          );
          const updatedTab: CharacterTab = {
            ...tab,
            character: updatedCharacter,
            label: updatedCharacter.header.name || 'Unnamed Character',
            revision: getRevision(tab) + 1,
            persistedRevision: getPersistedRevision(tab),
            isDirty: true,
            lastModified: Date.now(),
          };

          return {
            tabs: state.tabs.map((candidate) =>
              candidate.id === id ? updatedTab : candidate
            ),
            historyByTabId: {
              ...state.historyByTabId,
              [id]: history,
            },
            closedTabHistory: clearClosedTabHistory(),
          };
        });
      },

      replaceCharacter: (id, character) => {
        if (!get().tabs.some(tab => tab.id === id)) return false;
        const replacement = withSheetRules(createDefaultCharacter(structuredClone(character)));
        set(state => {
          const tab = state.tabs.find(candidate => candidate.id === id);
          const sheetLoadVersion = state.sheetLoadVersion + 1;
          if (!tab || areCharactersEqual(tab.character, replacement)) return { sheetLoadVersion };
          return {
            sheetLoadVersion,
            tabs: state.tabs.map(candidate => candidate.id === id ? {
              ...candidate, character: replacement, label: replacement.header.name || 'Unnamed Character',
              revision: getRevision(tab) + 1, persistedRevision: getPersistedRevision(tab),
              isDirty: true, lastModified: Date.now(),
            } : candidate),
            historyByTabId: { ...state.historyByTabId, [id]: recordCharacterHistory(
              state.historyByTabId[id] ?? createCharacterHistory(), tab.character, replacement,
            ) },
            closedTabHistory: clearClosedTabHistory(),
          };
        });
        return true;
      },

      duplicateCharacter: (id) => {
        const source = get().tabs.find((t) => t.id === id);
        if (!source) return '';

        const newName = getDuplicateCharacterName(
          source.label,
          get().tabs.map((tab) => tab.label)
        );
        const clonedCharacter = duplicateCharacterWithNewIds(
          source.character,
          newName
        );

        // Create new tab
        const newId = createId();
        const newTab: CharacterTab = {
          id: newId,
          character: clonedCharacter,
          label: newName,
          isDirty: true,
          lastModified: Date.now(),
          revision: 1,
          persistedRevision: 0,
        };

        set((state) => ({
          tabs: [...state.tabs, newTab],
          activeCharacterId: newId,
          historyByTabId: {
            ...state.historyByTabId,
            [newId]: createCharacterHistory(),
          },
          closedTabHistory: clearClosedTabHistory(),
        }));

        return newId;
      },

      reorderTabs: (newOrder) => {
        set((state) => {
          const orderedTabs = newOrder
            .map((id) => state.tabs.find((t) => t.id === id))
            .filter((t): t is CharacterTab => t !== undefined);

          return { tabs: orderedTabs, closedTabHistory: clearClosedTabHistory() };
        });
      },

      undoCharacter: (id) => {
        set((state) => {
          const tab = state.tabs.find((candidate) => candidate.id === id);
          if (!tab) return {};

          const result = undoCharacterHistory(
            state.historyByTabId[id] ?? createCharacterHistory(),
            tab.character
          );
          if (!result) return {};

          const restoredTab: CharacterTab = {
            ...tab,
            character: result.character,
            label: result.character.header.name || 'Unnamed Character',
            revision: getRevision(tab) + 1,
            persistedRevision: getPersistedRevision(tab),
            isDirty: true,
            lastModified: Date.now(),
          };

          return {
            tabs: state.tabs.map((candidate) =>
              candidate.id === id ? restoredTab : candidate
            ),
            historyByTabId: {
              ...state.historyByTabId,
              [id]: result.history,
            },
          };
        });
      },

      redoCharacter: (id) => {
        set((state) => {
          const tab = state.tabs.find((candidate) => candidate.id === id);
          if (!tab) return {};

          const result = redoCharacterHistory(
            state.historyByTabId[id] ?? createCharacterHistory(),
            tab.character
          );
          if (!result) return {};

          const restoredTab: CharacterTab = {
            ...tab,
            character: result.character,
            label: result.character.header.name || 'Unnamed Character',
            revision: getRevision(tab) + 1,
            persistedRevision: getPersistedRevision(tab),
            isDirty: true,
            lastModified: Date.now(),
          };

          return {
            tabs: state.tabs.map((candidate) =>
              candidate.id === id ? restoredTab : candidate
            ),
            historyByTabId: {
              ...state.historyByTabId,
              [id]: result.history,
            },
          };
        });
      },

      clearCharacterHistory: (id) => {
        set((state) => ({
          historyByTabId: {
            ...state.historyByTabId,
            [id]: createCharacterHistory(),
          },
        }));
      },

      canUndoCharacter: (id) => (get().historyByTabId[id]?.past.length ?? 0) > 0,

      canRedoCharacter: (id) => (get().historyByTabId[id]?.future.length ?? 0) > 0,

      undoClosedTab: () => {
        set((state) => {
          const entry = state.closedTabHistory.past.at(-1);
          if (!entry || state.tabs.some((tab) => tab.id === entry.tab.id)) return {};

          const tabs = [...state.tabs];
          const reopenedTab = markTabDirty(entry.tab);
          tabs.splice(Math.min(entry.index, tabs.length), 0, reopenedTab);

          return {
            tabs,
            activeCharacterId: reopenedTab.id,
            historyByTabId: {
              ...state.historyByTabId,
              [reopenedTab.id]: entry.characterHistory,
            },
            closedTabHistory: {
              past: state.closedTabHistory.past.slice(0, -1),
              future: [...state.closedTabHistory.future, entry],
            },
          };
        });
      },

      redoClosedTab: () => {
        set((state) => {
          const entry = state.closedTabHistory.future.at(-1);
          if (!entry) return {};

          const tabIndex = state.tabs.findIndex((tab) => tab.id === entry.tab.id);
          if (tabIndex === -1) return {};

          const tab = state.tabs[tabIndex];
          const tabs = state.tabs.filter((candidate) => candidate.id !== entry.tab.id);
          const historyByTabId = { ...state.historyByTabId };
          delete historyByTabId[entry.tab.id];
          const redoneEntry: ClosedTabHistoryEntry = {
            ...entry,
            tab,
            index: tabIndex,
            characterHistory: state.historyByTabId[entry.tab.id] ?? entry.characterHistory,
          };

          return {
            tabs,
            activeCharacterId: state.activeCharacterId === entry.tab.id
              ? tabs[0]?.id ?? null
              : state.activeCharacterId,
            historyByTabId,
            closedTabHistory: {
              past: [...state.closedTabHistory.past, redoneEntry]
                .slice(-CHARACTER_HISTORY_LIMIT),
              future: state.closedTabHistory.future.slice(0, -1),
            },
          };
        });
      },

      canUndoClosedTab: () => get().closedTabHistory.past.length > 0,

      canRedoClosedTab: () => get().closedTabHistory.future.length > 0,

      loadCharacters: (tabs, activeId) => {
        set({
          tabs: tabs.map(normalizeTabRuntimeState),
          sheetLoadVersion: get().sheetLoadVersion + 1,
          activeCharacterId: activeId,
          historyByTabId: {},
          closedTabHistory: clearClosedTabHistory(),
        });
      },

      loadTabs: (tabs, activeId) => {
        set({
          tabs: tabs.map(normalizeTabRuntimeState),
          sheetLoadVersion: get().sheetLoadVersion + 1,
          activeCharacterId: activeId,
          historyByTabId: {},
          closedTabHistory: clearClosedTabHistory(),
        });
      },

      clearAllCharacters: () => {
        set({
          tabs: [],
          activeCharacterId: null,
          historyByTabId: {},
          closedTabHistory: clearClosedTabHistory(),
        });
      },

      setDraftHydrated: (hydrated) => set({ isDraftHydrated: hydrated }),
      setDraftLoadError: (error) => set({ draftLoadError: error }),

      markCharacterDirty: (id) => {
        set((state) => ({
          tabs: state.tabs.map((tab) =>
            tab.id === id ? markTabDirty(tab) : tab
          ),
        }));
      },

      markCharacterClean: (id) => {
        set((state) => ({
          tabs: state.tabs.map((tab) =>
            tab.id === id
              ? { ...tab, persistedRevision: getRevision(tab), isDirty: false }
              : tab
          ),
        }));
      },

      acknowledgePersisted: (revisions) => {
        if (revisions.length === 0) return;
        const persistedById = new Map(revisions.map((entry) => [entry.id, entry.revision]));
        set((state) => {
          let changed = false;
          const tabs = state.tabs.map((tab) => {
            const persistedRevision = persistedById.get(tab.id);
            if (persistedRevision === undefined || getRevision(tab) !== persistedRevision) return tab;
            changed = true;
            return { ...tab, persistedRevision, isDirty: false };
          });
          return changed ? { tabs } : {};
        });
      },

      getCharacterById: (id) => {
        return get().tabs.find((t) => t.id === id);
      },

      getActiveCharacter: () => {
        const state = get();
        return state.activeCharacterId
          ? state.tabs.find((t) => t.id === state.activeCharacterId)
          : undefined;
      },
    }),
    { name: 'CharactersStore' }
  )
);

export const useCharactersStore = createCharactersStore();
