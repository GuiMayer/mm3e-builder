import type { IAppliedModifier, ICharacter, ICharacterPowerComponent, IPowerEffect } from '../../entities/types';
import { getEffectiveAbilityRank, isStrengthBasedDamage } from './abilityRanks';

export function getAffectedRanks(modifier: IAppliedModifier): number | undefined {
  return modifier.affectedRanks
    ?? (typeof modifier.options?.affectedRanks === 'number' ? modifier.options.affectedRanks : undefined);
}

export function getCharacterStrength(character: Pick<ICharacter, 'abilities' | 'absentAbilities'>): number {
  return getEffectiveAbilityRank(character.abilities, character.absentAbilities, 'str');
}

export function getComponentEffectRanks(component: ICharacterPowerComponent, strength = 0): number {
  return component.ranks + (isStrengthBasedDamage(component) ? strength : 0);
}

/** Fixed packages represent the selected option's ranks even in sheets saved with ranks: 1. */
export function getFixedPackageRanks(effect: IPowerEffect | undefined, optionName: string | undefined): number | undefined {
  if (effect?.variableCost?.costType !== 'flat') return undefined;
  const option = effect.variableCost.options.find(item => item.name === optionName);
  return option ? option.cost / (effect.baseCost > 0 ? effect.baseCost : 1) : undefined;
}

export function displayRanks(component: ICharacterPowerComponent, effect?: IPowerEffect): number {
  return getFixedPackageRanks(effect, component.variableCostOption) ?? component.ranks;
}

/** Boundaries of prefix modifiers, shared by prices and mechanical profiles. */
export function getRankBoundaries(modifiers: readonly IAppliedModifier[], ranks: number): number[] {
  if (ranks <= 0) return [];
  return [...new Set([
    ...modifiers.map(getAffectedRanks).filter((value): value is number =>
      value !== undefined && value > 0 && value < ranks),
    ranks,
  ])].sort((a, b) => a - b);
}
