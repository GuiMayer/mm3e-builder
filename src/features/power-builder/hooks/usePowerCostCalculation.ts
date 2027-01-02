import { useSheetResources } from '../../../store/sheetScope';
import { useMemo } from 'react';
import { getPricingStrengthContext } from '../../../shared/lib/pricingStrength';
import type {
  ICharacterPower,
  ICharacter,
  IResource,
  IPowerEffect,
  IModifierDef,
  IValidationRules,
} from '../../../entities/types';
import {
  type ComponentCostBreakdown,
  validateAECost,
} from '../../../shared/lib/mathEngine';
import { deflectLimits } from '../../../shared/lib/deflectLimits';
import { validateAttackEffect } from '../../../shared/lib/validation';
import { getActiveValidationRules } from '../../../shared/lib/validationRules';
import { buildTargetedEffectProfiles } from '../../../shared/lib/offenseSummary';
import { createPowerPricingSelector } from '../powerBuilderModel';
import { SKILL_DEFS, MODIFIER_DEFS } from '../../../entities/gameDataLoaders';
import { getPowerSources } from '../../../shared/lib/powerUsage';
import type { PricingStrength } from '../../../shared/lib/strengthContributions';

/* ================================================
   usePowerCostCalculation Hook
   Encapsulates all cost calculation logic for PowerBuilder
   ================================================ */

interface UsePowerCostCalculationProps {
  power: ICharacterPower;
  powerDefs: IPowerEffect[];
  modifierDefs: IModifierDef[];
  powerLevel: number;
  validationRules?: Partial<IValidationRules>;
  character: ICharacter;
  attackBonusOverride?: number;
  pricingStrengthOverride?: PricingStrength;
}

interface ComponentCostResult {
  total: number;
  breakdown: ComponentCostBreakdown | null;
}

export function usePowerCostCalculation({
  power,
  powerDefs,
  modifierDefs,
  powerLevel,
  validationRules,
  character,
  attackBonusOverride,
  pricingStrengthOverride,
}: UsePowerCostCalculationProps) {
  const resources = useSheetResources(state => state.resources);
  const strength = useMemo(() => pricingStrengthOverride ?? getPricingStrengthContext(getPowerSources(character, resources).some(source => source.power.id === power.id)
    ? character : { ...character, powers: [...character.powers, power] }, resources), [character, power, resources, pricingStrengthOverride]);
  const selectPricing = useMemo(() => createPowerPricingSelector(powerDefs, modifierDefs, strength), [powerDefs, modifierDefs, strength]);
  const pricing = selectPricing(power);
  const componentCosts = pricing.components as ComponentCostResult[];
  const mainCost = pricing.mainCost;
  const arrayCost = pricing.arrayCost;
  const activationDiscount = pricing.activationDiscount;
  const adjustedArrayCost = pricing.adjustedArrayCost;
  const removableDiscount = pricing.removableDiscount;
  const totalCost = pricing.total;
  const equipmentEPCost = pricing.equipmentTotal;
  const aeCosts = useMemo(() => pricing.alternateEffects.map((alternateEffect) => alternateEffect.total), [pricing]);

  // Validate AE costs against main cost cap
  const aeValidations = useMemo(() => {
    const activeRules = getActiveValidationRules(validationRules);
    if (!activeRules.enforceAlternateEffectCap) {
      // When AE cap is disabled, all AEs are considered valid
      return aeCosts.map(() => ({ valid: true, overageBy: 0 }));
    }
    return aeCosts.map((cost) => validateAECost(cost, mainCost));
  }, [aeCosts, mainCost, validationRules]);

  const draft = useMemo(() => ({
    character, power, powerDefs, modifierDefs, resources, attackBonusOverride, powerLevel, validationRules,
  }), [character, power, powerDefs, modifierDefs, resources, attackBonusOverride, powerLevel, validationRules]);
  const profiles = useMemo(() => draftProfiles(draft), [draft]);
  // Circumstance bonuses affect the roll but must not trigger a PL warning.
  const attackProfiles = useMemo(() =>
    (character.traitModifiers?.length ? draftProfiles(draft, true) : profiles)
      .filter(profile => profile.requiresAttackCheck && profile.bonusValue !== null),
    [character.traitModifiers, draft, profiles]);
  const plViolation = useMemo(() => checkPowerPL(draft, profiles), [draft, profiles]);

  return {
    pricing,
    componentCosts,
    mainCost,
    arrayCost,
    activationDiscount,
    adjustedArrayCost,
    removableDiscount,
    totalCost,
    equipmentEPCost,
    aeCosts,
    aeValidations,
    plViolation,
    attackProfiles,
    pricingDiagnostics: pricing.diagnostics,
    strengthForBranch: (components: ICharacterPower['components']) => typeof strength === 'number' ? strength : strength(power, components),
  };
}

type DraftContext = UsePowerCostCalculationProps & { resources?: IResource[] };

function draftProfiles({ resources, character, power, powerDefs, modifierDefs, attackBonusOverride }: DraftContext, circumstances = false) {
  const ids = new Set([...power.components, ...power.alternateEffects.flatMap(item => item.components)].map(c => c.id));
  return buildTargetedEffectProfiles(
    { ...character, powers: [...character.powers.filter(item => item.id !== power.id), power] },
    powerDefs, SKILL_DEFS, [], modifierDefs.length ? modifierDefs : MODIFIER_DEFS,
    undefined, resources, circumstances, true,
  ).filter(profile => profile.sourceType === 'power' && profile.componentId && ids.has(profile.componentId))
    .map(profile => attackBonusOverride === undefined || !profile.requiresAttackCheck ? profile : {
      ...profile, bonusValue: attackBonusOverride, bonus: `${attackBonusOverride >= 0 ? '+' : ''}${attackBonusOverride}`,
      bonusBreakdown: `PL ${attackBonusOverride}`, fixedAttack: true,
    });
}

export function getPowerPLViolation(draft: DraftContext) {
  return checkPowerPL(draft, draftProfiles(draft));
}

function checkPowerPL({ validationRules, powerLevel, character, power, resources }: DraftContext, profiles: ReturnType<typeof draftProfiles>) {
  if (!getActiveValidationRules(validationRules ?? character.validationRules).enforcePLLimits) return null;
  if ([power, ...power.alternateEffects].some(branch => branch.components.some(c => c.effectId === 'deflect'))) {
    const preview = { ...character, powers: [...character.powers.filter(p => p.id !== power.id), power] };
    const exceeded = deflectLimits(preview, resources, powerLevel, power.id).find(item => item.violation);
    if (exceeded) return exceeded.violation;
  }
  for (const profile of profiles) {
    if (!profile.causesResistance) continue;
    const rank = profile.effectRank;
    if (rank === null) continue;
    const label = profile.name || profile.componentName || 'Power';
    if (!profile.requiresAttackCheck) {
      if (rank <= powerLevel) continue;
      return {
        rule: 'pl.attack',
        formula: `${label} [no attack roll]: rank ${rank} > PL ${powerLevel}`,
        actual: rank,
        limit: powerLevel,
      };
    }

    const attackBonus = profile.bonusValue ?? 0;
    const violation = validateAttackEffect(attackBonus, rank, powerLevel);
    if (violation) {
      return {
        ...violation,
        formula: `${label}: ${attackBonus} + ${rank} = ${attackBonus + rank} > ${powerLevel * 2}`,
      };
    }
  }

  return null;
}
