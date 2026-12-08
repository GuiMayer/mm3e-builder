import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createDefaultCharacter } from '../entities/characterDefaults';
import type { CharacterTab } from '../entities/characterTab';
import { CharacterSchema } from '../entities/schemas';
import type { ICharacter } from '../entities/types';
import { serializeCharacterJSON } from '../services/character-file/exportCharacter';
import { importCharacterJSON } from '../services/character-file/importCharacter';
import { parseDraftBundle, serializeDraftBundle } from '../services/draftTransfer';
import { characterDraftStorageKeys, loadDraftMulti, saveDraftMulti } from '../services/storage/characterDraftStorage';

// These are the relevant nested schemas in published main (3714b75).
const PublishedCharacterSchema = CharacterSchema.extend({
  powerUsage: z.record(z.string(), z.object({
    enabled: z.boolean().optional(),
    branchId: z.string().optional(),
    allocations: z.record(z.string(), z.number().int().min(0)).optional(),
    recipient: z.enum(['character', 'resource']).optional(),
  })).optional(),
  resourceLinks: z.array(CharacterSchema.shape.resourceLinks.unwrap().unwrap().element
    .omit({ alternateActive: true })).optional().default([]),
});

function resaveInPublishedVersion(character: unknown) {
  return { ...PublishedCharacterSchema.parse(character), notes: 'Edited during rollback' };
}

const id = 'fdbe0d0c-9fc7-4d00-9135-a3cdbaf7de49';
const configuration = {
  id: 'armor', name: 'Armor', notes: '', alternateEffects: [],
  components: [{ id: 'protection', effectId: 'protection', ranks: 1, modifiers: [] }],
};
const variableCharacter = createDefaultCharacter({
  characterId: id,
  powers: [{
    ...configuration, id: 'suit', name: 'Suit',
    components: [{ id: 'reserve', effectId: 'variable', ranks: 1, modifiers: [] }],
  }],
  powerUsage: { 'power:suit': { enabled: true, variable: {
    reserve: { configurations: [configuration], activeId: 'armor', appliedConfiguration: configuration, branchId: 'base' },
  } } },
});
const equipmentCharacter = createDefaultCharacter({
  characterId: id,
  resourceLinks: [
    { id: 'first', resourceId: id, isFree: false, alternateSetId: 'set', alternateActive: false },
    { id: 'second', resourceId: '79fc67cc-4db4-4ec6-8c83-6bc34a1cf11a', isFree: false, alternateSetId: 'set', alternateActive: true },
  ],
});

afterEach(() => vi.unstubAllGlobals());

describe.each([
  { label: 'Variable configurations and the active snapshot', character: variableCharacter, field: 'powerUsage' },
  { label: 'the selected alternate equipment', character: equipmentCharacter, field: 'resourceLinks' },
] as const)('$label', ({ character, field }) => {
  function expectRecovered(recovered: ICharacter) {
    expect(recovered[field]).toEqual(character[field]);
    expect(recovered.notes).toBe('Edited during rollback');
  }

  it('survives importing, editing and exporting a character in the published version', async () => {
    const file = JSON.parse(await serializeCharacterJSON(character).text());
    file.character = resaveInPublishedVersion(file.character);
    expectRecovered(await importCharacterJSON(new File([JSON.stringify(file)], 'hero.json')));
  });

  it('upgrades an existing draft and survives a rollback edit in browser storage', () => {
    const tab: CharacterTab = { id, character, label: 'Hero', lastModified: 1, isDirty: false };
    const key = characterDraftStorageKeys.draft;
    const values = new Map<string, string>([[key, JSON.stringify({
      version: 1, savedAt: new Date().toISOString(), activeCharacterId: id, characters: [tab],
    })]]);
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value),
      removeItem: (key: string) => values.delete(key),
    });
    const original = loadDraftMulti()!;
    expect(saveDraftMulti(original.tabs, original.activeId)).toBe(true);
    const persisted = JSON.parse(values.get(key)!);
    persisted.characters[0].character = resaveInPublishedVersion(persisted.characters[0].character);
    values.set(key, JSON.stringify(persisted));
    expectRecovered(loadDraftMulti()!.tabs[0].character);
  });

  it('survives re-export of a draft bundle in the published version', () => {
    const tab = { id, character, label: 'Hero', lastModified: 1, isDirty: false };
    const [manifest, row] = serializeDraftBundle([tab], id, []).trim().split('\n');
    const record = JSON.parse(row);
    record.tab.character = resaveInPublishedVersion(record.tab.character);
    expectRecovered(parseDraftBundle([manifest, JSON.stringify(record)].join('\n')).tabs[0].character);
  });
});
