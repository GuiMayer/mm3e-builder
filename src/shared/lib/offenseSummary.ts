/* ================================================
   Offense Summary — Pure derivation function
   PDF-compatible: no React, no store imports.
   ================================================ */

import type {
  ICharacter,
  IPowerEffect,
  IModifierDef,
  ISkillDef,
  IAdvantageDef,
  ICharacterPowerComponent,
  ICharacterResourceLink,
  IResource,
} from '../../entities/types';
import { getEffectiveAbilityRank, isStrengthBasedDamage } from './abilityRanks';
import { effectiveTraitCharacter, effectiveTraitsForPowerBranch, circumstanceBonus } from './traitValues';
import { resolveEffectiveRange } from './effectParameters';
import { getAffectedRanks, getCharacterStrength, getComponentEffectRanks, getFixedPackageRanks, getRankBoundaries } from './componentRanks';
import { getResourceCharacter, getResourceAttackBonus } from './resourceContext';
import { getPerRankModifierCost } from './mathEngine';
import { MODIFIER_DEFS } from '../../entities/gameDataLoaders';
import { componentBaseAction, isAffectsOthersModifier, isAttackModifier, resolveModifierDefinition } from './rulesCatalog';
import { getActiveAlternateEquipmentLink, getAlternateEquipmentSets } from './resourceCalculations';
import { equipmentPowerUsageKey, resourcePowerUsageKey } from './powerUsageKeys';
import { getActiveVariableAllocations, getPowerSources, powerBranches, resolveBasePowerUsage, resolvePowerUsage } from './powerUsage';

/**
 * A single row in the Offense panel table.
 * isAE: true = this row is an Alternate Effect sub-row (indented, dimmed).
 * isManual: true = user-created custom attack row.
 * isNoRoll: true = perception/area range (no attack check, effect capped at PL).
 */
export interface IOffenseEntry {
  id: string;               // unique key for React rendering
  name: string;             // display name
  bonus: string;            // attack bonus string, e.g. "+8" or "—" for no-roll
  bonusValue: number | null;// numeric bonus for PL validation; null = no-roll
  bonusBreakdown: string;   // tooltip: "FGT 4 + Accurate 2 = +6"
  range: string;            // "close" | "ranged" | "perception" | "personal"
  effect: string;           // e.g. "Damage 12" or "Affliction 8"
  notes: string;            // extra info: Crit 19-20, Multiattack, etc.
  isAE: boolean;            // true = indented AE sub-row
  isManual: boolean;        // true = custom attack row from IManualOffenseRow
  isNoRoll: boolean;        // true = perception/area range, no attack check
  parentId?: string;        // parent power id when isAE = true
  /** Mechanical classification for the Targeted Effects view. */
  interaction: 'attack' | 'resistance' | 'targeted';
  requiresAttackCheck: boolean;
  causesResistance: boolean;
  heldObjectOnly?: boolean;
  attackSkillEntry?: ICharacter['skills'][number];
  combatSkills?: ICharacter['skills'];
  tags: Array<'attack' | 'resistance' | 'area' | 'perception' | 'affects-others' | 'dynamic'>;
  sourceType: 'power' | 'equipment' | 'resource' | 'manual' | 'unarmed';
  sourceName?: string;
  componentName?: string;
  componentId?: string;
  relationship: 'base' | 'alternate' | 'dynamic-alternate' | 'manual' | 'unarmed';
  resistance?: string;
  resourcePL?: number;
  inactive?: boolean;
  effectRank: number | null;
}

export function parseEffectRank(effect: string): number | null {
  const match = effect.match(/\b(?:damage|dano|affliction|aflição|nullify|nulificar|weaken|enfraquecer)\s+(-?\d+)/i)
    ?? effect.match(/\b(\d+)\b/);
  return match ? Number(match[1]) : null;
}

function manualResistanceLabel(effect: string): string | undefined {
  const rank = parseEffectRank(effect);
  if (rank === null) return undefined;
  if (/\b(?:nullify|nulificar)\s+-?\d+/i.test(effect)) return nullifyResistanceLabel(rank, 'Will');
  return `Resistance DC ${(/\b(?:damage|dano)\s+-?\d+/i.test(effect) ? 15 : 10) + rank}`;
}

function nullifyResistanceLabel(rank: number, resistance: string): string {
  return `Nullify ${rank} vs max(effect rank, ${resistance}); subject: effect rank`;
}

function hasModifier(comp: ICharacterPowerComponent, modifierId: string): boolean {
  return comp.modifiers.some((modifier) => modifier.modifierId === modifierId);
}

export function attackNameKey(name: string | null | undefined): string {
  const normalized = (name ?? '').trim().toLowerCase();
  return ['unarmed attack', 'desarmado', 'ataque desarmado'].includes(normalized) ? 'unarmed' : normalized;
}

/** Check if a component has the Area extra (any variant) — makes it no-roll. */
function hasAreaExtra(
  comp: ICharacterPowerComponent,
  modifierDefs: IModifierDef[],
  effect?: IPowerEffect,
): boolean {
  return comp.modifiers.some((m) => {
    const def = effect ? resolveModifierDefinition(m, effect, modifierDefs).definition : modifierDefs.find((d) => d.id === m.modifierId);
    return def?.id === 'area' || def?.id.startsWith('area_') === true || def?.id.endsWith('_area') === true;
  });
}

/** Check if a component has the Affect Others extra. */
function hasAffectOthers(comp: ICharacterPowerComponent): boolean {
  return comp.modifiers.some((m) => isAffectsOthersModifier(m.modifierId));
}

/** The Attack extra makes a non-attack effect require an attack check. */
function hasAttackExtra(comp: ICharacterPowerComponent): boolean {
  return comp.modifiers.some((m) => isAttackModifier(m.modifierId));
}

/** Power-specific Resistible flaws use ids such as resistible_illusion. */
function hasResistibleModifier(comp: ICharacterPowerComponent): boolean {
  return comp.modifiers.some((modifier) => modifier.modifierId === 'resistible' || modifier.modifierId.startsWith('resistible_'));
}

function inflictsDamage(def: IPowerEffect, component: ICharacterPowerComponent): boolean {
  return def.id === 'damage' || (def.id === 'move-object' && hasModifier(component, 'damaging'));
}

/** Ranks of 'Accurate' extra on a component (+2 to attack per rank). */
function getAccurateBonus(
  comp: ICharacterPowerComponent,
  modifierDefs: IModifierDef[]
): number {
  const acc = comp.modifiers.filter((m) => {
    const def = modifierDefs.find((d) => d.id === m.modifierId);
    return def?.id === 'accurate';
  });
  const inaccurate = comp.modifiers.filter((m) => {
    const def = modifierDefs.find((d) => d.id === m.modifierId);
    return def?.id === 'inaccurate';
  });
  return acc.reduce((sum, modifier) => sum + modifier.ranks * 2, 0) - inaccurate.reduce((sum, modifier) => sum + modifier.ranks * 2, 0);
}

function getInaccuratePenalty(
  comp: ICharacterPowerComponent,
  modifierDefs: IModifierDef[]
): number {
  const inaccurate = comp.modifiers.filter((m) => {
    const def = modifierDefs.find((d) => d.id === m.modifierId);
    return def?.id === 'inaccurate';
  });
  return inaccurate.reduce((sum, modifier) => sum + modifier.ranks * 2, 0);
}

/**
 * F-12: Derive attack bonus with full breakdown for a given component.
 *
 * Rules (per M&M 3e):
 * - Close attack:  FGT + Close Attack advantage + matching Close Combat skill + Accurate ×2
 * - Ranged attack: DEX + Ranged Attack advantage + matching Ranged Combat skill + Accurate ×2
 * - Perception or Area range: no attack roll (returns null + isNoRoll = true)
 * - Personal range: no attack roll (returns null + isNoRoll = true)
 */
export function calcAttackBonus(
  effectRange: string,
  powerName: string,
  component: ICharacterPowerComponent,
  character: ICharacter,
  skillDefs: ISkillDef[],
  modifierDefs: IModifierDef[],
  effectDef?: IPowerEffect,
): { value: number | null; breakdown: string; isNoRoll: boolean; skillEntry?: ICharacter['skills'][number] } {
  const { abilities, absentAbilities, skills, advantages } = character;
  const attackSkill = typeof component.fieldValues?.attackSkill === 'string' ? component.fieldValues.attackSkill : powerName;

  const specialization = attackNameKey(attackSkill);

  // Calculate effective range (accounting for Increased Range modifier)
  const effectiveRange = resolveEffectiveRange(
    effectRange as IPowerEffect['range'],
    component,
    effectDef ? { effect: effectDef, modifierDefs } : undefined,
  ).value;

  // ── Perception or personal range → no attack check ──
  if (effectiveRange === 'perception' || effectiveRange === 'personal') {
    return { value: null, breakdown: '—', isNoRoll: true };
  }

  // ── Area extras → no attack check (auto-hit) ──
  if (hasAreaExtra(component, modifierDefs, effectDef)) {
    return { value: null, breakdown: 'Area (auto)', isNoRoll: true };
  }

  const accurate = getAccurateBonus(component, modifierDefs);
  const inaccuratePenalty = getInaccuratePenalty(component, modifierDefs);
  const accurateBonus = accurate + inaccuratePenalty;
  const parts: string[] = [];

  if (effectiveRange === 'close') {
    if (absentAbilities.includes('fgt')) return { value: null, breakdown: '—', isNoRoll: true };
    const base = getEffectiveAbilityRank(abilities, absentAbilities, 'fgt');
    parts.push(`FGT ${base}`);

    // Close Attack advantage (generic all-close bonus)
    const closeAttackAdv = advantages.find((a) => a.advantageId === 'close_attack');
    const closeAdvRanks = closeAttackAdv?.ranks ?? 0;
    if (closeAdvRanks > 0) parts.push(`Close Atk ${closeAdvRanks}`);

    // Close Combat skill with matching subtype
    const skillEntry = specialization ? skills.find((s) => {
      const def = skillDefs.find((d) => d.id === s.skillId);
      return def?.id === 'close_combat' && attackNameKey(s.subtype) === specialization;
    }) : undefined;
    const skillRanks = (skillEntry?.ranks ?? 0) + (skillEntry?.otherBonus ?? 0) + (skillEntry ? circumstanceBonus(character, { kind: 'skill', skillId: skillEntry.skillId, subtype: skillEntry.subtype }) : 0);
    if (skillRanks !== 0) parts.push(`Close Combat: ${attackSkill} ${skillRanks}`);

    if (accurateBonus > 0) parts.push(`Accurate ${accurateBonus}`);


    const total = base + closeAdvRanks + skillRanks + accurate;
    const baseBreakdown = parts.join(' + ');
  const breakdown = inaccuratePenalty > 0
    ? (baseBreakdown ? `${baseBreakdown} · Inaccurate -${inaccuratePenalty}` : `Inaccurate -${inaccuratePenalty}`)
    : baseBreakdown;
  return { value: total, breakdown, isNoRoll: false, ...(skillEntry ? { skillEntry } : {}) };
  }

  // ── Ranged ──────────────────────────────────────────────────────
  if (absentAbilities.includes('dex')) return { value: null, breakdown: '—', isNoRoll: true };
  const base = getEffectiveAbilityRank(abilities, absentAbilities, 'dex');
  parts.push(`DEX ${base}`);

  const rangedAttackAdv = advantages.find((a) => a.advantageId === 'ranged_attack');
  const rangedAdvRanks = rangedAttackAdv?.ranks ?? 0;
  if (rangedAdvRanks > 0) parts.push(`Ranged Atk ${rangedAdvRanks}`);

  const skillEntry = specialization ? skills.find((s) => {
    const def = skillDefs.find((d) => d.id === s.skillId);
    return def?.id === 'ranged_combat' && attackNameKey(s.subtype) === specialization;
  }) : undefined;
  const skillRanks = (skillEntry?.ranks ?? 0) + (skillEntry?.otherBonus ?? 0) + (skillEntry ? circumstanceBonus(character, { kind: 'skill', skillId: skillEntry.skillId, subtype: skillEntry.subtype }) : 0);
  if (skillRanks !== 0) parts.push(`Ranged Combat: ${attackSkill} ${skillRanks}`);

  if (accurateBonus > 0) parts.push(`Accurate ${accurateBonus}`);


  const total = base + rangedAdvRanks + skillRanks + accurate;
  const baseBreakdown = parts.join(' + ');
  const breakdown = inaccuratePenalty > 0
    ? (baseBreakdown ? `${baseBreakdown} · Inaccurate -${inaccuratePenalty}` : `Inaccurate -${inaccuratePenalty}`)
    : baseBreakdown;
  return { value: total, breakdown, isNoRoll: false, ...(skillEntry ? { skillEntry } : {}) };
}

/** Extract notable modifier notes from a component (Crit, Multiattack, etc.). */
function criticalNote(character: ICharacter, attackName: string, modifierRanks = 0): string {
  const criticalRanks = character.advantages.reduce((sum, advantage) =>
    advantage.advantageId === 'improved_critical' && !!advantage.subtype && attackNameKey(advantage.subtype) === attackNameKey(attackName)
      ? sum + advantage.ranks : sum, modifierRanks);
  return criticalRanks > 0 ? `Crit ${20 - Math.min(4, criticalRanks)}–20` : '';
}

function extractNotes(comp: ICharacterPowerComponent, critical: string, effectRank: number): string {
  const flags: string[] = [];
  if (critical) flags.push(critical);
  for (const mod of comp.modifiers) {
    if (mod.modifierId === 'multiattack') flags.push('Multiattack');
    else if (mod.modifierId === 'subtle') flags.push(`Subtle ${mod.ranks}`);
    else if (mod.modifierId === 'penetrating') flags.push(`Penetrating ${mod.ranks}`);
    else if (mod.modifierId === 'extended_range') flags.push(`Extended Range ${mod.ranks}`);
    else if (mod.modifierId === 'diminished_range') flags.push(`Diminished Range ${mod.ranks}`);
    else if (mod.modifierId === 'reach') flags.push(`Reach ${mod.ranks}`);
    else if (mod.modifierId === 'affects_corporeal') flags.push(`Affects Corporeal ${mod.ranks}`);
    else if (mod.modifierId === 'affects_insubstantial') flags.push(`Affects Insubstantial ${mod.ranks}`);
    else if (mod.modifierId === 'split') flags.push(`Split ${mod.ranks}`);
    else if (mod.modifierId === 'homing') flags.push(`Homing ${mod.ranks}`);
    else if (mod.modifierId === 'indirect') flags.push(`Indirect ${mod.ranks}`);
    else if (mod.modifierId === 'ricochet') flags.push(`Ricochet ${mod.ranks}`);
    else if (mod.modifierId === 'selective') flags.push('Selective');
    else if (mod.modifierId === 'area') {
      const shape = mod.option?.trim();
      flags.push(
        shape
          ? `Area (${shape}, Dodge DC ${10 + effectRank} ${shape === 'Perception' ? 'negates' : 'half'})`
          : `Area (Dodge DC ${10 + effectRank} half)`
      );
    }

  }
  return flags.join(', ');
}

type SourceType = 'power' | 'equipment' | 'resource';

function getResistanceLabel(
  def: IPowerEffect,
  comp: ICharacterPowerComponent,
  effectRank: number
): string | undefined {
  const configured = comp.fieldValues?.resistance;
  const configuredValue = typeof configured === 'string' ? configured : undefined;
  const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);
  const alternate = comp.modifiers.find((modifier) => modifier.modifierId === 'alternate_resistance');
  const resistance = typeof alternate?.options?.subtypeId === 'string' && alternate.options.subtypeId
    ? alternate.options.subtypeId
    : configuredValue;
  if (def.id === 'nullify') return nullifyResistanceLabel(effectRank, capitalize(resistance ?? (hasModifier(comp, 'alternate_resistance') ? 'alternate' : 'will')));
  const damage = inflictsDamage(def, comp);
  const resistibleSuffix = hasResistibleModifier(comp) && (damage || def.id === 'mind-reading' || def.id === 'illusion')
    ? ' (+ Resistible)'
    : '';
  if (resistance) return `${capitalize(resistance)} DC ${(damage ? 15 : 10) + effectRank}${resistibleSuffix}`;

  if (damage) return `Toughness DC ${15 + effectRank}${hasResistibleModifier(comp) ? ' (+ Resistible)' : ''}`;
  if (def.id === 'insubstantial' && hasAttackExtra(comp)) return `Dodge DC ${10 + effectRank}`;
  if (def.id === 'mind-reading') return `Will DC ${10 + effectRank}${hasResistibleModifier(comp) ? ' (+ Resistible)' : ''}`;
  if (def.id === 'illusion') return `Insight DC ${10 + effectRank}${hasResistibleModifier(comp) ? ' (+ Resistible)' : ''}`;
  if (hasResistibleModifier(comp) || def.type === 'attack' || hasAttackExtra(comp)) return `Resistance DC ${10 + effectRank}`;
  return undefined;
}

function getInteraction(
  def: IPowerEffect,
  comp: ICharacterPowerComponent,
  modifierDefs: IModifierDef[]
): { interaction: IOffenseEntry['interaction']; requiresAttackCheck: boolean; causesResistance: boolean; isNoRoll: boolean; heldObjectOnly?: boolean } | null {
  const hasArea = hasAreaExtra(comp, modifierDefs, def);
  const effectiveRange = resolveEffectiveRange(def.range, comp, { effect: def, modifierDefs }).value;
  const mindReadingNeedsContact = def.id === 'mind-reading' && (effectiveRange === 'close' || effectiveRange === 'ranged');
  const hasAttack = def.type === 'attack' || inflictsDamage(def, comp) || hasAttackExtra(comp) || mindReadingNeedsContact;
  const causesResistance = hasResistibleModifier(comp) || def.id === 'mind-reading' || def.id === 'illusion';

  if (hasAttack) {
    const isNoRoll = hasArea || effectiveRange === 'perception';
    return {
      interaction: isNoRoll ? 'resistance' : 'attack',
      requiresAttackCheck: !isNoRoll,
      causesResistance: true,
      isNoRoll,
    };
  }

  // Transform requires contact only when another character holds or wears the object.
  if (def.id === 'transform' && !hasArea && (effectiveRange === 'close' || effectiveRange === 'ranged')) {
    return { interaction: 'attack', requiresAttackCheck: true, causesResistance, isNoRoll: false, heldObjectOnly: true };
  }

  if (causesResistance) {
    return { interaction: 'resistance', requiresAttackCheck: false, causesResistance: true, isNoRoll: true };
  }

  if (def.id === 'healing') {
    const requiresAttackCheck = effectiveRange === 'ranged' && !hasArea;
    return { interaction: 'targeted', requiresAttackCheck, causesResistance: false, isNoRoll: !requiresAttackCheck };
  }

  if (hasAffectOthers(comp)) {
    return { interaction: 'targeted', requiresAttackCheck: false, causesResistance: false, isNoRoll: true };
  }

  return null;
}

export function componentRequiresFighting(def: IPowerEffect, component: ICharacterPowerComponent, modifierDefs: IModifierDef[]): boolean {
  return resolveEffectiveRange(def.range, component, { effect: def, modifierDefs }).value === 'close'
    && getInteraction(def, component, modifierDefs)?.interaction === 'attack';
}

function getTags(
  interaction: IOffenseEntry['interaction'],
  comp: ICharacterPowerComponent,
  effectiveRange: string,
  modifierDefs: IModifierDef[],
  dynamic: boolean,
  def: IPowerEffect,
): IOffenseEntry['tags'] {
  const tags: IOffenseEntry['tags'] = [];
  if (interaction === 'attack') tags.push('attack');
  if (interaction === 'resistance') tags.push('resistance');
  if (hasAreaExtra(comp, modifierDefs, def)) tags.push('area');
  if (effectiveRange === 'perception') tags.push('perception');
  if (hasAffectOthers(comp)) tags.push('affects-others');
  if (dynamic) tags.push('dynamic');
  return tags;
}

function createComponentProfile(
  character: ICharacter,
  def: IPowerEffect,
  comp: ICharacterPowerComponent,
  skillDefs: ISkillDef[],
  modifierDefs: IModifierDef[],
  source: { id: string; name: string; type: SourceType; parentId?: string },
  relationship: Extract<IOffenseEntry['relationship'], 'base' | 'alternate' | 'dynamic-alternate'>,
  alternateName?: string,
  resolvedRank?: number
): IOffenseEntry | null {
  const interaction = getInteraction(def, comp, modifierDefs);
  if (!interaction) return null;

  const effectiveRange = resolveEffectiveRange(def.range, comp, { effect: def, modifierDefs }).value;
  if (effectiveRange === 'close' && character.absentAbilities.includes('fgt') && interaction.interaction === 'attack') return null;
  if (effectiveRange === 'ranged' && character.absentAbilities.includes('dex') && interaction.interaction === 'attack') return null;
  const strengthContribution = isStrengthBasedDamage(comp)
    ? getEffectiveAbilityRank(character.abilities, character.absentAbilities, 'str')
    : 0;
  const baseRanks = getFixedPackageRanks(def, comp.variableCostOption) ?? comp.ranks;
  const effectRank = resolvedRank ?? (baseRanks + strengthContribution);
  const profileName = alternateName || source.name || def.name;
  const bonus = interaction.requiresAttackCheck
    ? calcAttackBonus(def.range, profileName, comp, character, skillDefs, modifierDefs, def)
    : { value: null, breakdown: interaction.causesResistance ? 'No attack check' : 'Targeted effect', isNoRoll: true };
  const critical = interaction.interaction === 'attack'
    ? criticalNote(character, profileName, comp.modifiers.filter(modifier => modifier.modifierId === 'improved_critical').reduce((sum, modifier) => sum + modifier.ranks, 0))
    : '';

  return {
    id: `${source.type}:${source.id}:${relationship}:${comp.id}`,
    name: profileName,
    bonus: bonus.value === null ? '—' : `${bonus.value >= 0 ? '+' : ''}${bonus.value}`,
    bonusValue: bonus.value,
    bonusBreakdown: bonus.breakdown,
    ...(bonus.skillEntry ? { attackSkillEntry: bonus.skillEntry } : {}),
    ...(interaction.requiresAttackCheck ? { combatSkills: character.skills.filter(s => s.skillId === 'close_combat' || s.skillId === 'ranged_combat') } : {}),
    range: effectiveRange,
    effect: `${def.name} ${effectRank}`,
    notes: extractNotes(comp, critical, effectRank),
    isAE: relationship !== 'base',
    isManual: false,
    isNoRoll: interaction.isNoRoll,
    parentId: relationship === 'base' ? undefined : source.parentId ?? source.id,
    interaction: interaction.interaction,
    requiresAttackCheck: interaction.requiresAttackCheck,
    causesResistance: interaction.causesResistance,
    ...(interaction.heldObjectOnly ? { heldObjectOnly: true } : {}),
    tags: getTags(interaction.interaction, comp, effectiveRange, modifierDefs, relationship === 'dynamic-alternate', def),
    sourceType: source.type,
    sourceName: source.name || def.name,
    componentName: def.name,
    componentId: comp.id,
    relationship,
    resistance: interaction.causesResistance ? getResistanceLabel(def, comp, effectRank) : undefined,
    effectRank,
  };
}

function createComponentProfiles(
  character: ICharacter,
  def: IPowerEffect,
  component: ICharacterPowerComponent,
  skillDefs: ISkillDef[],
  modifierDefs: IModifierDef[],
  source: { id: string; name: string; type: SourceType; parentId?: string },
  relationship: Extract<IOffenseEntry['relationship'], 'base' | 'alternate' | 'dynamic-alternate'>,
  paidStrength: () => number,
  alternateName?: string,
): IOffenseEntry[] {
  const strengthBased = isStrengthBasedDamage(component);
  if (strengthBased && (character.absentAbilities.includes('str') || character.absentAbilities.includes('dex'))) return [];
  const baseRanks = getFixedPackageRanks(def, component.variableCostOption) ?? component.ranks;
  const ranks = getComponentEffectRanks({ ...component, ranks: baseRanks }, getCharacterStrength(character));
  const profiles = new Map<string, IOffenseEntry>();
  // Growth and Variable can add unpaid Strength. Keep the full close attack
  // and restrict positive per-rank extras to the ranks covered by the purchase.
  const paid = strengthBased ? component.ranks + Math.max(0, paidStrength()) : ranks;
  const modifiers = ranks <= paid ? component.modifiers : component.modifiers.map(modifier => {
    const { definition } = resolveModifierDefinition(modifier, def, modifierDefs.length ? modifierDefs : MODIFIER_DEFS);
    if (definition?.costType !== 'per_rank' || getPerRankModifierCost(modifier, definition, componentBaseAction(def, component)) <= 0) return modifier;
    return { ...modifier, affectedRanks: Math.min(paid, getAffectedRanks(modifier) ?? paid) };
  });
  // A negative Strength modifier can reduce a purchased attack to rank zero or below.
  // A flat modifier can distinguish a STR 0 attack even without purchased Damage.
  const modifiedStrike = ranks === 0 && modifiers.some(m => m.ranks > 0 && m.modifierId !== 'linked');
  const boundaries = strengthBased && ranks <= 0 && (component.ranks > 0 || modifiedStrike)
    ? [ranks] : getRankBoundaries(modifiers, ranks);
  for (const boundary of boundaries) {
    const slice: ICharacterPowerComponent = {
      ...component,
      ranks: boundary,
      fieldValues: { ...component.fieldValues, damageBasis: 'standalone' },
      modifiers: modifiers.filter((modifier) =>
        getAffectedRanks(modifier) === undefined || boundary <= getAffectedRanks(modifier)!),
    };
    const profile = createComponentProfile(character, def, slice, skillDefs, modifierDefs, source, relationship, alternateName, boundary);
    if (!profile) continue;
    // Keep the highest cumulative rank for each distinct mechanical use.
    // Area 4 + Damage 12 yields Area 4 and a direct Damage 12 attack.
    const key = JSON.stringify([profile.range, profile.tags, profile.bonusValue, profile.resistance?.replace(/DC -?\d+$/, ''), profile.notes]);
    profiles.set(key, { ...profile, id: `${profile.id}:${boundary}` });
  }
  return [...profiles.values()];
}

/**
 * Builds factual target-effect profiles from every source that can be applied
 * to another character. It deliberately does not infer an "offensive" or
 * "support" intent: filters are based only on roll, resistance and modifiers.
 */
export function buildTargetedEffectProfiles(
  character: ICharacter,
  powerDefs: IPowerEffect[],
  skillDefs: ISkillDef[],
  _advantageDefs: IAdvantageDef[],
  modifierDefs: IModifierDef[] = [],
  translations?: { unarmed: string; damage: string; grabText?: (key: string) => string },
  resources: IResource[] = [],
  includeCircumstances = true,
  includePurchasedProfiles = false,
): IOffenseEntry[] {
  const original = character;
  const withCircumstances = (context: ICharacter) => includeCircumstances ? context : { ...context, traitModifiers: undefined };
  character = withCircumstances(effectiveTraitCharacter(original, resources));
  const entries: IOffenseEntry[] = [];
  const { abilities, absentAbilities, skills } = character;

  // Regular unarmed attacks require the ability to fight and exert force.
  if (!absentAbilities.includes('dex') && !absentAbilities.includes('fgt') && !absentAbilities.includes('str')) {
    const base = getEffectiveAbilityRank(abilities, absentAbilities, 'fgt');
    const strength = getEffectiveAbilityRank(abilities, absentAbilities, 'str');
    const closeAttackAdv = character.advantages.find((a) => a.advantageId === 'close_attack');
    const closeAdvRanks = closeAttackAdv?.ranks ?? 0;

    const unarmedSkill = skills.find((s) => {
      const def = skillDefs.find((d) => d.id === s.skillId);
      return def?.id === 'close_combat' && attackNameKey(s.subtype) === 'unarmed';
    });
    const unarmedSkillRanks = (unarmedSkill?.ranks ?? 0) + (unarmedSkill?.otherBonus ?? 0) + (unarmedSkill ? circumstanceBonus(character, { kind: 'skill', skillId: unarmedSkill.skillId, subtype: unarmedSkill.subtype }) : 0);

    const total = base + closeAdvRanks + unarmedSkillRanks;
    const parts = [`FGT ${base}`];
    if (closeAdvRanks > 0) parts.push(`Close Atk ${closeAdvRanks}`);
    if (unarmedSkillRanks !== 0) parts.push(`Unarmed ${unarmedSkillRanks}`);

    entries.push({
      id: '__unarmed__',
      name: translations?.unarmed ?? 'Unarmed',
      bonus: `${total >= 0 ? '+' : ''}${total}`,
      bonusValue: total,
      bonusBreakdown: parts.join(' + '),
      ...(unarmedSkill ? { attackSkillEntry: unarmedSkill } : {}),
      range: 'close',
      effect: `${translations?.damage ?? 'Damage'} ${strength}`,
      notes: criticalNote(character, 'unarmed'),
      isAE: false,
      isManual: false,
      isNoRoll: false,
      interaction: 'attack',
      requiresAttackCheck: true,
      causesResistance: true,
      tags: ['attack', 'resistance'],
      sourceType: 'unarmed',
      sourceName: translations?.unarmed ?? 'Unarmed',
      componentName: translations?.damage ?? 'Damage',
      relationship: 'unarmed',
      resistance: `Toughness DC ${15 + strength}`,
      effectRank: strength,
    });
  }

  const alternateEquipment = new Map<string, { selectedId: string; linkIds: ReadonlySet<string> }>();
  for (const group of getAlternateEquipmentSets(character.resourceLinks, resources).values()) {
    const active = getActiveAlternateEquipmentLink(group);
    const linkIds = new Set(group.map(link => link.id));
    for (const link of group) {
      if (link.id !== active?.id) alternateEquipment.set(link.id, { selectedId: link.id, linkIds });
    }
  }

  // A purchased branch and the actual mix of dynamic effects can have different PL limits.
  const sources = new Map(getPowerSources(original, resources).map(source => [source.key, source]));
  const unarmed = entries[0];
  if (unarmed) {
    const active = [...sources.values()].flatMap(source => {
      const state = original.powerUsage?.[source.key];
      if (!state?.variable && !powerBranches(source.power).some(branch =>
        branch.components.some(c => c.effectId === 'elongation' || c.effectId === 'extra-limbs'))) return [];
      const usage = resolvePowerUsage(source, state);
      return usage.personal ? usage.components : [];
    });
    const ranks = (id: string) => Math.max(0, ...active.filter(c => c.effectId === id).map(c => c.ranks));
    const elongation = ranks('elongation');
    const limbs = Math.min(5, ranks('extra-limbs'));
    const has = (id: string) => character.advantages.some(a => a.advantageId === id && a.ranks > 0);
    const finesse = has('grabbing_finesse');
    const skill = skills.find(s => s.skillId === 'close_combat' && ['grab', 'grapple', 'agarrar', 'agarrão'].includes(attackNameKey(s.subtype)));
    if (elongation || limbs || skill || finesse || has('fast_grab') || has('improved_grab') || has('improved_hold')) {
      const text = (key: string, fallback: string) => translations?.grabText?.(key) ?? fallback;
      const dex = finesse && abilities.dex > abilities.str;
      const rank = (dex ? abilities.dex : abilities.str) + elongation;
      const close = character.advantages.find(a => a.advantageId === 'close_attack')?.ranks ?? 0;
      const training = skill ? skill.ranks + (skill.otherBonus ?? 0) + circumstanceBonus(character, {
        kind: 'skill', skillId: skill.skillId, subtype: skill.subtype,
      }) : 0;
      const bonus = abilities.fgt + close + training;
      const name = text('name', 'Grab');
      const notes = [
        (dex ? 'DEX ' + abilities.dex : 'STR ' + abilities.str) + (elongation ? ' + ' + text('reach', 'Elongation') + ' ' + elongation : ''),
        limbs && text('limbs', 'All limbs') + ' +' + limbs + ' (DC ' + (10 + rank + limbs) + ')',
        (finesse || has('improved_grab')) && text('safe', 'Not vulnerable while grabbing'),
        has('improved_hold') && text('escape', 'Escape −5'),
        has('fast_grab') && text('fast', 'Fast Grab uses the unarmed hit'),
      ].filter(Boolean).join(' · ');
      const grab = {
        ...unarmed, id: '__grab__', name, componentName: undefined, effect: name + ' ' + rank,
        bonus: (bonus >= 0 ? '+' : '') + bonus, bonusValue: bonus, attackSkillEntry: skill,
        bonusBreakdown: ['FGT ' + abilities.fgt, close && 'Close Attack ' + close, training && name + ' ' + training].filter(Boolean).join(' + '),
        resistance: text('resist', 'Better of STR or Dodge') + ' DC ' + (10 + rank), effectRank: rank, notes,
      };
      entries.push(grab);
      // Fast Grab reuses the original hit. Only the auditor needs the second accuracy path.
      if (includePurchasedProfiles && has('fast_grab') && unarmed.bonusValue !== bonus) {
        entries.push({ ...grab, id: '__fast_grab__', name: 'Fast Grab', bonus: unarmed.bonus,
          bonusValue: unarmed.bonusValue, bonusBreakdown: unarmed.bonusBreakdown, attackSkillEntry: unarmed.attackSkillEntry });
      }
    }
  }
  const appendSourceProfiles = (
    sourcePowers: ICharacter['powers'],
    sourceType: SourceType,
    resource?: IResource,
    link?: ICharacterResourceLink,
  ) => {
    for (const sourcePower of sourcePowers) {
      const start = entries.length;
      const source = { id: resource ? `${resource.id}:${sourcePower.id}` : sourcePower.id, name: sourcePower.name, type: sourceType };
      const sourceKey = resource ? resourcePowerUsageKey(resource.id, sourcePower.id)
        : sourceType === 'equipment' ? equipmentPowerUsageKey(sourcePower.id) : `power:${sourcePower.id}`;
      const paidStrength = sources.get(sourceKey)?.pricingStrength;
      const paidFor = (branch: ICharacterPowerComponent[]) => () =>
        typeof paidStrength === 'function' ? paidStrength(sourcePower, branch) : paidStrength ?? 0;
      const alternateItem = link && alternateEquipment.get(link.id);
      const branchContext = (branchId: string) => {
        const context = sourcePower.alternateEffects?.length || alternateItem
          ? withCircumstances(effectiveTraitsForPowerBranch(original, sourceKey, branchId, resources, alternateItem))
          : character;
        return resource ? getResourceCharacter(context, resource) : context;
      };
      // Rolls use the active mix. PL checks additionally inspect the purchased branches.
      const usage = original.powerUsage?.[sourceKey];
      const allocation = (usage?.allocations || usage?.enabled === false) && !alternateItem
        && powerBranches(sourcePower).some(branch => branch.id === (usage.branchId ?? 'base') && branch.dynamic)
        ? sources.get(sourceKey) : undefined;
      const activeOnly = allocation && !includePurchasedProfiles;
      const baseContext = branchContext('base');
      const baseComponents = activeOnly && sourcePower.baseDynamic ? [] : sourcePower.components;
      for (const comp of baseComponents) {
        const def = powerDefs.find((effect) => effect.id === comp.effectId);
        if (!def) continue;
        entries.push(...createComponentProfiles(baseContext, def, comp, skillDefs, modifierDefs, source, 'base', paidFor(sourcePower.components)));
      }
      for (const ae of sourcePower.alternateEffects ?? []) {
        if (activeOnly && ae.dynamic) continue;
        const relationship = ae.dynamic ? 'dynamic-alternate' : 'alternate';
        const context = branchContext(ae.id);
        for (const comp of ae.components) {
          const def = powerDefs.find((effect) => effect.id === comp.effectId);
          if (!def) continue;
          const alternateSource = { ...source, id: `${source.id}:${ae.id}`, parentId: source.id };
          entries.push(...createComponentProfiles(context, def, comp, skillDefs, modifierDefs, alternateSource, relationship, paidFor(ae.components), ae.name));
        }
      }
      if (allocation) {
        // Variable grants are emitted once below, under their own reserve identity.
        const active = resolveBasePowerUsage(allocation, usage);
        const context = resource ? getResourceCharacter(character, resource) : character;
        for (const component of active.components) {
          const def = powerDefs.find(effect => effect.id === component.effectId);
          if (!def) continue;
          const ae = sourcePower.alternateEffects.find(item => item.components.some(c => c.id === component.id));
          const profiles = createComponentProfiles(context, def, component, skillDefs, modifierDefs,
            { ...source, id: source.id + ':allocated', parentId: source.id },
            ae ? 'dynamic-alternate' : 'base', paidFor(ae?.components ?? sourcePower.components), ae?.name);
          for (const profile of profiles) {
            if (!entries.slice(start).some(other => other.componentId === profile.componentId
              && other.effectRank === profile.effectRank && other.bonusValue === profile.bonusValue
              && other.requiresAttackCheck === profile.requiresAttackCheck)) entries.push(profile);
          }
        }
      }
      if (resource) {
        const fixedBonus = getResourceAttackBonus(resource, sourcePower);
        const disabled = usage?.enabled === false && sources.get(sourceKey);
        const remaining = disabled && resolveBasePowerUsage(disabled, usage).components;
        for (let index = start; index < entries.length; index++) {
          const entry = entries[index];
          entries[index] = { ...entry,
            ...(resource.type === 'headquarters' ? { resourcePL: resource.powerLevel ?? 10 } : {}),
            ...(alternateItem || (remaining && !remaining.some(c => c.id === entry.componentId)) ? { inactive: true } : {}),
            name: [resource.name, entry.name].filter(Boolean).join(' — '), sourceName: resource.name || entry.sourceName,
            ...(fixedBonus !== undefined && entry.requiresAttackCheck ? { attackSkillEntry: undefined, bonusValue: fixedBonus, bonus: `${fixedBonus >= 0 ? '+' : ''}${fixedBonus}`, bonusBreakdown: `PL ${fixedBonus}` } : {}) };
        }
      }
    }
  };

  appendSourceProfiles(character.powers, 'power');
  appendSourceProfiles(character.equipment ?? [], 'equipment');
  for (const link of character.resourceLinks ?? []) {
    const resource = resources.find((item) => item.id === link.resourceId);
    if (!resource) continue;
    const powers = resource.type === 'vehicle'
      ? resource.systems
      : resource.type === 'headquarters'
        ? resource.effects
        : [resource.power];
    appendSourceProfiles(powers, 'resource', resource, link);
  }

  for (const reserve of getActiveVariableAllocations(original, resources)) {
    const { source } = reserve;
    const grant = { id: `${source.key}:${reserve.component.id}:${reserve.active.id}`, name: reserve.active.name,
      type: source.resource ? 'resource' as const : source.equipment ? 'equipment' as const : 'power' as const };
    for (const component of reserve.components) {
      const definition = powerDefs.find(effect => effect.id === component.effectId);
      if (!definition) continue;
      const paid = source.pricingStrength;
      entries.push(...createComponentProfiles(character, definition, component, skillDefs, modifierDefs, grant, 'base',
        () => typeof paid === 'function' ? paid(reserve.active, reserve.components) : paid ?? 0));
    }
  }

  // ── 3. Manual offense rows (F-13) ──────────────────────────────
  for (const row of character.manualOffenseRows ?? []) {
    const critical = row.range === 'perception' ? '' : criticalNote(character, row.name);
    entries.push({
      id: row.id,
      name: row.name,
      bonus: row.bonus >= 0 ? `+${row.bonus}` : `${row.bonus}`,
      bonusValue: row.bonus,
      bonusBreakdown: 'Custom',
      range: row.range,
      effect: row.effect,
      notes: [row.notes, critical].filter(Boolean).join(', '),
      isAE: false,
      isManual: true,
      isNoRoll: row.range === 'perception',
      interaction: row.range === 'perception' ? 'resistance' : 'attack',
      requiresAttackCheck: row.range !== 'perception',
      causesResistance: true,
      tags: row.range === 'perception' ? ['resistance', 'perception'] : ['attack', 'resistance'],
      sourceType: 'manual',
      sourceName: row.name,
      componentName: row.name,
      relationship: 'manual',
      resistance: manualResistanceLabel(row.effect),
      effectRank: parseEffectRank(row.effect),
    });
  }

  return entries;
}

/** Legacy export kept so existing PDF callers remain compatible. */
export const buildOffenseSummary = buildTargetedEffectProfiles;
