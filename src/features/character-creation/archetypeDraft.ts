import { create } from 'zustand';
import type { ICharacter, IResource } from '../../entities/types';
import { createCharactersStore } from '../../store/charactersStore';
import { createResourcesStore } from '../../store/resourcesStore';
import { getActiveValidationRules } from '../../shared/lib/validationRules';
import { useAppStore } from '../../store/appStore';
import { filteredCharacter, type PersonalArchetype } from './personalArchetypes';

export type DraftSource = Pick<PersonalArchetype, 'character' | 'included' | 'description' | 'portrait'> & {
  resources: IResource[];
  id?: string;
};
type Snapshot = Omit<DraftSource, 'id'>;
interface History {
  current: Snapshot;
  past: Snapshot[];
  future: Snapshot[];
}

// Keep excluded fields only in the in-memory draft. The sheet, auditor and serializer
// all see the same selection. One history covers character and resource edits.
export function createArchetypeDraft(source: DraftSource) {
  const initial = structuredClone(source);
  const resources = createResourcesStore(initial.resources);
  const characters = createCharactersStore(() => resources.getState().resources);
  const defaults = getActiveValidationRules(useAppStore.getState().validationRules);
  initial.character.validationRules ??= defaults;
  const useHistory = create<History>(() => ({ current: initial, past: [], future: [] }));
  const project = (s: Snapshot) => {
    const c = filteredCharacter(s.character, s.included, s.resources);
    c.validationRules ??= defaults;
    return c;
  };
  const id = characters.getState().addCharacter(project(initial));
  characters.setState({ isDraftHydrated: true });
  let synchronizing = false;
  function display(s: Snapshot) {
    synchronizing = true;
    try {
      resources.setState({ resources: s.resources });
      const tab = characters.getState().getActiveCharacter()!;
      characters.setState({
        tabs: [{ ...tab, character: { ...project(s), characterId: tab.character.characterId } }],
      });
    } finally {
      synchronizing = false;
    }
  }
  function change(patch: Partial<Snapshot>, refresh = true) {
    const { current, past } = useHistory.getState();
    const next = { ...current, ...patch };
    useHistory.setState({ current: next, past: [...past.slice(-49), current], future: [] });
    if (refresh) display(next);
  }
  function move(back: boolean) {
    const { current, past, future } = useHistory.getState();
    const next = (back ? past : future).at(-1);
    if (!next) return;
    useHistory.setState({
      current: next,
      past: back ? past.slice(0, -1) : [...past, current],
      future: back ? [...future, current] : future.slice(0, -1),
    });
    display(next);
  }
  characters.subscribe((state, prev) => {
    if (synchronizing) return;
    const c = state.tabs[0].character,
      old = prev.tabs[0].character;
    if (c === old) return;
    const { current } = useHistory.getState();
    const character = { ...current.character };
    for (const key of Object.keys(c) as (keyof ICharacter)[]) {
      if (key === 'header') {
        const header = { ...character.header };
        for (const k of Object.keys(c.header) as (keyof ICharacter['header'])[])
          if (c.header[k] !== old.header[k]) Object.assign(header, { [k]: c.header[k] });
        character.header = header;
      } else if (key === 'powerUsage' && c.powerUsage !== old.powerUsage) {
        const usage = { ...character.powerUsage };
        for (const k of Object.keys(old.powerUsage ?? {})) delete usage[k];
        character.powerUsage = { ...usage, ...c.powerUsage };
      } else if (c[key] !== old[key]) Object.assign(character, { [key]: c[key] });
    }
    change({ character }, false);
  });
  resources.subscribe((state, prev) => {
    if (!synchronizing && state.resources !== prev.resources) change({ resources: state.resources }, false);
  });
  return { id, stores: { characters, resources, draft: true }, useHistory, change, move, initial };
}
