import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DndContext } from '@dnd-kit/core';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { MODIFIER_DEFS, POWER_DEFS } from '../entities/gameDataLoaders';
import type { ICharacterPower, ICharacterPowerComponent, IModifierDef, IPowerEffect } from '../entities/types';
import { calculateComponentPricing, getPerRankModifierCost } from '../shared/lib/mathEngine';
import { resolveModifierDefinition } from '../shared/lib/rulesCatalog';
import {
  formatAppliedModifierBadge,
  formatModifierOptionDetails,
  formatPaletteModifierCost,
  formatPowerLevelModifierBadge,
  modifierNeedsNote,
} from '../shared/lib/modifierPresentation';
import { createPDFLabels } from '../services/pdf/pdfMessages';
import { formatComponentDetails } from '../services/pdf/components/powerDetails';
import { EffectPalette } from '../features/power-builder/EffectPalette';
import { ModifierParameterControls } from '../features/power-builder/components/ModifierParameterControls';
import { AppliedModifiers } from '../features/power-builder/components/AppliedModifiers';
import { PowerReferenceDialog } from '../features/sheet-core/PowerReferenceDialog';
import en from '../locales/en/translation.json';
import pt from '../locales/pt-BR/translation.json';

const getMod = (id: string): IModifierDef => MODIFIER_DEFS.find((item) => item.id === id)!;
const getEffect = (id: string): IPowerEffect => POWER_DEFS.find((item) => item.id === id)!;
const getSpecific = (effectId: string, modifierId: string): IModifierDef => {
  const effect = getEffect(effectId);
  return [...effect.extras, ...effect.flaws].find((item) => item.id === modifierId)!;
};

async function createI18n(lng: 'en' | 'pt-BR') {
  const i18n = createInstance();
  await i18n.init({
    lng,
    resources: { en: { translation: en }, 'pt-BR': { translation: pt } },
    keySeparator: false,
  });
  return i18n;
}

describe('Wave 2 catalog, presentation, and Power Builder UX fixes', () => {
  it('aligns affects_objects.costValue with default +1/rank pricing', () => {
    expect(getMod('affects_objects').costValue).toBe(1);
    const weaken = getEffect('weaken');
    const comp: ICharacterPowerComponent = {
      id: 'w1',
      effectId: 'weaken',
      ranks: 5,
      modifiers: [{ modifierId: 'affects_objects', ranks: 1, isPowerSpecific: false }],
    };
    expect(calculateComponentPricing(comp, weaken, MODIFIER_DEFS).total).toBe(10);
  });

  it('keeps RAW-corrected descriptions in modifiers.json and powers.json', () => {
    const multiattack = getMod('multiattack');
    expect(multiattack.longDescription).toMatch(/Single Target/i);
    expect(multiattack.longDescription).toMatch(/Multiple Targets/i);
    expect(multiattack.longDescription).toMatch(/Covering Attack/i);

    const affectsCorporeal = getMod('affects_corporeal');
    expect(affectsCorporeal.longDescription).not.toMatch(/half effect/i);
    expect(affectsCorporeal.longDescription).toMatch(/Insubstantial 4/i);

    const area = getMod('area');
    expect(area.options?.find((opt) => opt.label === 'Cylinder')?.notes).toMatch(/30/);
    expect(area.options?.find((opt) => opt.label === 'Line')?.notes).toMatch(/6/);
    expect(area.options?.find((opt) => opt.label === 'Shapeable')?.notes).toMatch(/30/);
    expect(area.options?.find((opt) => opt.label === 'Cloud')?.notes).toMatch(/15/);

    const attack = getMod('attack');
    expect(attack.longDescription).toMatch(/personal/i);
    expect(attack.longDescription).not.toMatch(/personal or area effect/i);

    const impervious = getMod('impervious');
    expect(impervious.longDescription).toMatch(/equal to or less than|half/i);

    const checkRequired = getMod('check_required');
    expect(checkRequired.description).toMatch(/additional rank|\(ranks\s*[-−]\s*1\)|10\s*\+\s*\(/i);

    const increasedAction = getMod('increased_action');
    expect(increasedAction.longDescription).not.toMatch(/full round/i);
    expect(increasedAction.i18n?.['pt-BR']?.longDescription).not.toMatch(/rodada completa/i);

    const unreliable = getMod('unreliable');
    expect(unreliable.description).not.toMatch(/per scene/i);
    expect(unreliable.i18n?.['pt-BR']?.description).not.toMatch(/por cena/i);

    expect(getSpecific('affliction', 'cumulative').description).not.toMatch(/after full recovery/i);
    expect(getSpecific('affliction', 'progressive').longDescription).toMatch(/fail/i);
    expect(getSpecific('affliction', 'instant_recovery').description).toMatch(/automatic|no check/i);
  });

  it('scales power-specific flat_ranked, maxRanks, repeatable, subtypes, and side_effect_luck properly', () => {
    for (const [effectId, modId] of [
      ['enhanced-trait', 'reduced_trait'],
      ['luck-control', 'luck_advantage'],
      ['morph', 'metamorph'],
      ['move-object', 'improvised_weapon_move_object'],
      ['communication', 'rapid'],
    ] as const) {
      expect(getSpecific(effectId, modId).costType).toBe('flat_ranked');
    }

    expect(getSpecific('communication', 'dimensional').maxRanks).toBe(3);
    expect(getSpecific('remote-sensing', 'dimensional').maxRanks).toBe(3);
    expect(getSpecific('mind-reading', 'subtle_mind_reading').maxRanks).toBe(2);
    expect(getSpecific('burrowing', 'ranged')).toMatchObject({ repeatable: true, maxRanks: 2 });
    expect(getSpecific('senses', 'ranged_senses')).toMatchObject({ repeatable: true, maxRanks: 2 });

    expect(getSpecific('affliction', 'alternate_resistance').subtypes?.map((s) => s.id)).toEqual(['will', 'fortitude', 'dodge', 'parry', 'toughness']);
    expect(getSpecific('nullify', 'alternate_resistance').subtypes?.map((s) => s.id)).toEqual(['will', 'fortitude', 'dodge', 'parry', 'toughness']);
    expect(getSpecific('concealment', 'area').repeatable).toBe(true);
    expect(getSpecific('burrowing', 'limited').repeatable).toBe(true);
    expect(getSpecific('communication', 'limited').repeatable).toBe(true);
    expect(getSpecific('concealment', 'limited').repeatable).toBe(true);

    for (const [effectId, modId] of [
      ['concealment', 'precise'],
      ['create', 'precise'],
      ['create', 'innate'],
      ['remote-sensing', 'noticeable'],
      ['senses', 'noticeable'],
      ['weaken', 'incurable'],
    ] as const) {
      expect(getSpecific(effectId, modId).maxRanks).toBe(1);
    }

    const sideEffectLuck = getSpecific('luck-control', 'side_effect_luck');
    expect(getPerRankModifierCost({ modifierId: 'side_effect_luck', ranks: 1, isPowerSpecific: true }, sideEffectLuck)).toBe(-1);
    expect(getPerRankModifierCost({ modifierId: 'side_effect_luck', ranks: 1, isPowerSpecific: true, options: { sideEffectAlways: true } }, sideEffectLuck)).toBe(-2);
  });

  it('formats modifier badges, options, and PDF details centrally without leaking camelCase keys', () => {
    const ptLabels = createPDFLabels('pt-BR');
    const enLabels = createPDFLabels('en');
    const areaDef = getMod('area');
    const sideEffectDef = getMod('side_effect');
    const subtleDef = getMod('subtle');

    const areaBadge = formatAppliedModifierBadge(
      { modifierId: 'area', ranks: 2, option: 'Burst', options: { affectedRanks: 4 } },
      areaDef,
      'pt-BR',
      ptLabels,
    );
    expect(areaBadge).toContain('Explosão');
    expect(areaBadge).toContain('[R1–4]');

    const sideEffectDetails = formatModifierOptionDetails(
      { modifierId: 'side_effect', ranks: 1, options: { sideEffectAlways: true, note: 'Recoil' } },
      sideEffectDef,
      'pt-BR',
      ptLabels,
    );
    expect(sideEffectDetails).toContain('Sempre ocorre');
    expect(sideEffectDetails).toContain('Recoil');
    expect(sideEffectDetails.join(' ')).not.toContain('sideEffectAlways');

    expect(formatPowerLevelModifierBadge('activation', 'move', 'Ativação', ptLabels)).toBe('Ativação (Movimento)');
    expect(formatPowerLevelModifierBadge('removable', 'easily_removable', 'Removível', ptLabels)).toBe('Facilmente removível');
    expect(formatPowerLevelModifierBadge('removable', 'removable', 'Removable', enLabels)).toBe('Removable');

    const comp: ICharacterPowerComponent = {
      id: 'c1',
      effectId: 'damage',
      ranks: 8,
      modifiers: [
        { modifierId: 'area', ranks: 1, option: 'Perception', options: { alreadySenseDependent: true, affectedRanks: 5 } },
        { modifierId: 'side_effect', ranks: 1, options: { sideEffectAlways: true } },
        { modifierId: 'subtle', ranks: 2, options: { note: 'Silent' } },
      ],
    };
    const pdfText = formatComponentDetails(comp, POWER_DEFS, MODIFIER_DEFS, ptLabels, 'pt-BR');
    expect(pdfText).not.toContain('alreadySenseDependent');
    expect(pdfText).not.toContain('sideEffectAlways');
    expect(pdfText).not.toContain('affectedRanks');
    expect(pdfText).toContain('Já é dependente de sentido');
    expect(pdfText).toContain('Sempre ocorre');
    expect(pdfText).toContain(subtleDef.name);
  });

  it('shows effective -2/rank and hides Ranks: 1 on unranked flat modifiers in PowerReferenceDialog', async () => {
    const i18n = await createI18n('en');
    const damage = getEffect('damage');
    const sideEffectDef = resolveModifierDefinition({ modifierId: 'side_effect', ranks: 1 }, damage, MODIFIER_DEFS).definition;
    const htmlSide = renderToStaticMarkup(
      createElement(
        I18nextProvider,
        { i18n },
        createElement(PowerReferenceDialog, {
          onClose: () => {},
          target: {
            kind: 'modifier',
            effectName: 'Damage',
            reference: {
              effectId: 'damage',
              source: 'generic',
              definition: sideEffectDef,
              applied: { modifierId: 'side_effect', ranks: 1, options: { sideEffectAlways: true } },
            },
          },
        }),
      ),
    );
    expect(htmlSide).toContain('-2');
    expect(htmlSide).not.toContain('Ranks: 1');

    const power: ICharacterPower = {
      id: 'p1',
      name: 'Silent Blast',
      notes: '',
      components: [{
        id: 'c1',
        effectId: 'damage',
        ranks: 6,
        modifiers: [{ modifierId: 'precise', ranks: 1, isPowerSpecific: false }],
      }],
      alternateEffects: [],
    };
    const preciseHtml = renderToStaticMarkup(
      createElement(
        I18nextProvider,
        { i18n },
        createElement(PowerReferenceDialog, {
          onClose: () => {},
          target: { kind: 'power', power },
        }),
      ),
    );
    expect(preciseHtml).not.toContain('Ranks: 1');
  });

  it('excludes linked & alternate_effect from EffectPalette Extras, redirects searches, and formats cost ranges', async () => {
    const i18n = await createI18n('en');
    const t = i18n.t.bind(i18n);
    const damage = getEffect('damage');
    const flight = getEffect('flight');

    expect(formatPaletteModifierCost(getMod('affects_objects'), damage, t)).toBe(`+0/+1/${t('common.rank')}`);
    expect(formatPaletteModifierCost(getMod('reaction'), damage, t)).toBe(`+3/${t('common.rank')}`);
    expect(formatPaletteModifierCost(getMod('reaction'), flight, t)).toBe(`+1/${t('common.rank')}`);
    expect(formatPaletteModifierCost(getMod('reaction'), undefined, t)).toBe(`+1/+3/${t('common.rank')}`);
    expect(formatPaletteModifierCost(getMod('side_effect'), damage, t)).toBe(`−1/−2/${t('common.rank')}`);
    expect(formatPaletteModifierCost(getMod('area'), damage, t)).toBe(`+1/+2/${t('common.rank')}`);
    expect(formatPaletteModifierCost(getMod('activation'), damage, t)).toBe(`−1/−2 ${t('common.flat')}`);
    expect(formatPaletteModifierCost(getMod('removable'), damage, t)).toBe('−1/−2 / 5 PP');

    const baseProps = {
      selectedEffect: damage,
      tab: 'extras' as const,
      setActiveTab: () => {},
      scrollPositions: new Map<string, number>(),
      onFilterChange: () => {},
      onAddModifier: () => {},
      collapsed: false,
      onToggleCollapse: () => {},
      onFocusLinkedEffect: () => {},
      onFocusAlternateEffects: () => {},
    };
    const linkedHtml = renderToStaticMarkup(
      createElement(
        I18nextProvider,
        { i18n },
        createElement(DndContext, null, createElement(EffectPalette, { ...baseProps, filter: 'linked' })),
      ),
    );
    expect(linkedHtml).toContain(en['palette.linkedHint']);
    expect(linkedHtml).toContain(en['palette.goToLinkedControl']);
    expect(linkedHtml).not.toContain('class="palette-item-add"');

    const aeHtml = renderToStaticMarkup(
      createElement(
        I18nextProvider,
        { i18n },
        createElement(DndContext, null, createElement(EffectPalette, { ...baseProps, filter: 'alternate effect' })),
      ),
    );
    expect(aeHtml).toContain(en['palette.alternateEffectHint']);
    expect(aeHtml).toContain(en['palette.goToAlternateControl']);
    expect(aeHtml).not.toContain('class="palette-item-add"');
  });

  it('shows note input on single applications of note-requiring modifiers and sideEffectAlways for side_effect_luck', async () => {
    const i18n = await createI18n('en');
    for (const id of [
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
    ]) {
      expect(modifierNeedsNote(id), id).toBe(true);
      const html = renderToStaticMarkup(
        createElement(
          I18nextProvider,
          { i18n },
          createElement(ModifierParameterControls, {
            applied: { modifierId: id, ranks: 1 },
            definition: getMod(id),
            effectRanks: 5,
            onRanksChange: () => {},
            onOptionsChange: () => {},
          }),
        ),
      );
      expect(html, `note input for ${id}`).toContain('applied-mod-instance-note');
    }

    const luck = getEffect('luck-control');
    const luckHtml = renderToStaticMarkup(
      createElement(
        I18nextProvider,
        { i18n },
        createElement(AppliedModifiers, {
          comp: { id: 'l1', effectId: 'luck-control', ranks: 3, modifiers: [{ modifierId: 'side_effect_luck', ranks: 1, isPowerSpecific: true }] },
          effectDef: luck,
          effectRanks: 3,
          allModDefs: [...MODIFIER_DEFS, ...luck.extras, ...luck.flaws],
          genericModifierDefs: MODIFIER_DEFS,
          modifierIncompatibilities: {},
          onEditComponent: () => {},
        }),
      ),
    );
    expect(luckHtml).toContain(en['builder.sideEffectAlways']);
  });
});
