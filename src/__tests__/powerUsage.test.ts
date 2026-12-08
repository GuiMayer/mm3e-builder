import { describe, expect, it } from 'vitest';
import { getPowerSources, powerAllocationSummary, resolvePowerUsage } from '../shared/lib/powerUsage';
import { calculatePowerPricing } from '../shared/lib/mathEngine';
import { POWER_DEFS, MODIFIER_DEFS } from '../entities/gameDataLoaders';
import type { PowerSource } from '../shared/lib/powerUsage';
import { createDefaultCharacter } from '../entities/characterDefaults';
import { effectiveTraitCharacter } from '../shared/lib/traitValues';
import type { ICharacterPowerComponent, IResource } from '../entities/types';
import { getLinkedResourceCharges } from '../shared/lib/resourceCalculations';

const source: PowerSource = { key: 'power:p', name: 'Array', equipment: false, personal: true, power: { id: 'p', name: 'Array', notes: '', components: [
  { id: 'str', effectId: 'enhanced-trait', ranks: 5, modifiers: [], enhancedTarget: { kind: 'ability', key: 'str' } },
  { id: 'linked', effectId: 'enhanced-trait', ranks: 2, modifiers: [], enhancedTarget: { kind: 'defense', key: 'dodge' } },
], alternateEffects: [{ id: 'ae', name: 'Speed', dynamic: false, notes: '', components: [{ id: 'agl', effectId: 'enhanced-trait', ranks: 5, modifiers: [], enhancedTarget: { kind: 'ability', key: 'agl' } }] }] } };
describe('power usage', () => {
  it('defaults to base, keeps Linked effects together, and switches to one alternate', () => {
    expect(resolvePowerUsage(source).components.map(item => item.id)).toEqual(['str', 'linked']);
    expect(resolvePowerUsage(source, { branchId: 'ae' }).components.map(item => item.id)).toEqual(['agl']);
    expect(resolvePowerUsage(source, { branchId: 'unknown' }).components).toEqual([]);
  });
  it('requires dynamic allocation and diagnoses the canonical pool without changing purchase costs', () => {
    const dynamic = { ...source, power: { ...source.power, baseDynamic: true, alternateEffects: source.power.alternateEffects.map(ae => ({ ...ae, dynamic: true })) } };
    const price = calculatePowerPricing(dynamic.power, POWER_DEFS, MODIFIER_DEFS).total;
    const usage = resolvePowerUsage(dynamic, { allocations: { str: 2, agl: 2 } });
    expect(usage.components.map(item => item.ranks)).toEqual([2, 2]);
    expect(usage.warnings).toEqual([]);
    expect(resolvePowerUsage(dynamic, { allocations: { str: 5, linked: 2, agl: 5 } }).warnings[0].key).toBe('traits.arrayBudget');
    expect(calculatePowerPricing(dynamic.power, POWER_DEFS, MODIFIER_DEFS).total).toBe(price);
  });
  it('keeps a dynamic 4 PP pool within budget even when 8 PP are requested', () => {
    const base = { ...source.power.components[0], ranks: 2 };
    const alternate = source.power.alternateEffects[0];
    const dynamic: PowerSource = { ...source, power: {
      ...source.power, baseDynamic: true, components: [base],
      alternateEffects: [{ ...alternate, dynamic: true, components: [{ ...alternate.components[0], ranks: 2 }] }],
    } };
    const usage = { allocations: { str: 2, agl: 2 } };
    expect(powerAllocationSummary(dynamic, usage)).toEqual({ cost: 8, budget: 4 });
    expect(resolvePowerUsage(dynamic, usage)).toMatchObject({
      components: [expect.objectContaining({ id: 'str', ranks: 2 })],
      warnings: [expect.objectContaining({ key: 'traits.arrayBudget', params: { name: 'Array', cost: 8, budget: 4 } })],
    });
    expect(resolvePowerUsage(dynamic, { ...usage, branchId: 'ae' }).components).toEqual([
      expect.objectContaining({ id: 'agl', ranks: 2 }),
    ]);
    const character = createDefaultCharacter({ powers: [dynamic.power], powerUsage: { [dynamic.key]: usage } });
    expect(effectiveTraitCharacter(character).abilities).toMatchObject({ str: 2, agl: 0 });
    expect(resolvePowerUsage(dynamic, { allocations: { str: 1, agl: 2 } }).components).toEqual([
      expect.objectContaining({ id: 'str', ranks: 1 }), expect.objectContaining({ id: 'agl', ranks: 1 }),
    ]);
  });
  it('caps a selected dynamic alternate even before editing its allocations', () => {
    const alternate = source.power.alternateEffects[0];
    const dynamic: PowerSource = { ...source, power: {
      ...source.power, baseDynamic: true, components: [{ ...source.power.components[0], ranks: 2 }],
      alternateEffects: [{ ...alternate, dynamic: true }],
    } };
    expect(powerAllocationSummary(dynamic, { branchId: 'ae' })).toEqual({ cost: 10, budget: 4 });
    expect(resolvePowerUsage(dynamic, { branchId: 'ae' })).toMatchObject({
      components: [expect.objectContaining({ id: 'agl', ranks: 2 })],
      warnings: [expect.objectContaining({ key: 'traits.arrayBudget', params: { name: 'Array', cost: 10, budget: 4 } })],
    });
  });
  it('applies only the active item in each Alternate Equipment group and keeps EP charges unchanged', () => {
    const makeGear = (item: ICharacterPowerComponent): IResource => ({
      id: item.id, name: item.id, type: 'gear', notes: '', createdAt: '', updatedAt: '',
      power: { id: item.id, name: item.id, components: [{ ...item, ranks: 2 }], alternateEffects: [], notes: '' },
    });
    const resources = [makeGear(source.power.components[0]), makeGear(source.power.alternateEffects[0].components[0])];
    const links = resources.map(item => ({ id: item.id, resourceId: item.id, isFree: false, alternateSetId: 'gear' }));
    const character = createDefaultCharacter({ resourceLinks: links });
    expect(getLinkedResourceCharges(character, resources).map(charge => charge.charged)).toEqual([4, 1]);
    expect(getPowerSources(character, resources).map(item => item.alternateEquipmentActive)).toEqual([true, false]);
    expect(effectiveTraitCharacter(character, resources).abilities).toMatchObject({ str: 2, agl: 0 });

    const switched = { ...character, resourceLinks: [links[0], { ...links[1], alternateActive: true }] };
    expect(getLinkedResourceCharges(switched, resources).map(charge => charge.charged)).toEqual([4, 1]);
    expect(effectiveTraitCharacter(switched, resources).abilities).toMatchObject({ str: 0, agl: 2 });
    expect(effectiveTraitCharacter({ ...switched, resourceLinks: [links[0]] }, resources).abilities).toMatchObject({ str: 2, agl: 0 });
    const independentlyLinked = { ...switched, resourceLinks: [
      ...switched.resourceLinks, { id: 'independent', resourceId: 'str', isFree: true },
    ] };
    expect(effectiveTraitCharacter(independentlyLinked, resources).abilities).toMatchObject({ str: 2, agl: 2 });
  });
  it('keeps permanent enhancements active and resource recipient choices explicit', () => {
    const permanent = { ...source, power: { ...source.power, alternateEffects: [], components: [{ ...source.power.components[0], modifiers: [{ modifierId: 'permanent_enhanced_trait', ranks: 1, isPowerSpecific: true }] }] } };
    expect(resolvePowerUsage(permanent, { enabled: false }).components).toHaveLength(1);
    expect(resolvePowerUsage({ ...source, personal: false }).personal).toBe(false);
    expect(resolvePowerUsage({ ...source, personal: false }, { recipient: 'character' }).personal).toBe(true);
  });
});
