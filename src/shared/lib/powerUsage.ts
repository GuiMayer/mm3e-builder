import type { ICharacter, ICharacterPower, ICharacterPowerComponent, IResource, IPowerUsage, IVariableReserve } from '../../entities/types';
import { MODIFIER_DEFS, POWER_DEFS } from '../../entities/gameDataLoaders';
import { calculateComponentPricing, calculatePowerPricing } from './mathEngine';
import { getResourcePowers } from './resourcePowers';
import { getActiveAlternateEquipmentLink, getAlternateEquipmentSets, isDeviceResource } from './resourceCalculations';
import { resolveEffectiveAction, resolveEffectiveDuration } from './effectParameters';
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
function resolveBasePowerUsage(source: PowerSource, usage: IPowerUsage = {}) {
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
  if (usage.enabled === false) components = source.power.activation ? [] : components.filter(isPermanentComponent);
  return { components, personal, warnings, branchId: branch?.id ?? 'base', requestedCost };
}

const variableEffect = POWER_DEFS.find(effect => effect.id === 'variable')!;
const variableParameters = { effect: variableEffect, modifierDefs: MODIFIER_DEFS };

export function getVariableConfigurationPrice(source: PowerSource, configuration: ICharacterPower) {
  return calculatePowerPricing(configuration, POWER_DEFS, MODIFIER_DEFS, source.pricingStrength);
}

export function containsVariable(power: ICharacterPower): boolean {
  return powerBranches(power).some(branch => branch.components.some(component => component.effectId === 'variable'));
}

function resolveVariableConfiguration(source: PowerSource, configuration: ICharacterPower, budget: number, branchId = 'base') {
  if (containsVariable(configuration)) return;
  const price = getVariableConfigurationPrice(source, configuration);
  if (price.total > budget || price.diagnostics.length) return;
  if (branchId !== 'base') {
    const index = configuration.alternateEffects.findIndex(branch => branch.id === branchId);
    if (index < 0 || price.alternateEffects[index].total > price.mainCost) return;
  }
  const { components } = resolveBasePowerUsage({ ...source, power: configuration, alternateEquipmentActive: true }, { branchId });
  return { configuration, branchId, components, spent: price.total };
}

export function resolveVariableReserves(source: PowerSource, usage: IPowerUsage = {}, base = resolveBasePowerUsage(source, usage)) {
  return powerBranches(source.power).flatMap(branch => branch.components.filter(component => component.effectId === 'variable').map(component => {
    const selection = usage.variable?.[component.id];
    const configurations = selection?.configurations ?? [];
    const allocated = base.components.find(entry => entry.id === component.id);
    const budget = (allocated?.ranks ?? component.ranks) * 5;
    const duration = resolveEffectiveDuration(variableEffect.duration, component, variableParameters).value;
    const action = resolveEffectiveAction(variableEffect.action, component, variableParameters).value;
    const available = !!allocated && allocated.ranks > 0 && base.personal && duration !== 'permanent'
      && !component.modifiers.some(modifier => modifier.options?.affectsOnlyOthers === true);
    const saved = available ? configurations.find(configuration => configuration.id === selection?.activeId) : undefined;
    const snapshot = saved && selection?.appliedConfiguration?.id === saved.id ? selection.appliedConfiguration : saved;
    const applied = snapshot && resolveVariableConfiguration(source, snapshot, budget, selection?.branchId);
    return { component, configurations, active: applied?.configuration, activeBranch: applied?.branchId,
      components: applied?.components ?? [], spent: applied?.spent ?? 0, budget, available, action, duration };
  }));
}

export function resolvePowerUsage(source: PowerSource, usage: IPowerUsage = {}) {
  const base = resolveBasePowerUsage(source, usage);
  if (!usage.variable) return base;
  const grants = resolveVariableReserves(source, usage, base).flatMap(reserve => reserve.components);
  return { ...base, components: [...base.components, ...grants] };
}

export function getActiveVariableAllocations(character: ICharacter, resources: readonly IResource[] = []) {
  if (!Object.values(character.powerUsage ?? {}).some(usage => usage.variable)) return [];
  return getPowerSources(character, resources).flatMap(source => {
    const usage = character.powerUsage?.[source.key];
    if (!usage?.variable) return [];
    return resolveVariableReserves(source, usage).flatMap(reserve =>
      reserve.active ? [{ ...reserve, active: reserve.active, source }] : []);
  });
}

export function withVariableReserve(character: ICharacter, sourceKey: string, componentId: string, reserve: IVariableReserve) {
  const usage = character.powerUsage?.[sourceKey];
  return {
    ...character.powerUsage,
    [sourceKey]: { ...usage, variable: { ...usage?.variable, [componentId]: reserve } },
  };
}

export function applyVariableConfiguration(source: PowerSource, usage: IPowerUsage, componentId: string, configurationId: string, branchId = 'base'): IVariableReserve | undefined {
  const previous = usage.variable?.[componentId];
  const selected = previous?.configurations.find(configuration => configuration.id === configurationId);
  if (!previous || !selected) return;
  const next = { ...previous, activeId: configurationId, appliedConfiguration: selected, branchId };
  const preview = { ...usage, variable: { ...usage.variable, [componentId]: next } };
  return resolveVariableReserves(source, preview).find(reserve => reserve.component.id === componentId)?.active ? next : undefined;
}

/** An allocation lost through a branch switch, unlink or shutdown needs to be applied again. */
export function clearUnavailableVariableAllocations(character: ICharacter, resources: readonly IResource[]): ICharacter {
  const selections = Object.entries(character.powerUsage ?? {}).filter(([, usage]) =>
    Object.values(usage.variable ?? {}).some(reserve => reserve.activeId !== undefined));
  if (!selections.length) return character;
  const sources = getPowerSources(character, resources);
  let next = character;
  for (const [key, usage] of selections) {
    const source = sources.find(item => item.key === key);
    const active = new Set(source ? resolveVariableReserves(source, usage).filter(reserve => reserve.active).map(reserve => reserve.component.id) : []);
    for (const [componentId, reserve] of Object.entries(usage.variable ?? {})) {
      if (!reserve.activeId || active.has(componentId)) continue;
      next = { ...next, powerUsage: withVariableReserve(next, key, componentId, { configurations: reserve.configurations }) };
    }
  }
  return next;
}

/** Allocation preview uses the same component prices and base pool as the rules resolver. */
export function powerAllocationSummary(source: PowerSource, usage: IPowerUsage = {}) {
  const allocation = resolveBasePowerUsage({ ...source, alternateEquipmentActive: true }, { ...usage, enabled: true });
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
