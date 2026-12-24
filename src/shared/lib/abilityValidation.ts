import type {
  AbilityKey,
  ICharacter,
  ISkillDef,
  IValidationRules,
} from '../../entities/types';
import type { CharacterValidationNotice } from './validation';
import { MODIFIER_DEFS, POWER_DEFS } from '../../entities/gameDataLoaders';
import { getUnavailableDefenseAbility, isStrengthBasedDamage } from './abilityRanks';
import { componentRequiresFighting } from './offenseSummary';

const DEFENSE_BASES: Array<{
  defense: keyof ICharacter['defenses'];
  ability: AbilityKey;
}> = [
  { defense: 'dodge', ability: 'agl' },
  { defense: 'parry', ability: 'fgt' },
  { defense: 'fortitude', ability: 'sta' },
  { defense: 'will', ability: 'awe' },
];

/** Collect optional, non-blocking warnings caused by absent abilities. */
export function collectAbsentAbilityWarnings(
  character: ICharacter,
  skillDefs: ISkillDef[],
  rules: IValidationRules
): CharacterValidationNotice[] {
  const absent = new Set(character.absentAbilities);
  const warnings: CharacterValidationNotice[] = [];

  if (rules.enforceSkillAbilityRequirements) {
    for (const skill of character.skills) {
      if (skill.ranks <= 0) continue;
      const definition = skillDefs.find((candidate) => candidate.id === skill.skillId);
      if (!definition || !absent.has(definition.baseAbility)) continue;

      warnings.push({
        rule: 'validation.absentAbility',
        formula: 'validation.skillUsesAbsentAbility',
        sourceId: JSON.stringify([skill.skillId, skill.subtype ?? '']),
        params: {
          skill: skill.subtype
            ? `${definition.name}: ${skill.subtype}`
            : definition.name,
          ability: definition.baseAbility.toUpperCase(),
        },
        severity: 'warning',
      });
    }
  }

  if (rules.enforceAbsentAbilityRestrictions) {
    for (const { defense, ability } of DEFENSE_BASES) {
      const unavailableAbility = getUnavailableDefenseAbility(defense, character.absentAbilities) ?? (absent.has(ability) ? ability : undefined);
      if (character.defenses[defense] <= 0 || !unavailableAbility) continue;
      warnings.push({
        rule: 'validation.absentAbility',
        formula: `validation.absentDefense.${defense}`,
        params: { ability: unavailableAbility.toUpperCase() },
        severity: 'warning',
      });
    }

    if (absent.has('str') || absent.has('fgt')) {
      for (const power of [...character.powers, ...(character.equipment ?? [])]) {
        const groups = [
          { id: power.id, name: power.name, components: power.components },
          ...(power.alternateEffects ?? []).map((alternate) => ({
            id: alternate.id,
            name: alternate.name || power.name,
            components: alternate.components,
          })),
        ];

        for (const group of groups) {
          if (absent.has('str') && group.components.some(isStrengthBasedDamage)) {
            warnings.push({
              rule: 'validation.absentAbility',
              formula: 'validation.strengthBasedDamageUsesAbsentStrength',
              sourceId: group.id,
              params: { power: group.name || 'Damage' },
              severity: 'warning',
            });
          }
          if (absent.has('fgt') && group.components.some(component => {
            const effect = POWER_DEFS.find(definition => definition.id === component.effectId);
            return effect && componentRequiresFighting(effect, component, MODIFIER_DEFS);
          })) {
            warnings.push({
              rule: 'validation.absentAbility',
              formula: 'validation.closeAttackUsesAbsentFighting',
              sourceId: group.id,
              params: { power: group.name || power.name },
              severity: 'warning',
            });
          }
        }
      }
    }
  }

  return warnings;
}
