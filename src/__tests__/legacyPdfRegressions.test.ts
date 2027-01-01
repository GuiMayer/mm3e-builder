import { readFile } from 'node:fs/promises';
import { PDFDocument } from 'pdf-lib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDefaultCharacter } from '../entities/characterDefaults';
import type { ICharacter, IResource } from '../entities/types';
import { fillAndDownloadPDF, getLegacyPDFOverflow } from '../services/pdf-legacy';

const template = new URL('../assets/pdfs/MnM3_charsheet_color_fillable.pdf', import.meta.url);

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function exportDocument(character: ICharacter, resources: IResource[] = []) {
  const bytes = Uint8Array.from(await readFile(template));
  vi.stubGlobal('fetch', async () => new Response(bytes));
  vi.stubGlobal('document', { createElement: () => ({ click: vi.fn() }) });
  const download = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:legacy-sheet');
  await fillAndDownloadPDF(character, resources);
  const blob = download.mock.calls[0][0] as Blob;
  return PDFDocument.load(await blob.arrayBuffer());
}

async function exportLegacyPdf(character: ICharacter, resources: IResource[] = []) {
  return (await exportDocument(character, resources)).getForm();
}

describe('legacy PDF export', () => {
  it('preserves fixed and specialized skill bonuses in the official form', async () => {
    const character = createDefaultCharacter({
      skills: [
        { skillId: 'technology', ranks: 3, otherBonus: 2, subtype: null },
        { skillId: 'close_combat', ranks: 3, otherBonus: -1, subtype: 'Sword' },
      ],
      advantages: [{ advantageId: 'close_attack', ranks: 2 }],
    });
    const form = await exportLegacyPdf(character);
    expect(form.getTextField('TeOth').getText()).toBe('2');
    expect(form.getTextField('TeTotal').getText()).toBe('5');
    expect(form.getTextField('CCOth 1').getText()).toBe('1');
    expect(form.getTextField('CCTotal 1').getText()).toBe('4');
  });

  it('reports linked equipment and its attacks and preserves overflow in the notes', async () => {
    const resources: IResource[] = Array.from({ length: 11 }, (_, index) => ({
      id: `gear-${index}`, type: 'gear', name: `Item ${index + 1}`, notes: '', createdAt: '', updatedAt: '',
      power: {
        id: `power-${index}`, name: `Weapon ${index + 1}`, notes: '', alternateEffects: [],
        components: [{ id: `component-${index}`, effectId: 'damage', ranks: 2, modifiers: [] }],
      },
    }));
    const character = createDefaultCharacter({
      resourceLinks: resources.map(resource => ({ id: `link-${resource.id}`, resourceId: resource.id, isFree: false })),
    });
    const overflow = getLegacyPDFOverflow(character, resources);
    expect(overflow).toEqual(expect.arrayContaining([
      expect.objectContaining({ section: 'Equipment', count: 11, overflowItems: ['Item 11 — 2 EP'] }),
      expect.objectContaining({ section: 'Attacks', count: 12 }),
    ]));
    const form = await exportLegacyPdf(character, resources);
    expect(form.getTextField('Equipment 10').getText()).toBe('Item 10 — 2 EP');
    const notesField = form.getTextField('Notes and Conditions');
    expect(notesField.isMultiline()).toBe(true);
    const notes = [notesField.getText(), ...Array.from({ length: 7 }, (_, i) => form.getTextField('Notes ' + (i + 1)).getText())].join('\n');
    expect(notes).toContain('Item 11 — 2 EP');
    expect(notes).toContain('Weapon 11');
  });

  it('uses base effects, retains skill bonuses, and omits live penalties and Variable grants', async () => {
    const config = { id: 'guard', name: 'Temporary guard', components: [
      { id: 'shield', effectId: 'protection', ranks: 5, modifiers: [] },
    ], alternateEffects: [], notes: '' };
    const character = createDefaultCharacter({
      notes: 'Keep old notes',
      skills: [{ skillId: 'technology', ranks: 3, otherBonus: 2, subtype: null }],
      traitModifiers: [{ id: 'imp', target: { kind: 'skill', skillId: 'technology' }, scope: 'check',
        value: -5, active: true, source: 'Only now' }],
      powers: [
        { id: 'array', name: 'Suit', activation: 'move', baseDynamic: true, notes: '',
          components: [{ id: 'strong', effectId: 'enhanced-trait', ranks: 5, modifiers: [], enhancedTarget: { kind: 'ability', key: 'str' } }],
          alternateEffects: [{ id: 'alt', name: 'Barrier', dynamic: true, notes: '', components: config.components }] },
        { id: 'v', name: 'Systems', components: [
          { id: 'arms', effectId: 'variable', ranks: 2, modifiers: [], fieldValues: { variable_name: 'Arms' } },
        ], alternateEffects: [], notes: '' },
      ],
      powerUsage: {
        'power:array': { branchId: 'alt', allocations: { shield: 3, strong: 1 } },
        'power:v': { variable: { arms: { activeId: 'guard', configurations: [config], appliedConfiguration: config } } },
      },
    });
    character.abilities.str = 2;
    character.abilities.sta = 4;
    const before = structuredClone(character);
    const form = await exportLegacyPdf(character);
    expect(form.getTextField('Strength').getText()).toBe('+7');
    expect(form.getTextField('Toughness').getText()).toBe('4');
    expect(form.getTextField('TeTotal').getText()).toBe('5');
    expect(form.getTextField('Powers and Devices 1').getText()).toContain('Barrier');
    const notes = form.getTextField('Notes and Conditions').getText();
    expect(notes).not.toContain('Keep old notes');
    expect(form.getTextField('Notes 1').getText()).toBe('Keep old notes');
    expect(notes).toContain('Arms · 10 PP');
    expect(notes).not.toContain('Temporary guard');
    expect(character).toEqual(before);
  });

  it('prints the first valid alternate equipment even when another is selected', async () => {
    const resources: IResource[] = [3, 7].map((ranks, index) => ({
      id: 'gear' + index, name: 'Gear ' + index, type: 'gear', createdAt: '', updatedAt: '', notes: '',
      power: { id: 'p' + index, name: 'Armor', components: [
        { id: 'c' + index, effectId: 'protection', ranks, modifiers: [] },
      ], alternateEffects: [], notes: '' },
    }));
    const character = createDefaultCharacter({ resourceLinks: resources.map(({ id }, i) => ({
      id, resourceId: id, isFree: false, alternateSetId: 'armor', alternateActive: i === 1,
    })) });
    const form = await exportLegacyPdf(character, resources);
    expect(form.getTextField('Toughness').getText()).toBe('3');
    expect(character.resourceLinks?.[1].alternateActive).toBe(true);
  });

  it('checks attack overflow against default purchases, never against allocated Variable powers', async () => {
    const grant = { id: 'extra', name: 'Temporary weapon', components: [
      { id: 'extra1', effectId: 'damage', ranks: 1, modifiers: [] },
    ], alternateEffects: [], notes: '' };
    const character = createDefaultCharacter({
      powers: [1,2,3].map(i => ({ ...grant, id: 'weapon' + i, name: 'Weapon ' + i })),
      powerUsage: { 'power:v': { variable: { reserve: { activeId: grant.id, configurations: [grant] } } } },
    });
    character.powers.push({ id: 'v', name: 'Kit', alternateEffects: [], notes: '',
      components: [{ id: 'reserve', effectId: 'variable', ranks: 1, modifiers: [] }] });
    expect(getLegacyPDFOverflow(character)).toEqual([]);
    const form = await exportLegacyPdf(character);
    expect(form.getTextField('Attack 4').getText()).toBe('Weapon 3');
    expect(form.getTextField('Notes and Conditions').getText()).not.toContain('Overflow Attacks');
  });

  it('puts only the attack bonus in the narrow widget and uses engine resistances', async () => {
    const c = createDefaultCharacter({
      powers: ['weaken','affliction','nullify'].map(effectId => ({
        id: effectId, name: effectId, notes: '', alternateEffects: [],
        components: [{ id: effectId, effectId, ranks: 6, modifiers: [],
          fieldValues: effectId === 'nullify' ? undefined : { resistance: 'will' } }],
      })),
    });
    c.abilities.fgt = 5;
    c.abilities.dex = 4;
    const form = await exportLegacyPdf(c);
    const text = (key: string) => form.getTextField(key).getText();
    expect(text('Attack 1')).toBe('Unarmed');
    expect(text('Offense 1')).toBe('+5');
    expect(text('Description 1')).toContain('Toughness DC 15');
    expect(text('Description 2')).toContain('Weaken 6 · Will DC 16');
    expect(text('Description 3')).toContain('Affliction 6 · Will DC 16');
    expect(text('Offense 4')).toBe('+4');
    expect(text('Description 4')).toContain('max(effect rank, Will)');
    expect(text('Description 4')).not.toContain('DC 21');
    expect(text('Powers')).toMatch(/^\d+$/);
    expect(text('Total')).toBe(text('PP Spent'));
    expect(text('Total')).not.toBe(text('PP Earned'));
  });

  it('leaves no-roll bonuses empty and carries long attack notes to the supplement', async () => {
    const c = createDefaultCharacter({ manualOffenseRows: [
      { id: 'p', name: 'Sight', range: 'perception', bonus: 9, effect: 'Damage 4', notes: '' },
      { id: 'r', name: 'Bow', range: 'ranged', bonus: -2, effect: 'Damage 3', notes: 'detail '.repeat(180) + 'END' },
    ] });
    expect(getLegacyPDFOverflow(c)[0].destination).toBe('Supplement');
    const form = await exportLegacyPdf(c);
    expect(form.getTextField('Offense 2').getText()).toBeFalsy();
    expect(form.getTextField('Description 2').getText()).toContain('Perception, Damage 4');
    expect(form.getTextField('Offense 3').getText()).toBe('-2');
    expect(form.getTextField('Description 3').getText()).toContain('attack 3');
    const detail = form.getTextField('Supplement 1').getText();
    expect(detail).toContain('Bow');
    expect(detail).toContain('END');
  });

  it('includes old structured equipment, handles special characters and keeps notes in one place', async () => {
    const c = createDefaultCharacter({
      equipment: [{ id: 'shield', name: 'Legacy Shield', notes: '', alternateEffects: [],
        components: [{ id: 'c', effectId: 'protection', ranks: 3, modifiers: [] }] }],
      notes: 'Ação → Defesa ∞ 🛡',
    });
    c.header.name = 'João → Atlas';
    const doc = await exportDocument(c);
    const form = doc.getForm();
    expect(doc.getPageCount()).toBe(3);
    expect(form.getTextField('Hero').getText()).toBe('João -> Atlas');
    expect(form.getTextField('Equipment 1').getText()).toContain('Legacy Shield');
    expect(form.getTextField('Notes 1').getText()).toBe('Ação -> Defesa infinity [U+1F6E1]');
    expect(form.getTextField('Notes and Conditions').getText()).toBeFalsy();
    expect(c.notes).toBe('Ação → Defesa ∞ 🛡');
  });

  it('fits a twelfth advantage beside one note and keeps all excess sections', async () => {
    const c = createDefaultCharacter({
      notes: 'My only note',
      advantages: Array.from({length: 12}, (_, i) => ({ advantageId: 'adv' + i, ranks: 1 })),
      complications: Array.from({length: 12}, (_, i) => ({ title: 'Secret' + i, description: 'unknown' })),
      powers: Array.from({length: 19}, (_, i) => ({ id: 'p' + i, name: 'Power' + i, notes: '', alternateEffects: [],
        components: [{ id: 'c' + i, effectId: 'protection', ranks: 1, modifiers: [] }] })),
      skills: ['close_combat','ranged_combat','expertise'].flatMap(skillId =>
        Array.from({length: skillId === 'expertise' ? 5 : 4}, (_, i) => ({ skillId, ranks: 2, subtype: skillId + i }))),
    });
    const doc = await exportDocument(c);
    expect(doc.getPageCount()).toBe(3);
    const form = doc.getForm();
    expect(form.getTextField('Notes 1').getText()).toBe('My only note');
    expect(form.getTextField('Notes 2').getText()).toContain('adv11');
    const overflow = form.getTextField('Notes and Conditions').getText();
    for (const expected of ['Secret11', 'Power18', 'close_combat3', 'ranged_combat3', 'expertise4']) {
      expect(overflow).toContain(expected);
    }
    expect(getLegacyPDFOverflow(c).some(r => r.destination.includes('Supplement'))).toBe(false);
  });

  it.each([7, 8, 14, 15, 114])('paginates %i note lines before the original actions page', async count => {
    const lines = Array.from({ length: count }, (_, i) => 'Line-' + i + '!');
    const c = createDefaultCharacter({ notes: lines.join('\n') });
    const reports = getLegacyPDFOverflow(c);
    const doc = await exportDocument(c);
    const form = doc.getForm();
    const pages = count <= 14 ? 0 : Math.ceil((count - 7) / 48);
    expect(doc.getPageCount()).toBe(3 + pages);
    expect(reports.some(r => r.destination === 'Supplement')).toBe(pages > 0);
    const text = Array.from({ length: 7 }, (_, i) => form.getTextField('Notes ' + (i + 1)).getText());
    text.push(form.getTextField('Notes and Conditions').getText());
    for (let i = 0; i < pages; i++) {
      const field = form.getTextField('Supplement ' + (i + 1));
      expect(field.acroField.getWidgets()[0].P()).toEqual(doc.getPage(i + 2).ref);
      expect(field.isMultiline()).toBe(true);
      text.push(field.getText());
    }
    expect(text.join('\n').match(/Line-\d+!/g)).toEqual(lines);
  });

  it('wraps unbroken text instead of clipping it at the form boundary', async () => {
    const details = 'X'.repeat(2200);
    const c = createDefaultCharacter({ notes: details });
    expect(getLegacyPDFOverflow(c)[0].destination).toBe('Supplement');
    const form = await exportLegacyPdf(c);
    const fields = Array.from({length:7}, (_,i) => 'Notes ' + (i+1)).concat('Supplement 1');
    expect(fields.map(name => form.getTextField(name).getText()).join('').match(/X/g)).toHaveLength(details.length);
  });
});
