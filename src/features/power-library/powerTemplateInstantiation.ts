import type { ICharacterPower, ICharacterPowerComponent } from '../../entities/types';
import { createId } from '../../shared/lib/identity';
import type { PowerTemplate, PowerTemplateComponent } from './types';
import { libraryText, powerBookTitle } from './types';

export function needsEnhancedTarget(component: ICharacterPowerComponent): boolean {
  if (component.variableCostOption === 'Enhanced Teleport' && component.fieldValues?.enhancedScope === 'manual') return false;
  if (component.variableCostOption === 'Enhanced Advantage') return !component.fieldValues?.enhancedAdvantageId;
  if (component.variableCostOption?.startsWith('Enhanced Extra')) return !component.fieldValues?.enhancedExtraId;
  return !component.enhancedTarget;
}

export function instantiatePowerTemplate(template: PowerTemplate, ranks = 1, language = 'en'): ICharacterPower {
  if (!Number.isSafeInteger(ranks) || ranks < 1) throw new Error('Invalid template ranks');
  const instantiate = (component: PowerTemplateComponent): ICharacterPowerComponent => {
    const { scalable, scaledModifiers, modifierRanksOnly, rankMultiplier, scaledSenseTraits, chooseSenses, chooseEnhancedTrait, choices, triggerText, ...fields } = component;
    // These describe catalog choices, not fields in the saved character model.
    void chooseSenses; void chooseEnhancedTrait; void choices;
    const result = { ...structuredClone(fields), id: createId(), ranks: scalable && !modifierRanksOnly ? ranks * (rankMultiplier ?? 1) : component.ranks };
    // Profiles buy Immunity by its printed rank, including custom packages of 3, 40 or 140.
    if (result.effectId === 'immunity' && !result.variableCostOption) result.immunityByRank = true;
    result.modifiers = result.modifiers.map(modifier => ({ ...modifier, instanceId: createId(),
      ...(triggerText && ['reaction', 'triggered'].includes(modifier.modifierId)
        ? { options: { ...modifier.options, trigger: libraryText(triggerText, language) } } : {}),
      ranks: scaledModifiers?.includes(modifier.modifierId) ? modifier.ranks * (modifierRanksOnly ? ranks : result.ranks) : modifier.ranks }));
    if (scaledSenseTraits) result.senseTraits = result.senseTraits?.map(trait => ({ ...trait, ranks: trait.ranks * ranks }));
    return result;
  };
  return {
    id: createId(), name: libraryText(template.name, language),
    components: template.components.map(instantiate),
    notes: [libraryText(template.summary, language), template.ruleNote ? libraryText(template.ruleNote, language) : '', template.sourceFormula ? `${language.startsWith('pt') ? 'Composição original do livro' : 'Original book configuration'}: ${template.sourceFormula}` : '', `${powerBookTitle(template)} · ${libraryText(template.name, language)} · p. ${template.page}`].filter(Boolean).join('\n'),
    descriptors: [...(template.descriptors ?? [])],
    alternateEffects: (template.alternateEffects ?? []).map(alternate => ({
      id: createId(), name: libraryText(alternate.name, language), notes: '',
      dynamic: alternate.dynamic ?? false, components: alternate.components.map(instantiate),
    })),
    ...(template.activation ? { activation: template.activation } : {}),
    ...(template.removable ? { removable: template.removable } : {}),
    ...(template.baseDynamic ? { baseDynamic: true } : {}),
  };
}
