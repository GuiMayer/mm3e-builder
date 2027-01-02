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
import { serializeCharacterJSON } from '../services/character-file/exportCharacter';
import { importCharacterJSON } from '../services/character-file/importCharacter';
import { deriveCharacterDefenses } from '../shared/lib/derivedDefenses';
import { effectiveTraitCharacter } from '../shared/lib/traitValues';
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
    const row = wb.worksheets[0].getRow(6);
    expect(row.getCell(3).text).toContain(option);
    expect(row.getCell(2).text).toContain('80');
    expect(row.getCell(5).value).toBe(80);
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
    const row = wb.worksheets[0].getRow(14);
    expect([2, 3, 4].map(column => row.getCell(column).value)).toEqual(['AGL 2', 12, 14]);
  });
});

describe('Size effects and personal rank coverage', () => {
  const strike = (modifierId: string, affectedRanks?: number) => power('strike', {
    ...component('damage', 2), fieldValues: { damageBasis: 'strength-based' },
    modifiers: [{ modifierId, ranks: 1, affectedRanks }],
  });
  const profiles = (hero: ReturnType<typeof createDefaultCharacter>) =>
    buildOffenseSummary(hero, POWER_DEFS, SKILL_DEFS, [], MODIFIER_DEFS).filter(x => x.sourceType === 'power');
  const spent = (hero: ReturnType<typeof createDefaultCharacter>) =>
    calculateCharacterPointSummary(hero, [], POWER_DEFS, MODIFIER_DEFS).totalSpent;

  it.each(['area', 'increased_range', 'multiattack'])('limits %s to paid ranks without repricing Growth', async modifier => {
    const hero = createDefaultCharacter({ powers: [power('size', component('growth', 8)), strike(modifier)] });
    hero.abilities.str = 4;
    const before = JSON.stringify(hero);
    const attacks = profiles(hero);
    expect(attacks.map(row => row.effectRank)).toEqual([6, 14]);
    expect(attacks[1]).toMatchObject({ range: 'close', requiresAttackCheck: true, resistance: 'Toughness DC 29' });
    expect(attacks[1].tags).not.toContain('area');
    if (modifier === 'increased_range') expect(attacks[0].range).toBe('ranged');
    if (modifier === 'area') expect(attacks[0].tags).toContain('area');
    expect(spent(hero)).toBe(32);
    expect(JSON.stringify(hero)).toBe(before);
    hero.powerUsage = { 'power:size': { enabled: false } };
    const file = new File([serializeCharacterJSON(hero, 'en', [])], 'growth.json', { type: 'application/json' });
    const restored = await importCharacterJSON(file);
    expect(profiles(restored).map(row => row.effectRank)).toEqual([6]);
    expect(spent(restored)).toBe(32);
  });

  it('keeps explicit coverage and full purchased Enhanced Strength separate', () => {
    const hero = createDefaultCharacter({ powers: [power('boost', ability('str', 8)), strike('area')] });
    hero.abilities.str = 4;
    expect(profiles(hero).map(x => x.effectRank)).toEqual([14]);
    hero.powers[1] = strike('area', 1);
    expect(profiles(hero).map(x => x.effectRank)).toEqual([1, 14]);
  });

  it.each([[0, 1, -6], [4, 2, -4], [12, 4, 0]])('applies Normal Strength to %i ranks', (covered, str, intimidate) => {
    const form = component('shrinking', 12);
    if (covered) form.modifiers = [{ modifierId: 'normal_strength', ranks: 1, isPowerSpecific: true,
      options: covered === 12 ? {} : { affectedRanks: covered } }];
    const hero = createDefaultCharacter({ powers: [power('size', form), strike('multiattack')] });
    hero.header.powerLevel = 10;
    hero.abilities.str = 4;
    hero.abilities.fgt = 15;
    const active = effectiveTraitCharacter(hero);
    expect(active.abilities.str).toBe(str);
    expect(active.defenses.dodge).toBe(6);
    expect(active.skills.find(s => s.skillId === 'stealth')?.otherBonus).toBe(12);
    expect(active.skills.find(s => s.skillId === 'intimidation')?.otherBonus ?? 0).toBe(intimidate);
    const checks = collectSheetAudit(hero, [], SKILL_DEFS, rules).checks;
    expect(checks.some(x => x.group === 'targeted' && x.violation)).toBe(covered === 12);
  });

  it.each([1, 3, 8])('excludes only %i recipient ranks from personal bonuses', count => {
    const mods = [{ modifierId: 'affects_others', ranks: 1, options: { affectsOnlyOthers: true, affectedRanks: count } }];
    const hero = createDefaultCharacter({ powers: [
      power('armor', { ...component('protection', 8), modifiers: mods }),
      power('boost', { ...ability('str', 8), modifiers: mods }),
    ] });
    expect(deriveCharacterDefenses(hero, POWER_DEFS).toughnessTotal).toBe(8 - count);
    expect(effectiveTraitCharacter(hero).abilities.str).toBe(8 - count);
    expect(profiles(hero).map(row => row.effectRank)).toEqual([count, count]);
    hero.powers = [power('size', { ...component('growth', 8),
      modifiers: [{ modifierId: 'attack', ranks: 1, affectedRanks: count }] })];
    expect(effectiveTraitCharacter(hero).abilities.str).toBe(8 - count);
    expect(profiles(hero)[0].effectRank).toBe(count);
  });

  it.each([-4, -2, 0])('rolls purchased attacks at STR %i but hides them with absent STR', str => {
    const hero = createDefaultCharacter({ powers: [strike('multiattack'), power('laser', component('damage', 4))] });
    hero.abilities.str = str;
    expect(profiles(hero)[0]).toMatchObject({ effectRank: str + 2, resistance: 'Toughness DC ' + (17 + str) });
    hero.absentAbilities = ['str'];
    expect(profiles(hero).map(row => row.name)).toEqual(['laser']);
    expect(hero.powers).toHaveLength(2);
  });

  it.each(['growth', 'shrinking'])('exposes a toggle for sustained %s and respects saved state', async id => {
    const form = component(id, 8);
    const character = createDefaultCharacter({ powers: [power('size', form)] });
    vi.mocked(useActiveCharacter).mockReturnValue({ character, characterId: 'test', exists: true, isDirty: false });
    const i18n = await english();
    const render = () => renderToStaticMarkup(createElement(I18nextProvider, { i18n },
      createElement(PowerEnhancementsButton, { sourceKey: 'power:size', onEdit: vi.fn() })));
    expect(render()).toContain('aria-pressed="true"');
    character.powerUsage = { 'power:size': { enabled: false } };
    expect(render()).toContain('aria-pressed="false"');
    expect(effectiveTraitCharacter(character).defenses.dodge).toBe(0);
    if (id === 'growth') {
      form.modifiers = [{ modifierId: 'permanent_growth', ranks: 1, isPowerSpecific: true }];
      expect(render()).not.toContain('aria-pressed');
      expect(effectiveTraitCharacter(character).abilities.str).toBe(8);
    }
  });
});
