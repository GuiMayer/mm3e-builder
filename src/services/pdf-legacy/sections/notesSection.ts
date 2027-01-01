import { type PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { planLegacyLayout } from '../overflowCollector';
import { setField } from '../helpers';

export async function fillLayout(doc: PDFDocument, layout: ReturnType<typeof planLegacyLayout>) {
  const form = doc.getForm();
  for (const [field, value] of layout.fields) setField(form, field, value);
  const notes = form.getTextField('Notes and Conditions');
  notes.enableMultiline();
  notes.setFontSize(8);
  notes.setText(layout.mechanical.join('\n'));

  if (!layout.supplement.length) return;
  const font = await doc.embedFont(StandardFonts.HelveticaBold);
  const blue = rgb(0.04, 0.32, 0.57);
  const linesPerPage = 48;
  const pages = Math.ceil(layout.supplement.length / linesPerPage);
  for (let index = 0; index < pages; index++) {
    // The original actions reference always stays last.
    const page = doc.insertPage(2 + index, [612, 792]);
    page.drawText('Character sheet supplement', { x: 44, y: 737, size: 18, font, color: blue });
    page.drawLine({ start: { x: 44, y: 722 }, end: { x: 568, y: 722 }, thickness: 1, color: blue });
    page.drawText('Supplement ' + (index + 1) + ' / ' + pages, { x: 44, y: 32, size: 9, font, color: blue });
    const field = form.createTextField('Supplement ' + (index + 1));
    field.enableMultiline();
    field.addToPage(page, { x: 43, y: 58, width: 526, height: 654, borderWidth: 0 });
    field.setFontSize(10);
    field.setText(layout.supplement.slice(index * linesPerPage, (index + 1) * linesPerPage).join('\n'));
  }
}
