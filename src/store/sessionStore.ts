import { DEBILITATED_ABILITIES, type DebilitatedAbility, type Penalty, type Scope, type Scopes } from '../shared/lib/playConditions';
import { useEffect } from 'react';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { useCharactersStore } from './charactersStore';

interface SessionState {
  byCharacter: Record<string, string[]>;
  legacy?: string[];
  automatic: Record<string, boolean>;
  scopes: Record<string, Scopes>;
  notes: Record<string, Record<string, string>>;
  debilitatedAbilities: Record<string, DebilitatedAbility[]>;
  setNote: (owner: string, id: string, text: string) => void;
  setAuto: (owner: string, enabled: boolean) => void;
  setScope: (owner: string, id: Penalty, scopes: Scope[]) => void;
  setDebilitatedAbilities: (owner: string, abilities: DebilitatedAbility[]) => void;
  claimLegacy: (owner: string) => void;
  toggle: (owner: string, id: string) => void;
  clear: (owner: string) => void;
}

export const useConditionSessions = create<SessionState>()(
  persist(
    (set) => ({
      byCharacter: {},
      automatic: {},
      scopes: {},
      notes: {},
      debilitatedAbilities: {},
      setNote: (owner, id, text) => set(state => ({
        notes: { ...state.notes, [owner]: { ...state.notes[owner], [id]: text } },
      })),
      setAuto: (owner, enabled) => set(state => ({ automatic: { ...state.automatic, [owner]: enabled } })),
      setScope: (owner, id, scopes) => set(state => ({
        scopes: { ...state.scopes, [owner]: { ...state.scopes[owner], [id]: scopes } },
      })),
      setDebilitatedAbilities: (owner, abilities) => set(state => {
        const selected = new Set(abilities);
        const normalized = DEBILITATED_ABILITIES.filter(key => selected.has(key));
        return {
          debilitatedAbilities: { ...(state.debilitatedAbilities ?? {}), [owner]: normalized },
        };
      }),
      // Older sessions have no owner. Assign them once, after the first sheet loads.
      claimLegacy: (owner) => set(state => state.legacy ? {
        byCharacter: { ...state.byCharacter, [owner]: state.byCharacter[owner] ?? state.legacy },
        automatic: state.legacy.length ? { ...state.automatic, [owner]: false } : state.automatic,
        legacy: undefined,
      } : state),
      toggle: (owner, id) => set(state => {
        const current = state.byCharacter[owner] ?? [];
        const next = current.includes(id) ? current.filter(item => item !== id) : [...current, id];
        const notes = { ...state.notes[owner] };
        delete notes[id];
        const scopes = { ...state.scopes[owner] };
        if (id === 'disabled' || id === 'impaired') delete scopes[id];
        const debilitatedAbilities = { ...(state.debilitatedAbilities ?? {}) };
        if (id === 'debilitated') delete debilitatedAbilities[owner];
        return {
          notes: { ...state.notes, [owner]: notes },
          byCharacter: { ...state.byCharacter, [owner]: next },
          scopes: { ...state.scopes, [owner]: scopes },
          debilitatedAbilities,
        };
      }),
      clear: (owner) => set(state => ({
        notes: { ...state.notes, [owner]: {} },
        byCharacter: { ...state.byCharacter, [owner]: [] },
        scopes: { ...state.scopes, [owner]: {} },
        debilitatedAbilities: { ...(state.debilitatedAbilities ?? {}), [owner]: [] },
      })),
    }),
    {
      name: 'mm3e-active-conditions',
      storage: createJSONStorage(() => sessionStorage),
      version: 2,
      migrate: (stored, version) => {
        if (version === 1) {
          const { byCharacter = {}, legacy } = stored as Pick<SessionState, 'byCharacter' | 'legacy'>;
          const automatic = Object.fromEntries(Object.entries(byCharacter).filter(([, ids]) => ids.length).map(([owner]) => [owner, false]));
          return { byCharacter, legacy, automatic };
        }
        const ids = (stored as { activeConditions?: unknown })?.activeConditions;
        return { byCharacter: {}, legacy: Array.isArray(ids) ? ids.filter(id => typeof id === 'string') : [] };
      },
    },
  ),
);

export function useSessionStore() {
  const owner = useCharactersStore(state => state.activeCharacterId);
  const { byCharacter, legacy, claimLegacy, toggle, clear, automatic, scopes, setAuto, setScope, notes, setNote, debilitatedAbilities, setDebilitatedAbilities } = useConditionSessions();
  useEffect(() => {
    if (owner && legacy) claimLegacy(owner);
  }, [owner, legacy, claimLegacy]);
  return {
    owner,
    automatic: !!owner && (automatic[owner] ?? !legacy?.length),
    scopes: owner ? scopes[owner] ?? {} : {},
    notes: owner ? notes[owner] : undefined,
    debilitatedAbilities: owner ? (debilitatedAbilities?.[owner] ?? []) : [],
    setNote: (id: string, text: string) => { if (owner) setNote(owner, id, text); },
    setAuto: (enabled: boolean) => { if (owner) setAuto(owner, enabled); },
    setScope: (id: Penalty, targets: Scope[]) => { if (owner) setScope(owner, id, targets); },
    setDebilitatedAbilities: (abilities: DebilitatedAbility[]) => { if (owner) setDebilitatedAbilities(owner, abilities); },
    activeConditions: new Set(owner ? byCharacter[owner] ?? legacy : []),
    toggleCondition: (id: string) => { if (owner) toggle(owner, id); },
    clearConditions: () => { if (owner) clear(owner); },
  };
}
