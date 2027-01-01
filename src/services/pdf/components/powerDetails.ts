import { afflictionSummary, afflictionFallbackLabel, isAfflictionField } from '../../../shared/lib/afflictionConfiguration';
import { ADVANTAGE_DEFS } from '../../../entities/gameDataLoaders';
import { enhancedAdvantage } from '../../../shared/lib/enhancedTraits';
import { displayRanks, getAffectedRanks } from '../../../shared/lib/componentRanks';
import { formatModifierOptionDetails } from '../../../shared/lib/modifierPresentation';
import { englishPDFLabels, type PDFLabels } from '../pdfMessages';
import { SENSE_TRAITS } from '../../../data/senseTraits';
import type { ICharacterPower, ICharacterPowerComponent, IPowerEffect, IModifierDef } from '../../../entities/types';
import { resolveModifierDefinition } from '../../../shared/lib/rulesCatalog';
import { escapeHtml, nl2br } from './utils';

/** Display-only formatter. Each modifier stays attached to its own Linked component. */
export function formatComponentDetails(component: ICharacterPowerComponent, powerDefs: IPowerEffect[], modifierDefs: IModifierDef[], labels: PDFLabels = englishPDFLabels, language?: string): string {
  const resolvedLanguage = language ?? (labels('other') === 'outros' ? 'pt-BR' : 'en');
  const effect = powerDefs.find(definition => definition.id === component.effectId);
  const association = enhancedAdvantage(component);
  const advantage = association && ADVANTAGE_DEFS.find(item => item.id === association.advantageId);
  const fields = Object.entries(component.fieldValues ?? {}).filter(([key]) => !isAfflictionField(key)).map(([key, value]) => {
    if (key === 'attackSkill') return `${labels('Combat skill specialization')}: ${value || labels('No specialization')}`;
    if (advantage && key === 'enhancedAdvantageId') return advantage.i18n?.[resolvedLanguage]?.name ?? advantage.name;
    if (advantage && key === 'enhancedAdvantageSubtype') return String(value);
    const field = effect?.configurableFields?.find(item => item.id === key);
    const values = (Array.isArray(value) ? value : [value]).map(item => {
      const option = field?.options?.find(option => option.value === item)?.label;
      if (key === 'resistance' || key === 'targetTrait') {
        const name = item.charAt(0).toUpperCase() + item.slice(1);
        return labels(option ?? name);
      }
      return option ?? item;
    });
    const title = key === 'targetTrait' ? labels('Target trait') :
      field?.label ?? key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ');
    return `${title}: ${values.join(', ')}`;
  });
  fields.push(...afflictionSummary(component, key => labels(afflictionFallbackLabel(key)), effect, modifierDefs));
  const senses = component.senseTraits?.map(trait => [labels(SENSE_TRAITS.find(def => def.id === trait.id)?.label ?? trait.id), trait.ranks > 1 ? trait.ranks : '', trait.senseType ? labels(trait.senseType) : '', trait.scope ? labels(trait.scope) : '', trait.detail].filter(Boolean).join(' ')) ?? [];
  const modifiers = component.modifiers.map(modifier => {
    const definition = effect ? resolveModifierDefinition(modifier, effect, modifierDefs).definition : undefined;
    const options = formatModifierOptionDetails(modifier, definition, resolvedLanguage, labels);
    const affectedRanks = getAffectedRanks(modifier);
    return [definition?.name ?? modifier.modifierId, modifier.ranks !== 1 ? modifier.ranks : '', modifier.option ? `(${labels(modifier.option)})` : '', options.length ? `(${options.join(', ')})` : '', affectedRanks !== undefined ? `[${affectedRanks} ${labels('ranks')}]` : ''].filter(value => value !== '').join(' ');
  });
  return [`${effect?.name ?? component.effectId} ${displayRanks(component, effect)}`, component.variableCostOption, fields.length ? `(${fields.join('; ')})` : '', senses.length ? `[${senses.join('; ')}]` : '', modifiers.length ? `— ${modifiers.join(', ')}` : ''].filter(Boolean).join(' ');
}

export function renderPowerDetails(power: ICharacterPower, powerDefs: IPowerEffect[], modifierDefs: IModifierDef[], labels: PDFLabels = englishPDFLabels, language?: string): string {
  const components = power.components.map(component => `<div class="power-effects pdf-flow-line">${escapeHtml(formatComponentDetails(component, powerDefs, modifierDefs, labels, language))}</div>`).join('');
  const alternates = power.alternateEffects.map(alternate => `<div class="power-alternate"><div class="pdf-flow-line"><strong>${escapeHtml(labels(alternate.dynamic ? 'Dynamic Alternate Effect' : 'Alternate Effect'))}: ${escapeHtml(alternate.name || labels('Unnamed'))}</strong></div>${alternate.components.map(component => `<div class="power-effects pdf-flow-line">${escapeHtml(formatComponentDetails(component, powerDefs, modifierDefs, labels, language))}</div>`).join('')}${alternate.notes ? `<div class="power-description pdf-flow-line">${nl2br(alternate.notes)}</div>` : ''}</div>`).join('');
  return `${components}${power.baseDynamic ? `<div class="pdf-flow-line">${labels('Dynamic base effect')}</div>` : ''}${power.descriptors?.length ? `<div class="power-description pdf-flow-line">${escapeHtml(power.descriptors.join(', '))}</div>` : ''}${power.activation === 'move' || power.activation === 'standard' ? `<div class="power-description pdf-flow-line">${labels('Activation')}: ${escapeHtml(labels(power.activation))}</div>` : ''}${alternates}${power.notes ? `<div class="power-description pdf-flow-line">${nl2br(power.notes)}</div>` : ''}`;
}
