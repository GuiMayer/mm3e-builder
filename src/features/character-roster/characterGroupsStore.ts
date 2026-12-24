import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import type { CharacterTab } from '../../entities/characterTab';
import { createId } from '../../shared/lib/identity';

export interface CharacterGroup {
  id: string;
  name: string;
  characterIds: string[];
}

export const CHARACTER_GROUPS_STORAGE_KEY = 'mm3e-character-groups-v1';
export const CHARACTER_GROUPS_SCHEMA_VERSION = 1;

/** Stable key for associating a tab with a roster group without altering CharacterSchema. */
export function getCharacterGroupKey(tab: Pick<CharacterTab, 'id' | 'character'>): string {
  return tab.character.characterId || tab.id;
}

const memoryStorageMap = new Map<string, string>();
const safeStorage: StateStorage = {
  getItem: (name) => {
    try {
      if (typeof localStorage !== 'undefined') return localStorage.getItem(name);
    } catch { /* fallback below */ }
    return memoryStorageMap.get(name) ?? null;
  },
  setItem: (name, value) => {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(name, value);
        return;
      }
    } catch { /* fallback below */ }
    memoryStorageMap.set(name, value);
  },
  removeItem: (name) => {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(name);
        return;
      }
    } catch { /* fallback below */ }
    memoryStorageMap.delete(name);
  },
};

export interface CharacterGroupsState {
  groups: CharacterGroup[];
  createGroup: (name: string) => string | null;
  renameGroup: (groupId: string, name: string) => void;
  deleteGroup: (groupId: string) => void;
  assignCharacterToGroup: (characterKey: string, groupId: string | null) => void;
  reorderCharacterInGroup: (sourceKey: string, targetKey: string, targetGroupId: string | null) => void;
  copyGroupAssignment: (sourceKey: string, targetKey: string) => void;
  removeCharacterFromGroups: (characterKey: string) => void;
  resetGroups: () => void;
}

export const useCharacterGroupsStore = create<CharacterGroupsState>()(
  persist(
    (set, get) => ({
      groups: [],

      createGroup: (name) => {
        const trimmed = name.trim();
        if (!trimmed) return null;
        const id = createId();
        set((state) => ({
          groups: [...state.groups, { id, name: trimmed, characterIds: [] }],
        }));
        return id;
      },

      renameGroup: (groupId, name) => {
        const trimmed = name.trim();
        if (!trimmed) return;
        set((state) => ({
          groups: state.groups.map((group) =>
            group.id === groupId ? { ...group, name: trimmed } : group,
          ),
        }));
      },

      deleteGroup: (groupId) => {
        set((state) => ({
          groups: state.groups.filter((group) => group.id !== groupId),
        }));
      },

      assignCharacterToGroup: (characterKey, groupId) => {
        if (!characterKey) return;
        set((state) => {
          const targetExists = groupId !== null && state.groups.some((group) => group.id === groupId);
          return {
            groups: state.groups.map((group) => {
              const filtered = group.characterIds.filter((id) => id !== characterKey);
              if (targetExists && group.id === groupId) {
                return { ...group, characterIds: [...filtered, characterKey] };
              }
              return filtered.length === group.characterIds.length
                ? group
                : { ...group, characterIds: filtered };
            }),
          };
        });
      },

      reorderCharacterInGroup: (sourceKey, targetKey, targetGroupId) => {
        if (!sourceKey) return;
        set((state) => {
          const targetExists = targetGroupId !== null && state.groups.some((group) => group.id === targetGroupId);
          return {
            groups: state.groups.map((group) => {
              const filtered = group.characterIds.filter((id) => id !== sourceKey);
              if (targetExists && group.id === targetGroupId) {
                const targetIndex = filtered.indexOf(targetKey);
                if (targetIndex === -1) {
                  return { ...group, characterIds: [...filtered, sourceKey] };
                }
                const next = [...filtered];
                next.splice(targetIndex, 0, sourceKey);
                return { ...group, characterIds: next };
              }
              return filtered.length === group.characterIds.length
                ? group
                : { ...group, characterIds: filtered };
            }),
          };
        });
      },

      copyGroupAssignment: (sourceKey, targetKey) => {
        if (!sourceKey || !targetKey || sourceKey === targetKey) return;
        const sourceGroup = get().groups.find((group) => group.characterIds.includes(sourceKey));
        if (!sourceGroup) return;
        set((state) => ({
          groups: state.groups.map((group) => {
            if (group.id !== sourceGroup.id) {
              return group.characterIds.includes(targetKey)
                ? { ...group, characterIds: group.characterIds.filter((id) => id !== targetKey) }
                : group;
            }
            const withoutTarget = group.characterIds.filter((id) => id !== targetKey);
            const sourceIndex = withoutTarget.indexOf(sourceKey);
            if (sourceIndex === -1) {
              return { ...group, characterIds: [...withoutTarget, targetKey] };
            }
            const next = [...withoutTarget];
            next.splice(sourceIndex + 1, 0, targetKey);
            return { ...group, characterIds: next };
          }),
        }));
      },

      removeCharacterFromGroups: (characterKey) => {
        if (!characterKey) return;
        set((state) => ({
          groups: state.groups.map((group) =>
            group.characterIds.includes(characterKey)
              ? { ...group, characterIds: group.characterIds.filter((id) => id !== characterKey) }
              : group,
          ),
        }));
      },

      resetGroups: () => set({ groups: [] }),
    }),
    {
      name: CHARACTER_GROUPS_STORAGE_KEY,
      storage: createJSONStorage(() => safeStorage),
    },
  ),
);
