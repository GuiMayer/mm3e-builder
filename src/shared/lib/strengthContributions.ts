import { getAffectedRanks } from './componentRanks';
import type { ICharacterPower, ICharacterPowerComponent } from '../../entities/types';
import { liftingOnly } from './enhancedTraits';
import { isAffectsOthersModifier, isAttackModifier } from './rulesCatalog';

/** A numeric value is an explicit Strength; a resolver supplies branch context. */
export type PricingStrength = number | ((power: ICharacterPower, components: ICharacterPowerComponent[]) => number);

export interface StrengthSource {
  power: ICharacterPower;
  personal: boolean;
  equipment: boolean;
}

// Partial modifiers cover a prefix. Overlapping recipient-only prefixes do not stack.
export function personalRanks(component: ICharacterPowerComponent): number {
  let excluded = 0;
  for (const modifier of component.modifiers) {
    const { modifierId, options } = modifier;
    const attack = isAttackModifier(modifierId)
      && !(modifierId === 'attack_insubstantial' && options?.attackIncludesSelf === true);
    if (attack || (isAffectsOthersModifier(modifierId) && options?.affectsOnlyOthers === true)) {
      excluded = Math.max(excluded, getAffectedRanks(modifier) ?? component.ranks);
    }
  }
  return Math.max(0, component.ranks - excluded);
}

export function affectsOnlyOthers(component: ICharacterPowerComponent): boolean {
  return personalRanks(component) === 0;
}

export function enhancedStrength(components: readonly ICharacterPowerComponent[]): number {
  return components.reduce((sum, component) => sum + (
    !liftingOnly(component) && component.effectId === 'enhanced-trait'
      && component.enhancedTarget?.kind === 'ability' && component.enhancedTarget.key === 'str'
      ? personalRanks(component) : 0
  ), 0);
}

/** Purchase prices are independent of usage, but mutually exclusive branches never stack. */
export function pricingStrengthForSources(
  natural: number,
  sources: readonly StrengthSource[],
  power?: ICharacterPower,
  components?: ICharacterPowerComponent[],
): number {
  let own = 0;
  let gear = 0;
  for (const source of sources) {
    if (!source.personal) continue;
    const bonus = power && components && source.power.id === power.id
      ? enhancedStrength(components)
      : Math.max(0, enhancedStrength(source.power.components), ...source.power.alternateEffects.map(branch => enhancedStrength(branch.components)));
    if (source.equipment) gear = Math.max(gear, bonus);
    else own += bonus;
  }
  if (power && components && !sources.some(source => source.power.id === power.id)) own += enhancedStrength(components);
  return natural + Math.max(own, gear);
}
