import { useSheetResources } from '../../store/sheetScope';
import { useMemo } from 'react';
import { useActiveCharacter } from './useActiveCharacter';
import { useValidationRules } from './useValidationRules';
import { ADVANTAGE_DEFS, POWER_DEFS, SKILL_DEFS, MODIFIER_DEFS } from '../../entities/gameDataLoaders';
import { deflectLimits } from '../lib/deflectLimits';
import { deriveCharacterDefenses } from '../lib/derivedDefenses';
import { buildTargetedEffectProfiles } from '../lib/offenseSummary';
import {
  validateDefenseCap,
  validateAttackEffect,
  validateSkillCap,
  validateLuckAdvantage,
  type CharacterValidationNotice,
  type PLViolation,
} from '../lib/validation';
import { getActiveValidationRules } from '../lib/validationRules';
import type { ICharacter, IResource, ISkillDef, IValidationRules } from '../../entities/types';
import { collectAbsentAbilityWarnings } from '../lib/abilityValidation';
import { useLocalizedData } from './useLocalizedData';
import { getEffectiveAbilityRank } from '../lib/abilityRanks';
import { hasEideticMemory } from '../lib/skillEligibility';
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
export interface LimitCheck {
  group: 'defenses' | 'targeted' | 'skills' | 'advantages';
  target: string;
  warningId?: string;
  label?: string;
  rule: string;
  terms: number[];
  limit: number;
  origin?: string;
  violation?: PLViolation | null;
}

export function usePLValidation(): CharacterValidationNotice[] {
  return useSheetAudit().notices;
}

export function useSheetAudit() {
  const { character: original } = useActiveCharacter();
  const validationRules = useValidationRules();
  const resources = useSheetResources((state) => state.resources);
  const skillDefs = useLocalizedData(SKILL_DEFS);

  return useMemo(
    () => collectSheetAudit(original, resources, skillDefs, validationRules),
    [original, resources, skillDefs, validationRules],
  );
}

export function collectCharacterValidationNotices(...args: Parameters<typeof collectSheetAudit>) {
  return collectSheetAudit(...args).notices;
}

export function collectSheetAudit(
  original: ICharacter,
  resources: IResource[],
  skillDefs: ISkillDef[],
  validationRules?: Partial<IValidationRules>,
) {
  const checks: LimitCheck[] = [];
  const activeRules = getActiveValidationRules(validationRules ?? original.validationRules);
  const notices: CharacterValidationNotice[] = collectAbsentAbilityWarnings(original, skillDefs, activeRules);
  if (!activeRules.enforcePLLimits) return { notices, checks };

  const character = effectiveTraitCharacter(original, resources);
  const pl = character.header.powerLevel;
  const { dodgeTotal, parryTotal, fortitudeTotal, willTotal, toughnessTotal, toughnessBreakdown } =
    deriveCharacterDefenses(original, POWER_DEFS, resources);

  const defenseOrigin = (
    base: 'agl' | 'fgt' | 'sta' | 'awe',
    key: keyof ICharacter['defenses'],
    total: number | null,
  ) =>
    total === null
      ? '—'
      : base.toUpperCase() + ' ' + character.abilities[base] + ' + ' + character.defenses[key] + ' = ' + total;
  const toughness = [
    'STA ' + getEffectiveAbilityRank(character.abilities, character.absentAbilities, 'sta'),
    ...toughnessBreakdown,
  ].join(' · ');
  for (const result of deflectLimits(original, resources)) {
    checks.push({ group: 'defenses', target: result.target, warningId: result.id,
      rule: 'validation.deflectToughness', label: result.name, terms: result.terms,
      limit: result.limit, violation: result.violation, origin: 'Deflect + Toughness' });
  }
  const dodgeCheck = validateDefenseCap(dodgeTotal, toughnessTotal, pl, 'validation.dodgeToughness', ['Dodge', 'Toughness']);
  if (dodgeCheck) {
    checks.push({
      group: 'defenses',
      target: dodgeTotal === null ? 'defense-toughness' : 'defense-dodge',
      warningId: 'defense-dodge',
      rule: 'validation.dodgeToughness',
      terms: dodgeCheck.terms,
      limit: dodgeCheck.limit,
      origin: defenseOrigin('agl', 'dodge', dodgeTotal) + ' / ' + toughness,
      violation: dodgeCheck.violation,
    });
  }
  const parryCheck = validateDefenseCap(parryTotal, toughnessTotal, pl, 'validation.parryToughness', ['Parry', 'Toughness']);
  if (parryCheck) {
    checks.push({
      group: 'defenses',
      target: parryTotal === null ? 'defense-toughness' : 'defense-parry',
      warningId: 'defense-parry',
      rule: 'validation.parryToughness',
      terms: parryCheck.terms,
      limit: parryCheck.limit,
      origin: defenseOrigin('fgt', 'parry', parryTotal) + ' / ' + toughness,
      violation: parryCheck.violation,
    });
  }
  const fortWillCheck = validateDefenseCap(fortitudeTotal, willTotal, pl, 'validation.fortitudeWill', ['Fortitude', 'Will']);
  if (fortWillCheck) {
    checks.push({
      group: 'defenses',
      target: fortitudeTotal === null ? 'defense-will' : 'defense-fortitude',
      warningId: 'defense-fortitude',
      rule: 'validation.fortitudeWill',
      terms: fortWillCheck.terms,
      limit: fortWillCheck.limit,
      origin: defenseOrigin('sta', 'fortitude', fortitudeTotal) + ' / ' + defenseOrigin('awe', 'will', willTotal),
      violation: fortWillCheck.violation,
    });
  }

  // ── Targeted effects (powers, equipment, AEs, manual and unarmed) ───────
  // The sheet, PDF and validation consume this same mechanical derivation.
  const profiles = buildTargetedEffectProfiles(
    original,
    POWER_DEFS,
    skillDefs,
    [],
    MODIFIER_DEFS,
    undefined,
    resources,
    false,
    true,
  );
  for (const profile of profiles) {
    if (!profile.causesResistance || profile.effectRank === null) continue;
    const label = profile.name || profile.componentName || 'Targeted effect';
    const displayName =
      profile.sourceName && label === profile.sourceName + ' — ' + profile.sourceName ? profile.sourceName : label;

    const profilePL = profile.resourcePL ?? pl;
    const rank = profile.effectRank;
    const bonus = profile.bonusValue ?? 0;
    const attack = profile.requiresAttackCheck;
    const v = attack ? validateAttackEffect(bonus, rank, profilePL) : null;
    const violation = v
      ? { ...v, formula: label + ': ' + v.formula }
      : !attack && rank > profilePL
        ? {
            rule: 'validation.resistedEffect',
            formula: 'validation.resistedEffectFormula',
            params: { effect: label, rank, powerLevel: profilePL },
            actual: rank,
            limit: profilePL,
          }
        : null;
    checks.push({
      group: 'targeted',
      target: 'offense-' + (profile.id === '__fast_grab__' ? '__grab__' : profile.id),
      // The final slice boundary varies with ranks; it is not a new warning.
      warningId: profile.sourceType === 'manual' ? profile.id : profile.id.replace(/:\d+$/, ''),
      label: displayName,
      rule: attack ? 'validation.attackDamage' : 'validation.resistedEffect',
      terms: attack ? [bonus, rank] : [rank],
      limit: attack ? profilePL * 2 : profilePL,
      violation,
      origin: [profile.sourceName, profile.bonusBreakdown].filter(Boolean).join(' · '),
    });
  }

  // ── Skill caps (ALL skills follow PL+10 per official rules) ──────
  // Official M&M 3e rule (Hero's Handbook p.24):
  // "Your hero's total modifier with any skill cannot exceed the series power level +10."
  // Note: The book does NOT distinguish between combat and non-combat skills.
  const jack = character.advantages.some(a => a.advantageId === 'jack_of_all_trades' && a.ranks > 0);
  const memory = hasEideticMemory(character.advantages);
  const skillEntries = [
    ...character.skills,
    ...skillDefs
      .filter((def) => (!def.trainedOnly || jack || (memory && def.id === 'expertise')) && !character.skills.some((entry) => entry.skillId === def.id))
      .map((def) => ({ skillId: def.id, ranks: 0, subtype: null })),
  ];
  for (const skillEntry of skillEntries) {
    const def = skillDefs.find((d) => d.id === skillEntry.skillId);
    if (!def) continue;

    const check = calculateSkillCheck(character, skillEntry, def, resources, { includeCircumstances: false });
    if (check.unavailable) continue;
    const totalBonusRanks = check.ranks + check.other + (check.advantage ?? 0);
    const v = validateSkillCap(check.ability, totalBonusRanks, pl);

    const label = skillEntry.subtype ? `${def.name}: ${skillEntry.subtype}` : def.name;
    checks.push({
      group: 'skills',
      warningId: JSON.stringify([skillEntry.skillId, skillEntry.subtype ?? '']),
      target: character.skills.includes(skillEntry)
        ? `skill-${skillEntry.skillId}-${skillEntry.subtype ?? ''}`
        : 'ability-' + def.baseAbility,
      label,
      rule: 'validation.skill',
      terms: [check.ability, check.ranks, check.other, check.advantage ?? 0],
      limit: pl + 10,
      origin: def.baseAbility.toUpperCase(),
      violation: v && {
        ...v,
        formula: `${label}: ${check.ability} + ${check.ranks} + ${check.other} + ${check.advantage ?? 0} = ${check.total} > ${pl + 10}`,
      },
    });
  }

  // The same cap applies when active powers grant extra ranks. Improved Critical
  // has a separate ceiling for each attack, unlike Daze or Precise Attack.
  for (const def of ADVANTAGE_DEFS) {
    const limit = def.maxRank;
    if (!limit) continue;
    const totals = new Map<string, number>();
    for (const entry of character.advantages.filter(a => a.advantageId === def.id)) {
      const key = def.id === 'improved_critical' ? entry.subtype?.trim().toLowerCase() ?? '' : '';
      totals.set(key, (totals.get(key) ?? 0) + entry.ranks);
    }
    for (const [subtype, actual] of totals) {
      if (actual <= limit) continue;
      const label = subtype ? def.name + ' · ' + subtype : def.name;
      const rule = 'diagnostic.advLimit';
      checks.push({
        group: 'advantages', target: 'adv-' + def.id, warningId: def.id + ':' + subtype,
        label, rule, terms: [actual], limit,
        violation: { rule, actual, limit, formula: label + ' ' + actual + ' > ' + limit },
      });
    }
  }

  // ── Luck advantage validation ─────────────────────────────────
  const luckRanks = character.advantages.reduce((sum, a) => sum + (a.advantageId === 'luck' ? a.ranks : 0), 0);
  if (luckRanks) {
    checks.push({
      group: 'advantages',
      target: 'adv-luck',
      rule: 'validation.luckAdvantage',
      terms: [luckRanks],
      limit: Math.floor(pl / 2),
      violation: validateLuckAdvantage(luckRanks, pl),
    });
  }
  for (const { violation } of checks) if (violation) notices.push({ ...violation, severity: 'warning' });
  return { checks, notices };
}
