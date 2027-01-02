import type ExcelJS from 'exceljs';
import type { ICharacter } from '../entities/types';
import type { ExportLabels } from './excelGenerator';

const styles = {
  title: ['132E4B', 'FFFFFF', 19, true],
  eyebrow: ['132E4B', '9FE5E0', 10, true],
  section: ['264866', 'FFFFFF', 12, true],
  header: ['E5EDF5', '36516D', 10, true],
  even: ['F5F8FB', '172F4A', 11, false],
  odd: ['FFFFFF', '172F4A', 11, false],
  total: ['DEF5F0', '00665D', 12, true],
  label: ['EDF3FA', '415E7A', 10, true],
  metric: ['EDF3FA', '172F4A', 16, true],
  accent: ['DEF5F0', '00665D', 16, true],
} as const;

type Style = keyof typeof styles;
type Sheet = ExcelJS.Worksheet;
type Value = ExcelJS.CellValue;
export const pp = '0 "PP"';
export const signed = '+0;-0;0';

export function link(name: string, text = name) {
  return { text, hyperlink: "#'" + name.replaceAll("'", "''") + "'!A1" };
}

// Spans only occur outside filtered ranges. Keep the master cell's full width
// for measuring wrapped text in Excel, which cannot auto-fit merged rows.
export function band(ws: Sheet, row: number, left: number, right: number,
  value: Value, kind: Style, align: 'right' | 'left' = 'left') {
  if (right > left) ws.mergeCells(row, left, row, right);
  const cell = ws.getCell(row, left);
  const [bg, color, size, bold] = styles[kind];
  cell.value = value;
  cell.font = { name: 'Calibri', size, bold, color: { argb: 'FF' + color } };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + bg } };
  cell.alignment = { horizontal: align, vertical: 'middle', indent: 1, wrapText: true };
  if (kind === 'even' || kind === 'odd') cell.border = { bottom: { style: 'hair', color: { argb: 'FFDCE5EF' } } };
  let width = 0;
  for (let i = left; i <= right; i++) width += ws.getColumn(i).width ?? 10;
  const capacity = Math.max(5, Math.floor((width - 4) * 10 / size * 0.89));
  const lines = typeof value === 'number' || (value && typeof value === 'object' && 'formula' in value) ? 1 : cell.text.split(/\r?\n/).reduce((n, line) => n + Math.max(1, Math.ceil(line.length / capacity)), 0);
  const target = ws.getRow(row);
  target.height = Math.min(390, Math.max(target.height || 0, lines * (size + 4) + 9));
  return cell;
}

export function line(ws: Sheet, row: number, values: Value[], kind: Style = row % 2 ? 'odd' : 'even') {
  values.forEach((value, i) => {
    band(ws, row, i + 1, i + 1, value, kind,
      typeof value === 'number' || (value && typeof value === 'object' && 'formula' in value) ? 'right' : 'left');
  });
  return ws.getRow(row);
}

export function page(wb: ExcelJS.Workbook, name: string, widths: number[], char: ICharacter, labels: ExportLabels,
  freeze = 2, landscape = false) {
  const summary = name === labels.sheetSummary;
  const ws = wb.addWorksheet(name, {
    properties: { tabColor: { argb: summary ? 'FF008577' : 'FF264866' }, outlineProperties: { summaryBelow: false, summaryRight: true } },
    views: [{ state: 'frozen', ySplit: freeze, showGridLines: false }],
    pageSetup: {
      paperSize: 9, orientation: landscape ? 'landscape' : 'portrait',
      fitToPage: true, fitToWidth: 1, fitToHeight: summary ? 1 : 0, horizontalCentered: true,
      printTitlesRow: '1:' + freeze,
      margins: { left: 0.32, right: 0.32, top: 0.42, bottom: 0.52, header: 0.2, footer: 0.23 },
    },
    headerFooter: { oddFooter: '&LM&&M 3e Builder&C&A&R&P / &N' },
  });
  widths.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  const end = widths.length;
  const split = Math.max(1, end - (end >= 7 ? 2 : 1));
  const hero = char.header.name || labels.heroName;
  band(ws, 1, 1, split, 'M&M 3e   /   ' + (summary ? name : hero), 'eyebrow');
  band(ws, 1, split + 1, end, labels.powerLevel + ' ' + char.header.powerLevel, 'eyebrow', 'right');
  band(ws, 2, 1, split, summary ? hero : name, 'title');
  band(ws, 2, split + 1, end, summary ? (labels.sheetSummary === 'Resumo' ? 'Ficha neutra' : 'Neutral sheet')
    : link(labels.sheetSummary), summary ? 'eyebrow' : 'label', 'right');
  ws.getRow(3).height = 10;
  return ws;
}

export function metrics(ws: Sheet, entries: [number, string, Value][]) {
  let left = 1;
  entries.forEach(([end, name, value], index) => {
    band(ws, 4, left, end, name.toUpperCase(), 'label');
    band(ws, 5, left, end, value, index ? 'metric' : 'accent');
    left = end + 1;
  });
  ws.getRow(6).height = 12;
}

export function table(ws: Sheet, row: number, headers: string[], count: number) {
  line(ws, row, headers, 'header');
  if (count) ws.autoFilter = { from: { row, column: 1 }, to: { row: row + count, column: headers.length } };
}

export function warn(ws: Sheet, ref: string, formula: string) {
  ws.addConditionalFormatting({ ref, rules: [{ type: 'expression', priority: ref === 'E5' ? 2 : 1, formulae: [formula],
    style: { font: { color: { argb: 'FF972C32' } }, fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFFE4E4' } } },
  }] });
}

// Split paragraphs before Excel's row-height limit. Preserve every character,
// including blank lines and surrogate pairs, for lossless continuation.
export function chunks(text: string, width: number) {
  const result: string[] = [];
  let part = '', lines = 1, length = 0;
  for (const c of text) {
    if (c === '\n' || length >= width) { lines++; length = 0; }
    if (lines > 15) { result.push(part); part = ''; lines = 1; }
    part += c;
    if (c !== '\n') length++;
  }
  if (part) result.push(part);
  return result;
}

export function paragraphs(ws: Sheet, start: number, columns: number, text: string, width = 85) {
  let row = start;
  for (const part of chunks(text, width)) band(ws, row++, 1, columns, part, 'even');
  return row;
}
