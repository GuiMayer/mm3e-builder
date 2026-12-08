import { useMemo } from 'react';
import { useActiveCharacter } from './useActiveCharacter';
import { useAppStore } from '../../store/appStore';
import { POWER_DEFS, SKILL_DEFS, MODIFIER_DEFS } from '../../entities/gameDataLoaders';
import { deriveCharacterDefenses } from '../lib/derivedDefenses';
import { buildTargetedEffectProfiles } from '../lib/offenseSummary';
import {
  validateDodgeToughness,
  validateParryToughness,
  validateFortitudeWill,
  validateAttackEffect,
  validateSkillCap,
  validateLuckAdvantage,
  type CharacterValidationNotice,
  type PLViolation,
} from '../lib/validation';
import { getActiveValidationRules } from '../lib/validationRules';
import { useResourcesStore } from '../../store/resourcesStore';
import type { ICharacter, IResource, ISkillDef, IValidationRules } from '../../entities/types';
import { collectAbsentAbilityWarnings } from '../lib/abilityValidation';
import { useLocalizedData } from './useLocalizedData';
import { effectiveTraitCharacter } from '../lib/traitValues';
import { calculateSkillCheck } from '../lib/skillCheck';

/**
 * Hook that returns current character validation notices in real time.
 *
 * Validates (per M&M 3e Hero's Handbook p.24-25):
 * - Dodge + Toughness <= PL×2   (real Toughness: STA + Protection + Defensive Roll)
 * - Parry + Toughness <= PL×2
 * - Fortitude + Will  <= PL×2
 * - Attack-type power components: attackBonus + rank <= PL×2
 * - ALL skills (including Close Combat / Ranged Combat): total <= PL+10
 * - Luck advantage: ranks <= PL÷2 (rounded down)
 */
export function usePLValidation(): CharacterValidationNotice[] {
  const { character: original } = useActiveCharacter();
  const validationRules = useAppStore((s) => s.validationRules);
  const resources = useResourcesStore((state) => state.resources);
  const skillDefs = useLocalizedData(SKILL_DEFS);

  return useMemo(
    () => collectCharacterValidationNotices(original, resources, skillDefs, validationRules),
    [original, resources, skillDefs, validationRules]
  );
}

export function collectCharacterValidationNotices(
  original: ICharacter,
  resources: IResource[],
  skillDefs: ISkillDef[],
  validationRules?: Partial<IValidationRules>,
): CharacterValidationNotice[] {
  const activeRules = getActiveValidationRules(validationRules);
  const notices: CharacterValidationNotice[] = collectAbsentAbilityWarnings(
    original,
    skillDefs,
    activeRules
  );
  if (!activeRules.enforcePLLimits) return notices;

  const character = effectiveTraitCharacter(original, resources);
  const pl = character.header.powerLevel;
  const { dodgeTotal, parryTotal, fortitudeTotal, willTotal, toughnessTotal } = deriveCharacterDefenses(original, POWER_DEFS, resources);

  const violations: PLViolation[] = [];

  const v1 = validateDodgeToughness(dodgeTotal ?? 0, toughnessTotal, pl);
  if (v1) violations.push(v1);

  const v2 = validateParryToughness(parryTotal ?? 0, toughnessTotal, pl);
  if (v2) violations.push(v2);

  const v3 = validateFortitudeWill(fortitudeTotal ?? 0, willTotal ?? 0, pl);
  if (v3) violations.push(v3);

  // ── Targeted effects (powers, equipment, AEs, manual and unarmed) ───────
  // The sheet, PDF and validation consume this same mechanical derivation.
  const profiles = buildTargetedEffectProfiles(original, POWER_DEFS, skillDefs, [], MODIFIER_DEFS, undefined, resources, false);
  for (const profile of profiles) {
    if (!profile.causesResistance || profile.effectRank === null) continue;
    const label = profile.name || profile.componentName || 'Targeted effect';

    if (!profile.requiresAttackCheck) {
      if (profile.effectRank > pl) {
        violations.push({
          rule: 'validation.resistedEffect',
          formula: 'validation.resistedEffectFormula',
          params: { effect: label, rank: profile.effectRank, powerLevel: pl },
          actual: profile.effectRank,
          limit: pl,
        });
      }
      continue;
    }

    const attackBonus = profile.bonusValue ?? 0;
    const violation = validateAttackEffect(attackBonus, profile.effectRank, pl);
    if (violation) {
      violations.push({
        ...violation,
        formula: `${label}: ${attackBonus} + ${profile.effectRank} = ${attackBonus + profile.effectRank} > ${pl * 2}`,
      });
    }
  }

  // ── Skill caps (ALL skills follow PL+10 per official rules) ──────
  // Official M&M 3e rule (Hero's Handbook p.24):
  // "Your hero's total modifier with any skill cannot exceed the series power level +10."
  // Note: The book does NOT distinguish between combat and non-combat skills.
  const skillEntries = [...character.skills, ...skillDefs.filter(def => !def.trainedOnly && !character.skills.some(entry => entry.skillId === def.id))
    .map(def => ({ skillId: def.id, ranks: 0, subtype: null }))];
  for (const skillEntry of skillEntries) {
    const def = skillDefs.find((d) => d.id === skillEntry.skillId);
    if (!def) continue;

    const check = calculateSkillCheck(character, skillEntry, def, resources, { includeCircumstances: false });
    const totalBonusRanks = check.ranks + check.other + (check.advantage ?? 0);
    const v = validateSkillCap(check.ability, totalBonusRanks, pl);

    if (v) {
      const label = skillEntry.subtype
        ? `${def.name}: ${skillEntry.subtype}`
        : def.name;
      violations.push({
        ...v,
        formula: `${label}: ${check.ability} + ${check.ranks} + ${check.other} + ${check.advantage ?? 0} = ${check.total} > ${pl + 10}`,
      });
    }
  }

  // ── Luck advantage validation ─────────────────────────────────
  const luckAdvantage = character.advantages.find((a) => a.advantageId === 'luck');
  if (luckAdvantage) {
    const v = validateLuckAdvantage(luckAdvantage.ranks, pl);
    if (v) violations.push(v);
  }

  return [...notices, ...violations.map(violation => ({ ...violation, severity: 'warning' as const }))];
}
