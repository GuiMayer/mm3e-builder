import type { ICharacter, IResource, ITraitTarget } from '../../entities/types';
import { SKILL_DEFS } from '../../entities/gameDataLoaders';
import { getPowerSources, resolvePowerUsage } from './powerUsage';
import { traitTargetKey } from './traitTargets';
import { enhancedAdvantage, enhancedImpervious, liftingOnly } from './enhancedTraits';
import { getAffectedRanks } from './componentRanks';
import { personalRanks } from './strengthContributions';

export interface TraitContribution {
  target: ITraitTarget; key: string; sourceKey: string; name: string;
  componentId: string; powerId: string; ranks: number; equipment: boolean;
}
const emptyResources: IResource[] = [];
const projected = new WeakSet<ICharacter>();
const originals = new WeakMap<ICharacter, ICharacter>();
const cache = new WeakMap<ICharacter, { signature: string; result: ReturnType<typeof calculateTraitState> }>();

function calculateTraitState(character: ICharacter, resources: readonly IResource[]) {
  const contributions: TraitContribution[] = [];
  const advantages: { advantageId: string; subtype: string | null; ranks: number; equipment: boolean; sourceKey: string }[] = [];
  const warnings: { key: string; params?: Record<string, string | number> }[] = [];
  let growth = 0;
  let shrinking = 0;
  let shrinkingPenalty = 0;
  for (const source of getPowerSources(character, resources)) {
    const usage = resolvePowerUsage(source, character.powerUsage?.[source.key]);
    warnings.push(...usage.warnings);
    if (!usage.personal) continue;
    for (const component of usage.components) {
      const ranks = personalRanks(component);
      if (!ranks) continue;
      if (component.effectId === 'growth') growth = Math.max(growth, ranks);
      if (component.effectId === 'shrinking') {
        const normal = component.modifiers.find(mod => mod.modifierId === 'normal_strength');
        const covered = normal ? getAffectedRanks(normal) ?? component.ranks : 0;
        // Personal ranks are the suffix left after a partial Attack or Affects Only Others.
        const penalty = Math.min(ranks, Math.max(0, component.ranks - covered));
        if (ranks > shrinking || (ranks === shrinking && penalty < shrinkingPenalty)) {
          shrinking = ranks;
          shrinkingPenalty = penalty;
        }
      }
      if (component.effectId === 'luck-control') {
        for (const extra of component.modifiers) {
          if (extra.modifierId === 'luck_advantage') {
            advantages.push({ advantageId: 'luck', subtype: null, ranks: extra.ranks, equipment: source.equipment, sourceKey: source.key });
          }
        }
      }
      if (component.effectId !== 'enhanced-trait') continue;
      const advantage = enhancedAdvantage(component);
      if (advantage) { advantages.push({ ...advantage, ranks, equipment: source.equipment, sourceKey: source.key }); continue; }
      if (liftingOnly(component)) continue;
      if (enhancedImpervious(component)) continue;
      const target = component.enhancedTarget;
      if (!target && component.fieldValues?.enhancedScope === 'manual') continue;
      if (!target) { warnings.push({ key: 'traits.missingTarget', params: { name: source.name } }); continue; }
      if (target.kind === 'ability' && character.absentAbilities.includes(target.key)) { warnings.push({ key: 'traits.absentTarget', params: { name: source.name } }); continue; }
      if (target.kind === 'skill') {
        const definition = SKILL_DEFS.find(def => def.id === target.skillId);
        if (!definition || (definition.subtyped && !target.subtype?.trim())) { warnings.push({ key: 'traits.invalidTarget', params: { name: source.name } }); continue; }
      }
      contributions.push({ target, key: traitTargetKey(target), sourceKey: source.key, name: source.name, componentId: component.id, powerId: source.power.id, ranks, equipment: source.equipment });
    }
  }
  const values = new Map<string, number>();
  for (const key of new Set(contributions.map(item => item.key))) {
    const own = contributions.filter(item => item.key === key && !item.equipment).reduce((sum, item) => sum + item.ranks, 0);
    const gear = new Map<string, number>();
    contributions.filter(item => item.key === key && item.equipment).forEach(item => gear.set(item.sourceKey, (gear.get(item.sourceKey) ?? 0) + item.ranks));
    // Equipment contributions use the strongest source, preserving the existing stacking policy.
    values.set(key, Math.max(own, ...gear.values()));
  }
  const result: ICharacter = { ...character, abilities: { ...character.abilities }, defenses: { ...character.defenses }, skills: character.skills.map(skill => ({ ...skill })), advantages: character.advantages.map(advantage => ({ ...advantage })) };
  for (const key of new Set(advantages.map(item => JSON.stringify([item.advantageId, item.subtype])))) {
    const entries = advantages.filter(item => JSON.stringify([item.advantageId, item.subtype]) === key);
    const own = entries.filter(item => !item.equipment).reduce((sum, item) => sum + item.ranks, 0);
    const gear = new Map<string, number>();
    entries.filter(item => item.equipment).forEach(item => gear.set(item.sourceKey, (gear.get(item.sourceKey) ?? 0) + item.ranks));
    const ranks = Math.max(own, ...gear.values());
    const first = entries[0];
    const bought = result.advantages.find(item => item.advantageId === first.advantageId && (item.subtype ?? null) === first.subtype);
    if (bought) bought.ranks += ranks;
    else result.advantages.push({ advantageId: first.advantageId, subtype: first.subtype, ranks });
  }
  for (const target of contributions.map(item => item.target).filter((item, index, all) => all.findIndex(other => traitTargetKey(other) === traitTargetKey(item)) === index)) {
    const bonus = values.get(traitTargetKey(target)) ?? 0;
    if (target.kind === 'ability') result.abilities[target.key] += bonus;
    else if (target.kind === 'defense' && target.key !== 'toughness') result.defenses[target.key] += bonus;
    else if (target.kind === 'skill') {
      const skill = result.skills.find(entry => entry.skillId === target.skillId && (entry.subtype ?? null) === (target.subtype ?? null));
      if (skill) skill.ranks += bonus;
      else result.skills.push({ skillId: target.skillId, subtype: target.subtype ?? null, ranks: bonus });
    }
  }
  if (growth || shrinking) {
    if (!result.absentAbilities.includes('str')) result.abilities.str += growth - Math.floor(shrinkingPenalty / 4);
    if (!result.absentAbilities.includes('sta')) result.abilities.sta += growth;
    const activeDefenseAdjustment = Math.floor(shrinking / 2) - Math.ceil(growth / 2);
    result.defenses.dodge += activeDefenseAdjustment;
    result.defenses.parry += activeDefenseAdjustment;
    for (const [skillId, adjustment] of [
      ['stealth', shrinking - growth],
      ['intimidation', Math.floor(growth / 2) - Math.floor(shrinkingPenalty / 2)],
    ] as const) {
      if (!adjustment) continue;
      const skill = result.skills.find(entry => entry.skillId === skillId && !entry.subtype);
      if (skill) skill.otherBonus = (skill.otherBonus ?? 0) + adjustment;
      else result.skills.push({ skillId, subtype: null, ranks: 0, otherBonus: adjustment });
    }
  }
  projected.add(result);
  originals.set(result, character);
  return { character: result, values, contributions, warnings, growth };
}
/** Read-only projection. Purchased ranks and serialized character data stay unchanged. */
export function resolveTraitState(character: ICharacter, resources: readonly IResource[] = emptyResources) {
  character = originals.get(character) ?? character;
  const signature = JSON.stringify([character, resources]);
  const previous = cache.get(character);
  if (previous?.signature === signature) return previous.result;
  const result = calculateTraitState(character, resources);
  cache.set(character, { signature, result });
  return result;
}
export function effectiveTraitCharacter(character: ICharacter, resources: readonly IResource[] = emptyResources): ICharacter {
  return projected.has(character) ? character : resolveTraitState(character, resources).character;
}

/** Re-evaluate from purchased traits when previewing a different branch. */
export function effectiveTraitsForPowerBranch(
  character: ICharacter,
  sourceKey: string,
  branchId: string,
  resources: readonly IResource[],
  alternateEquipment?: { selectedId: string; linkIds: ReadonlySet<string> },
): ICharacter {
  const original = originals.get(character) ?? character;
  const usage = original.powerUsage?.[sourceKey];
  if (!alternateEquipment && !usage?.allocations && (usage?.branchId ?? 'base') === branchId) return effectiveTraitCharacter(character, resources);
  return effectiveTraitCharacter({
    ...original,
    powerUsage: { ...original.powerUsage, [sourceKey]: { ...usage, branchId, allocations: undefined } },
    resourceLinks: alternateEquipment
      ? original.resourceLinks?.map(link => alternateEquipment.linkIds.has(link.id)
        ? { ...link, alternateActive: link.id === alternateEquipment.selectedId } : link)
      : original.resourceLinks,
  }, resources);
}
export function circumstanceBonus(character: Pick<ICharacter, 'traitModifiers'>, target: ITraitTarget, scope: 'check' | 'active-defense' = 'check'): number {
  const key = traitTargetKey(target);
  return (character.traitModifiers ?? []).filter(item => item.active && item.scope === scope && traitTargetKey(item.target) === key).reduce((sum, item) => sum + item.value, 0);
}
