import { getAffectedRanks } from './componentRanks';
import { isRankedModifier } from './mathEngine';
import type { IAppliedModifier, IModifierDef, IPowerEffect } from '../../entities/types';

export type ModifierOptionLabel = (canonicalEnLabel: string) => string;

/** Catalog presentation only; identifiers and pricing remain authoritative. */
export function modifierDefinitionVersion(effectId: string | undefined, modifierId: string): 'legacyMinions' | 'currentMinions' | 'legacyHealing' | 'currentHealing' | undefined {
  if (effectId === 'summon' && modifierId === 'multiple_minions') return 'legacyMinions';
  if (effectId === 'summon' && modifierId === 'multiple_minions_ranked') return 'currentMinions';
  if (effectId === 'healing' && modifierId === 'persistent') return 'legacyHealing';
  if (effectId === 'healing' && modifierId === 'persistent_flat') return 'currentHealing';
}

/** Formats structured modifier options without exposing raw internal keys. */
export function formatModifierOptionDetails(
  applied: IAppliedModifier,
  definition: IModifierDef | undefined,
  language: string,
  label: ModifierOptionLabel,
): string[] {
  const options = applied.options;
  if (!options) return [];

  const langKey = language.startsWith('pt') ? 'pt-BR' : 'en';
  const details: string[] = [];

  const rawSubtypeId = options.subtypeId;
  if (typeof rawSubtypeId === 'string' && rawSubtypeId.trim().length > 0) {
    const subtypeId = rawSubtypeId.trim();
    const subtype = definition?.subtypes?.find(item => item.id === subtypeId);
    const subtypeLabel =
      subtype?.i18n?.[langKey]?.label
      ?? subtype?.i18n?.[language]?.label
      ?? label(subtype?.label ?? subtypeId);
    details.push(subtypeLabel);
  }

  if (options.affectsOnlyObjects === true) {
    details.push(label('Affects only objects'));
  }
  if (options.affectsOnlyOthers === true) {
    details.push(label('Affects only others'));
  }
  if (options.sideEffectAlways === true) {
    details.push(label('Always occurs'));
  }
  if (
    options.alreadySenseDependent === true
    || (definition?.id === 'area' && applied.option === 'Perception' && options.includesSenseDependent === false)
  ) {
    details.push(label('Already Sense-Dependent'));
  }
  if (options.attackIncludesSelf === true) {
    details.push(label('Also works on yourself'));
  }
  if (options.alternateResistanceCost === 'advantageous') {
    details.push(label('More advantageous resistance'));
  }

  if (typeof options.trigger === 'string' && options.trigger.trim().length > 0) {
    details.push(`${label('Trigger')}: ${options.trigger.trim()}`);
  }
  if (typeof options.note === 'string' && options.note.trim().length > 0) {
    details.push(options.note.trim());
  }

  return details;
}

/** Concise display label for applied modifier badges in sheets, lists, and exports. */
export function formatAppliedModifierBadge(
  applied: IAppliedModifier,
  definition: IModifierDef | undefined,
  language: string,
  label: ModifierOptionLabel,
): string {
  const name = definition?.name ?? applied.modifierId;
  const rank = (definition && isRankedModifier(definition) && applied.ranks > 1) || applied.ranks > 1
    ? String(applied.ranks)
    : '';
  const option = applied.option ? `(${label(applied.option)})` : '';
  const optionDetails = formatModifierOptionDetails(applied, definition, language, label);
  const details = optionDetails.length > 0 ? `(${optionDetails.join(', ')})` : '';
  const affected = getAffectedRanks(applied);
  const affectedLabel = affected !== undefined ? `[R1–${affected}]` : '';
  return [name, rank, option, details, affectedLabel].filter(Boolean).join(' ');
}

/** Concise display label for power-level Activation and Removable badges. */
export function formatPowerLevelModifierBadge(
  kind: 'activation' | 'removable',
  value: string,
  name: string,
  label: ModifierOptionLabel,
): string {
  if (kind === 'activation') {
    return value === 'move' || value === 'standard' ? `${name} (${label(value)})` : name;
  }
  if (value === 'easily_removable') return label('Easily Removable');
  if (value === 'removable') return label('Removable');
  return name;
}

const VARIABLE_PER_RANK_COST_IDS = new Set([
  'affects_objects',
  'affects_others',
  'affects_others_insubstantial',
  'affects_others_leaping',
  'affects_others_variable',
  'alternate_resistance',
  'attack_insubstantial',
]);

/** Context-aware cost label used in the Power Builder modifier palette. */
export function formatPaletteModifierCost(
  mod: IModifierDef,
  selectedEffect: IPowerEffect | undefined,
  t: (key: string) => string,
): string {
  if (VARIABLE_PER_RANK_COST_IDS.has(mod.id)) {
    return `+0/+1/${t('common.rank')}`;
  }
  if (mod.id === 'reaction') {
    if (selectedEffect?.action === 'free') return `+1/${t('common.rank')}`;
    if (selectedEffect?.action === 'standard' || selectedEffect?.action === 'move') return `+3/${t('common.rank')}`;
    return `+1/+3/${t('common.rank')}`;
  }
  if (mod.id === 'side_effect' || mod.id === 'side_effect_luck') {
    return `−1/−2/${t('common.rank')}`;
  }
  if (mod.id === 'area' && mod.options && mod.options.length > 0) {
    return `+1/+2/${t('common.rank')}`;
  }
  if (mod.id === 'activation') {
    return `−1/−2 ${t('common.flat')}`;
  }
  if (mod.id === 'removable') {
    return `−1/−2 / 5 PP`;
  }
  if (mod.costType === 'per_rank') {
    return `${mod.costValue > 0 ? '+' : ''}${mod.costValue}/${t('common.rank')}`;
  }
  if (mod.costType === 'flat_ranked') {
    return `${mod.costValue > 0 ? '+' : ''}${mod.costValue} ${t('palette.flatRank')}`;
  }
  return `${mod.costValue > 0 ? '+' : ''}${mod.costValue} ${t('common.flat')}`;
}

const NOTE_REQUIRED_IDS = new Set([
  'feature',
  'quirk',
  'limited',
  'check_required',
  'resistible',
  'sense_dependent',
  'noticeable',
  'side_effect',
  'unreliable',
  'variable_descriptor',
  'source',
]);
const NOTE_REQUIRED_PREFIXES = [
  'limited_',
  'resistible_',
  'sense_dependent_',
  'side_effect_',
  'source_',
];

/** True when a modifier typically requires player-defined details even on a single instance. */
export function modifierNeedsNote(modifierId: string): boolean {
  return NOTE_REQUIRED_IDS.has(modifierId)
    || NOTE_REQUIRED_PREFIXES.some((prefix) => modifierId.startsWith(prefix));
}
