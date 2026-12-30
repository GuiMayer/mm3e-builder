import { describe, expect, it } from 'vitest';
import type { IAppliedModifier, ICharacterPower, ICharacterPowerComponent } from '../entities/types';
import { createDefaultCharacter } from '../entities/characterDefaults';
import { POWER_DEFS, MODIFIER_DEFS, SKILL_DEFS } from '../entities/gameDataLoaders';
import { getBlockingPowerSaveIssues } from '../features/power-builder/powerSavePolicy';
import { getPowerPLViolation } from '../features/power-builder/hooks/usePowerCostCalculation';
import { collectSheetAudit } from '../shared/hooks/usePLValidation';
import { deriveCharacterDefenses } from '../shared/lib/derivedDefenses';
import { calculatePowerPricing } from '../shared/lib/mathEngine';
import { migratePower } from '../shared/lib/powerMigration';
import { validatePowerForSave } from '../shared/lib/semanticValidation';
import { DEFAULT_VALIDATION_RULES as rules } from '../shared/lib/validationRules';

const context = { powerDefs: POWER_DEFS, modifierDefs: MODIFIER_DEFS, skillDefs: SKILL_DEFS };
const component = (
  effectId: string,
  ranks: number,
  ...modifiers: IAppliedModifier[]
): ICharacterPowerComponent => ({ id: effectId, effectId, ranks, modifiers });
const power = (...components: ICharacterPowerComponent[]): ICharacterPower => ({
  id: 'test',
  name: 'Test',
  notes: '',
  components,
  alternateEffects: [],
});
const alt = (...components: ICharacterPowerComponent[]) => ({
  id: 'ae',
  name: 'Other',
  dynamic: false,
  notes: '',
  components,
});
const price = (p: ICharacterPower) => calculatePowerPricing(p, POWER_DEFS, MODIFIER_DEFS).total;
const protection = component('protection', 6);
const damage = component('damage', 6);
const range = { modifierId: 'increased_range', ranks: 1 };
const weaken = { ...component('weaken', 6), fieldValues: { trait: 'Toughness', resistance: 'fortitude' } };

describe('Power rules across purchase and use', () => {
  it.each([
    ['move', 5],
    ['standard', 4],
    [undefined, 6],
  ] as const)('resolves permanent defenses with Activation %s', (activation, cost) => {
    const hero = createDefaultCharacter();
    hero.abilities.sta = 3;
    hero.powers = [{ ...power(protection), activation }];
    expect(price(hero.powers[0])).toBe(cost);
    expect(deriveCharacterDefenses(hero, POWER_DEFS).toughnessTotal).toBe(9);
    const off = { ...hero, powerUsage: { 'power:test': { enabled: false } } };
    expect(deriveCharacterDefenses(off, POWER_DEFS).toughnessTotal).toBe(activation ? 3 : 9);
  });

  it.each([true, false])('checks resolved duration on either side of an array (base %s)', (base) => {
    const check = (c: ICharacterPowerComponent) =>
      getBlockingPowerSaveIssues(
        {
          ...power(base ? c : damage),
          alternateEffects: [alt(base ? damage : c)],
        },
        rules,
        context,
      ).map((i) => i.messageKey);
    expect(check(protection)).toContain('diagnostic.permanentArray');
    expect(check(component('protection', 6, { modifierId: 'sustained', ranks: 1 }))).not.toContain(
      'diagnostic.permanentArray',
    );
  });

  it('checks both purchased and allocated ranks without blocking or repeating a disabled PL warning', () => {
    const hero = createDefaultCharacter();
    hero.header.powerLevel = 10;
    hero.abilities.fgt = 10;
    const attack = component(
      'damage',
      10,
      { modifierId: 'multiattack', ranks: 1 },
      { modifierId: 'secondary_effect', ranks: 1 },
    );
    const boost = {
      ...component('enhanced-trait', 3),
      variableCostOption: 'Enhanced Ability',
      enhancedTarget: { kind: 'ability', key: 'fgt' } as const,
    };
    const array = {
      ...power(attack),
      baseDynamic: true,
      alternateEffects: [{ ...alt(boost), dynamic: true }],
    };
    hero.powers = [array];
    hero.powerUsage = { 'power:test': { allocations: { damage: 8, 'enhanced-trait': 3 } } };
    const checks = collectSheetAudit(hero, [], SKILL_DEFS, rules).checks.filter(
      (check) => check.group === 'targeted',
    );
    expect(checks).toContainEqual(expect.objectContaining({ terms: [10, 10], violation: null }));
    expect(checks).toContainEqual(
      expect.objectContaining({ terms: [13, 8], violation: expect.objectContaining({ actual: 21 }) }),
    );
    const draft = { ...context, character: hero, power: array, powerLevel: 10 };
    expect(getPowerPLViolation(draft)?.actual).toBe(21);
    expect(getBlockingPowerSaveIssues(array, rules, draft)).toEqual([]);
    expect(getPowerPLViolation({ ...draft, validationRules: { enforcePLLimits: false } })).toBeNull();
    expect(collectSheetAudit(hero, [], SKILL_DEFS, { enforcePLLimits: false }).checks).toEqual([]);
    expect(price(array)).toBe(33);
  });

  it.each([
    ['removable', 8],
    ['easily_removable', 6],
  ] as const)('lifts legacy %s exactly once', (option, expected) => {
    const modifier = { modifierId: 'removable', ranks: 1, option };
    for (const raw of [
      { ...power(component('damage', 10, modifier)) },
      { ...component('damage', 10, modifier), name: 'Test', notes: '' },
    ]) {
      const migrated = migratePower(raw);
      expect(migrated.removable).toBe(option);
      expect(migrated.components[0].modifiers).toEqual([]);
      expect(price(migrated)).toBe(expected);
      expect(migratePower({ ...migrated })).toEqual(migrated);
    }
  });
  it('preserves conflicting legacy values for manual review', () => {
    const migrated = migratePower({
      ...power(
        component('damage', 10, {
          modifierId: 'removable',
          ranks: 1,
          options: { subtypeId: 'easily_removable' },
        }),
      ),
      removable: 'removable',
    });
    expect(price(migrated)).toBe(8);
    expect(migrated.components[0].modifiers).toHaveLength(1);
    expect(validatePowerForSave(migrated, rules, context)).toContainEqual(
      expect.objectContaining({ messageKey: 'diagnostic.legacyRemovable' }),
    );
  });
  it.each([
    ['linkedAttack', power(component('damage', 6, { modifierId: 'accurate', ranks: 2 }), weaken)],
    [
      'linkedRange',
      power(component('damage', 8, { ...range, affectedRanks: 4 }), { ...weaken, modifiers: [range] }),
    ],
    ['linkedDuplicate', power(damage, { ...damage, id: 'second' })],
  ] as const)('keeps %s advisory and scoped to one branch', (key, p) => {
    const ctx = { ...context, character: createDefaultCharacter() };
    const warning = expect.objectContaining({ messageKey: 'diagnostic.' + key, severity: 'warning' });
    expect(validatePowerForSave(p, rules, ctx)).toContainEqual(warning);
    expect(
      validatePowerForSave(
        { ...power(component('flight', 10)), alternateEffects: [alt(...p.components)] },
        rules,
        ctx,
      ),
    ).toContainEqual(warning);
    expect(
      validatePowerForSave(p, { ...rules, enforceIncompatibleModifiers: false }, ctx),
    ).not.toContainEqual(warning);
    expect(
      validatePowerForSave(
        { ...power(p.components[0]), alternateEffects: [alt(p.components[1])] },
        rules,
        ctx,
      ),
    ).not.toContainEqual(warning);
    expect(getBlockingPowerSaveIssues(p, rules, ctx)).toEqual([]);
  });
});
