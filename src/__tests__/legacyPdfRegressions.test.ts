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

async function exportLegacyPdf(character: ICharacter, resources: IResource[] = []) {
  const bytes = Uint8Array.from(await readFile(template));
  vi.stubGlobal('fetch', async () => new Response(bytes));
  vi.stubGlobal('document', { createElement: () => ({ click: vi.fn() }) });
  const download = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:legacy-sheet');
  await fillAndDownloadPDF(character, resources);
  const blob = download.mock.calls[0][0] as Blob;
  return (await PDFDocument.load(await blob.arrayBuffer())).getForm();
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
    const notes = notesField.getText();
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
    expect(notes).toContain('Keep old notes');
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
});
