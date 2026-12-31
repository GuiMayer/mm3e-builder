import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { beforeAll, describe, expect, it } from 'vitest';
import en from '../locales/en/translation.json';
import { createDefaultCharacter } from '../entities/characterDefaults';
import { MODIFIER_DEFS, POWER_DEFS, SKILL_DEFS } from '../entities/gameDataLoaders';
import type { ICharacter, ICharacterPowerComponent } from '../entities/types';
import { AttackSkillEditor } from '../features/power-builder/components/AttackSkillEditor';
import { getPowerPLViolation } from '../features/power-builder/hooks/usePowerCostCalculation';
import { buildTargetedEffectProfiles } from '../shared/lib/offenseSummary';
import { collectSheetAudit } from '../shared/hooks/usePLValidation';
import { DEFAULT_VALIDATION_RULES } from '../shared/lib/validationRules';
import { serializeCharacterJSON } from '../services/character-file/exportCharacter';
import { importCharacterJSON } from '../services/character-file/importCharacter';
import { renderOffenseSection } from '../services/pdf/components/OffenseSection';

const i18n = createInstance();
beforeAll(async () => { await i18n.init({ lng: 'en', resources: { en: { translation: en } } }); });

function hero(attackSkill?: string) {
  const character = createDefaultCharacter({
    advantages: [{ advantageId: 'close_attack', ranks: 2 }],
    skills: [
      { skillId: 'close_combat', subtype: 'Touch', ranks: 4 },
      { skillId: 'close_combat', subtype: 'Unarmed', ranks: 3 },
      { skillId: 'ranged_combat', subtype: 'Bows', ranks: 6 },
    ],
    powers: [{ id: 'power', name: 'Death Touch', notes: '', alternateEffects: [], components: [{
      id: 'main', effectId: 'affliction', ranks: 10, modifiers: [],
      fieldValues: { resistance: 'fortitude', ...(attackSkill !== undefined && { attackSkill }) },
    }] }],
  });
  character.abilities.fgt = 5;
  character.abilities.dex = 1;
  character.header.powerLevel = 10;
  return character;
}

const rows = (character: ICharacter) => buildTargetedEffectProfiles(character, POWER_DEFS, SKILL_DEFS, [], MODIFIER_DEFS)
  .filter(row => row.sourceType === 'power');
function editor(character: ICharacter, component: ICharacterPowerComponent = character.powers[0].components[0]) {
  return renderToStaticMarkup(createElement(I18nextProvider, { i18n },
    createElement(AttackSkillEditor, { component, character, profiles: rows(character), onChange: () => {} })));
}
const review = (character: ICharacter) => getPowerPLViolation({
  character, power: character.powers[0], powerDefs: POWER_DEFS, modifierDefs: MODIFIER_DEFS, powerLevel: 10,
});
const reopen = (character: ICharacter) =>
  importCharacterJSON(new File([serializeCharacterJSON(character, 'en', [])], 'hero.json', { type: 'application/json' }));

describe('Combat specialization in Power Builder', () => {
  it('shows automatic selection before any association and keeps unrelated skills out', () => {
    const character = hero();
    expect(editor(character)).toContain('Match the power name');
    expect(editor(character)).toContain('Touch');
    expect(editor(character)).not.toContain('Bows');
    expect(rows(character)[0].bonusValue).toBe(7);
    expect(review(character)).toBeNull();
    character.powers[0].name = ' TOUCH ';
    expect(rows(character)[0].bonusValue).toBe(11);
  });

  it('uses the selected specialization for both the preview and PL, without changing resistance', () => {
    const character = hero('Touch');
    expect(editor(character)).toContain('FGT 5 + Close Atk 2 + Close Combat: Touch 4');
    expect(rows(character)[0]).toMatchObject({ bonusValue: 11, resistance: 'Fortitude DC 20' });
    expect(review(character)).toMatchObject({ actual: 21, limit: 20 });
    expect(collectSheetAudit(character, [], SKILL_DEFS, DEFAULT_VALIDATION_RULES).checks)
      .toContainEqual(expect.objectContaining({ terms: [11, 10], violation: expect.objectContaining({ actual: 21 }) }));
  });

  it.each([undefined, '', 'Touch'])('preserves automatic, none and explicit choices through JSON (%s)', async value => {
    const character = hero(value);
    character.powers[0].name = 'Touch';
    const restored = await reopen(character);
    expect(restored.powers[0].components[0].fieldValues?.attackSkill).toBe(value);
    expect(rows(restored)[0].bonusValue).toBe(value === '' ? 7 : 11);
    expect(editor(restored)).toContain('No specialization');
  });

  it('offers an active Enhanced Skill even when no natural Touch ranks exist', () => {
    const character = hero();
    character.skills = [];
    character.powers.push({ id: 'skill', name: 'Training', notes: '', alternateEffects: [], components: [{
      id: 'grant', effectId: 'enhanced-trait', ranks: 4, modifiers: [], variableCostOption: 'Enhanced Skill',
      enhancedTarget: { kind: 'skill', skillId: 'close_combat', subtype: 'Touch' },
    }] });
    expect(editor(character)).toContain('skill:touch');
    character.powers[0].components[0].fieldValues!.attackSkill = 'Touch';
    expect(rows(character)[0].bonusValue).toBe(11);
    expect(character.skills).toEqual([]);
  });

  it('keeps an alternate ranged attack independent after a save and range change', async () => {
    const character = hero('Touch');
    character.powers[0].alternateEffects = [{ id: 'alt', name: 'Bolt', notes: '', dynamic: false, components: [{
      id: 'bolt', effectId: 'damage', ranks: 5, fieldValues: { attackSkill: 'Bows' },
      modifiers: [{ modifierId: 'increased_range', ranks: 1 }],
    }] }];
    const restored = await reopen(character);
    const alternate = restored.powers[0].alternateEffects[0].components[0];
    expect(rows(restored).map(row => row.bonusValue)).toEqual([11, 7]);
    expect(editor(restored, alternate)).toContain('Bows');
    expect(editor(restored, alternate)).not.toContain('Touch');
    alternate.modifiers = [];
    expect(editor(restored, alternate)).toContain('Bows (unavailable)');
    expect(rows(restored).map(row => row.bonusValue)).toEqual([11, 7]);
    expect(rows(restored)[1].bonusBreakdown).not.toContain('Bows');
    expect(alternate.fieldValues?.attackSkill).toBe('Bows');
  });

  it.each(['area', 'increased_range'])('hides controls when %s removes the attack check', modifierId => {
    const character = hero('Touch');
    character.powers[0].components[0].modifiers = [{ modifierId, ranks: modifierId === 'area' ? 1 : 2 }];
    expect(editor(character)).toBe('');
    expect(rows(character)[0].requiresAttackCheck).toBe(false);
  });

  it('keeps an explicit Resistible modifier on conditional Transform attacks', () => {
    const character = hero('Touch');
    const component = character.powers[0].components[0];
    component.effectId = 'transform';
    component.modifiers = [{ modifierId: 'resistible', ranks: 1 }];
    expect(rows(character)[0]).toMatchObject({ heldObjectOnly: true, requiresAttackCheck: true, causesResistance: true });
  });

  it('offers Transform contact only conditionally, without a fictitious resistance or PL violation', () => {
    const character = hero('Touch');
    character.powers[0].components[0].effectId = 'transform';
    const profile = rows(character)[0];
    expect(profile).toMatchObject({ heldObjectOnly: true, requiresAttackCheck: true, bonusValue: 11, causesResistance: false });
    expect(profile.resistance).toBeUndefined();
    expect(review(character)).toBeNull();
    expect(editor(character)).toContain('held or worn');
    expect(renderOffenseSection({ offenseEntries: [profile] })).toContain('held or worn');
  });
});
