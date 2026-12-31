import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import ExcelJS from 'exceljs';
import { describe, expect, it, vi } from 'vitest';
import { enhancedAdv } from '../data/archetypes/model';
import en from '../locales/en/translation.json';
import { createDefaultCharacter } from '../entities/characterDefaults';
import { POWER_DEFS, SKILL_DEFS, MODIFIER_DEFS } from '../entities/gameDataLoaders';
import type { ICharacterPower, ICharacterPowerComponent, IResource } from '../entities/types';
import { getPowerPLViolation } from '../features/power-builder/hooks/usePowerCostCalculation';
import { PowerEnhancementsButton } from '../features/trait-modifiers/PowerEnhancementsButton';
import { useActiveCharacter } from '../shared/hooks/useActiveCharacter';
import { collectSheetAudit } from '../shared/hooks/usePLValidation';
import { DEFAULT_VALIDATION_RULES as rules } from '../shared/lib/validationRules';
import { buildOffenseSummary } from '../shared/lib/offenseSummary';
import { calculateCharacterPointSummary } from '../shared/lib/pointSummary';
import { buildDefensesSheet, buildPowersSheet } from '../services/excelGenerator';
import { buildExcelGameDataRefs, buildExcelLabels } from '../services/excelExportConfig';
import { formatComponentDetails } from '../services/pdf/components/powerDetails';

vi.mock('../shared/hooks/useActiveCharacter', () => ({ useActiveCharacter: vi.fn() }));

const component = (effectId: string, ranks: number): ICharacterPowerComponent =>
  ({ id: effectId, effectId, ranks, modifiers: [] });
const ability = (key: 'fgt' | 'str' | 'agl', ranks: number): ICharacterPowerComponent => ({
  ...component('enhanced-trait', ranks), variableCostOption: 'Enhanced Ability', enhancedTarget: { kind: 'ability', key },
});
const power = (id: string, ...components: ICharacterPowerComponent[]): ICharacterPower =>
  ({ id, name: id, components, alternateEffects: [], notes: '' });
function array(base: ICharacterPowerComponent, alternate = component('flight', 5)): ICharacterPower {
  return { ...power('array', base), baseDynamic: true,
    alternateEffects: [{ ...power('other', alternate), dynamic: true }] };
}
async function english() {
  const instance = createInstance();
  await instance.init({ lng: 'en', resources: { en: { translation: en } } });
  return instance;
}

describe('Power use, validation and exports', () => {
  it('rolls the active mix while auditing both purchased and allocated ranks', () => {
    const attack = component('damage', 10);
    attack.modifiers = ['multiattack', 'secondary_effect'].map(modifierId => ({ modifierId, ranks: 1 }));
    const hero = createDefaultCharacter({ powers: [array(attack, ability('fgt', 10))] });
    hero.header.powerLevel = 10;
    hero.abilities.fgt = 10;
    const rolls = () => buildOffenseSummary(hero, POWER_DEFS, SKILL_DEFS, [], MODIFIER_DEFS)
      .filter(row => row.sourceType === 'power');
    expect(rolls()[0].effectRank).toBe(10);
    for (let damage = 0; damage <= 10; damage++) {
      for (let focus = 0; focus <= 10; focus++) {
        hero.powerUsage = { 'power:array': { allocations: { damage, 'enhanced-trait': focus } } };
        const profiles = rolls();
        expect(calculateCharacterPointSummary(hero, [], POWER_DEFS, MODIFIER_DEFS).totalSpent).toBe(53);
        if (3 * damage + 2 * focus > 30) {
          expect(profiles.every(row => 3 * row.effectRank! + 2 * (row.bonusValue! - 10) <= 30)).toBe(true);
          continue;
        }
        expect(profiles).toHaveLength(damage ? 1 : 0);
        if (damage) expect(profiles[0]).toMatchObject({
          bonusValue: 10 + focus, effectRank: damage, resistance: 'Toughness DC ' + (15 + damage),
        });
        const checks = collectSheetAudit(hero, [], SKILL_DEFS, rules).checks.filter(x => x.group === 'targeted');
        expect(checks.some(x => x.violation)).toBe(damage + focus > 10);
      }
    }
  });

  it('includes a linked device in draft PL warnings and respects both toggles', () => {
    const strike = power('Strike', { ...component('damage', 2), fieldValues: { damageBasis: 'strength-based' } });
    const device: IResource = { id: 'servo', type: 'custom', costMode: 'device', name: 'Servo', notes: '',
      createdAt: '', updatedAt: '', power: power('boost', ability('str', 8)) };
    const character = createDefaultCharacter({ resourceLinks: [{ id: 'link', resourceId: device.id, isFree: false }] });
    character.abilities.str = 2;
    character.abilities.fgt = 10;
    const draft = { character, power: strike, powerLevel: 10, resources: [device],
      powerDefs: POWER_DEFS, modifierDefs: MODIFIER_DEFS };
    expect(getPowerPLViolation(draft)?.actual).toBe(22);
    expect(getPowerPLViolation({ ...draft, validationRules: { enforcePLLimits: false } })).toBeNull();
    character.powerUsage = { 'resource:servo:boost': { enabled: false } };
    expect(getPowerPLViolation(draft)).toBeNull();
  });

  it('offers allocation directly on a Damage / Flight card without trait sources', async () => {
    const character = createDefaultCharacter({ powers: [array(component('damage', 10))] });
    vi.mocked(useActiveCharacter).mockReturnValue({ character, characterId: 'test', exists: true, isDirty: false });
    const html = renderToStaticMarkup(createElement(I18nextProvider, { i18n: await english() },
      createElement(PowerEnhancementsButton, { sourceKey: 'power:array', onEdit: vi.fn() })));
    expect(html).toContain('Allocate ranks');
  });

  it('counts each Variable grant once even with identical attacks in two reserves', () => {
    const bolt = power('Bolt', component('damage', 10));
    const reserve = { configurations: [bolt], activeId: bolt.id };
    const first = array(component('variable', 2));
    const second = { ...first, id: 'second' };
    const hero = createDefaultCharacter({ powers: [first, second] });
    hero.header.powerLevel = 10;
    hero.abilities.fgt = 12;
    const violations = () => collectSheetAudit(hero, [], SKILL_DEFS, rules).checks
      .filter(x => x.group === 'targeted' && x.violation);
    const usage = { allocations: { variable: 2 }, variable: { variable: reserve } };
    hero.powerUsage = { 'power:array': usage };
    expect(violations()).toHaveLength(1);
    hero.powerUsage = { ...hero.powerUsage, 'power:second': usage };
    expect(violations()).toHaveLength(2);
  });

  it('renders a legacy flat package at its real rank without rewriting the save', async () => {
    const option = 'All effects resisted by Toughness';
    const shield = { ...component('immunity', 1), variableCostOption: option };
    const hero = createDefaultCharacter({ powers: [power('Shield', shield)] });
    const before = JSON.stringify(hero);
    expect(formatComponentDetails(shield, POWER_DEFS, MODIFIER_DEFS)).toContain('Immunity 80 ' + option);
    const wb = new ExcelJS.Workbook();
    const summary = calculateCharacterPointSummary(hero, [], POWER_DEFS, MODIFIER_DEFS);
    buildPowersSheet(wb, hero, buildExcelLabels((await english()).t), buildExcelGameDataRefs(), 'en', summary);
    const row = wb.worksheets[0].getRow(2);
    expect(row.getCell(2).text).toContain(option);
    expect(row.getCell(3).value).toBe(80);
    expect(row.getCell(7).value).toBe(80);
    expect(JSON.stringify(hero)).toBe(before);
  });

  it('explains effective initiative from Variable and Improved Initiative in Excel', async () => {
    const fast = power('Fast', ability('agl', 2));
    const reflex = enhancedAdv('improved_initiative', 3);
    const hero = createDefaultCharacter({
      powers: [power('adapt', component('variable', 1)), power('Reflex', reflex)],
      powerUsage: { 'power:adapt': { variable: { variable: { configurations: [fast], activeId: fast.id } } } },
    });
    expect(formatComponentDetails(reflex, POWER_DEFS, MODIFIER_DEFS)).toContain('Improved Initiative');
    expect(calculateCharacterPointSummary(hero, [], POWER_DEFS, MODIFIER_DEFS).advantagesCost).toBe(0);
    const wb = new ExcelJS.Workbook();
    buildDefensesSheet(wb, hero, buildExcelLabels((await english()).t), buildExcelGameDataRefs(), []);
    const row = wb.worksheets[0].getRow(10);
    expect([2, 3, 4].map(column => row.getCell(column).value)).toEqual(['AGL 2', 12, '+14']);
  });
});
