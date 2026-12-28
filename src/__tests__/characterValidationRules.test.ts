import { afterEach, describe, expect, it } from 'vitest';
import { createDefaultCharacter } from '../entities/characterDefaults';
import { buildRosterEntries } from '../features/character-roster/rosterModel';
import {
  encodeRollbackCompatibleCharacter,
  restoreRollbackCompatibleCharacter,
} from '../services/character-file/rollbackCompatibility';
import { DEFAULT_VALIDATION_RULES } from '../shared/lib/validationRules';
import { ruleDifferences } from '../shared/lib/ruleGroups';
import { useCharactersStore } from '../store/charactersStore';
import { useAppStore } from '../store/appStore';

const unlimited = { ...DEFAULT_VALIDATION_RULES, enforcePPBudget: false };
const store = useCharactersStore.getState;
const initial = store();
const app = useAppStore.getState();
afterEach(() => {
  useCharactersStore.setState(initial);
  useAppStore.setState(app);
});

describe('per-character validation', () => {
  it('takes a snapshot for legacy tabs and uses changed defaults only on new sheets', () => {
    useAppStore.setState({ validationRules: unlimited });
    const old = createDefaultCharacter();
    store().loadTabs([{ id: 'a', label: 'A', character: old, isDirty: false, lastModified: 1 }], 'a');
    expect(old.validationRules).toBeUndefined();
    useAppStore.setState({ validationRules: DEFAULT_VALIDATION_RULES });
    const id = store().addCharacter();
    expect(store().getCharacterById('a')?.character.validationRules).toEqual(unlimited);
    expect(store().getCharacterById(id)?.character.validationRules).toEqual(DEFAULT_VALIDATION_RULES);
    const copy = store().duplicateCharacter('a');
    expect(store().getCharacterById(copy)?.character.validationRules).toEqual(unlimited);
    store().updateCharacter(copy, { validationRules: DEFAULT_VALIDATION_RULES });
    expect(store().getCharacterById('a')?.character.validationRules).toEqual(unlimited);
    expect(ruleDifferences(unlimited, DEFAULT_VALIDATION_RULES)).toEqual(['enforcePPBudget']);
  });

  it('only flags overspending on the sheet that enforces it', () => {
    for (const validationRules of [unlimited, DEFAULT_VALIDATION_RULES]) {
      const character = createDefaultCharacter({ validationRules });
      character.abilities.str = 100;
      store().addCharacter(character);
    }
    const entries = buildRosterEntries(store().tabs, [], [], true, [], [], 'Hero');
    expect(entries.map((e) => [e.budgetEnabled, e.isOverBudget])).toEqual([
      [false, false],
      [true, true],
    ]);
  });

  it('recovers rules after an older build drops the new field, without changing power usage', () => {
    const character = createDefaultCharacter({
      validationRules: unlimited,
      powerUsage: { laser: { enabled: false } },
    });
    const saved = encodeRollbackCompatibleCharacter(character);
    delete saved.validationRules;
    const restored = restoreRollbackCompatibleCharacter(saved);
    expect(restored.validationRules).toEqual(unlimited);
    expect(restored.powerUsage).toEqual({ laser: { enabled: false } });
    expect(
      restoreRollbackCompatibleCharacter({ ...saved, validationRules: DEFAULT_VALIDATION_RULES }).validationRules,
    ).toEqual(DEFAULT_VALIDATION_RULES);
  });
});
