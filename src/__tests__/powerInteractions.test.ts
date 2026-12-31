import { describe, expect, it } from 'vitest';
import { changeSenseScope, rapidSpeed, updatedSenseRanks, validSenseCost } from '../data/senseTraits';
import { createDefaultCharacter } from '../entities/characterDefaults';
import { POWER_DEFS, MODIFIER_DEFS, SKILL_DEFS } from '../entities/gameDataLoaders';
import { CharacterPowerSchema } from '../entities/schemas';
import type { ICharacterPower, ICharacterPowerComponent } from '../entities/types';
import { getBlockingPowerSaveIssues } from '../features/power-builder/powerSavePolicy';
import { calculatePowerPricing } from '../shared/lib/mathEngine';
import { buildTargetedEffectProfiles } from '../shared/lib/offenseSummary';
import { migratePower } from '../shared/lib/powerMigration';
import { getPricingStrengthContext } from '../shared/lib/pricingStrength';
import { validatePowerForSave } from '../shared/lib/semanticValidation';
import { DEFAULT_VALIDATION_RULES as rules } from '../shared/lib/validationRules';

const context = { powerDefs: POWER_DEFS, modifierDefs: MODIFIER_DEFS };
function power(effectId: string, ranks: number, ...ids: string[]): ICharacterPower {
  return { id: effectId, name: effectId, notes: '', alternateEffects: [], components: [{
    id: effectId, effectId, ranks, modifiers: ids.map(modifierId => ({ modifierId, ranks: 1, isPowerSpecific: true })),
  }] };
}
const reopen = (p: ICharacterPower) => migratePower(CharacterPowerSchema.parse(JSON.parse(JSON.stringify(p))));
const keys = (p: ICharacterPower) => validatePowerForSave(p, rules, context).map(i => i.messageKey);

describe('Senses purchases', () => {
  it.each([1, 2, 10, 20])('preserves Rapid speed %i across scope changes', ranks => {
    const single = { id: 'rapid', ranks, scope: 'sense' as const };
    const type = changeSenseScope(single, 'type');
    expect(type.ranks).toBe(2 * ranks);
    expect(rapidSpeed(type)).toBe(ranks);
    expect(changeSenseScope(type, 'sense')).toEqual(single);
  });

  it('derives ranks on purchase but preserves old prices when only editing a label', () => {
    const traits = [{ id: 'accurate', ranks: 4 }];
    expect(updatedSenseRanks([], 1, traits)).toBe(4);
    expect(updatedSenseRanks(traits, 1, [{ ...traits[0], senseType: 'Visual' }])).toBe(1);
    expect(updatedSenseRanks(traits, 4, [])).toBe(1);
  });

  it('allows only the discrete costs and respects explicit scope', () => {
    expect(changeSenseScope({ id: 'accurate', ranks: 2 }, 'type').ranks).toBe(4);
    expect(validSenseCost({ id: 'accurate', ranks: 4, scope: 'sense' })).toBe(false);
    expect(validSenseCost({ id: 'accurate', ranks: 4 })).toBe(true);
    for (const id of ['accurate', 'counters_concealment']) {
      expect(validSenseCost({ id, ranks: 3 })).toBe(false);
      expect(validSenseCost({ id, ranks: 2 })).toBe(true);
    }
    expect(validSenseCost({ id: 'counters_concealment', ranks: 5 })).toBe(true);
  });

  it('keeps manual ranks and reports inconsistent main and alternate purchases without repricing', () => {
    const p = power('senses', 1);
    expect(keys(reopen(p))).toEqual([]);
    p.components[0].senseTraits = [{ id: 'accurate', ranks: 4, scope: 'type' }];
    expect(getBlockingPowerSaveIssues(reopen(p), rules, context)).toEqual([]);
    p.alternateEffects.push({ id: 'a', name: 'Old', notes: '', dynamic: false, components: [
      { ...power('senses', 3).components[0], id: 'other', senseTraits: [{ id: 'counters_concealment', ranks: 3 }] },
    ] });
    const saved = reopen(p);
    expect(keys(saved)).toEqual(expect.arrayContaining(['diagnostic.senseTotal', 'diagnostic.senseCost']));
    expect(saved.components[0]).toMatchObject(p.components[0]);
    expect(calculatePowerPricing(saved, POWER_DEFS, MODIFIER_DEFS).mainCost).toBe(1);
  });
});

describe('specific extras', () => {
  it.each([
    ['summon', ['heroic', 'active'], 'diagnostic.heroicActive'],
    ['summon', ['horde'], 'diagnostic.hordeMinions'],
    ['weaken', ['simultaneous'], 'diagnostic.weakenBroad'],
  ] as const)('warns without blocking %s %j', (id, mods, key) => {
    const p = power(id, 6, ...mods);
    if (id === 'weaken') p.components[0].fieldValues = { trait: 'Strength', resistance: 'fortitude' };
    const saved = reopen(p);
    expect(validatePowerForSave(saved, rules, context)).toContainEqual(expect.objectContaining({ messageKey: key, severity: 'warning' }));
    expect(getBlockingPowerSaveIssues(saved, rules, context)).toEqual([]);
    expect(validatePowerForSave(saved, { ...rules, enforceIncompatibleModifiers: false }, context)).toEqual([]);
    expect(saved.components[0].modifiers.map(m => m.modifierId)).toEqual(mods);
  });

  it('accepts both minion formats and keeps Nullify separate', () => {
    for (const id of ['multiple_minions', 'multiple_minions_ranked']) {
      expect(keys(power('summon', 6, 'horde', id))).not.toContain('diagnostic.hordeMinions');
    }
    expect(keys(power('weaken', 6, 'broad', 'simultaneous'))).not.toContain('diagnostic.weakenBroad');
    expect(keys(power('nullify', 6, 'simultaneous'))).not.toContain('diagnostic.weakenBroad');
  });
});

describe('Strength-based Multiattack', () => {
  const enhanced: ICharacterPowerComponent = {
    ...power('enhanced-trait', 8).components[0], variableCostOption: 'Enhanced Ability',
    enhancedTarget: { kind: 'ability', key: 'str' },
  };
  it.each(['growth', 'variable', 'enhanced-trait'])('uses paid ranks with %s', id => {
    const hero = createDefaultCharacter();
    hero.abilities.str = 2;
    const hit = power('damage', 2);
    hit.components[0].fieldValues = { damageBasis: 'strength-based' };
    hit.components[0].modifiers = [{ modifierId: 'multiattack', ranks: 1 }];
    const boost = power(id, id === 'variable' ? 4 : 8);
    if (id === 'enhanced-trait') boost.components = [enhanced];
    hero.powers = [boost, hit];
    if (id === 'variable') hero.powerUsage = { 'power:variable': { variable: { variable: {
      configurations: [{ ...power('config', 1), components: [enhanced] }], activeId: 'config',
    } } } };
    const cost = () => calculatePowerPricing(hit, POWER_DEFS, MODIFIER_DEFS, getPricingStrengthContext(hero)).total;
    const profiles = () => buildTargetedEffectProfiles(hero, POWER_DEFS, SKILL_DEFS, [], MODIFIER_DEFS)
      .filter(p => p.componentId === 'damage').map(p => [p.effectRank, p.notes?.includes('Multiattack') ?? false]);
    expect(cost()).toBe(id === 'enhanced-trait' ? 14 : 6);
    expect(profiles()).toEqual(id === 'enhanced-trait' ? [[12, true]] : [[4, true], [12, false]]);
    expect(hit.components[0].modifiers[0].affectedRanks).toBeUndefined();
    if (id === 'variable') {
      hero.powerUsage = {};
      expect(cost()).toBe(6);
      expect(profiles()).toEqual([[4, true]]);
    }
    hit.components[0].modifiers[0].affectedRanks = 2;
    expect(profiles()[0]).toEqual([2, true]);
  });
});
