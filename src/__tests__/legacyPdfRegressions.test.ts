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
});
