import { describe, expect, it } from 'vitest';
import { createDefaultCharacter } from '../entities/characterDefaults';
import { MODIFIER_DEFS, POWER_DEFS, SKILL_DEFS } from '../entities/gameDataLoaders';
import type { ICharacter, IVehicleResource } from '../entities/types';
import { getPowerPLViolation } from '../features/power-builder/hooks/usePowerCostCalculation';
import { collectSheetAudit } from '../shared/hooks/usePLValidation';
import { buildTargetedEffectProfiles } from '../shared/lib/offenseSummary';
import { getLinkedResourceCharges, getResourceCost, getResourceCostDetails, getVehicleBaseTraits, vehicleAdvisories } from '../shared/lib/resourceCalculations';
import { serializeCharacterJSON } from '../services/character-file/exportCharacter';
import { importCharacterJSON } from '../services/character-file/importCharacter';

const component = (effectId: string, ranks: number) => ({ id: effectId, effectId, ranks, modifiers: [] });
function hero(effect: string, ranks: number) {
  const h = createDefaultCharacter({ powers: [{ id: 'p', name: 'Example', notes: '', alternateEffects: [], components: [component(effect, ranks)] }] });
  h.header.powerLevel = 10;
  Object.assign(h.abilities, { str: 8, fgt: 8, sta: 8 });
  return h;
}
const checks = (h: ICharacter) => collectSheetAudit(h, [], SKILL_DEFS).checks;
const grab = (h: ICharacter) => buildTargetedEffectProfiles(h, POWER_DEFS, SKILL_DEFS, [], MODIFIER_DEFS).find(p => p.id === '__grab__');
const builder = (character: ICharacter) => getPowerPLViolation({
  character, power: character.powers[0], powerDefs: POWER_DEFS, modifierDefs: MODIFIER_DEFS, powerLevel: 10,
});

describe('Deflect self-defense caps', () => {
  it.each([8, 12, 13, 21])('compares rank %i to the trade-off in both views', rank => {
    const h = hero('deflect', rank);
    const check = checks(h).find(c => c.rule === 'validation.deflectToughness')!;
    expect(check.terms).toEqual([rank, 8]);
    expect(Boolean(check.violation)).toBe(rank > 12);
    expect(builder(h)).toEqual(check.violation);
    h.validationRules = { ...h.validationRules, enforcePLLimits: false };
    expect(checks(h)).toEqual([]);
    expect(builder(h)).toBeNull();
  });

  it('does not add Protection from a mutually exclusive branch', () => {
    const h = hero('protection', 5);
    h.powers[0].alternateEffects.push({ id: 'ae', name: 'Shield', dynamic: false, notes: '', components: [component('deflect', 12)] });
    expect(checks(h).find(c => c.rule === 'validation.deflectToughness')?.terms).toEqual([12, 8]);
    expect(builder(h)).toBeNull();
  });
});

describe('contextual Grab', () => {
  it('adds Elongation to resistance only, with PL warnings under the sheet rule', () => {
    const h = hero('elongation', 4);
    expect(grab(h)).toMatchObject({ componentName: undefined, bonusValue: 8, effectRank: 12, resistance: 'Better of STR or Dodge DC 22' });
    expect(checks(h).find(c => c.warningId === '__grab__')?.violation).toBeNull();
    h.powers[0].components[0].ranks++;
    expect(checks(h).find(c => c.warningId === '__grab__')?.violation?.actual).toBe(21);
    h.validationRules = { ...h.validationRules, enforcePLLimits: false };
    expect(checks(h)).toEqual([]);
    expect(grab(h)?.effectRank).toBe(13);
    h.powerUsage = { 'power:p': { enabled: false } };
    expect(grab(h)).toBeUndefined();
    h.powerUsage = {};
    h.absentAbilities = ['str'];
    expect(grab(h)).toBeUndefined();
  });

  it('uses separate grab training and reuses the unarmed hit only for Fast Grab', () => {
    const h = hero('elongation', 2);
    h.skills = [{ skillId: 'close_combat', subtype: 'Unarmed', ranks: 4 }, { skillId: 'close_combat', subtype: 'Grab', ranks: 1 }];
    h.advantages = [{ advantageId: 'fast_grab', ranks: 1 }];
    expect(grab(h)?.bonusValue).toBe(9);
    expect(checks(h).find(c => c.warningId === '__fast_grab__')?.terms).toEqual([12, 10]);
  });

  it('uses optional Dexterity, limits the situational bonus and preserves escape notes', () => {
    const h = hero('extra-limbs', 7);
    h.advantages = ['grabbing_finesse', 'improved_hold', 'improved_grab'].map(advantageId => ({ advantageId, ranks: 1 }));
    expect(grab(h)?.effectRank).toBe(8);
    h.abilities.dex = 12;
    expect(grab(h)?.notes).toContain('All limbs +5 (DC 27)');
    expect(grab(h)?.notes).toContain('Not vulnerable');
    expect(grab(h)?.notes).toContain('Escape −5');
    expect(checks(h).find(c => c.warningId === '__grab__')?.terms).toEqual([8, 12]);
  });
});

describe('vehicle interpretations', () => {
  const vehicle: IVehicleResource = {
    id: 'v', type: 'vehicle', name: 'Car', createdAt: '', updatedAt: '', notes: '',
    ...getVehicleBaseTraits('huge'), size: 'huge', defense: 3, speed: 0, systems: [], features: [],
  };
  it('splits the Defense cost at zero while retaining the full price', () => {
    expect(getResourceCost(vehicle).total).toBe(7);
    expect(getResourceCostDetails(vehicle)).toEqual(expect.arrayContaining([
      { key: 'resources.defenseRecovery', cost: 2 }, { key: 'resources.defenseExtra', cost: 3 },
    ]));
    expect(vehicleAdvisories(vehicle, true)).toEqual(['resources.positiveDefense']);
    expect(vehicleAdvisories({ ...vehicle, defense: 0 }, true)).toEqual([]);
    expect(vehicleAdvisories(vehicle, false, true)).toEqual([]);
  });

  it('keeps declared contributions after applying the personal alternate discount', () => {
    const vehicles = [vehicle, { ...vehicle, id: 'b', defense: 0 }];
    const h = createDefaultCharacter({ resourceLinks: vehicles.map(({ id }) => ({
      id, resourceId: id, alternateSetId: 'group', contributionEP: 2, isFree: false,
    })) });
    const charges = getLinkedResourceCharges(h, vehicles);
    expect(charges.map(c => [c.link.contributionEP, c.charged])).toEqual([[2, 2], [2, 1]]);
    expect(vehicleAdvisories(vehicles[1], true, true)).toEqual(['resources.sharedAlternate']);
  });
});

it('derives new checks from existing power records after import without rewriting them', async () => {
  const h = hero('elongation', 4);
  h.powers[0].components.push(component('deflect', 13));
  const restored = await importCharacterJSON(new File([serializeCharacterJSON(h, 'en', [])], 'sheet.json', { type: 'application/json' }));
  expect(restored.powers[0].components.map(c => [c.effectId, c.ranks])).toEqual([['elongation', 4], ['deflect', 13]]);
  expect(grab(restored)?.effectRank).toBe(12);
  expect(builder(restored)?.actual).toBe(21);
});
