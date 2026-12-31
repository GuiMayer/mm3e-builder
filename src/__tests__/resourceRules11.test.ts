import { describe, expect, it } from 'vitest';
import { createDefaultCharacter } from '../entities/characterDefaults';
import { ADVANTAGE_DEFS, MODIFIER_DEFS, POWER_DEFS, SKILL_DEFS } from '../entities/gameDataLoaders';
import type { ICharacterPower, IHeadquartersResource, IResource } from '../entities/types';
import { collectSheetAudit } from '../shared/hooks/usePLValidation';
import { buildTargetedEffectProfiles } from '../shared/lib/offenseSummary';
import { createCharacterPointSummarySelector } from '../shared/lib/pointSummary';
import { getResourcePowerWarnings } from '../shared/lib/resourceWarnings';
import { DEFAULT_VALIDATION_RULES, SANDBOX_VALIDATION_RULES } from '../shared/lib/validationRules';

const base = { id: 'r', name: 'Base', createdAt: '', updatedAt: '', notes: '' };
const link = { id: 'link', resourceId: 'r', isFree: false };
function power(ranks = 10, effectId = 'damage'): ICharacterPower {
  return { id: 'p', name: 'Power', notes: '', alternateEffects: [],
    components: [{ id: 'c', ranks, effectId, modifiers: [] }] };
}
function hq(p: ICharacterPower, powerLevel = 10): IHeadquartersResource {
  return { ...base, type: 'headquarters', size: 'small', toughness: 6, features: [], effects: [p],
    powerLevel, effectSettings: { p: { kind: 'defense-system', target: 'resource' } } };
}
function profiles(sheet: ReturnType<typeof createDefaultCharacter>, resources: IResource[]) {
  return buildTargetedEffectProfiles(sheet, POWER_DEFS, SKILL_DEFS, ADVANTAGE_DEFS, MODIFIER_DEFS, undefined, resources)
    .filter(p => p.sourceType === 'resource');
}

describe('Wave 11 resource rules', () => {
  it.each([[10,5,10,false],[5,10,6,true]] as const)('uses HQ PL %i instead of owner PL %i', (level, owner, ranks, violation) => {
    const sheet = createDefaultCharacter({ resourceLinks: [link] });
    sheet.header.powerLevel = owner;
    const resources = [hq(power(ranks), level)];
    const result = collectSheetAudit(sheet, resources, SKILL_DEFS, DEFAULT_VALIDATION_RULES);
    const check = result.checks.find(c => c.group === 'targeted' && c.label?.includes('Base'));
    expect(check?.limit).toBe(2 * level);
    expect(!!check?.violation).toBe(violation);
    expect(collectSheetAudit(sheet, resources, SKILL_DEFS, SANDBOX_VALIDATION_RULES).checks).toHaveLength(0);
  });

  it('counts active grants, invalidates cached EP and prevents self-funding', () => {
    const p = power(1, 'enhanced-trait');
    p.activation = 'move';
    p.components[0].variableCostOption = 'Enhanced Advantage';
    p.components[0].fieldValues = { enhancedAdvantageId: 'equipment' };
    const sheet = createDefaultCharacter({ powers: [p], advantages: [{ advantageId: 'equipment', ranks: 1 }] });
    const select = createCharacterPointSummarySelector(POWER_DEFS, MODIFIER_DEFS);
    const resources: IResource[] = [];
    expect(select(sheet, resources).equipmentEPLimit).toBe(10);
    expect(select({ ...sheet, powerUsage: { 'power:p': { enabled: false } } }, resources).equipmentEPLimit).toBe(5);
    expect(select({ ...sheet, powers: [], equipment: [p] }, resources).equipmentEPLimit).toBe(5);
    expect(select({ ...sheet, advantages: [] }, resources).equipmentEPLimit).toBe(5);
  });

  it('retains inactive device purchases and PL checks', () => {
    const p = power();
    p.activation = 'move';
    p.removable = 'removable';
    const resources: IResource[] = [{ ...base, type: 'gadget', costMode: 'device', power: p }];
    const sheet = createDefaultCharacter({ resourceLinks: [link] });
    const select = createCharacterPointSummarySelector(POWER_DEFS, MODIFIER_DEFS);
    const cost = select(sheet, resources);
    expect(profiles(sheet, resources)[0].inactive).toBeFalsy();
    sheet.powerUsage = { 'resource:r:p': { enabled: false } };
    expect(profiles(sheet, resources)[0].inactive).toBe(true);
    expect(cost.resourcePPUsed).toBe(7);
    expect(select(sheet, resources).totalSpent).toBe(cost.totalSpent);
    expect(collectSheetAudit(sheet, resources, SKILL_DEFS, DEFAULT_VALIDATION_RULES).checks.some(c => c.label?.includes('Base'))).toBe(true);
  });

  it('keeps only the selected vehicle ready to roll', () => {
    const vehicles: IResource[] = ['a','b'].map(id => ({ ...base, id, type: 'vehicle', size: 'medium',
      strength: 0, speed: 2, toughness: 5, defense: 0, features: [], systems: [power()] }));
    const sheet = createDefaultCharacter({ resourceLinks: vehicles.map(({ id }) => ({ ...link, id,
      resourceId: id, alternateSetId: 'set', alternateActive: id === 'b' })) });
    expect(profiles(sheet, vehicles).map(p => !!p.inactive)).toEqual([true, false]);
  });

  it.each([
    ['variable','affects_others_variable',{},false],
    ['insubstantial','affects_others_insubstantial',{},false],
    ['protection','affects_others',{ affectsOnlyOthers: true },true],
    ['protection','affects_others',{ affectedRanks: 1 },true],
  ] as const)('checks HQ full coverage for %s %s %j', (effect, modifierId, options, warn) => {
    const p = power(2, effect);
    p.components[0].modifiers.push({ modifierId, options, ranks: 1, isPowerSpecific: effect !== 'protection' });
    const resource = hq(p);
    resource.effectSettings = { p: { kind: 'effect', target: 'both' } };
    expect(getResourcePowerWarnings(resource, p, createDefaultCharacter()).some(w => w.key === 'resources.hq.targetWarning')).toBe(warn);
  });
});
