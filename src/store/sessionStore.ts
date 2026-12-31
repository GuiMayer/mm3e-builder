import { useEffect } from 'react';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { useCharactersStore } from './charactersStore';

interface SessionState {
  byCharacter: Record<string, string[]>;
  legacy?: string[];
  claimLegacy: (owner: string) => void;
  toggle: (owner: string, id: string) => void;
  clear: (owner: string) => void;
}

export const useConditionSessions = create<SessionState>()(
  persist(
    (set) => ({
      byCharacter: {},
      // Older sessions have no owner. Assign them once, after the first sheet loads.
      claimLegacy: (owner) => set(state => state.legacy ? {
        byCharacter: { ...state.byCharacter, [owner]: state.byCharacter[owner] ?? state.legacy },
        legacy: undefined,
      } : state),
      toggle: (owner, id) => set(state => {
        const current = state.byCharacter[owner] ?? [];
        const next = current.includes(id) ? current.filter(item => item !== id) : [...current, id];
        return { byCharacter: { ...state.byCharacter, [owner]: next } };
      }),
      clear: (owner) => set(state => ({ byCharacter: { ...state.byCharacter, [owner]: [] } })),
    }),
    {
      name: 'mm3e-active-conditions',
      storage: createJSONStorage(() => sessionStorage),
      version: 1,
      migrate: (stored) => {
        const ids = (stored as { activeConditions?: unknown })?.activeConditions;
        return { byCharacter: {}, legacy: Array.isArray(ids) ? ids.filter(id => typeof id === 'string') : [] };
      },
    },
  ),
);

export function useSessionStore() {
  const owner = useCharactersStore(state => state.activeCharacterId);
  const { byCharacter, legacy, claimLegacy, toggle, clear } = useConditionSessions();
  useEffect(() => {
    if (owner && legacy) claimLegacy(owner);
  }, [owner, legacy, claimLegacy]);
  return {
    activeConditions: new Set(owner ? byCharacter[owner] ?? legacy : []),
    toggleCondition: (id: string) => { if (owner) toggle(owner, id); },
    clearConditions: () => { if (owner) clear(owner); },
  };
}
