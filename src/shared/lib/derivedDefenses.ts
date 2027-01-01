import type { AbilityKey, ICharacter, IDefenses, IPowerEffect, IResource } from '../../entities/types';
import { getEffectiveAbilityRank, getUnavailableDefenseAbility } from './abilityRanks';
import { calcInitiativeBonus, calcToughnessBonus } from './mathEngine';
import { getPowerSources, resolvePowerUsage } from './powerUsage';
import { circumstanceBonus, resolveTraitState } from './traitValues';
import { enhancedImpervious } from './enhancedTraits';
import { personalRanks } from './strengthContributions';

type DefensiveCharacter = Pick<ICharacter, 'abilities' | 'absentAbilities' | 'powers' | 'advantages' | 'equipment' | 'resourceLinks'> & Partial<ICharacter>;
const defenseBases: Record<keyof IDefenses, AbilityKey> = { dodge: 'agl', parry: 'fgt', fortitude: 'sta', will: 'awe' };

export function getPurchasedDefenseTotal(character: Pick<DefensiveCharacter, 'abilities' | 'defenses' | 'absentAbilities'>, defense: keyof IDefenses): number | null {
  if (getUnavailableDefenseAbility(defense, character.absentAbilities)) return null;
  return getEffectiveAbilityRank(character.abilities, character.absentAbilities, defenseBases[defense]) + (character.defenses?.[defense] ?? 0);
}

/** Only carried equipment applies to its wearer. Vehicle/HQ defenses belong to the item. */
export function deriveCharacterDefenses(character: DefensiveCharacter, powerDefs: IPowerEffect[], resources: IResource[] = []) {
  const state = character.defenses && character.skills ? resolveTraitState(character as ICharacter, resources) : undefined;
  const effective = state?.character ?? character;
  const sources = getPowerSources(character, resources).flatMap(source => {
    const usage = resolvePowerUsage(source, character.powerUsage?.[source.key]);
    return usage.personal ? [{ ...source, power: { ...source.power, components: usage.components } }] : [];
  });
  const equipment = sources.filter(source => source.equipment).map(source => source.power);
  const personalPowers = sources.filter(source => !source.equipment).map(source => source.power);
  const natural = calcToughnessBonus(personalPowers, effective.advantages, powerDefs);
  let armor = { bonus: 0, breakdown: [] as string[] };
  for (const item of equipment) {
    const candidate = calcToughnessBonus([item], [], powerDefs);
    if (candidate.bonus > armor.bonus) armor = candidate;
  }
  // Equipment bonuses do not stack with one another or power/advantage bonuses.
  const toughness = armor.bonus > natural.bonus ? armor : natural;
  // Re-evaluate the best remaining source instead of subtracting the advantage from armor.
  const withoutRoll = effective.advantages.some(a => a.advantageId === 'defensive_roll' && a.ranks > 0)
    ? Math.max(armor.bonus, calcToughnessBonus(personalPowers, effective.advantages.filter(a => a.advantageId !== 'defensive_roll'), powerDefs).bonus)
    : toughness.bonus;
  const growthToughness = effective.absentAbilities.includes('sta') ? state?.growth ?? 0 : 0;
  const toughnessBonus = toughness.bonus + growthToughness;
  const toughnessBreakdown = [...toughness.breakdown];
  if (growthToughness) toughnessBreakdown.push(`Growth ${growthToughness}`);
  const impervious = Math.max(0,...sources.flatMap(source=>source.power.components.filter(enhancedImpervious).map(personalRanks)));
  const agility = getEffectiveAbilityRank(effective.abilities, effective.absentAbilities, 'agl');
  let initiative = calcInitiativeBonus(agility, effective.advantages, personalPowers, powerDefs);
  for (const item of equipment) {
    const candidate = calcInitiativeBonus(agility, [], [item], powerDefs);
    if (candidate.total > initiative.total) initiative = candidate;
  }
  return {
    defensiveRollLoss: toughness.bonus - withoutRoll,
    toughnessBonus,
    toughnessTotal: getEffectiveAbilityRank(effective.abilities, effective.absentAbilities, 'sta') + toughnessBonus,
    toughnessBreakdown: impervious ? [...toughnessBreakdown, `Impervious Toughness ${impervious}`] : toughnessBreakdown,
    initiativeTotal: initiative.total,
    initiativeBreakdown: initiative.breakdown,
    dodgeTotal: getPurchasedDefenseTotal(effective, 'dodge'),
    parryTotal: getPurchasedDefenseTotal(effective, 'parry'),
    fortitudeTotal: getPurchasedDefenseTotal(effective, 'fortitude'),
    willTotal: getPurchasedDefenseTotal(effective, 'will'),
    dodgeCircumstance: circumstanceBonus(character, { kind: 'defense', key: 'dodge' }, 'active-defense'),
    parryCircumstance: circumstanceBonus(character, { kind: 'defense', key: 'parry' }, 'active-defense'),
  };
}
