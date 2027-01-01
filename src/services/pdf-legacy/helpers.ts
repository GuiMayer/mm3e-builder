/* ================================================
   PDF Helpers — Shared utilities for all sections.
   Pure functions, no side effects.
   ================================================ */

import type { PDFForm } from 'pdf-lib';
import { StandardFontEmbedder } from 'pdf-lib';

// The official form uses Helvetica with WinAnsi encoding. Keep supported
// characters intact and spell out unknown code points instead of losing them.
const helvetica = StandardFontEmbedder.for('Helvetica' as Parameters<typeof StandardFontEmbedder.for>[0]);
const replacements: Record<string, string> = {
  '→': '->', '←': '<-', '↔': '<->', '∞': 'infinity', '≥': '>=', '≤': '<=',
  '−': '-', '✓': 'yes', '✗': 'no', '⚡': 'lightning', '≈': '~',
};

export function printable(value: string): string {
  return Array.from(value.normalize('NFC').replace(/\r\n?/g, '\n').replace(/\t/g, ' '), char => {
    const code = char.codePointAt(0)!;
    if (char === '\n' || helvetica.encoding.canEncodeUnicodeCodePoint(code)) return char;
    return replacements[char] ?? '[U+' + code.toString(16).toUpperCase().padStart(4, '0') + ']';
  }).join('');
}

export function textWidth(value: string, size: number) {
  return helvetica.widthOfTextAtSize(value, size);
}

// Use the same metrics for the preflight, note slots and continuation pages.
export function wrapText(value: string, width: number, size: number): string[] {
  const result: string[] = [];
  for (const paragraph of printable(value).split('\n')) {
    let line = '';
    for (const word of paragraph.trim().split(/\s+/)) {
      const next = line ? line + ' ' + word : word;
      if (textWidth(next, size) <= width) {
        line = next;
        continue;
      }
      if (line) result.push(line);
      line = '';
      for (const char of word) {
        if (textWidth(line + char, size) > width) {
          result.push(line);
          line = '';
        }
        line += char;
      }
    }
    if (line) result.push(line);
  }
  return result;
}

export function setField(form: PDFForm, name: string, value: string): void {
  const field = form.getTextField(name);
  const text = printable(value || '').replace(/\n/g, ' ');
  field.setText(text);
  if (text) {
    const width = field.acroField.getWidgets()[0].getRectangle().width - 5;
    const size = Math.floor(width / Math.max(1, textWidth(text, 1)));
    if (size < 12) field.setFontSize(Math.max(1, size));
  }
}

export function setCheck(form: PDFForm, name: string, checked: boolean): void {
  const box = form.getCheckBox(name);
  if (checked) box.check();
  else box.uncheck();
}

/* ── Value formatters ─────────────────────────────────────────── */

/**
 * Format an ability score for the PDF.
 * - Absent abilities → "–" (en-dash, community standard)
 * - Positive values → "+N"
 * - Zero or negative → "N" (0, -1, etc.)
 */
export function fmtAbility(value: number, isAbsent: boolean): string {
  if (isAbsent) return '–';
  if (value > 0) return `+${value}`;
  return String(value);
}

/**
 * Format a signed bonus for display (attack bonus, defense ranks).
 * Positive → "+N", Zero → "+0", Negative → "N"
 */
export function fmtBonus(value: number): string {
  if (value >= 0) return `+${value}`;
  return String(value);
}
