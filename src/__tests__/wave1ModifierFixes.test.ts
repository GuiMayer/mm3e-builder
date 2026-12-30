import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { ADVANTAGE_DEFS, MODIFIER_DEFS, POWER_DEFS, SKILL_DEFS } from '../entities/gameDataLoaders';
import { createDefaultCharacter } from '../entities/characterDefaults';
import type { ICharacterPower, ICharacterPowerComponent } from '../entities/types';
import { calculateComponentPricing, calculatePowerPricing } from '../shared/lib/mathEngine';
import { resolveEffectiveAction, resolveEffectiveDuration, resolveEffectiveRange } from '../shared/lib/effectParameters';
import { buildTargetedEffectProfiles } from '../shared/lib/offenseSummary';
import { affectsOnlyOthers } from '../shared/lib/strengthContributions';
import { validateModifierMaxRanks } from '../shared/lib/modifierValidation';
import { validatePowerForSave } from '../shared/lib/semanticValidation';
import { DEFAULT_VALIDATION_RULES } from '../shared/lib/validationRules';
import { resolveModifierDefinition } from '../shared/lib/rulesCatalog';
import { getBlockingPowerSaveIssues } from '../features/power-builder/powerSavePolicy';
import { AppliedModifiers } from '../features/power-builder/components/AppliedModifiers';
import { describeResourcePower } from '../services/resourceDescription';
import en from '../locales/en/translation.json';
import pt from '../locales/pt-BR/translation.json';

const context = {
  powerDefs: POWER_DEFS,
  modifierDefs: MODIFIER_DEFS,
  skillDefs: SKILL_DEFS,
  advantageDefs: ADVANTAGE_DEFS,
};

const getEffect = (id: string) => POWER_DEFS.find((effect) => effect.id === id)!;

const makePower = (
  components: ICharacterPowerComponent[],
  overrides: Partial<ICharacterPower> = {},
): ICharacterPower => ({
  id: 'power-1',
  name: 'Test Power',
  notes: '',
  components,
  alternateEffects: [],
  ...overrides,
});

const identityLabels = (key: string) => key;

async function renderAppliedModifiers(
  comp: ICharacterPowerComponent,
  lng: 'en' | 'pt-BR' = 'pt-BR',
) {
  const effectDef = getEffect(comp.effectId);
  const i18n = createInstance();
  await i18n.init({
    lng,
    resources: { en: { translation: en }, 'pt-BR': { translation: pt } },
    keySeparator: false,
  });
  return renderToStaticMarkup(
    createElement(
      I18nextProvider,
      { i18n },
      createElement(AppliedModifiers, {
        comp,
        effectDef,
        effectRanks: comp.ranks,
        allModDefs: [...MODIFIER_DEFS, ...effectDef.extras, ...effectDef.flaws],
        genericModifierDefs: MODIFIER_DEFS,
        modifierIncompatibilities: {},
        onEditComponent: () => {},
      }),
    ),
  );
}

describe('Wave 1 canonical modifier fixes', () => {
  it('does not mislabel removable: "none" as Easily Removable in describeResourcePower', () => {
    const base = makePower([{ id: 'c1', effectId: 'damage', ranks: 5, modifiers: [] }], {
      name: 'Laser',
      removable: 'none',
    });
    const noneText = describeResourcePower(base, POWER_DEFS, MODIFIER_DEFS, identityLabels);
    expect(noneText).not.toContain('Easily Removable');
    expect(noneText).not.toContain('Removable');

    const removableText = describeResourcePower(
      { ...base, removable: 'removable', activation: 'move' },
      POWER_DEFS,
      MODIFIER_DEFS,
      identityLabels,
    );
    expect(removableText).toContain('Removable');
    expect(removableText).toContain('Activation: move');

    const easyText = describeResourcePower(
      { ...base, removable: 'easily_removable', activation: 'standard' },
      POWER_DEFS,
      MODIFIER_DEFS,
      identityLabels,
    );
    expect(easyText).toContain('Easily Removable');
    expect(easyText).toContain('Activation: standard');
  });

  it('prices Perception Area at +1/rank by default and +2/rank when already Sense-Dependent', () => {
    const damage = getEffect('damage');
    const makeAreaComp = (options?: Record<string, boolean>): ICharacterPowerComponent => ({
      id: 'c1',
      effectId: 'damage',
      ranks: 10,
      modifiers: [{ modifierId: 'area', ranks: 1, option: 'Perception', options }],
    });

    expect(calculateComponentPricing(makeAreaComp(), damage, MODIFIER_DEFS).total).toBe(20);
    expect(calculateComponentPricing(makeAreaComp({ alreadySenseDependent: true }), damage, MODIFIER_DEFS).total).toBe(30);
    expect(calculateComponentPricing(makeAreaComp({ includesSenseDependent: true }), damage, MODIFIER_DEFS).total).toBe(20);
    expect(calculateComponentPricing(makeAreaComp({ includesSenseDependent: false }), damage, MODIFIER_DEFS).total).toBe(30);
  });

  it('prices Mind Reading Limited to Emotions at -1/rank (10 PP at rank 10)', () => {
    const mindReading = getEffect('mind-reading');
    const comp: ICharacterPowerComponent = {
      id: 'c1',
      effectId: 'mind-reading',
      ranks: 10,
      modifiers: [{ modifierId: 'limited_to_emotions', ranks: 1, isPowerSpecific: true }],
    };
    expect(calculateComponentPricing(comp, mindReading, MODIFIER_DEFS).total).toBe(10);
  });

  it('scales action_healing and action_luck ranks in both pricing and effective action', () => {
    const healing = getEffect('healing');
    const healComp = (ranks: number): ICharacterPowerComponent => ({
      id: 'h1',
      effectId: 'healing',
      ranks: 10,
      modifiers: [{ modifierId: 'action_healing', ranks, isPowerSpecific: true }],
    });
    expect(resolveEffectiveAction(healing.action, healComp(1), { effect: healing, modifierDefs: MODIFIER_DEFS }).value).toBe('move');
    expect(calculateComponentPricing(healComp(1), healing, MODIFIER_DEFS).total).toBe(30);
    expect(resolveEffectiveAction(healing.action, healComp(2), { effect: healing, modifierDefs: MODIFIER_DEFS }).value).toBe('free');
    expect(calculateComponentPricing(healComp(2), healing, MODIFIER_DEFS).total).toBe(40);

    const luck = getEffect('luck-control');
    const luckComp = (ranks: number): ICharacterPowerComponent => ({
      id: 'l1',
      effectId: 'luck-control',
      ranks: 3,
      modifiers: [{ modifierId: 'action_luck', ranks, isPowerSpecific: true }],
    });
    expect(resolveEffectiveAction(luck.action, luckComp(1), { effect: luck, modifierDefs: MODIFIER_DEFS }).value).toBe('free');
    expect(calculateComponentPricing(luckComp(1), luck, MODIFIER_DEFS).total).toBe(6);
    expect(resolveEffectiveAction(luck.action, luckComp(2), { effect: luck, modifierDefs: MODIFIER_DEFS }).value).toBe('move');
    expect(calculateComponentPricing(luckComp(2), luck, MODIFIER_DEFS).total).toBe(3);
    expect(resolveEffectiveAction(luck.action, luckComp(3), { effect: luck, modifierDefs: MODIFIER_DEFS }).value).toBe('standard');
    expect(calculateComponentPricing(luckComp(3), luck, MODIFIER_DEFS).total).toBe(2);
  });

  it('keeps subtle_move_object and dimensional_senses flat with canonical maxRanks', () => {
    const moveObject = getEffect('move-object');
    const subtleDef = resolveModifierDefinition(
      { modifierId: 'subtle_move_object', ranks: 1, isPowerSpecific: true },
      moveObject,
      MODIFIER_DEFS,
    ).definition!;
    expect(subtleDef.costType).toBe('flat');
    expect(subtleDef.maxRanks).toBe(2);
    expect(
      calculateComponentPricing(
        { id: 'm1', effectId: 'move-object', ranks: 5, modifiers: [{ modifierId: 'subtle_move_object', ranks: 2, isPowerSpecific: true }] },
        moveObject,
        MODIFIER_DEFS,
      ).total,
    ).toBe(12);
    expect(validateModifierMaxRanks([{ modifierId: 'subtle_move_object', ranks: 3 }], [subtleDef])).toHaveLength(1);

    const senses = getEffect('senses');
    const dimDef = resolveModifierDefinition(
      { modifierId: 'dimensional_senses', ranks: 1, isPowerSpecific: true },
      senses,
      MODIFIER_DEFS,
    ).definition!;
    expect(dimDef.costType).toBe('flat');
    expect(dimDef.maxRanks).toBe(3);
    expect(
      calculateComponentPricing(
        { id: 's1', effectId: 'senses', ranks: 5, modifiers: [{ modifierId: 'dimensional_senses', ranks: 3, isPowerSpecific: true }] },
        senses,
        MODIFIER_DEFS,
      ).total,
    ).toBe(8);
    expect(validateModifierMaxRanks([{ modifierId: 'dimensional_senses', ranks: 4 }], [dimDef])).toHaveLength(1);
  });

  it('uses fixed-package ranks for Immunity in offenseSummary profiles', () => {
    const character = createDefaultCharacter({
      powers: [
        makePower([
          {
            id: 'imm-full',
            effectId: 'immunity',
            ranks: 1,
            variableCostOption: 'Common descriptor / Life support',
            modifiers: [{ modifierId: 'affects_others', ranks: 1, isPowerSpecific: false }],
          },
        ], { id: 'p-full', name: 'Share Life Support' }),
        makePower([
          {
            id: 'imm-partial',
            effectId: 'immunity',
            ranks: 1,
            variableCostOption: 'Common descriptor / Life support',
            modifiers: [{ modifierId: 'affects_others', ranks: 1, isPowerSpecific: false, options: { affectedRanks: 5 } }],
          },
        ], { id: 'p-partial', name: 'Partial Life Support' }),
      ],
    });
    const profiles = buildTargetedEffectProfiles(character, POWER_DEFS, SKILL_DEFS, ADVANTAGE_DEFS, MODIFIER_DEFS);
    const fullProfile = profiles.find((entry) => entry.sourceName === 'Share Life Support');
    expect(fullProfile?.effectRank).toBe(10);
    expect(fullProfile?.effect).toBe('Immunity 10');

    const partialProfiles = profiles.filter((entry) => entry.sourceName === 'Partial Life Support');
    expect(partialProfiles.map((entry) => entry.effectRank)).toEqual([5]);
  });

  it('handles prefixed affects_others_* and attack_* clones in pricing, range, offense, and filtering', () => {
    const insubstantial = getEffect('insubstantial');
    const leaping = getEffect('leaping');
    const variable = getEffect('variable');
    const morph = getEffect('morph');

    // Pricing: +1/rank default (self + others) vs +0/rank (affectsOnlyOthers)
    const insubBoth: ICharacterPowerComponent = {
      id: 'i1', effectId: 'insubstantial', ranks: 4,
      modifiers: [{ modifierId: 'affects_others_insubstantial', ranks: 1, isPowerSpecific: true }],
    };
    const insubOnly: ICharacterPowerComponent = {
      id: 'i2', effectId: 'insubstantial', ranks: 4,
      modifiers: [{ modifierId: 'affects_others_insubstantial', ranks: 1, isPowerSpecific: true, options: { affectsOnlyOthers: true } }],
    };
    expect(calculateComponentPricing(insubBoth, insubstantial, MODIFIER_DEFS).total).toBe(24);
    expect(calculateComponentPricing(insubOnly, insubstantial, MODIFIER_DEFS).total).toBe(20);
    expect(affectsOnlyOthers(insubOnly)).toBe(true);
    expect(affectsOnlyOthers(insubBoth)).toBe(false);

    const leapBoth: ICharacterPowerComponent = {
      id: 'lp1', effectId: 'leaping', ranks: 4,
      modifiers: [{ modifierId: 'affects_others_leaping', ranks: 1, isPowerSpecific: true }],
    };
    const leapOnly: ICharacterPowerComponent = {
      id: 'lp2', effectId: 'leaping', ranks: 4,
      modifiers: [{ modifierId: 'affects_others_leaping', ranks: 1, isPowerSpecific: true, options: { affectsOnlyOthers: true } }],
    };
    expect(calculateComponentPricing(leapBoth, leaping, MODIFIER_DEFS).total).toBe(8);
    expect(calculateComponentPricing(leapOnly, leaping, MODIFIER_DEFS).total).toBe(4);
    expect(affectsOnlyOthers(leapOnly)).toBe(true);

    const varOnly: ICharacterPowerComponent = {
      id: 'v1', effectId: 'variable', ranks: 5,
      modifiers: [{ modifierId: 'affects_others_variable', ranks: 1, isPowerSpecific: true, options: { affectsOnlyOthers: true } }],
    };
    const varRanged: ICharacterPowerComponent = {
      id: 'v2', effectId: 'variable', ranks: 5,
      modifiers: [
        { modifierId: 'affects_others_variable', ranks: 1, isPowerSpecific: true },
        { modifierId: 'ranged_variable', ranks: 1, isPowerSpecific: true },
      ],
    };
    expect(calculateComponentPricing(varOnly, variable, MODIFIER_DEFS).total).toBe(35);
    expect(calculateComponentPricing(varRanged, variable, MODIFIER_DEFS).total).toBe(45);
    expect(resolveEffectiveRange('personal', varRanged, { effect: variable, modifierDefs: MODIFIER_DEFS })).toEqual({
      value: 'ranged',
      diagnostics: [],
    });
    expect(affectsOnlyOthers(varOnly)).toBe(true);

    // attack_insubstantial: +0/rank attack-only vs +1/rank both
    const atkInsubOnly: ICharacterPowerComponent = {
      id: 'ai1', effectId: 'insubstantial', ranks: 4,
      modifiers: [{ modifierId: 'attack_insubstantial', ranks: 1, isPowerSpecific: true }],
    };
    const atkInsubBoth: ICharacterPowerComponent = {
      id: 'ai2', effectId: 'insubstantial', ranks: 4,
      modifiers: [{ modifierId: 'attack_insubstantial', ranks: 1, isPowerSpecific: true, options: { attackIncludesSelf: true } }],
    };
    expect(calculateComponentPricing(atkInsubOnly, insubstantial, MODIFIER_DEFS).total).toBe(20);
    expect(calculateComponentPricing(atkInsubBoth, insubstantial, MODIFIER_DEFS).total).toBe(24);
    expect(resolveEffectiveRange('personal', atkInsubOnly, { effect: insubstantial, modifierDefs: MODIFIER_DEFS })).toEqual({
      value: 'close',
      diagnostics: [],
    });

    const atkMorph: ICharacterPowerComponent = {
      id: 'am1', effectId: 'morph', ranks: 1,
      modifiers: [{ modifierId: 'attack_morph', ranks: 1, isPowerSpecific: true }],
    };
    expect(resolveEffectiveRange('personal', atkMorph, { effect: morph, modifierDefs: MODIFIER_DEFS })).toEqual({
      value: 'close',
      diagnostics: [],
    });

    // Offense profiles generated for all prefixed clones
    const character = createDefaultCharacter({
      powers: [
        makePower([atkInsubOnly], { id: 'p-ai', name: 'Phase Attack' }),
        makePower([atkMorph], { id: 'p-am', name: 'Morph Attack' }),
        makePower([insubBoth], { id: 'p-io', name: 'Share Phase' }),
        makePower([varRanged], { id: 'p-vr', name: 'Share Variable' }),
      ],
    });
    const profiles = buildTargetedEffectProfiles(character, POWER_DEFS, SKILL_DEFS, ADVANTAGE_DEFS, MODIFIER_DEFS);
    expect(profiles.some((entry) => entry.sourceName === 'Phase Attack' && entry.range === 'close')).toBe(true);
    expect(profiles.some((entry) => entry.sourceName === 'Morph Attack' && entry.range === 'close')).toBe(true);
    expect(profiles.some((entry) => entry.sourceName === 'Share Phase' && entry.range === 'close')).toBe(true);
    expect(profiles.some((entry) => entry.sourceName === 'Share Variable' && entry.range === 'ranged')).toBe(true);
  });

  it('blocks structural Alternate Effect array errors while keeping applicability non-blocking', () => {
    const directAE = makePower(
      [{ id: 'c1', effectId: 'damage', ranks: 10, modifiers: [{ modifierId: 'alternate_effect', ranks: 1, isPowerSpecific: false }] }],
    );
    expect(getBlockingPowerSaveIssues(directAE, DEFAULT_VALIDATION_RULES, context)).toContainEqual(
      expect.objectContaining({ messageKey: 'diagnostic.directAlternate', severity: 'error' }),
    );

    const permanentInArray = makePower(
      [{ id: 'c1', effectId: 'protection', ranks: 6, modifiers: [{ modifierId: 'permanent_flaw', ranks: 1, isPowerSpecific: false }] }],
      {
        alternateEffects: [
          {
            id: 'ae1',
            name: 'Alt',
            notes: '',
            dynamic: false,
            components: [{ id: 'ac1', effectId: 'damage', ranks: 6, modifiers: [] }],
          },
        ],
      },
    );
    expect(getBlockingPowerSaveIssues(permanentInArray, DEFAULT_VALIDATION_RULES, context)).toContainEqual(
      expect.objectContaining({ messageKey: 'diagnostic.permanentArray', severity: 'error' }),
    );

    const nonBlocking = makePower([{
      id: 'c1',
      effectId: 'damage',
      ranks: 6,
      modifiers: [
        { modifierId: 'affects_others', ranks: 1, isPowerSpecific: false },
        { modifierId: 'triggered', ranks: 1, isPowerSpecific: false },
        { modifierId: 'reaction', ranks: 1, isPowerSpecific: false },
      ],
    }]);
    expect(getBlockingPowerSaveIssues(nonBlocking, DEFAULT_VALIDATION_RULES, context)).toEqual([]);
  });

  it('allows Reaction on move-action effects (Blink Teleport) at +3/rank without errors', () => {
    const teleport = getEffect('teleport');
    const power = makePower([{
      id: 't1',
      effectId: 'teleport',
      ranks: 5,
      modifiers: [{ modifierId: 'reaction', ranks: 1, isPowerSpecific: false, options: { trigger: 'Imminent attack' } }],
    }]);

    expect(calculatePowerPricing(power, POWER_DEFS, MODIFIER_DEFS).total).toBe(25);
    expect(resolveEffectiveAction(teleport.action, power.components[0], { effect: teleport, modifierDefs: MODIFIER_DEFS })).toEqual({
      value: 'reaction',
      diagnostics: [],
      maintenanceAction: undefined,
      trigger: 'Imminent attack',
    });
    const issues = validatePowerForSave(power, DEFAULT_VALIDATION_RULES, context);
    expect(issues.some((issue) => issue.messageKey === 'diagnostic.reaction')).toBe(false);
    expect(issues.some((issue) => issue.messageKey === 'diagnostic.trigger')).toBe(false);
  });

  it('resolves all 6 power-specific Continuous modifiers and flags conflicts', () => {
    const cases: Array<[string, string]> = [
      ['create', 'continuous'],
      ['transform', 'continuous'],
      ['extra-limbs', 'continuous_extra_limbs'],
      ['flight', 'continuous_flight'],
      ['insubstantial', 'continuous_insubstantial'],
      ['move-object', 'continuous_move_object'],
    ];
    for (const [effectId, modifierId] of cases) {
      const effectDef = getEffect(effectId);
      const comp: ICharacterPowerComponent = {
        id: `c-${effectId}`,
        effectId,
        ranks: 4,
        modifiers: [{ modifierId, ranks: 1, isPowerSpecific: true }],
      };
      expect(resolveEffectiveDuration(effectDef.duration, comp, { effect: effectDef, modifierDefs: MODIFIER_DEFS })).toEqual({
        value: 'continuous',
        diagnostics: [],
      });
    }

    const extraLimbs = getEffect('extra-limbs');
    const extraLimbsAction = resolveEffectiveAction(
      extraLimbs.action,
      { id: 'el1', effectId: 'extra-limbs', ranks: 2, modifiers: [{ modifierId: 'continuous_extra_limbs', ranks: 1, isPowerSpecific: true }] },
      { effect: extraLimbs, modifierDefs: MODIFIER_DEFS },
    );
    expect(extraLimbsAction.value).toBe('free');
    expect(extraLimbsAction.maintenanceAction).toBeUndefined();

    const create = getEffect('create');
    const conflicting = resolveEffectiveDuration(
      create.duration,
      {
        id: 'cr1',
        effectId: 'create',
        ranks: 4,
        modifiers: [
          { modifierId: 'continuous', ranks: 1, isPowerSpecific: true },
          { modifierId: 'permanent', ranks: 1, isPowerSpecific: true },
        ],
      },
      { effect: create, modifierDefs: MODIFIER_DEFS },
    );
    expect(conflicting.diagnostics.length).toBeGreaterThan(0);
    expect(conflicting.provisional).toBe(true);
  });

  it('validates and exposes trigger input for reaction_insubstantial', async () => {
    const insubstantial = getEffect('insubstantial');
    const missingTrigger = makePower([{
      id: 'i1',
      effectId: 'insubstantial',
      ranks: 4,
      modifiers: [{ modifierId: 'reaction_insubstantial', ranks: 1, isPowerSpecific: true }],
    }]);
    expect(validatePowerForSave(missingTrigger, DEFAULT_VALIDATION_RULES, context)).toContainEqual(
      expect.objectContaining({ messageKey: 'diagnostic.trigger', path: 'components.0.modifiers.reaction_insubstantial' }),
    );

    const withTrigger = makePower([{
      id: 'i1',
      effectId: 'insubstantial',
      ranks: 4,
      modifiers: [{ modifierId: 'reaction_insubstantial', ranks: 1, isPowerSpecific: true, options: { trigger: 'When hit' } }],
    }]);
    expect(validatePowerForSave(withTrigger, DEFAULT_VALIDATION_RULES, context).some((issue) => issue.messageKey === 'diagnostic.trigger')).toBe(false);
    expect(resolveEffectiveAction(insubstantial.action, withTrigger.components[0], { effect: insubstantial, modifierDefs: MODIFIER_DEFS }).trigger).toBe('When hit');

    const html = await renderAppliedModifiers(withTrigger.components[0], 'pt-BR');
    expect(html).toContain('When hit');
  });

  it('renders localized Wave 1 controls in AppliedModifiers', async () => {
    const areaHtml = await renderAppliedModifiers({
      id: 'd1', effectId: 'damage', ranks: 10,
      modifiers: [{ modifierId: 'area', ranks: 1, option: 'Perception' }],
    }, 'pt-BR');
    expect(areaHtml).toContain(pt['builder.alreadySenseDependent']);
    expect(areaHtml).not.toContain('Includes Sense-Dependent');

    const varHtml = await renderAppliedModifiers({
      id: 'v1', effectId: 'variable', ranks: 5,
      modifiers: [{ modifierId: 'affects_others_variable', ranks: 1, isPowerSpecific: true }],
    }, 'pt-BR');
    expect(varHtml).toContain(pt['builder.affectsOnlyOthers']);

    const insubHtml = await renderAppliedModifiers({
      id: 'i1', effectId: 'insubstantial', ranks: 4,
      modifiers: [
        { modifierId: 'affects_others_insubstantial', ranks: 1, isPowerSpecific: true },
        { modifierId: 'attack_insubstantial', ranks: 1, isPowerSpecific: true },
      ],
    }, 'pt-BR');
    expect(insubHtml).toContain(pt['builder.affectsOnlyOthers']);
    expect(insubHtml).toContain(pt['builder.attackIncludesSelf']);

    const leapHtml = await renderAppliedModifiers({
      id: 'l1', effectId: 'leaping', ranks: 4,
      modifiers: [{ modifierId: 'affects_others_leaping', ranks: 1, isPowerSpecific: true }],
    }, 'en');
    expect(leapHtml).toContain(en['builder.affectsOnlyOthers']);
  });
});
