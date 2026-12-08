import { describe, expect, it } from 'vitest';
import { createDefaultCharacter } from '../entities/characterDefaults';
import { MODIFIER_DEFS, POWER_DEFS, SKILL_DEFS } from '../entities/gameDataLoaders';
import type { ICharacterPower, IHeadquartersResource } from '../entities/types';
import { getPowerPLViolation } from '../features/power-builder/hooks/usePowerCostCalculation';
import { getBlockingPowerSaveIssues } from '../features/power-builder/powerSavePolicy';
import { validateComponentModifiers } from '../shared/lib/modifierValidation';
import { getResourcePowerWarnings } from '../shared/lib/resourceWarnings';
import { validatePowerForSave } from '../shared/lib/semanticValidation';
import { STRICT_VALIDATION_RULES } from '../shared/lib/validationRules';

const power: ICharacterPower = {
  id: 'power', name: 'Heavy attack', notes: '', alternateEffects: [],
  components: [{ id: 'damage', effectId: 'damage', ranks: 19, modifiers: [{ modifierId: 'accurate', ranks: 1 }] }],
};
const character = createDefaultCharacter();
const context = { powerDefs: POWER_DEFS, modifierDefs: MODIFIER_DEFS, skillDefs: SKILL_DEFS, character };
const strict = { ...STRICT_VALIDATION_RULES, plTradeOffsAsErrors: true };
const withoutPL = { ...strict, enforcePLLimits: false };

describe('Power Level advisories', () => {
  it('shows a Power Builder warning while allowing an above-PL power to be saved', () => {
    const draft = { ...context, power, powerLevel: 10 };
    expect(getPowerPLViolation({ ...draft, validationRules: strict })).toMatchObject({ actual: 21, limit: 20 });
    expect(getBlockingPowerSaveIssues(power, strict, context)).toEqual([]);
    expect(getPowerPLViolation({ ...draft, validationRules: withoutPL })).toBeNull();
    expect(getBlockingPowerSaveIssues(power, withoutPL, context)).toEqual([]);
  });

  it('gates the Accurate-specific notice independently of the general PL warning', () => {
    const effect = POWER_DEFS.find(definition => definition.id === 'damage')!;
    const noAccurateWarning = { ...strict, enforceAccuratePLCap: false };
    const flags = [withoutPL, noAccurateWarning];
    const accurateNotice = { severity: 'warning', messageKey: 'diagnostic.accurateCap' };
    const semanticNotice = { severity: 'warning', messageKey: 'diagnostic.attackCap' };
    expect(validatePowerForSave(power, strict, context)).toContainEqual(expect.objectContaining(semanticNotice));
    expect(validateComponentModifiers(power.components[0], effect, MODIFIER_DEFS, strict, 0, 10))
      .toContainEqual(expect.objectContaining(accurateNotice));
    for (const rules of flags) {
      expect(validatePowerForSave(power, rules, context)).not.toContainEqual(expect.objectContaining(semanticNotice));
      expect(validateComponentModifiers(power.components[0], effect, MODIFIER_DEFS, rules, 0, 10))
        .not.toContainEqual(expect.objectContaining(accurateNotice));
    }
    expect(getPowerPLViolation({ ...context, power, powerLevel: 10, validationRules: noAccurateWarning }))
      .toMatchObject({ actual: 21, limit: 20 });
  });

  it('hides headquarters PL warnings while retaining an unrelated targeting notice', () => {
    const resource: IHeadquartersResource = {
      id: 'hq', name: 'HQ', notes: '', createdAt: '', updatedAt: '', type: 'headquarters', size: 'small',
      toughness: 6, powerLevel: 10, features: [], effects: [power],
      effectSettings: { [power.id]: { kind: 'defense-system', target: 'both' } },
    };
    expect(getResourcePowerWarnings(resource, power, character, POWER_DEFS, MODIFIER_DEFS, strict))
      .toContainEqual({ key: 'resources.hq.plWarning', values: { level: 10 } });
    expect(getResourcePowerWarnings(resource, power, character, POWER_DEFS, MODIFIER_DEFS, withoutPL))
      .toEqual([{ key: 'resources.hq.targetWarning' }]);
  });
});
