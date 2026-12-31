import { getAffectedRanks } from './componentRanks';
import type { RuleDiagnostic } from './diagnostics';
/* ================================================
   Modifier Validation — M&M 3e Rules Enforcement
   Validates modifier combinations, ranks, and PL limits.
   Reference: Hero's Handbook p.137-140, Modifiers p.187+
   ================================================ */

import type {
  IAppliedModifier,
  IModifierDef,
  ICharacterPowerComponent,
  IPowerEffect,
} from '../../entities/types';
import type { IValidationRules } from '../../entities/types';
import { resolveModifierDefinition } from './rulesCatalog';

export interface ModifierViolation extends RuleDiagnostic {
  type: 'incompatible' | 'duplicate_modifier' | 'max_ranks' | 'accurate_pl_cap' | 'power_specific';
  modifierId: string;
  isPowerSpecific?: boolean;
  message: string;
  severity: 'error' | 'warning';
  reference?: string;  // Page reference from official book
}

interface PairedModifier {
  applied: IAppliedModifier;
  definition: IModifierDef | undefined;
  isPowerSpecific?: boolean;
}

function validatePairedIncompatibleModifiers(entries: PairedModifier[]): ModifierViolation[] {
  const violations: ModifierViolation[] = [];
  const appliedIds = new Set(entries.map((entry) => entry.applied.modifierId));
  const seenPairs = new Set<string>();

  for (const { applied, definition: def, isPowerSpecific } of entries) {
    if (!def || !def.incompatibleWith || def.incompatibleWith.length === 0) continue;

    for (const incompatibleId of def.incompatibleWith) {
      if (!appliedIds.has(incompatibleId)) continue;
      const pairKey = [applied.modifierId, incompatibleId].sort().join(':');
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);

      const incompatibleDef = entries.find((entry) => entry.applied.modifierId === incompatibleId)?.definition;
      violations.push({
        type: 'incompatible',
        messageKey: 'diagnostic.incompatible',
        names: { modifier: { kind: 'modifier', id: def.id }, other: { kind: 'modifier', id: incompatibleId } },
        modifierId: applied.modifierId,
        isPowerSpecific,
        message: `${def.name} is incompatible with ${incompatibleDef?.name || incompatibleId}`,
        severity: 'error',
        reference: 'Modifiers p.187',
      });
    }
  }

  return violations;
}

/**
 * Validate that applied modifiers don't violate incompatibility rules.
 * Reference: Each modifier's incompatibleWith field
 */
export function validateIncompatibleModifiers(
  appliedModifiers: IAppliedModifier[],
  modifierDefs: IModifierDef[]
): ModifierViolation[] {
  const entries: PairedModifier[] = appliedModifiers.map((applied) => ({
    applied,
    definition: modifierDefs.find((d) => d.id === applied.modifierId),
    isPowerSpecific: applied.isPowerSpecific,
  }));
  return validatePairedIncompatibleModifiers(entries);
}

function validatePairedModifierMaxRanks(
  entries: PairedModifier[],
  effectRank?: number
): ModifierViolation[] {
  const violations: ModifierViolation[] = [];

  for (const { applied, definition: def, isPowerSpecific } of entries) {
    if (!def) continue;

    let emittedMaxRanks = false;
    if (def.maxRanks !== undefined && applied.ranks > def.maxRanks) {
      emittedMaxRanks = true;
      violations.push({
        type: 'max_ranks',
        messageKey: 'diagnostic.maxRanks',
        params: { ranks: applied.ranks, max: def.maxRanks },
        names: { modifier: { kind: 'modifier', id: def.id } },
        modifierId: applied.modifierId,
        isPowerSpecific,
        message: `${def.name} exceeds maximum ranks (${applied.ranks} > ${def.maxRanks})`,
        severity: 'error',
        reference: def.id === 'accurate' ? 'Hero\'s Handbook p.137' : undefined,
      });
    }

    if (
      !emittedMaxRanks &&
      effectRank !== undefined &&
      effectRank > 0 &&
      applied.ranks > effectRank &&
      (
        def.id === 'penetrating' ||
        def.id === 'split' ||
        def.id === 'affects_corporeal' ||
        (def.category === 'flaw' && (def.costType === 'flat' || def.costType === 'flat_ranked'))
      )
    ) {
      violations.push({
        type: 'max_ranks',
        messageKey: 'diagnostic.effectRankCap',
        params: { ranks: applied.ranks, max: effectRank },
        names: { modifier: { kind: 'modifier', id: def.id } },
        modifierId: applied.modifierId,
        isPowerSpecific,
        message: `${def.name} exceeds effect rank (${applied.ranks} > ${effectRank})`,
        severity: 'warning',
      });
    }
  }

  return violations;
}

/**
 * Validate that modifiers respect their maxRanks limits.
 * Reference: Each modifier's maxRanks field
 */
export function validateModifierMaxRanks(
  appliedModifiers: IAppliedModifier[],
  modifierDefs: IModifierDef[],
  effectRank?: number
): ModifierViolation[] {
  const entries: PairedModifier[] = appliedModifiers.map((applied) => ({
    applied,
    definition: modifierDefs.find((d) => d.id === applied.modifierId),
    isPowerSpecific: applied.isPowerSpecific,
  }));
  return validatePairedModifierMaxRanks(entries, effectRank);
}

function validatePairedDuplicateModifiers(entries: PairedModifier[]): ModifierViolation[] {
  const violations: ModifierViolation[] = [];
  const counts = new Map<string, number>();

  for (const { applied } of entries) {
    counts.set(applied.modifierId, (counts.get(applied.modifierId) ?? 0) + 1);
  }

  for (const [modifierId, count] of counts.entries()) {
    if (count <= 1) continue;
    const match = entries.find((entry) => entry.applied.modifierId === modifierId);
    const def = match?.definition;
    violations.push({
      type: 'duplicate_modifier',
      messageKey: 'diagnostic.duplicateModifier',
      params: { count },
      names: { modifier: { kind: 'modifier', id: modifierId } },
      modifierId,
      isPowerSpecific: match?.isPowerSpecific,
      message: `${def?.name || modifierId} appears ${count} times.`,
      severity: 'warning',
    });
  }

  return violations;
}

/**
 * List repeated modifier applications within a component as advisory warnings.
 * Separate applications remain valid and retain their independent parameters.
 */
export function validateDuplicateModifiers(
  appliedModifiers: IAppliedModifier[],
  modifierDefs: IModifierDef[]
): ModifierViolation[] {
  const entries: PairedModifier[] = appliedModifiers.map((applied) => ({
    applied,
    definition: modifierDefs.find((d) => d.id === applied.modifierId),
    isPowerSpecific: applied.isPowerSpecific,
  }));
  return validatePairedDuplicateModifiers(entries);
}

/**
 * Validate that Accurate modifier respects PL limits.
 * Rule: Attack bonus + Effect rank ≤ PL × 2
 * Accurate adds +2 per rank to attack bonus.
 * 
 * Reference: Hero's Handbook p.24 (PL limits), p.137 (Accurate)
 */
export function validateAccuratePLCap(
  component: ICharacterPowerComponent,
  effectDef: IPowerEffect,
  baseAttackBonus: number,
  powerLevel: number
): ModifierViolation[] {
  const violations: ModifierViolation[] = [];

  // Only applies to attack-type effects
  if (effectDef.type !== 'attack') return violations;

  // Find Accurate modifier
  const accurateMod = component.modifiers.find((m) => m.modifierId === 'accurate');
  if (!accurateMod) return violations;

  // Calculate total attack bonus with Accurate
  const accurateBonus = accurateMod.ranks * 2;
  const totalAttackBonus = baseAttackBonus + accurateBonus;
  const effectRank = component.ranks;

  // Check PL limit
  const total = totalAttackBonus + effectRank;
  const limit = powerLevel * 2;

  if (total > limit) {
    violations.push({
      type: 'accurate_pl_cap',
      messageKey: 'diagnostic.accurateCap',
      params: { attack: totalAttackBonus, rank: effectRank, total, limit, pl: powerLevel },
      modifierId: 'accurate',
      message: `Accurate causes PL violation: attack ${totalAttackBonus} + effect ${effectRank} = ${total} > ${limit} (PL ${powerLevel})`,
      severity: 'warning',
      reference: 'Hero\'s Handbook p.24, p.137',
    });
  }

  return violations;
}

/**
 * Validate that applied modifiers are valid for the specific power effect.
 * Checks if modifiers are either universal OR power-specific for this effect.
 * 
 * Reference: Each power's extras/flaws arrays in powers.json
 */
export function validatePowerSpecificModifiers(
  component: ICharacterPowerComponent,
  effectDef: IPowerEffect,
  universalModifierDefs: IModifierDef[]
): ModifierViolation[] {
  const violations: ModifierViolation[] = [];

  // Build set of valid modifier IDs for this power
  const validModifierIds = new Set<string>();

  // Add all universal modifiers
  universalModifierDefs.forEach((mod) => validModifierIds.add(mod.id));

  // Add power-specific modifiers
  if (effectDef.extras) {
    effectDef.extras.forEach((extra) => validModifierIds.add(extra.id));
  }
  if (effectDef.flaws) {
    effectDef.flaws.forEach((flaw) => validModifierIds.add(flaw.id));
  }

  // Check each applied modifier
  for (const applied of component.modifiers) {
    if (!validModifierIds.has(applied.modifierId)) {
      const modName = applied.modifierId;

      violations.push({
        type: 'power_specific',
        messageKey: 'diagnostic.powerSpecific',
        names: { modifier: { kind: 'modifier', id: applied.modifierId }, effect: { kind: 'effect', id: effectDef.id } },
        modifierId: applied.modifierId,
        message: `${modName} is not valid for ${effectDef.name}. This modifier is not in the power's extras/flaws list.`,
        severity: 'warning',
        reference: 'Hero\'s Handbook Powers chapter',
      });
    }
  }

  return violations;
}

/**
 * Validate all modifier rules for a component.
 * Returns violations based on active validation rules.
 */
export function validateComponentModifiers(
  component: ICharacterPowerComponent,
  effectDef: IPowerEffect,
  modifierDefs: IModifierDef[],
  validationRules: IValidationRules,
  baseAttackBonus: number = 0,
  powerLevel: number = 10,
  effectRank: number = component.ranks
): ModifierViolation[] {
  const violations: ModifierViolation[] = [];
  const pairedModifiers: PairedModifier[] = component.modifiers.map((applied) => {
    const resolved = resolveModifierDefinition(applied, effectDef, modifierDefs);
    return {
      applied,
      definition: resolved.definition,
      isPowerSpecific: resolved.source === 'missing'
        ? applied.isPowerSpecific
        : resolved.source === 'power-specific',
    };
  });

  // Check incompatible modifiers
  if (validationRules.enforceIncompatibleModifiers) {
    violations.push(...validatePairedIncompatibleModifiers(pairedModifiers));
    const ids = new Set(component.modifiers.map(mod => mod.modifierId));
    const warn = (modifierId: string, messageKey: string, message: string) =>
      violations.push({ type: 'incompatible', severity: 'warning', modifierId, isPowerSpecific: true, messageKey, message });
    const requires = (id: string, required: string[], key: string, message: string) => {
      const dependent = component.modifiers.find(m => m.modifierId === id);
      if (!dependent) return;
      const coverage = Math.max(0, ...component.modifiers.filter(m => required.includes(m.modifierId))
        .map(m => getAffectedRanks(m) ?? effectRank));
      if (!coverage) warn(id, key, message);
      else if (coverage < (getAffectedRanks(dependent) ?? effectRank)) {
        warn(id, 'diagnostic.prereqRanks', 'The prerequisite must cover all affected ranks.');
      }
    };
    switch (effectDef.id) {
      case 'variable':
      case 'healing': {
        const suffix = effectDef.id;
        if (ids.has('increased_range') || ids.has('ranged_' + suffix)) {
          requires('perception_' + suffix, ['increased_range', 'ranged_' + suffix], 'diagnostic.prereqRanks', 'Perception requires Ranged.');
        }
        break;
      }
      case 'mind-reading':
        requires('close_mind_reading', ['ranged_mind_reading', 'reduced_range'], 'diagnostic.mindClose', 'Close Mind Reading requires Ranged Mind Reading.');
        break;
      case 'teleport':
        requires('limited_to_extended', ['extended'], 'diagnostic.teleportExtended', 'Limited to Extended requires Extended.');
        break;
      case 'deflect':
        if (ids.has('reaction')) warn('reaction', 'diagnostic.deflectAction', 'Deflect requires at least a standard action.');
        requires('redirect', ['reflect'], 'diagnostic.redirectReflect', 'Redirect requires Reflect.');
        break;
      case 'immunity':
        requires('redirect_immunity', ['reflect_immunity'], 'diagnostic.redirectReflect', 'Redirect requires Reflect.');
        break;
      case 'insubstantial':
        if (ids.has('absent_strength') && effectRank !== 1) warn('absent_strength', 'diagnostic.fluidStrength', 'Absent Strength only applies to rank 1 of Insubstantial.');
        break;
      case 'luck-control':
        requires('selective_luck', ['area_luck', 'area'], 'diagnostic.luckArea', 'Selective Luck Control requires Area.');
        break;
    }
    if (effectDef.id === 'summon') {
      if (ids.has('active') && ids.has('heroic')) {
        warn('active', 'diagnostic.heroicActive', 'Heroic already includes Active. Remove Active to avoid paying twice.');
      }
      requires('horde', ['multiple_minions', 'multiple_minions_ranked'], 'diagnostic.hordeMinions', 'Horde requires Multiple Minions.');
    }
    if (effectDef.id === 'weaken') {
      requires('simultaneous', ['broad'], 'diagnostic.weakenBroad', 'Simultaneous Weaken requires Broad.');
    }
  }

  // Check duplicate modifier entries
  if (validationRules.enforceDuplicateModifiers) {
    violations.push(...validatePairedDuplicateModifiers(pairedModifiers));
  }

  // Check max ranks
  if (validationRules.enforceModifierMaxRanks) {
    if (effectDef.id === 'insubstantial' && effectRank > 4) {
      violations.push({ type: 'incompatible', severity: 'warning', modifierId: '', messageKey: 'diagnostic.formCap', message: 'Insubstantial has four forms.' });
    }
    violations.push(...validatePairedModifierMaxRanks(pairedModifiers, effectRank));
  }

  // Check Accurate PL cap
  if (validationRules.enforcePLLimits && validationRules.enforceAccuratePLCap) {
    violations.push(
      ...validateAccuratePLCap(component, effectDef, baseAttackBonus, powerLevel)
    );
  }

  // Check power-specific modifiers
  if (validationRules.enforcePowerSpecificModifiers) {
    violations.push(...validatePowerSpecificModifiers(component, effectDef, modifierDefs));
  }

  return violations;
}

/**
 * Get a human-readable summary of modifier violations.
 */
export function formatModifierViolations(violations: ModifierViolation[]): string {
  if (violations.length === 0) return '';

  const errors = violations.filter((v) => v.severity === 'error');
  const warnings = violations.filter((v) => v.severity === 'warning');

  let summary = '';
  if (errors.length > 0) {
    summary += `${errors.length} modifier error(s):\n`;
    errors.forEach((v) => {
      summary += `  • ${v.message}`;
      if (v.reference) summary += ` (${v.reference})`;
      summary += '\n';
    });
  }
  if (warnings.length > 0) {
    summary += `${warnings.length} modifier warning(s):\n`;
    warnings.forEach((v) => {
      summary += `  • ${v.message}`;
      if (v.reference) summary += ` (${v.reference})`;
      summary += '\n';
    });
  }

  return summary.trim();
}
