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

import { resolveEffectiveRange, resolveEffectiveAction } from '../shared/lib/effectParameters';
import { effectiveTraitCharacter } from '../shared/lib/traitValues';
import { buildTargetedEffectProfiles } from '../shared/lib/offenseSummary';
import { CharacterPowerSchema } from '../entities/schemas';
import { normalizeCharacter } from '../services/character-file/normalizeCharacter';
import { affectsOnlyOthers } from '../shared/lib/strengthContributions';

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

const attack = { modifierId: 'attack', ranks: 1 };
const ranged = { modifierId: 'increased_range', ranks: 1 };
const damaging = { modifierId: 'damaging', ranks: 1, isPowerSpecific: true };
function parameters(c: ICharacterPowerComponent) {
  const effect = POWER_DEFS.find((e) => e.id === c.effectId)!;
  const ctx = { effect, modifierDefs: MODIFIER_DEFS };
  return [
    resolveEffectiveAction(effect.action, c, ctx).value,
    resolveEffectiveRange(effect.range, c, ctx).value,
  ];
}
function sheet(c: ICharacterPowerComponent) {
  const a = createDefaultCharacter();
  a.header.powerLevel = 10;
  Object.assign(a.abilities, { str: 6, sta: 6, fgt: 3, dex: 10 });
  a.powers = [power(c)];
  return a;
}
const profiles = (c: ICharacterPowerComponent) =>
  buildTargetedEffectProfiles(sheet(c), POWER_DEFS, SKILL_DEFS, [], MODIFIER_DEFS).filter(
    (e) => e.sourceType === 'power',
  );

describe('Attack conversion', () => {
  it.each(['growth', 'shrinking', 'protection', 'morph', 'teleport'])(
    'uses Close and Standard without granting %s to the attacker',
    (id) => {
      const c = component(id, 8, attack);
      const hero = sheet(c);
      expect(parameters(c)).toEqual(['standard', 'close']);
      expect(profiles(c)[0]).toMatchObject({ bonusValue: 3, range: 'close', effectRank: 8 });
      const effective = effectiveTraitCharacter(hero);
      expect(effective.abilities).toEqual(hero.abilities);
      expect(effective.defenses).toEqual(hero.defenses);
      expect(effective.skills).toEqual(hero.skills);
      expect(deriveCharacterDefenses(hero, POWER_DEFS).toughnessTotal).toBe(6);
      expect(validatePowerForSave(power(c), rules, context).map((i) => i.messageKey)).not.toContain(
        'diagnostic.attackPersonal',
      );
    },
  );
  it('respects the self-use option and retains non-attack benefits', () => {
    const specific = { modifierId: 'attack_insubstantial', ranks: 1, isPowerSpecific: true };
    expect(affectsOnlyOthers(component('insubstantial', 2, specific))).toBe(true);
    expect(
      affectsOnlyOthers(
        component('insubstantial', 2, { ...specific, options: { attackIncludesSelf: true } }),
      ),
    ).toBe(false);
    expect(effectiveTraitCharacter(sheet(component('growth', 8))).abilities.str).toBe(14);
  });
  it('uses the converted action when applying Reaction', () => {
    const c = component('growth', 4, attack, {
      modifierId: 'reaction',
      ranks: 1,
      options: { trigger: 'Contact' },
    });
    expect(parameters(c)).toEqual(['reaction', 'close']);
    expect(price(power(c))).toBe(20);
  });
  it('applies range after teleport conversion regardless of modifier order', () => {
    for (const mods of [
      [attack, ranged],
      [ranged, attack],
    ]) {
      const c = component('teleport', 5, ...mods);
      expect(parameters(c)).toEqual(['standard', 'ranged']);
      expect(profiles(c)[0].bonusValue).toBe(10);
      expect(price(power(c))).toBe(15);
      expect(validatePowerForSave(power(c), rules, context)).toEqual([]);
    }
    expect(parameters(component('teleport', 5))).toEqual(['move', 'rank']);
  });
});

describe('Rank distances and persisted data', () => {
  it.each(['communication', 'environment', 'remote-sensing', 'teleport'])(
    'keeps old %s modifiers, prices and warnings across JSON reloads',
    (id) => {
      const def = POWER_DEFS.find((e) => e.id === id)!;
      const c = { ...component(id, 5, ranged), variableCostOption: def.variableCost?.options[0].name };
      const hero = sheet(c);
      hero.powers[0].notes = 'Keep me';
      hero.powers[0].alternateEffects = [
        alt(component('teleport', 2, { modifierId: 'reduced_range', ranks: 1 })),
      ];
      const restored = normalizeCharacter(JSON.parse(JSON.stringify(hero))).powers[0];
      expect(restored.notes).toBe('Keep me');
      expect(restored.components[0].modifiers).toEqual([ranged]);
      expect(restored.alternateEffects[0].components[0].modifiers[0].modifierId).toBe('reduced_range');
      expect(parameters(restored.components[0])[1]).toBe('rank');
      expect(price(restored)).toBe(5 * (def.baseCost + 1) + 1);
      expect(
        validatePowerForSave(restored, rules, context).filter(
          (i) => i.messageKey === 'builder.validation.rangeRank',
        ),
      ).toHaveLength(2);
      expect(getBlockingPowerSaveIssues(restored, rules, context)).toEqual([]);
      expect(migratePower(CharacterPowerSchema.parse(JSON.parse(JSON.stringify(restored))))).toEqual(
        restored,
      );
    },
  );
  it('reads pre-component Teleport attacks without rewriting the original JSON', () => {
    const old = {
      id: 'old',
      name: 'Apport',
      effectId: 'teleport',
      ranks: 5,
      modifiers: [attack],
      notes: 'original',
      alternateEffects: [],
    };
    const snapshot = JSON.stringify(old);
    const restored = migratePower(old);
    expect(parameters(restored.components[0])).toEqual(['standard', 'close']);
    expect(restored.notes).toBe('original');
    expect(price(restored)).toBe(10);
    expect(JSON.stringify(old)).toBe(snapshot);
  });
});

describe('Move Object with Damaging', () => {
  it.each([false, true])('checks PL in both editor and sheet (perception %s)', (perception) => {
    const c = component(
      'move-object',
      12,
      damaging,
      ...(perception ? [{ modifierId: 'perception_move_object', isPowerSpecific: true, ranks: 1 }] : []),
    );
    const hero = sheet(c);
    expect(profiles(c)).toMatchObject([
      { bonusValue: perception ? null : 10, requiresAttackCheck: !perception, resistance: 'Toughness DC 27' },
    ]);
    const draft = { ...context, power: hero.powers[0], character: hero, powerLevel: 10 };
    const violation = { actual: perception ? 12 : 22, limit: perception ? 10 : 20 };
    expect(price(draft.power)).toBe(perception ? 48 : 36);
    expect(getPowerPLViolation(draft)).toMatchObject(violation);
    expect(
      collectSheetAudit(hero, [], SKILL_DEFS, rules).checks.some(
        (x) => x.violation?.actual === violation.actual,
      ),
    ).toBe(true);
    expect(getBlockingPowerSaveIssues(draft.power, rules, draft)).toEqual([]);
    const off = { ...rules, enforcePLLimits: false };
    expect(getPowerPLViolation({ ...draft, validationRules: off })).toBeNull();
    expect(collectSheetAudit(hero, [], SKILL_DEFS, off).notices).toEqual([]);
  });
  it('only grants Damage to the ranks purchased with Damaging', () => {
    expect(profiles(component('move-object', 12))).toEqual([]);
    const c = component('move-object', 12, { ...damaging, affectedRanks: 4 });
    expect(profiles(c)).toMatchObject([{ effectRank: 4, resistance: 'Toughness DC 19' }]);
    expect(price(power(c))).toBe(28);
  });
});
