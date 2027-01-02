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
    expect(ws.getCell('B5').value).toBe('Jane (Pública)');
    expect(ws.getColumn(2).values.slice(9, 18)).toEqual(['F', '42', '180', '70', 'Blue', 'Brown', 'Team', 'Series', 'Kim']);
    expect(ws.getCell('B19').value).toBe('Custo (PP)');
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
    expect(sheet('Abilities').getRow(3).values).toMatchObject([, 'STA', 'Stamina', 7, 6, 3, 4]);
    expect(sheet('Defenses').getRow(2).values).toEqual([, 'Dodge', 'AGL 1', 2, 6, 2, 3]);
    expect(sheet('Defenses').getRow(9).values).toEqual([, 'Toughness', 'STA 7', 2, 9]);
    expect(sheet('Defenses').getCell('D10').value).toBe('+9');
    expect(sheet('Skills').getRow(2).values).toEqual([, 'Technology', 'INT 4', 3, 2, 13, 4]);
    expect(sheet('Skills').getCell('E3').value).toBe('2 PP');
    expect(sheet('Advantages').getCell('A3').value).toBe('Improved Initiative');
    expect(sheet('Advantages').getCell('B4').value).toBe('2 PP');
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
    expect(sheet('Powers').getCell('G2').value).toBe(0);
    expect(sheet('Equipment').getCell('B2').value).toBe('Cost (EP)');
    expect(sheet('Equipment').getCell('B3').value).toBe(4);
    expect(sheet('Equipment').getCell('B6').value).toBe('8 PP');
    expect(sheet('Summary').getCell('B17').value).toBe(8);
    expect(sheet('Summary').getCell('B18').value).toBe(9);
    expect(sheet('Summary').getCell('A21').value).toBe('Equipment / 5 EP');
    expect(sheet('Campaign').getCell('B5').value).toBe('Unlimited PP');
    expect(sheet('Campaign').getCell('B7').value).toBe('∞');
    c.validationRules = { ...DEFAULT_VALIDATION_RULES, enforcePPBudget: true, enforceEquipmentPPLimit: false };
    const limited = await exportSheet(c, [device]);
    expect(limited('Summary').getCell('A21').value).toContain('Unlimited EP');
    expect(limited('Campaign').getCell('B7').value).toBe(c.header.powerLevel * 15 - 9);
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
    expect(powers.getCell('E2').text).toContain('5 PP · +1 PP');
    expect(powers.getCell('E2').text).toContain('3 PP · +2 PP');
    expect(powers.getCell('F3').text).toMatch(/darkvision/i);
    expect(JSON.stringify(powers.getSheetValues())).toContain('Arms · 15 PP');
    expect(JSON.stringify(sheet('Targeted Effects').getSheetValues())).toContain('Array ↳ Blind');
  });

  it('preserves oversized text across cell boundaries without splitting Unicode', async () => {
    const notes = 'A'.repeat(32766) + '🛡' + 'B'.repeat(33000);
    const sheet = await exportSheet(createDefaultCharacter({ notes }));
    const parts = [sheet('Notes').getCell('A2').text, sheet('Continuation').getCell('B2').text, sheet('Continuation').getCell('B3').text];
    expect(parts.every(part => part.length <= 32767)).toBe(true);
    expect(parts.join('')).toBe(notes);
  });
});
