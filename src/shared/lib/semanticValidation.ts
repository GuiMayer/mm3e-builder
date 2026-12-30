import { validateAfflictionComponent } from './afflictionConfiguration';
import type { RuleDiagnostic } from './diagnostics';
import type {
  IAdvantageDef,
  IAppliedModifier,
  ICharacter,
  ICharacterPower,
  ICharacterPowerComponent,
  IModifierDef,
  IPowerEffect,
  ISkillDef,
  IValidationRules,
} from '../../entities/types';
import { validateComponentModifiers } from './modifierValidation';
import { validateRequiredPowerFields } from './validation';
import { resolveEffectiveAction, resolveEffectiveDuration, resolveEffectiveRange } from './effectParameters';
import { isAffectsOthersModifier, isAttackModifier, resolveModifierDefinition } from './rulesCatalog';
import { buildTargetedEffectProfiles } from './offenseSummary';
import { validateAttackEffect } from './validation';

export type SemanticSeverity = 'error' | 'warning' | 'info';

export interface SemanticValidationIssue extends RuleDiagnostic {
  severity: SemanticSeverity;
  path: string;
  message: string;
  messageKey?: string;
  params?: Record<string, string | number>;
}

interface GameDataContext {
  powerDefs: IPowerEffect[];
  modifierDefs: IModifierDef[];
  skillDefs?: ISkillDef[];
  advantageDefs?: IAdvantageDef[];
  character?: ICharacter;
  language?: string;
}

function issue(path: string, message: string, severity: SemanticSeverity = 'error', messageKey?: string, params?: RuleDiagnostic['params'], names?: RuleDiagnostic['names']): SemanticValidationIssue {
  return { path, message, severity, messageKey, params, names };
}

/**
 * Check if a modifierId is valid for a given effectId.
 * Searches in both:
 * 1. Universal modifiers (from modifiers.json)
 * 2. Effect-specific extras/flaws (from powers.json[effectId].extras[] and .flaws[])
 *
 * Returns true if the modifier is found in either location.
 */
function isValidModifierForEffect(
  modifier: IAppliedModifier,
  effectId: string,
  context: GameDataContext
): boolean {
  const effectDef = context.powerDefs.find((def) => def.id === effectId);
  return !!effectDef && resolveModifierDefinition(modifier, effectDef, context.modifierDefs).definition !== undefined;
}

function validatePowerComponentForSave(
  component: ICharacterPowerComponent,
  path: string,
  rules: IValidationRules,
  context: GameDataContext
): SemanticValidationIssue[] {
  const issues: SemanticValidationIssue[] = [];
  const effectDef = context.powerDefs.find((def) => def.id === component.effectId);

  if (!effectDef) {
    issues.push(issue(`${path}.effectId`, `Unknown power effect "${component.effectId}".`, 'error', 'diagnostic.unknownEffect', { id: component.effectId }));
    return issues;
  }
  for (const modifier of component.modifiers) {
    if (!isValidModifierForEffect(modifier, component.effectId, context)) {
      issues.push(issue(`${path}.modifiers.${modifier.modifierId}`, `Unknown modifier source for "${modifier.modifierId}".`, 'error', context.modifierDefs.some(def => def.id === modifier.modifierId) ? 'diagnostic.invalidModifierSource' : 'diagnostic.unknownSource', { id: modifier.modifierId, effectId: component.effectId }));
    }
  }

  if (effectDef.variableCost?.options?.length && !component.variableCostOption) {
    issues.push(issue(`${path}.variableCostOption`, `${effectDef.name} requires a variable cost option.`, 'error', 'diagnostic.variableCost', {}, { effect: { kind: 'effect', id: effectDef.id } }));
  }

  if (rules.enforceRequiredPowerFields) {
    const fieldViolation = validateRequiredPowerFields(component, effectDef);
    if (fieldViolation) {
      issues.push({ ...issue(`${path}.fieldValues.${fieldViolation.field}`, fieldViolation.message), ...fieldViolation });
    }
  }

  const modifierViolations = validateComponentModifiers(
    component,
    effectDef,
    context.modifierDefs,
    // Attack caps require the actual character and are checked once below.
    { ...rules, enforceAccuratePLCap: false },
  );

  for (const violation of modifierViolations) {
    if (violation.type === 'duplicate_modifier') {
      const applied = component.modifiers.find(modifier => modifier.modifierId === violation.modifierId)!;
      const definition = resolveModifierDefinition(applied, effectDef, context.modifierDefs).definition;
      const language = context.language ?? 'en';
      issues.push({
        ...issue(`${path}.modifiers.${violation.modifierId}`, violation.message, 'warning'),
        messageKey: 'builder.duplicateModifierWarning',
        names: { modifier: { kind: 'modifier', id: violation.modifierId, effectId: effectDef.id, isPowerSpecific: applied.isPowerSpecific }, effect: { kind: 'effect', id: effectDef.id } },
        params: {
          modifier: definition?.i18n?.[language]?.name ?? definition?.name ?? violation.modifierId,
          count: component.modifiers.filter(modifier => modifier.modifierId === violation.modifierId).length,
          effect: effectDef.i18n?.[language]?.name ?? effectDef.name,
        },
      });
      continue;
    }
    issues.push({
      ...issue(`${path}.modifiers.${violation.modifierId}`, violation.message),
      ...violation,
      names: violation.names && Object.fromEntries(
        Object.entries(violation.names).map(([key, name]) => [
          key,
          name.kind === 'modifier'
            ? {
                ...name,
                effectId: effectDef.id,
                isPowerSpecific: key === 'modifier'
                  ? violation.isPowerSpecific
                  : component.modifiers.find(modifier => modifier.modifierId === name.id)?.isPowerSpecific,
              }
            : name,
        ])
      ),
      severity: violation.messageKey === 'diagnostic.effectRankCap' ? violation.severity : 'error',
    });
  }

  if (rules.enforceAfflictionProgression) issues.push(...validateAfflictionComponent(component, effectDef, context.modifierDefs).map(diagnostic => ({ ...diagnostic, severity: 'warning' as const, path: `${path}.fieldValues.afflictionDegrees` })));

  issues.push(...validateCoreModifierApplicability(component, effectDef, path, context.modifierDefs));

  return issues;
}

function hasModifier(component: ICharacterPowerComponent, modifierId: string): boolean {
  return component.modifiers.some((modifier) => modifier.modifierId === modifierId);
}

/** Rules whose applicability is explicit and does not require GM judgment. */
function validateCoreModifierApplicability(
  component: ICharacterPowerComponent,
  effectDef: IPowerEffect,
  path: string,
  modifierDefs: IModifierDef[],
): SemanticValidationIssue[] {
  const issues: SemanticValidationIssue[] = [];

  for (const modifier of component.modifiers) {
    const modifierPath = `${path}.modifiers.${modifier.modifierId}`;
    const trigger = typeof modifier.options?.trigger === 'string'
      ? modifier.options.trigger.trim()
      : '';

    if (isAffectsOthersModifier(modifier.modifierId) && effectDef.range !== 'personal') {
      issues.push(issue(modifierPath, 'Affects Others can only modify a Personal effect.', 'error', 'diagnostic.affectsOthers'));
    }

    if (isAttackModifier(modifier.modifierId) && effectDef.range !== 'personal') {
      issues.push(issue(modifierPath, 'Attack is intended for Personal effects.', 'warning', 'diagnostic.attackPersonal'));
    }

    if (
      modifier.modifierId === 'reaction'
      && effectDef.action !== 'standard'
      && effectDef.action !== 'move'
      && effectDef.action !== 'free'
    ) {
      issues.push(issue(modifierPath, 'Reaction can only modify an effect with a standard, move, or free default action.', 'error', 'diagnostic.reaction'));
    }

    if (
      (modifier.modifierId === 'reaction' || modifier.modifierId === 'triggered' || modifier.modifierId === 'reaction_insubstantial')
      && !trigger
    ) {
      const fallbackLabel = modifier.modifierId === 'triggered' ? 'Triggered' : 'Reaction';
      const modifierName = modifier.modifierId === 'reaction_insubstantial'
        ? { kind: 'modifier' as const, id: modifier.modifierId, effectId: effectDef.id, isPowerSpecific: modifier.isPowerSpecific }
        : { kind: 'modifier' as const, id: modifier.modifierId };
      issues.push(issue(modifierPath, `${fallbackLabel} requires a triggering circumstance.`, 'error', 'diagnostic.trigger', {}, { modifier: modifierName }));
    }

    if (modifier.modifierId === 'triggered' && resolveEffectiveDuration(effectDef.duration, component, { effect: effectDef, modifierDefs }).value !== 'instant') {
      issues.push(issue(modifierPath, 'Triggered can only modify an Instant effect.', 'error', 'diagnostic.triggered'));
    }

  }

  const parameterDiagnostics = [
    ...resolveEffectiveRange(effectDef.range, component, { effect: effectDef, modifierDefs }).diagnostics,
    ...resolveEffectiveDuration(effectDef.duration, component, { effect: effectDef, modifierDefs }).diagnostics,
    ...resolveEffectiveAction(effectDef.action, component, { effect: effectDef, modifierDefs }).diagnostics,
  ];
  for (const diagnostic of parameterDiagnostics) {
    issues.push({
      path: `${path}.modifiers.${diagnostic.modifierId}`,
      message: diagnostic.message,
      messageKey: diagnostic.messageKey,
      params: diagnostic.params,
      severity: 'warning',
    });
  }

  return issues;
}

/**
 * Enforce array constraints that are objective in the source rules. Subjective
 * array theme and GM approval remain outside automatic validation.
 */
function validateArrayRules(power: ICharacterPower): SemanticValidationIssue[] {
  const issues: SemanticValidationIssue[] = [];
  const hasDynamicAlternate = power.alternateEffects.some((alternate) => alternate.dynamic);
  const hasArray = power.alternateEffects.length > 0;

  if (power.baseDynamic && !hasDynamicAlternate) {
    issues.push(issue(
      'baseDynamic',
      'The base effect can only be Dynamic when the array has a Dynamic Alternate Effect.', 'error', 'diagnostic.dynamic',
    ));
  }

  const validateArrayComponent = (
    component: ICharacterPowerComponent,
    componentPath: string,
  ) => {
    if (hasModifier(component, 'alternate_effect')) {
      issues.push(issue(
        `${componentPath}.modifiers.alternate_effect`,
        'Use the Alternate Effects section to create an array; do not apply Alternate Effect directly to a component.', 'error', 'diagnostic.directAlternate',
      ));
    }
    if (hasArray && hasModifier(component, 'permanent_flaw')) {
      issues.push(issue(
        `${componentPath}.modifiers.permanent_flaw`,
        'Permanent effects cannot be part of an Alternate Effect array.', 'error', 'diagnostic.permanentArray',
      ));
    }
  };

  for (const [componentIndex, component] of power.components.entries()) {
    validateArrayComponent(component, `components.${componentIndex}`);
  }

  for (const [alternateIndex, alternate] of power.alternateEffects.entries()) {
    for (const [componentIndex, component] of alternate.components.entries()) {
      validateArrayComponent(component, `alternateEffects.${alternateIndex}.components.${componentIndex}`);
    }
  }

  return issues;
}

function validateLinkedRanges(power: ICharacterPower, context: GameDataContext): SemanticValidationIssue[] {
  const branches = [{ components: power.components, path: 'components' }, ...power.alternateEffects.map((alternate, index) => ({
    components: alternate.components,
    path: `alternateEffects.${index}.components`,
  }))];
  return branches.flatMap(({ components, path }) => {
    const ranges = components.flatMap(component => {
      const effect = context.powerDefs.find(definition => definition.id === component.effectId);
      return effect ? [resolveEffectiveRange(effect.range, component, { effect, modifierDefs: context.modifierDefs }).value] : [];
    });
    return new Set(ranges).size > 1
      ? [issue(path, 'Linked effects must have the same range.', 'warning', 'diagnostic.linkedRange')]
      : [];
  });
}

export function validatePowerForSave(
  power: ICharacterPower,
  rules: IValidationRules,
  context: GameDataContext,
): SemanticValidationIssue[] {
  const issues: SemanticValidationIssue[] = [];
  if (context.character && rules.enforcePLLimits && rules.enforceAccuratePLCap) {
    const character = context.character;
    const pl = character.header.powerLevel;
    const accurateComponents = new Set([
      ...power.components,
      ...power.alternateEffects.flatMap((alternate) => alternate.components),
    ].filter((component) => component.modifiers.some((modifier) => modifier.modifierId === 'accurate')).map((component) => component.id));
    const profiles = buildTargetedEffectProfiles(
      { ...character, powers: [...character.powers.filter(item => item.id !== power.id), power], manualOffenseRows: [] },
      context.powerDefs, context.skillDefs ?? [], context.advantageDefs ?? [], context.modifierDefs, undefined, [], false,
    ).filter((profile) => profile.sourceType === 'power' && profile.id.startsWith(`power:${power.id}:`) && profile.requiresAttackCheck
      && profile.effectRank !== null && accurateComponents.has(profile.componentId ?? ''));
    for (const profile of profiles) {
      const rank = profile.effectRank!;
      const violation = validateAttackEffect(profile.bonusValue ?? 0, rank, pl);
      if (violation) issues.push(issue(
        'components',
        `${profile.name}: attack ${profile.bonusValue ?? 0} + effect ${rank} exceeds ${pl * 2} (PL ${pl}).`,
        'warning', 'diagnostic.attackCap', { name: profile.name, attack: profile.bonusValue ?? 0, rank, limit: pl * 2, pl },
      ));
    }
  }
  const components = power.components.filter((component) => component.effectId !== '');

  if (components.length === 0) {
    issues.push(issue('components', 'Power must have at least one selected effect.', 'error', 'diagnostic.emptyPower'));
  }

  components.forEach((component, index) => {
    issues.push(...validatePowerComponentForSave(component, `components.${index}`, rules, context));
  });

  const alternateEffectNames = new Set<string>();
  power.alternateEffects.forEach((ae, aeIndex) => {
    const trimmedName = ae.name.trim();
    const normalizedName = trimmedName.toLowerCase();

    if (!trimmedName) {
      issues.push(issue(
        `alternateEffects.${aeIndex}.name`,
        `Alternate Effect ${aeIndex + 1} has no name.`,
        'warning', 'diagnostic.unnamedAlternate', { index: aeIndex + 1 },
      ));
    } else if (alternateEffectNames.has(normalizedName)) {
      issues.push(issue(
        `alternateEffects.${aeIndex}.name`,
        `Duplicate Alternate Effect name "${ae.name}". Each Alternate Effect must have a unique name.`, 'error', 'diagnostic.duplicateAlternate', { name: ae.name },
      ));
    }

    if (normalizedName) {
      alternateEffectNames.add(normalizedName);
    }

    ae.components
      .filter((component) => component.effectId !== '')
      .forEach((component, componentIndex) => {
        issues.push(...validatePowerComponentForSave(
          component,
          `alternateEffects.${aeIndex}.components.${componentIndex}`,
          rules,
          context,
        ));
      });
  });

  issues.push(...validateArrayRules(power));
  if (rules.enforceIncompatibleModifiers) issues.push(...validateLinkedRanges(power, context));

  return issues;
}

function validatePowerReferences(
  power: ICharacterPower,
  path: string,
  context: GameDataContext
): SemanticValidationIssue[] {
  const issues: SemanticValidationIssue[] = [];
  const validateComponentRefs = (component: ICharacterPowerComponent, componentPath: string) => {
    if (!context.powerDefs.some((def) => def.id === component.effectId)) {
      issues.push(issue(`${componentPath}.effectId`, `Unknown power effect "${component.effectId}".`, 'error', 'diagnostic.unknownEffect', { id: component.effectId }));
      return; // Stop validating modifiers if effect is unknown
    }

    // Validate modifiers: check both universal modifiers and effect-specific extras/flaws
    for (const [modifierIndex, modifier] of component.modifiers.entries()) {
      if (!isValidModifierForEffect(modifier, component.effectId, context)) {
        issues.push(issue(
          `${componentPath}.modifiers.${modifierIndex}.modifierId`,
          `Unknown modifier "${modifier.modifierId}".`, 'error', context.modifierDefs.some(def => def.id === modifier.modifierId) ? 'diagnostic.invalidModifierSource' : 'diagnostic.unknownModifier', { id: modifier.modifierId, effectId: component.effectId },
        ));
      }
    }
  };

  power.components.forEach((component, index) => validateComponentRefs(component, `${path}.components.${index}`));
  power.alternateEffects.forEach((ae, aeIndex) => {
    ae.components.forEach((component, componentIndex) => {
      validateComponentRefs(component, `${path}.alternateEffects.${aeIndex}.components.${componentIndex}`);
    });
  });

  return issues;
}

export function validateCharacterSemantics(
  character: ICharacter,
  context: GameDataContext,
): SemanticValidationIssue[] {
  const issues: SemanticValidationIssue[] = [];
  const skillIds = new Set(context.skillDefs?.map((skill) => skill.id) ?? []);
  const advantageIds = new Set(context.advantageDefs?.map((advantage) => advantage.id) ?? []);

  character.skills.forEach((skill, index) => {
    if (skillIds.size > 0 && !skillIds.has(skill.skillId)) {
      issues.push(issue(`skills.${index}.skillId`, `Unknown skill "${skill.skillId}".`, 'error', 'diagnostic.unknownSkill', { id: skill.skillId }));
    }
  });

  character.advantages.forEach((advantage, index) => {
    if (advantageIds.size > 0 && !advantageIds.has(advantage.advantageId)) {
      issues.push(issue(`advantages.${index}.advantageId`, `Unknown advantage "${advantage.advantageId}".`, 'error', 'diagnostic.unknownAdvantage', { id: advantage.advantageId }));
      return;
    }

    // Validate subtype requirements
    const advantageDef = context.advantageDefs?.find((def) => def.id === advantage.advantageId);
    if (advantageDef) {
      // Check if advantage requires a subtype but doesn't have one
      if (advantageDef.subtypeRequired && (!advantage.subtype || advantage.subtype.trim() === '')) {
        issues.push(issue(
          `advantages.${index}.subtype`,
          `Advantage "${advantageDef.name}" requires a subtype.`, 'error', 'diagnostic.advantageSubtype', {}, { advantage: { kind: 'advantage', id: advantageDef.id } },
        ));
      }

      // For skill-based advantages with subtypes, validate against known skills
      // Skill-based advantages are those with advantageType === 'skill' and have a subtypePrompt
      if (
        advantageDef.advantageType === 'skill' &&
        advantageDef.subtypePrompt &&
        advantage.subtype &&
        advantage.subtype.trim() !== ''
      ) {
        const skillExists = context.skillDefs?.some(
          (skill) => skill.name.toLowerCase() === advantage.subtype!.toLowerCase()
        );
        if (!skillExists && context.skillDefs && context.skillDefs.length > 0) {
          issues.push(issue(
            `advantages.${index}.subtype`,
            `Subtype "${advantage.subtype}" for advantage "${advantageDef.name}" must be a valid skill name.`,
            'warning', 'diagnostic.skillSubtype', { subtype: advantage.subtype }, { advantage: { kind: 'advantage', id: advantageDef.id } },
          ));
        }
      }
    }
  });

  character.powers.forEach((power, index) => {
    issues.push(...validatePowerReferences(power, `powers.${index}`, context));
  });

  (character.equipment ?? []).forEach((item, index) => {
    issues.push(...validatePowerReferences(item, `equipment.${index}`, context));
  });
  for (const [source, usage] of Object.entries(character.powerUsage ?? {})) {
    for (const [component, reserve] of Object.entries(usage.variable ?? {})) {
      const path = `powerUsage.${source}.variable.${component}`;
      reserve.configurations.forEach((configuration, index) => {
        issues.push(...validatePowerReferences(configuration, `${path}.configurations.${index}`, context));
      });
      if (reserve.appliedConfiguration) issues.push(...validatePowerReferences(reserve.appliedConfiguration, `${path}.appliedConfiguration`, context));
    }
  }

  return issues;
}
