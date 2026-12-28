import type { IValidationRules } from '../../entities/types';
import { getActiveValidationRules } from './validationRules';
export const sections = [
  {
    title: 'limits',
    keys: ['enforcePLLimits', 'enforcePPBudget', 'enforceMinimumAbilityScore', 'enforceEquipmentPPLimit'],
  },
  {
    title: 'powers',
    keys: ['enforceAlternateEffectCap', 'enforceDuplicateModifiers', 'enforceAfflictionProgression'],
  },
  { title: 'skills', keys: ['enforceTrainedOnlySkills', 'enforceAbsentAbilityRestrictions'] },
] as const;
export const keys = sections.flatMap((group) => [...group.keys]);
export type Key = (typeof keys)[number];
export const enabled = (rules: IValidationRules, key: Key) =>
  rules[key] || (key === 'enforceAbsentAbilityRestrictions' && rules.enforceSkillAbilityRequirements);

export function ruleDifferences(sheet?: Partial<IValidationRules>, defaults?: Partial<IValidationRules>) {
  const a = getActiveValidationRules(sheet ?? defaults);
  const b = getActiveValidationRules(defaults);
  return keys.filter(
    (key) =>
      a[key] !== b[key] ||
      (key === 'enforceAbsentAbilityRestrictions' &&
        a.enforceSkillAbilityRequirements !== b.enforceSkillAbilityRequirements),
  );
}
