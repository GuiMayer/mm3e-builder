import type {
  IAppliedModifier,
  ICharacterPowerComponent,
  IModifierDef,
  IPowerEffect,
} from '../../entities/types';

export type ModifierResolutionSource =
  | 'generic'
  | 'power-specific'
  | 'missing';

export interface ModifierResolution {
  definition: IModifierDef | undefined;
  source: ModifierResolutionSource;
  /** Legacy data may omit the source marker for an ID shared by both catalogs. */
  ambiguous: boolean;
}

/**
 * Resolves an applied modifier in the context of its effect.
 *
 * The source marker was added after the original character format. Legacy
 * entries therefore keep the historical generic-first behavior when an ID is
 * shared, while unique power-specific modifiers are recovered automatically.
 */
export function resolveModifierDefinition(
  applied: IAppliedModifier,
  effectDef: IPowerEffect,
  genericModifierDefs: readonly IModifierDef[]
): ModifierResolution {
  const generic = genericModifierDefs.find(
    (definition) => definition.id === applied.modifierId
  );
  const powerSpecific = [...effectDef.extras, ...effectDef.flaws].find(
    (definition) => definition.id === applied.modifierId
  );

  if (applied.isPowerSpecific === true) {
    return {
      definition: powerSpecific,
      source: powerSpecific ? 'power-specific' : 'missing',
      ambiguous: false,
    };
  }

  if (applied.isPowerSpecific === false) {
    return {
      definition: generic,
      source: generic ? 'generic' : 'missing',
      ambiguous: false,
    };
  }

  if (generic) {
    return {
      definition: generic,
      source: 'generic',
      ambiguous: powerSpecific !== undefined,
    };
  }

  return {
    definition: powerSpecific,
    source: powerSpecific ? 'power-specific' : 'missing',
    ambiguous: false,
  };
}

export function getModifierDefinitionsForEffect(
  effectDef: IPowerEffect,
  genericModifierDefs: readonly IModifierDef[]
): IModifierDef[] {
  return [...genericModifierDefs, ...effectDef.extras, ...effectDef.flaws];
}

const AFFECTS_OTHERS_MODIFIER_IDS = new Set([
  'affects_others',
  'affects_others_insubstantial',
  'affects_others_leaping',
  'affects_others_variable',
]);
const ATTACK_MODIFIER_IDS = new Set([
  'attack',
  'attack_insubstantial',
  'attack_morph',
]);

export function isAffectsOthersModifier(modifierId: string): boolean {
  return AFFECTS_OTHERS_MODIFIER_IDS.has(modifierId);
}

export function isAttackModifier(modifierId: string): boolean {
  return ATTACK_MODIFIER_IDS.has(modifierId);
}

/** Teleport uses its rank for travel distance but is explicitly eligible for Attack. */
export function canConvertToAttack(effect: IPowerEffect): boolean {
  return effect.range === 'personal' || effect.id === 'teleport';
}

export function componentBaseAction(effect: IPowerEffect, component: ICharacterPowerComponent) {
  return canConvertToAttack(effect) && component.modifiers.some(m => isAttackModifier(m.modifierId))
    ? 'standard' : effect.action;
}
