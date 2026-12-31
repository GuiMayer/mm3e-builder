import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DndContext } from '@dnd-kit/core';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { ADVANTAGE_DEFS, MODIFIER_DEFS, POWER_DEFS, SKILL_DEFS } from '../entities/gameDataLoaders';
import { createDefaultCharacter } from '../entities/characterDefaults';
import type { ICharacterPower, ICharacterPowerComponent, IModifierDef, IPowerEffect } from '../entities/types';
import { validateComponentModifiers, validateIncompatibleModifiers, validateModifierMaxRanks } from '../shared/lib/modifierValidation';
import { validatePowerForSave } from '../shared/lib/semanticValidation';
import { DEFAULT_VALIDATION_RULES } from '../shared/lib/validationRules';
import { resolveEffectiveAction, resolveEffectiveRange } from '../shared/lib/effectParameters';
import { buildTargetedEffectProfiles } from '../shared/lib/offenseSummary';
import { getRankBoundaries } from '../shared/lib/componentRanks';
import { EffectPalette } from '../features/power-builder/EffectPalette';
import { BuilderMetadata } from '../features/power-builder/components/BuilderMetadata';
import { AppliedModifiers } from '../features/power-builder/components/AppliedModifiers';
import { ModifierParameterControls } from '../features/power-builder/components/ModifierParameterControls';
import en from '../locales/en/translation.json';
import pt from '../locales/pt-BR/translation.json';

const getMod = (id: string): IModifierDef => MODIFIER_DEFS.find((item) => item.id === id)!;
const getEffect = (id: string): IPowerEffect => POWER_DEFS.find((item) => item.id === id)!;
const context = { powerDefs: POWER_DEFS, modifierDefs: MODIFIER_DEFS, skillDefs: SKILL_DEFS, advantageDefs: ADVANTAGE_DEFS };

async function createI18n(lng: 'en' | 'pt-BR') {
  const i18n = createInstance();
  await i18n.init({
    lng,
    resources: { en: { translation: en }, 'pt-BR': { translation: pt } },
    keySeparator: false,
  });
  return i18n;
}

describe('Wave 3 validation, parameters, offense, catalog i18n, and UI polish', () => {
  it('deduplicates symmetric incompatible pairs and validates colliding generic/specific IDs separately', () => {
    const accurate = getMod('accurate');
    const inaccurate = getMod('inaccurate');
    const violations = validateIncompatibleModifiers(
      [{ modifierId: 'accurate', ranks: 1 }, { modifierId: 'inaccurate', ranks: 1 }],
      [accurate, inaccurate],
    );
    expect(violations).toHaveLength(1);

    // Colliding ID: communication.dimensional (specific, maxRanks 3) vs generic dimensional (maxRanks 3)
    const comm = getEffect('communication');
    const comp: ICharacterPowerComponent = {
      id: 'c1',
      effectId: 'communication',
      ranks: 4,
      modifiers: [
        { modifierId: 'limited', ranks: 1, isPowerSpecific: false },
        { modifierId: 'limited', ranks: 1, isPowerSpecific: true },
        { modifierId: 'dimensional', ranks: 4, isPowerSpecific: true },
      ],
    };
    const compViolations = validateComponentModifiers(comp, comm, MODIFIER_DEFS, DEFAULT_VALIDATION_RULES);
    const dimViolation = compViolations.find((v) => v.modifierId === 'dimensional');
    expect(dimViolation).toMatchObject({ type: 'max_ranks', isPowerSpecific: true });

    // Effect-rank-cap non-blocking warnings
    const overRank = validateModifierMaxRanks(
      [
        { modifierId: 'penetrating', ranks: 6 },
        { modifierId: 'split', ranks: 6 },
        { modifierId: 'affects_corporeal', ranks: 6 },
        { modifierId: 'quirk', ranks: 6 },
      ],
      [getMod('penetrating'), getMod('split'), getMod('affects_corporeal'), getMod('quirk')],
      4,
    );
    expect(overRank).toHaveLength(4);
    expect(overRank.every((v) => v.severity === 'warning' && v.messageKey === 'diagnostic.effectRankCap')).toBe(true);
  });

  it('emits advisory attackPersonal warning and checks effective duration for triggered', () => {
    const damage = getEffect('damage');
    const attackOnNonPersonal: ICharacterPower = {
      id: 'p1',
      name: 'Attack on Damage',
      notes: '',
      components: [{ id: 'c1', effectId: 'damage', ranks: 5, modifiers: [{ modifierId: 'attack', ranks: 1, isPowerSpecific: false }] }],
      alternateEffects: [],
    };
    const issues = validatePowerForSave(attackOnNonPersonal, DEFAULT_VALIDATION_RULES, context);
    expect(issues).toContainEqual(expect.objectContaining({ messageKey: 'diagnostic.attackPersonal', severity: 'warning' }));

    const nonInstantTriggered: ICharacterPower = {
      id: 'p2',
      name: 'Sustained Triggered',
      notes: '',
      components: [{
        id: 'c1',
        effectId: 'damage',
        ranks: 5,
        modifiers: [
          { modifierId: 'increased_duration', ranks: 1, isPowerSpecific: false },
          { modifierId: 'triggered', ranks: 1, isPowerSpecific: false, options: { trigger: 'Touch' } },
        ],
      }],
      alternateEffects: [],
    };
    const triggeredIssues = validatePowerForSave(nonInstantTriggered, DEFAULT_VALIDATION_RULES, context);
    expect(triggeredIssues).toContainEqual(expect.objectContaining({ messageKey: 'diagnostic.triggered' }));
    expect(damage.duration).toBe('instant');
  });

  it('emits rangeRank on Range: Rank effects and ignores blank trigger shadowing', () => {
    const rankRangeResult = resolveEffectiveRange(
      getEffect('communication').range,
      { id: 'c1', effectId: 'communication', ranks: 3, modifiers: [{ modifierId: 'reduced_range', ranks: 1 }] },
    );
    expect(rankRangeResult.diagnostics[0]?.messageKey).toBe('builder.validation.rangeRank');

    const damage = getEffect('damage');
    const actionRes = resolveEffectiveAction(
      damage.action,
      {
        id: 'c1',
        effectId: 'damage',
        ranks: 5,
        modifiers: [
          { modifierId: 'triggered', ranks: 1, options: { trigger: '   ' } },
          { modifierId: 'reaction', ranks: 1, options: { trigger: 'On parry' } },
        ],
      },
      { effect: damage, modifierDefs: MODIFIER_DEFS },
    );
    expect(actionRes.trigger).toBe('On parry');
  });

  it('hardens offenseSummary (absent DEX, Ranged trim, Inaccurate sign, Area/notes, Resistible, Nullify, negative STR)', () => {
    expect(getRankBoundaries([], -1)).toEqual([]);

    const character = createDefaultCharacter({
      abilities: { ...createDefaultCharacter().abilities, dex: 3, str: -5 },
      absentAbilities: ['dex'],
      skills: [{ skillId: 'ranged_combat', subtype: '  Laser  ', ranks: 4, otherBonus: 0 }],
      powers: [
        {
          id: 'p-ranged-absent',
          name: 'Laser',
          notes: '',
          components: [{ id: 'c1', effectId: 'damage', ranks: 5, modifiers: [{ modifierId: 'increased_range', ranks: 1 }] }],
          alternateEffects: [],
        },
        {
          id: 'p-notes',
          name: 'Mega Blast',
          notes: '',
          components: [{
            id: 'c2',
            effectId: 'damage',
            ranks: 8,
            modifiers: [
              { modifierId: 'area', ranks: 1, option: 'Burst' },
              { modifierId: 'selective', ranks: 1 },
              { modifierId: 'extended_range', ranks: 2 },
              { modifierId: 'homing', ranks: 1 },
              { modifierId: 'indirect', ranks: 2 },
              { modifierId: 'ricochet', ranks: 1 },
              { modifierId: 'split', ranks: 1 },
              { modifierId: 'affects_corporeal', ranks: 4 },
              { modifierId: 'affects_insubstantial', ranks: 2 },
              { modifierId: 'reach', ranks: 1 },
              { modifierId: 'resistible', ranks: 1 },
            ],
          }],
          alternateEffects: [],
        },
        {
          id: 'p-neg-str',
          name: 'Weak Punch',
          notes: '',
          components: [{ id: 'c4', effectId: 'damage', ranks: 3, fieldValues: { damageBasis: 'strength-based' }, modifiers: [] }],
          alternateEffects: [],
        },
      ],
    });
    const profiles = buildTargetedEffectProfiles(character, POWER_DEFS, SKILL_DEFS, ADVANTAGE_DEFS, MODIFIER_DEFS);
    expect(profiles.find((p) => p.sourceName === 'Laser')).toBeUndefined();
    expect(profiles.find((p) => p.sourceName === 'Weak Punch')).toBeUndefined();
    const restored = buildTargetedEffectProfiles({ ...character, absentAbilities: [] }, POWER_DEFS, SKILL_DEFS, ADVANTAGE_DEFS, MODIFIER_DEFS);
    expect(restored.find((p) => p.sourceName === 'Weak Punch')).toMatchObject({
      effectRank: -2, resistance: 'Toughness DC 13', requiresAttackCheck: true,
    });

    const mega = profiles.find((p) => p.sourceName === 'Mega Blast')!;
    expect(mega.notes).toContain('Area (Burst, Dodge DC 18 half)');
    expect(mega.notes).toContain('Selective');
    expect(mega.notes).toContain('Extended Range 2');
    expect(mega.notes).toContain('Homing 1');
    expect(mega.notes).toContain('Indirect 2');
    expect(mega.notes).toContain('Ricochet 1');
    expect(mega.notes).toContain('Split 1');
    expect(mega.notes).toContain('Affects Corporeal 4');
    expect(mega.notes).toContain('Affects Insubstantial 2');
    expect(mega.notes).toContain('Reach 1');
    expect(mega.resistance).toContain('(+ Resistible)');

    // Ranged skill trim + Inaccurate formatting (no "+ Inaccurate -N") + Nullify alternate_resistance
    const rangedHero = createDefaultCharacter({
      abilities: { ...createDefaultCharacter().abilities, dex: 2 },
      skills: [{ skillId: 'ranged_combat', subtype: '  Bolt  ', ranks: 4, otherBonus: 0 }],
      powers: [
        {
          id: 'p-bolt',
          name: 'Bolt',
          notes: '',
          components: [{
            id: 'b1',
            effectId: 'damage',
            ranks: 6,
            modifiers: [
              { modifierId: 'increased_range', ranks: 1 },
              { modifierId: 'inaccurate', ranks: 1 },
            ],
          }],
          alternateEffects: [],
        },
        {
          id: 'p-nullify',
          name: 'Counter',
          notes: '',
          components: [{ id: 'c3', effectId: 'nullify', ranks: 6, modifiers: [{ modifierId: 'alternate_resistance', ranks: 1 }] }],
          alternateEffects: [],
        },
      ],
    });
    const rangedProfiles = buildTargetedEffectProfiles(rangedHero, POWER_DEFS, SKILL_DEFS, ADVANTAGE_DEFS, MODIFIER_DEFS);
    const bolt = rangedProfiles.find((p) => p.sourceName === 'Bolt')!;
    expect(bolt.bonusValue).toBe(4);
    expect(bolt.bonusBreakdown).toContain('Inaccurate -2');
    expect(bolt.bonusBreakdown).not.toContain('+ Inaccurate -2');

    const nullify = rangedProfiles.find((p) => p.sourceName === 'Counter')!;
    expect(nullify.resistance).toContain('Alternate');
    expect(nullify.resistance).not.toContain('Fortitude');
  });

  it('has 100% PT-BR coverage across all 213 power-specific modifiers and clean catalog polish', () => {
    expect(getMod('diminished_range').i18n?.['pt-BR']?.name).toBe('Alcance Diminuído');
    expect(getMod('reduced_range').i18n?.['pt-BR']?.name).toBe('Alcance Reduzido');
    expect(getMod('activation').appliesToPower).toBe(true);
    expect(getMod('area').repeatable).toBe(true);
    expect(getMod('area').maxRanks).toBeUndefined();
    expect(getMod('alternate_resistance').subtypes?.map((s) => s.id)).toEqual(['will', 'fortitude', 'dodge', 'parry', 'toughness']);
    expect(getMod('alternate_resistance').subtypes?.every((s) => Boolean(s.i18n?.['pt-BR']?.label))).toBe(true);
    expect(pt['palette.flatRank']).toBe('fixo/rank');
    expect(pt['diagnostic.triggered']).toContain('Gatilho');

    let totalSpecific = 0;
    for (const effect of POWER_DEFS) {
      for (const mod of [...effect.extras, ...effect.flaws]) {
        totalSpecific++;
        const ptBlock = mod.i18n?.['pt-BR'];
        expect(ptBlock, `${effect.id}.${mod.id} missing pt-BR`).toBeDefined();
        expect(ptBlock?.name?.trim(), `${effect.id}.${mod.id} missing pt-BR name`).toBeTruthy();
        expect(ptBlock?.description?.trim(), `${effect.id}.${mod.id} missing pt-BR description`).toBeTruthy();
        if (mod.longDescription) {
          expect(ptBlock?.longDescription?.trim(), `${effect.id}.${mod.id} missing pt-BR longDescription`).toBeTruthy();
        }
      }
    }
    expect(totalSpecific).toBe(213);
  });

  it('polishes EffectPalette accent-insensitive PT-BR search, BuilderMetadata clamp, and AppliedModifiers/ParameterControls i18n', async () => {
    const ptI18n = await createI18n('pt-BR');
    const damage = getEffect('damage');
    const paletteHtml = renderToStaticMarkup(
      createElement(
        I18nextProvider,
        { i18n: ptI18n },
        createElement(
          DndContext,
          null,
          createElement(EffectPalette, {
            filter: 'duracao',
            tab: 'extras',
            setActiveTab: () => {},
            scrollPositions: new Map<string, number>(),
            onFilterChange: () => {},
            selectedEffect: damage,
            onAddModifier: () => {},
            collapsed: false,
            onToggleCollapse: () => {},
          }),
        ),
      ),
    );
    expect(paletteHtml).toContain('Duração Aumentada');
    expect(paletteHtml).toContain('aria-live="polite"');

    // Removable discount clamp on 1 PP power (adjustedArrayCost=1, removableDiscount=1 => effective=0 => pill hidden)
    const metaHtml = renderToStaticMarkup(
      createElement(
        I18nextProvider,
        { i18n: ptI18n },
        createElement(BuilderMetadata, {
          power: { id: 'p1', name: 'Tiny', notes: '', components: [], alternateEffects: [], removable: 'removable' },
          setPower: () => {},
          descriptorEditor: {
            descriptors: [],
            selectedDescriptorIndex: null,
            selectDescriptor: () => {},
            removeDescriptor: () => {},
            descriptorInputRef: { current: null },
            descriptorInput: '',
            setDescriptorInput: () => {},
            applyCurrentDescriptor: () => {},
            canApplyDescriptor: false,
            hasPendingText: false,
          },
          costUnit: 'EP',
          equipmentMode: false,
          removableDiscount: 1,
          adjustedArrayCost: 1,
          isMobile: false,
          activationSelectRef: { current: null },
          removableSelectRef: { current: null },
          highlightedGlobal: null,
        }),
      ),
    );
    expect(metaHtml).not.toContain('build-removable-discount');
    expect(metaHtml).toMatch(/<label[^>]+for="/);

    // ModifierParameterControls omits (+0/rank) on alternate_resistance and renders EP unit
    const altResHtml = renderToStaticMarkup(
      createElement(
        I18nextProvider,
        { i18n: ptI18n },
        createElement(ModifierParameterControls, {
          applied: { modifierId: 'alternate_resistance', ranks: 1, options: { subtypeId: 'will' } },
          definition: getMod('alternate_resistance'),
          effectRanks: 5,
          costUnit: 'EP',
          onRanksChange: () => {},
          onOptionsChange: () => {},
        }),
      ),
    );
    expect(altResHtml).not.toContain('(+0/');

    const featureHtml = renderToStaticMarkup(
      createElement(
        I18nextProvider,
        { i18n: ptI18n },
        createElement(ModifierParameterControls, {
          applied: { modifierId: 'feature', ranks: 1 },
          definition: getMod('feature'),
          effectRanks: 5,
          costUnit: 'EP',
          onRanksChange: () => {},
          onOptionsChange: () => {},
        }),
      ),
    );
    expect(featureHtml).toContain('EP');

    const areaAppliedHtml = renderToStaticMarkup(
      createElement(
        I18nextProvider,
        { i18n: ptI18n },
        createElement(AppliedModifiers, {
          comp: { id: 'a1', effectId: 'damage', ranks: 5, modifiers: [{ modifierId: 'area', ranks: 1 }] },
          effectDef: damage,
          effectRanks: 5,
          allModDefs: MODIFIER_DEFS,
          genericModifierDefs: MODIFIER_DEFS,
          modifierIncompatibilities: {},
          costUnit: 'EP',
          onEditComponent: () => {},
        }),
      ),
    );
    expect(areaAppliedHtml).toContain(pt['builder.selectOption']);
    expect(areaAppliedHtml).toContain('aria-label=');
  });
});
