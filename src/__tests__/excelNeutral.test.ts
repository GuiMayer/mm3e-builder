import ExcelJS from 'exceljs';
import { createInstance } from 'i18next';
import { describe, expect, it, vi } from 'vitest';
import { createDefaultCharacter } from '../entities/characterDefaults';
import type { ICharacter, ICharacterPower, ICharacterPowerComponent, IResource } from '../entities/types';
import en from '../locales/en/translation.json';
import pt from '../locales/pt-BR/translation.json';
import { downloadBlob } from '../services/downloadHelper';
import { buildExcelGameDataRefs, buildExcelLabels } from '../services/excelExportConfig';
import { generateExcel } from '../services/excelGenerator';
import { DEFAULT_VALIDATION_RULES } from '../shared/lib/validationRules';

vi.mock('../services/downloadHelper', async original => ({
  ...await original<typeof import('../services/downloadHelper')>(), downloadBlob: vi.fn(),
}));

function power(id: string, effectId: string, ranks: number, extra: Partial<ICharacterPowerComponent> = {}): ICharacterPower {
  return { id, name: id, components: [{ id, effectId, ranks, modifiers: [], ...extra }], alternateEffects: [], notes: '' };
}

async function exportSheet(character: ICharacter, resources: IResource[] = [], lang = 'en') {
  const i18n = createInstance();
  await i18n.init({ lng: lang, resources: { en: { translation: en }, 'pt-BR': { translation: pt } } });
  const original = structuredClone({ character, resources });
  await generateExcel(character, buildExcelLabels(i18n.t.bind(i18n)), buildExcelGameDataRefs(), lang, resources);
  expect({ character, resources }).toEqual(original);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await vi.mocked(downloadBlob).mock.calls.at(-1)![0].arrayBuffer());
  return (name: string) => wb.getWorksheet(name)!;
}

describe('Neutral Excel export', () => {
  it('keeps all optional fields and localized identities on older sheets without rules', async () => {
    const c = createDefaultCharacter();
    delete c.validationRules;
    Object.assign(c.header, { identity: 'Jane', identityType: 'public', gender: 'F', age: '42', height: '180',
      weight: '70', eyes: 'Blue', hair: 'Brown', groupAffiliation: 'Team', series: 'Series', gameMaster: 'Kim' });
    const ws = (await exportSheet(c, [], 'pt-BR'))('Resumo');
    expect(ws.getCell('H8').value).toBe('Jane (Pública)');
    expect(ws.getColumn(8).values.slice(9, 18)).toEqual(['Team', 'F', '42', '180', '70', 'Blue', 'Brown', 'Series', 'Kim']);
    expect(ws.getCell('D15').formula).toBe('SUM(D9:D14)');
  });

  it('retains paid skill bonuses and permanent grants without live penalties or double charges', async () => {
    const c = createDefaultCharacter({
      powers: [
        power('Life', 'enhanced-trait', 4, { enhancedTarget: { kind: 'ability', key: 'sta' } }),
        power('Evasion', 'enhanced-trait', 3, { enhancedTarget: { kind: 'defense', key: 'dodge' } }),
        power('Genius', 'enhanced-trait', 4, { enhancedTarget: { kind: 'skill', skillId: 'technology' } }),
        power('Speed', 'enhanced-trait', 2, { variableCostOption: 'Enhanced Advantage', fieldValues: { enhancedAdvantageId: 'improved_initiative' } }),
      ],
      powerUsage: { 'power:Life': { enabled: false } },
      traitModifiers: [{ id: 'tmp', target: { kind: 'skill', skillId: 'technology' }, scope: 'check', value: -5, active: true, source: 'Penalty' }],
      advantages: [{ advantageId: 'defensive_roll', ranks: 2 }],
      skills: [{ skillId: 'technology', subtype: null, ranks: 3, otherBonus: 2 }],
    });
    Object.assign(c.abilities, { sta: 3, int: 4, agl: 1 });
    c.defenses.dodge = 2;
    const sheet = await exportSheet(c);
    expect(sheet('Abilities').getRow(6).values).toEqual([, 'STA', 'Stamina', 3, 4, 7, 6]);
    expect(sheet('Defenses').getRow(5).values).toEqual([, 'Dodge', 'AGL 1', 2, 3, 6, 2]);
    expect(sheet('Defenses').getRow(13).values).toEqual([, 'Toughness', 'STA 7', 2, 9, '', '']);
    expect(sheet('Defenses').getCell('D14').value).toBe(9);
    expect(sheet('Skills').getRow(8).values).toEqual([, 'Technology', 'INT 4', 3, 4, 2, 13]);
    expect(sheet('Skills').getCell('E5').value).toBe(2);
    expect(sheet('Advantages').getCell('A6').value).toBe('Improved Initiative');
    expect(sheet('Advantages').getCell('B7').result).toBe(2);
    expect(JSON.stringify(sheet('Trait modifiers').getSheetValues())).not.toContain('Penalty');
  });

  it('separates device PP from legacy EP and respects independent limits', async () => {
    const device: IResource = { id: 'dev', name: 'Shield', type: 'gadget', notes: '', createdAt: '', updatedAt: '',
      costMode: 'device', power: { ...power('Shield', 'protection', 10), removable: 'removable' } };
    const c = createDefaultCharacter({
      resourceLinks: [{ id: 'link', resourceId: device.id, isFree: false }],
      equipment: [power('Legacy', 'damage', 4)],
      advantages: [{ advantageId: 'equipment', ranks: 1 }],
      validationRules: { ...DEFAULT_VALIDATION_RULES, enforcePPBudget: false, enforceEquipmentPPLimit: true },
      campaignMode: true,
    });
    const sheet = await exportSheet(c, [device]);
    expect(sheet('Powers').getCell('E4').value).toBe(0);
    expect(sheet('Equipment').getCell('B5').value).toBe('Cost (EP)');
    expect(sheet('Equipment').getCell('B6').value).toBe(4);
    expect(sheet('Equipment').getCell('B10').value).toBe(8);
    expect(sheet('Summary').getCell('D14').value).toBe(8);
    expect(sheet('Summary').getCell('D15').result).toBe(9);
    expect(sheet('Summary').getCell('E5').numFmt).toContain('5 EP');
    expect(sheet('Campaign').getCell('E5').value).toBe('Unlimited PP');
    expect(sheet('Campaign').getCell('E7').value).toBe('∞');
    c.validationRules = { ...DEFAULT_VALIDATION_RULES, enforcePPBudget: true, enforceEquipmentPPLimit: false };
    const limited = await exportSheet(c, [device]);
    expect(limited('Summary').getCell('E5').numFmt).toContain('∞');
    expect(limited('Campaign').getCell('E7').value).toBe(c.header.powerLevel * 15 - 9);
  });

  it('identifies alternate attacks, array increments, senses and purchased reserves', async () => {
    const array = power('Array', 'damage', 5);
    array.alternateEffects = [{ ...power('Blind', 'affliction', 5), dynamic: false }, { ...power('Jump', 'leaping', 3), dynamic: true }];
    const c = createDefaultCharacter({ powers: [array,
      power('Vision', 'senses', 2, { senseTraits: [{ id: 'darkvision', ranks: 2 }] }),
      power('Tools', 'variable', 3, { fieldValues: { variable_name: 'Arms' } })],
      powerUsage: { 'power:Array': { branchId: 'Blind' } },
    });
    const sheet = await exportSheet(c);
    const powers = sheet('Powers');
    expect([powers.getCell('D7').value, powers.getCell('E7').value]).toEqual([5, 1]);
    expect([powers.getCell('D8').value, powers.getCell('E8').value]).toEqual([3, 2]);
    expect(powers.getCell('C12').text).toMatch(/darkvision/i);
    expect(JSON.stringify(powers.getSheetValues())).toContain('Arms · 15 PP');
    expect(JSON.stringify(sheet('Targeted Effects').getSheetValues())).toContain('Array ↳ Blind');
  });

  it('preserves oversized text across cell boundaries without splitting Unicode', async () => {
    const notes = 'A'.repeat(32766) + '🛡' + 'B'.repeat(33000);
    const sheet = await exportSheet(createDefaultCharacter({ notes }));
    const parts = sheet('Notes').getColumn(1).values.slice(4).map(String);
    expect(parts.every(part => part.length <= 32767)).toBe(true);
    expect(parts.join('')).toBe(notes);
  });
});

describe('Excel workbook navigation and layout', () => {
  it('links the summary to printable, frozen tables and caches costs and percentage formulas', async () => {
    const c = createDefaultCharacter({ skills: [{ skillId: 'technology', subtype: null, ranks: 3 }] });
    c.abilities.sta = 4;
    const sheet = await exportSheet(c);
    const summary = sheet('Summary');
    expect(summary.getCell('A11').hyperlink).toContain('Skills');
    expect(summary.getCell('D15').result).toBe(10);
    expect(summary.getCell('C11').result).toBe(0.2);
    expect(summary.getCell('A5').result).toBe(10);
    const skills = sheet('Skills');
    expect(skills.views[0]).toMatchObject({ state: 'frozen', ySplit: 7, showGridLines: false });
    expect(skills.autoFilter).toBe('A7:F8');
    expect(skills.pageSetup).toMatchObject({ paperSize: 9, fitToWidth: 1, orientation: 'landscape' });
    expect(skills.pageSetup.printTitlesRow).toBe('1:7');
    expect(skills.getCell('A5').result).toBe(3);
    expect(skills.getCell('F2').master.hyperlink).toContain('Summary');
  });

  it('groups components and charges a linked alternate only once, with purchase discounts kept separate', async () => {
    const array = power('Array', 'damage', 10);
    array.baseDynamic = true;
    array.activation = 'move';
    array.removable = 'removable';
    const alt = power('Double', 'damage', 3);
    alt.components.push(power('Second', 'weaken', 4).components[0]);
    array.alternateEffects = [{ ...alt, dynamic: true }];
    const sheet = await exportSheet(createDefaultCharacter({ powers: [array] }));
    const powers = sheet('Powers');
    expect(powers.getRow(4).outlineLevel).toBe(0);
    expect(powers.getRow(6).outlineLevel).toBe(1);
    expect(powers.getCell('D8').value).toBe(7);
    expect(powers.getCell('E8').value).toBe(2);
    expect(powers.getCell('E9').value).toBeNull();
    expect(powers.getCell('E10').value).toBeNull();
    const paid = Array.from({ length: 7 }, (_, i) => Number(powers.getCell(6 + i, 5).value));
    expect(paid.reduce((a,b) => a + b, 0)).toBe(powers.getCell('E4').value);
    expect(powers.getCell('E4').value).toBe(sheet('Summary').getCell('D13').value);
  });

  it('separates attack rolls from other profiles and stores numeric DCs and bonuses', async () => {
    const c = createDefaultCharacter({ powers: [power('Strike', 'damage', 6)] });
    c.abilities.fgt = 5;
    const ws = (await exportSheet(c))('Targeted Effects');
    const row = ws.getRows(6, 2)!.find(r => r.getCell(1).value === 'Strike')!;
    expect(row.getCell(2).value).toBe(5);
    expect(row.getCell(5).value).toBe('Toughness');
    expect(row.getCell(6).value).toBe(21);
  });

  it('retains oversized power notes and keeps the group header visible', async () => {
    const p = power('Archive', 'damage', 2);
    p.notes = 'Test line\n'.repeat(180) + 'end';
    const ws = (await exportSheet(createDefaultCharacter({ powers: [p] })))('Powers');
    const blocks: string[] = [];
    ws.eachRow(row => {
      if (row.number >= 7 && row.outlineLevel === 1) {
        expect(row.height).toBeLessThan(400);
        blocks.push(row.getCell(1).text);
      }
    });
    expect(blocks.length).toBeGreaterThan(1);
    expect(blocks.join('')).toBe(p.notes);
  });
});

it('keeps long tabular descriptions recoverable by their source cell', async () => {
  const description = 'A'.repeat(32766) + '🛡' + 'B'.repeat(2000);
  const sheet = await exportSheet(createDefaultCharacter({ complications: [{ title: 'Secret', description }] }));
  const parts = [sheet('Complications').getCell('C5').text];
  sheet('Continuation').eachRow((row, n) => {
    if (n <= 4) return;
    expect(row.getCell(1).text).toBe('Complications!C5');
    parts.push(row.getCell(2).text);
  });
  expect(parts.join('')).toBe(description);
});
