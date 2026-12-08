import type { ICharacter, ICharacterPower, ICharacterPowerComponent, IResource, IPowerUsage } from '../../entities/types';
import { MODIFIER_DEFS, POWER_DEFS } from '../../entities/gameDataLoaders';
import { calculateComponentPricing, calculatePowerPricing } from './mathEngine';
import { getResourcePowers } from './resourcePowers';
import { getActiveAlternateEquipmentLink, getAlternateEquipmentSets, isDeviceResource } from './resourceCalculations';
import { resolveEffectiveDuration } from './effectParameters';
import { getCharacterStrength } from './componentRanks';
import { pricingStrengthForSources, type PricingStrength } from './strengthContributions';
import { equipmentPowerUsageKey, resourcePowerUsageKey } from './powerUsageKeys';

export type UsageCharacter = Pick<ICharacter, 'powers' | 'equipment' | 'resourceLinks' | 'powerUsage' | 'abilities' | 'absentAbilities'>;
export interface PowerSource {
  key: string; power: ICharacterPower; name: string; equipment: boolean;
  personal: boolean; resource?: IResource;
  alternateEquipmentActive?: boolean;
  pricingStrength?: PricingStrength;
}
export function getPowerSources(character: UsageCharacter, resources: readonly IResource[] = []): PowerSource[] {
  const linkedIds = new Set(character.resourceLinks?.map(link => link.resourceId));
  const groupedLinks = new Set<NonNullable<UsageCharacter['resourceLinks']>[number]>();
  const alternateEquipment = new Map<string, boolean>();
  for (const group of getAlternateEquipmentSets(character.resourceLinks, resources).values()) {
    if (group.length < 2) continue;
    const active = getActiveAlternateEquipmentLink(group);
    for (const link of group) {
      groupedLinks.add(link);
      alternateEquipment.set(link.resourceId, link === active || alternateEquipment.get(link.resourceId) === true);
    }
  }
  for (const link of character.resourceLinks ?? []) {
    if (!groupedLinks.has(link) && alternateEquipment.has(link.resourceId)) alternateEquipment.set(link.resourceId, true);
  }
  const sources: PowerSource[] = [
    ...character.powers.map(power => ({ key: `power:${power.id}`, power, name: power.name, equipment: false, personal: true })),
    ...(character.equipment ?? []).map(power => ({ key: equipmentPowerUsageKey(power.id), power, name: power.name, equipment: true, personal: true })),
    ...resources.filter(resource => linkedIds.has(resource.id)).flatMap(resource => getResourcePowers(resource).map(({ power }) => ({
      key: resourcePowerUsageKey(resource.id, power.id), power, resource, name: `${resource.name} · ${power.name}`,
      alternateEquipmentActive: alternateEquipment.get(resource.id),
      equipment: !isDeviceResource(resource), personal: resource.type !== 'vehicle' && resource.type !== 'headquarters',
    }))),
  ];
  return sources.map(source => {
    const resource = source.resource;
    const context = resource?.type === 'vehicle' || resource?.type === 'headquarters'
      ? sources.filter(item => item.resource?.id === resource.id).map(item => ({ ...item, personal: true, equipment: false }))
      : sources;
    const natural = resource?.type === 'vehicle' ? resource.strength : resource?.type === 'headquarters' ? 0 : getCharacterStrength(character);
    return { ...source, pricingStrength: (power, components) => character.absentAbilities.includes('str') && source.personal ? 0
      : pricingStrengthForSources(natural, context, power, components) };
  });
}
export function isPermanentComponent(component: ICharacterPowerComponent): boolean {
  const effect = POWER_DEFS.find(def => def.id === component.effectId);
  return !!effect && resolveEffectiveDuration(effect.duration, component, { effect, modifierDefs: MODIFIER_DEFS }).value === 'permanent';
}
export function powerBranches(power: ICharacterPower) {
  return [{ id: 'base', name: power.name, dynamic: !!power.baseDynamic, components: power.components },
    ...power.alternateEffects.map(alternate => ({ ...alternate }))];
}
export function resolvePowerUsage(source: PowerSource, usage: IPowerUsage = {}) {
  const branches = powerBranches(source.power);
  const branch = branches.find(item => item.id === (usage.branchId ?? 'base'));
  const warnings: { key: string; params?: Record<string, string | number> }[] = [];
  if (!branch) warnings.push({ key: 'traits.invalidBranch', params: { name: source.name } });
  const personal = usage.recipient ? usage.recipient === 'character' : source.personal;
  let components: ICharacterPowerComponent[] = [];
  let requestedCost: number | undefined;
  if (branch && source.alternateEquipmentActive !== false) {
    if (branch.dynamic) {
      // Allocate the selected branch first, then spend the remaining pool on other branches.
      const dynamicBranches = usage.allocations ? [branch, ...branches.filter(item => item.dynamic && item !== branch)] : [branch];
      components = dynamicBranches.flatMap(item => item.components.flatMap(component => {
        const requested = usage.allocations ? usage.allocations[component.id] ?? 0 : component.ranks;
        if (requested > component.ranks) warnings.push({ key: 'traits.rankAllocation', params: { name: source.name } });
        const ranks = Math.min(component.ranks, Math.max(0, requested));
        return ranks > 0 ? [{ ...component, ranks }] : [];
      }));
      requestedCost = allocationCost(source, components);
      const budget = calculatePowerPricing(source.power, POWER_DEFS, MODIFIER_DEFS, source.pricingStrength).mainCost;
      if (requestedCost > budget) {
        warnings.push({ key: 'traits.arrayBudget', params: { name: source.name, cost: requestedCost, budget } });
        components = fitAllocationToBudget(source, components, budget);
      }
    } else components = branch.components;
  }
  if (usage.enabled === false) components = components.filter(isPermanentComponent);
  return { components, personal, warnings, branchId: branch?.id ?? 'base', requestedCost };
}

/** Allocation preview uses the same component prices and base pool as the rules resolver. */
export function powerAllocationSummary(source: PowerSource, usage: IPowerUsage = {}) {
  const allocation = resolvePowerUsage({ ...source, alternateEquipmentActive: true }, { ...usage, enabled: true });
  return {
    cost: allocation.requestedCost ?? allocationCost(source, allocation.components),
    budget: calculatePowerPricing(source.power, POWER_DEFS, MODIFIER_DEFS, source.pricingStrength).mainCost,
  };
}

function allocationCost(source: PowerSource, components: ICharacterPowerComponent[]): number {
  const strength = typeof source.pricingStrength === 'function'
    ? source.pricingStrength(source.power, components)
    : source.pricingStrength ?? 0;
  return components.reduce((sum, component) => {
    const effect = POWER_DEFS.find(definition => definition.id === component.effectId);
    return sum + (effect ? calculateComponentPricing(component, effect, MODIFIER_DEFS, strength).total : 0);
  }, 0);
}

function fitAllocationToBudget(source: PowerSource, requested: ICharacterPowerComponent[], budget: number): ICharacterPowerComponent[] {
  const accepted: ICharacterPowerComponent[] = [];
  for (const component of requested) {
    let affordable = 0;
    let upper = component.ranks;
    while (affordable < upper) {
      const ranks = affordable + Math.ceil((upper - affordable) / 2);
      if (allocationCost(source, [...accepted, { ...component, ranks }]) <= budget) affordable = ranks;
      else upper = ranks - 1;
    }
    if (affordable > 0) accepted.push({ ...component, ranks: affordable });
  }
  return accepted;
}
