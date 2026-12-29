import 'fake-indexeddb/auto';
import { readPreferences } from '../services/transferPreferences';
import { describe, it, expect, vi } from 'vitest';
import { createDefaultCharacter } from '../entities/characterDefaults';
import { createId } from '../shared/lib/identity';
import { getPowerSources } from '../shared/lib/powerUsage';
import { createArchetypeDraft } from '../features/character-creation/archetypeDraft';
import {
  makeModel,
  instantiatePersonal,
  serializeArchetypes,
  parseArchetypes,
  standard,
} from '../features/character-creation/personalArchetypes';
import {
  loadArchetypes,
  useArchetypes,
  writeArchetypes,
  clearArchetypes,
} from '../features/character-creation/archetypeStore';
import {
  decodeTransfer,
  encodeTransfer,
  emptyData,
  mergeData,
  subset,
  makeDownload,
  readTransfer,
} from '../services/dataTransfer';
import { makeResource } from '../features/resources/resourceDefaults';
import { useCharactersStore } from '../store/charactersStore';
import { useResourcesStore } from '../store/resourcesStore';
import { power, component } from '../data/archetypes/model';

function build() {
  const character = createDefaultCharacter();
  character.header = {
    ...character.header,
    name: 'Scout',
    player: 'Private player',
    identity: 'Private identity',
    heroPoints: 6,
  };
  character.notes = 'private history';
  character.characterId = createId();
  character.campaignMode = true;
  character.ppLog = [{ id: createId(), amount: 5, date: '2026-03-12', note: 'private log' }];
  character.abilities.str = 5;
  character.powers = [power('Shield', [component('protection', 3)])];
  const suit = makeResource('gadget', 10);
  if (suit.type !== 'gadget') throw new Error();
  suit.name = 'Suit';
  const reserve = component('variable', 2);
  suit.power = power('Options', [reserve]);
  character.resourceLinks = [{ id: createId(), resourceId: suit.id, isFree: false }];
  const source = getPowerSources(character, [suit]).find((s) => s.resource)!;
  const active = power('Attack', [component('damage', 2)]);
  character.powerUsage = {
    [source.key]: {
      enabled: false,
      variable: {
        [reserve.id]: { configurations: [active], activeId: active.id, appliedConfiguration: active },
      },
    },
  };
  return { character, resources: [suit], included: standard, description: 'Sample' };
}

describe('Personal archetypes', () => {
  it('projects a reusable sheet without identity, session or campaign data', () => {
    const input = build();
    const model = makeModel(input, standard, '');
    const json = serializeArchetypes([model]);
    expect(json.toLowerCase()).not.toContain('private');
    expect(json).not.toContain(input.character.characterId);
    const [restored] = parseArchetypes(json);
    const first = instantiatePersonal(restored);
    const second = instantiatePersonal(restored);
    expect(first.character.header.heroPoints).toBe(1);
    expect(first.character.characterId).not.toBe(second.character.characterId);
    expect(first.resources[0].id).not.toBe(second.resources[0].id);
    for (const copy of [first, second]) {
      const source = getPowerSources(copy.character, copy.resources).find((s) => s.resource)!;
      const usage = copy.character.powerUsage![source.key];
      const reserve = usage.variable![source.power.components[0].id];
      expect(reserve.configurations[0].name).toBe('Attack');
      expect(usage.enabled).toBeUndefined();
      expect(reserve.appliedConfiguration).toBeUndefined();
      expect(reserve.activeId).toBeUndefined();
    }
    first.resources[0].name = 'Changed';
    expect(second.resources[0].name).toBe('Suit');
    expect(instantiatePersonal(restored, 'New', 8, false).resources).toEqual([]);
  });
  it('allows reversible section changes and resource edits without touching the live stores', () => {
    const live = useCharactersStore.getState(),
      resources = useResourcesStore.getState();
    const source = build();
    const draft = createArchetypeDraft(source);
    const state = draft.stores.characters.getState();
    state.updateCharacter(draft.id, { abilities: { ...source.character.abilities, str: 7 } });
    draft.change({ included: standard.filter((k) => k !== 'abilities') });
    expect(state.getActiveCharacter()!.character.abilities.str).toBe(0);
    draft.move(true);
    expect(state.getActiveCharacter()!.character.abilities.str).toBe(7);
    draft.move(false);
    draft.change({ included: standard });
    expect(state.getActiveCharacter()!.character.abilities.str).toBe(7);
    draft.stores.resources.getState().updateResource({ ...source.resources[0], name: 'New' });
    expect(draft.useHistory.getState().current.resources[0].name).toBe('New');
    draft.move(true);
    expect(draft.stores.resources.getState().resources[0].name).toBe('Suit');
    expect(source.character.abilities.str).toBe(5);
    expect(useCharactersStore.getState()).toBe(live);
    expect(useResourcesStore.getState()).toBe(resources);
  });
  it('keeps unselected items out of exports and resolves conflicts on import', async () => {
    const model = makeModel(build(), standard, '');
    const data = { ...emptyData(), archetypes: [model] };
    expect(
      subset(data, { tabs: [], models: [], resources: [], preferences: [], portraits: false }).archetypes,
    ).toEqual([]);
    const download = await makeDownload(data, false, 'en');
    const imported = await readTransfer(new File([download.blob], download.name));
    expect(imported.type).toBe('selection');
    const decoded = decodeTransfer(encodeTransfer(data, false));
    expect(decoded.archetypes?.[0].name).toBe('Scout');
    const conflict = mergeData(data, { ...data, archetypes: [{ ...model, description: 'Different' }] });
    expect(conflict.conflicts[0].category).toBe('archetypes');
    expect(conflict.data.archetypes).toHaveLength(2);
    expect(decodeTransfer(encodeTransfer(emptyData(), false)).archetypes).toBeUndefined();
  });
  it('distinguishes an empty library in a full backup from a legacy backup with no library', () => {
    vi.stubGlobal('localStorage', { getItem: () => null });
    try {
      const data = { ...emptyData(), preferences: readPreferences() };
      const model = makeModel(build(), standard, '');
      expect(decodeTransfer(encodeTransfer({ ...data, archetypes: [model] }, true)).archetypes?.[0].id).toBe(
        model.id,
      );
      expect(decodeTransfer(encodeTransfer({ ...data, archetypes: [] }, true)).archetypes).toEqual([]);
      expect(decodeTransfer(encodeTransfer(data, true)).archetypes).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it('rejects a stale writer and malformed resource links without overwriting the saved library', async () => {
    await clearArchetypes();
    const model = makeModel(build(), standard, '');
    const undo = await writeArchetypes([model], null);
    await expect(writeArchetypes([], null)).rejects.toThrow();
    await expect(
      writeArchetypes([{ ...model, resources: [] }], useArchetypes.getState().source),
    ).rejects.toThrow();
    await loadArchetypes();
    expect(useArchetypes.getState().items[0].id).toBe(model.id);
    await undo();
    expect(useArchetypes.getState().items).toEqual([]);
  });
});
