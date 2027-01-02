import { band, line, link, metrics, page, paragraphs, pp, signed, table, warn, chunks } from './excelLayout';
import { displayRanks } from '../shared/lib/componentRanks';
import { neutralExportCharacter } from './pdfSnapshot';
import { effectiveTraitCharacter, resolveTraitState } from '../shared/lib/traitValues';
import { formatComponentDetails } from './pdf/components/powerDetails';
/**
 * Excel Generator — Exports character sheet as a styled .xlsx workbook.
 * Uses ExcelJS to create worksheets per section with themed formatting.
 * All labels come pre-translated from the calling component.
 */

import ExcelJS from 'exceljs';
import { deriveCharacterDefenses } from '../shared/lib/derivedDefenses';
import { calculateSkillCheck } from '../shared/lib/skillCheck';
import { formatResistanceDescription } from '../shared/lib/offenseDisplay';
import { traitTargetName } from '../shared/lib/traitLabels';
import type {
  ICharacter,
  IModifierDef,
  IPowerEffect,
  IAdvantageDef,
  ISkillDef,
  ICharacterPower,
  IResource,
} from '../entities/types';
import {
  calculateArrayCost,
  calculateAbilitiesCost,
  calculateDefensesCost,
  calculateSkillsCost,
  calculateAdvantagesCost,
  calcModifierCost,
  getPerRankModifierCost,
} from '../shared/lib/mathEngine';
import {
  formatAppliedModifierBadge,
  formatPowerLevelModifierBadge,
} from '../shared/lib/modifierPresentation';
import {
  calculateCharacterPointSummary,
  type CharacterPointSummary,
} from '../shared/lib/pointSummary';
import { buildTargetedEffectProfiles, type IOffenseEntry } from '../shared/lib/offenseSummary';
import { downloadBlob, sanitizeFileName } from './downloadHelper';
import { getLinkedResourceCharges } from '../shared/lib/resourceCalculations';
import { componentBaseAction, resolveModifierDefinition } from '../shared/lib/rulesCatalog';
import { getEffectiveAbilityRank } from '../shared/lib/abilityRanks';
import { describeResource } from './resourceDescription';
import { type PDFLabels, createPDFLabels, localizePDFPowers, localizePDFModifiers } from './pdf/pdfMessages';
import { campaignInitialPP } from '../shared/lib/campaign';
import { describePDFReserves } from './variableAllocationExport';

// ── Types for pre-localized labels ──

export interface ExportLabels {
  // Sheet names
  sheetSummary: string;
  sheetAbilities: string;
  sheetDefenses: string;
  sheetSkills: string;
  sheetAdvantages: string;
  sheetPowers: string;
  sheetComplications: string;
  sheetEquipment: string;
  sheetOffense: string;
  sheetNotes: string;
  campaign?: { sheet: string; initialPP: string; initialPL: string; active: string; date: string; session: string; type: string; award: string; adjustment: string; amount: string; running: string; available: string };
  heroName: string;
  player: string;
  identity: string;
  identityTypes: Record<'secret' | 'public', string>;
  base: string;
  powerLevel: string;
  heroPoints: string;
  powerPoints: string;
  // F-07 physical description labels
  gender: string;
  age: string;
  height: string;
  weight: string;
  eyes: string;
  hair: string;
  groupAffiliation: string;
  series: string;
  gameMaster: string;
  // Ability names (already translated)
  abilityNames: Record<string, string>;
  // Defense names
  defenseNames: Record<string, string>;
  // Column headers
  colName: string;
  colRanks: string;
  colAbility: string;
  colTotal: string;
  colCost: string;
  colDescription: string;
  colEffect: string;
  colModifiers: string;
  colNotes: string;
  colBonus: string;
  colRange: string;
  colTitle: string;
  colType: string;
  colAlternateEffects: string;
  section: string;
  spent: string;
  remaining: string;
  totalSpent: string;
  absent: string;
  dynamic: string;
  removable: string;
  easilyRemovable: string;
  descriptors: string;
  yes: string;
  no: string;
}

export interface GameDataRefs {
  powerDefs: IPowerEffect[];
  modifierDefs: IModifierDef[];
  advantageDefs: IAdvantageDef[];
  skillDefs: ISkillDef[];
}

function locName(item: { name: string; i18n?: Record<string, { name?: string }> }, lang: string): string {
  return item.i18n?.[lang]?.name ?? item.name;
}

function locDesc(item: { description?: string; i18n?: Record<string, { description?: string }> }, lang: string): string {
  return item.i18n?.[lang]?.description ?? item.description ?? '';
}

// ══════════════════════════════════════════════════════
//  MAIN EXPORT FUNCTION
// ══════════════════════════════════════════════════════

function excelTraitName(target: Parameters<typeof traitTargetName>[0], data: GameDataRefs, language: string) {
  const labels = createPDFLabels(language);
  if (target.kind !== 'skill') return traitTargetName(target, labels);
  const skill = data.skillDefs.find(def => def.id === target.skillId);
  return traitTargetName(target, name => skill ? locName(skill, language) : labels(name));
}

export async function generateExcel(
  original: ICharacter,
  labels: ExportLabels,
  gameData: GameDataRefs,
  language: string,
  resources: IResource[] = []
): Promise<void> {
  const character = neutralExportCharacter(original);
  const l = createPDFLabels(language);
  const wb = new ExcelJS.Workbook();
  wb.creator = 'M&M 3e Builder';
  wb.created = new Date();
  const pointSummary = calculateCharacterPointSummary(
    character,
    resources,
    gameData.powerDefs,
    gameData.modifierDefs
  );

  const effective = effectiveTraitCharacter(character, resources);

  buildSummarySheet(wb, character, labels, pointSummary, l, deriveCharacterDefenses(character, gameData.powerDefs, resources));

  buildAbilitiesSheet(wb, character, labels, effective, l);

  buildDefensesSheet(wb, character, labels, gameData, resources, l);

  buildSkillsSheet(wb, character, labels, gameData, language, effective);

  buildAdvantagesSheet(wb, character, labels, gameData, language, effective);

  buildPowersSheet(wb, character, labels, gameData, language, pointSummary, resources);

  buildComplicationsSheet(wb, character, labels, l);

  if ((character.equipment && character.equipment.length > 0) || character.equipmentNotes?.trim() || (character.resourceLinks?.length ?? 0) > 0) {
    buildEquipmentSheet(wb, character, labels, resources, gameData, language, pointSummary);
  }

  const targetedProfiles = buildTargetedEffectProfiles(
    character,
    gameData.powerDefs,
    gameData.skillDefs,
    gameData.advantageDefs,
    gameData.modifierDefs,
    undefined,
    resources
  );
  buildOffenseSheet(wb, character, targetedProfiles, labels, language, gameData);

  if (character.notes?.trim()) {
    buildNotesSheet(wb, character, labels);
  }

  if (character.campaignMode || character.campaign || character.ppLog?.length) {
    buildCampaignSheet(wb, character, labels, pointSummary, l);
  }

  const traits = resolveTraitState(character, resources);
  if (traits.contributions.length) {
    const sheet = page(wb, l('Trait modifiers'), [42, 18, 48], character, labels, 4);
    table(sheet, 4, [labels.colName, labels.colRanks, labels.colDescription], traits.contributions.length);
    traits.contributions.forEach((item, i) => line(sheet, 5 + i, [
      excelTraitName(item.target, gameData, language), item.ranks, item.name,
    ]));
  }

  preserveLongText(wb, character, labels, l);
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const fileName = `${sanitizeFileName(character.header.name)}.xlsx`;
  await downloadBlob(blob, fileName);
}

// ══════════════════════════════════════════════════════
//  SHEET BUILDERS
// ══════════════════════════════════════════════════════

// Keep oversized descriptions printable and preserve every character in order.
function preserveLongText(wb: ExcelJS.Workbook, char: ICharacter, labels: ExportLabels, l: PDFLabels) {
  let extra: ExcelJS.Worksheet | undefined;
  for (const ws of wb.worksheets) {
    ws.eachRow(row => row.eachCell(cell => {
      if (cell.master !== cell || typeof cell.value !== 'string' || row.height < 390) return;
      const parts = chunks(cell.value, Math.max(5, Math.floor(((ws.getColumn(cell.col).width ?? 10) - 4) * .7)));
      if (parts.length < 2) return;
      if (!extra) {
        extra = page(wb, l('Continuation'), [34, 78], char, labels, 4);
        line(extra, 4, [l('Cell'), l('Continuation')], 'header');
      }
      cell.value = parts[0];
      cell.note = l('Continuation');
      for (const text of parts.slice(1)) line(extra, extra.rowCount + 1, [ws.name + '!' + cell.address, text]);
    }));
  }
}

function buildSummarySheet(wb: ExcelJS.Workbook, char: ICharacter, labels: ExportLabels,
  s: CharacterPointSummary, l: PDFLabels, defenses: ReturnType<typeof deriveCharacterDefenses>) {
  const ws = page(wb, labels.sheetSummary, [21, 15, 12, 10, 3, 14, 13, 14, 12, 16], char, labels, 2, true);
  const pt = l('Cost') === 'Custo';
  const unlimited = char.validationRules?.enforcePPBudget === false;
  const freeEP = char.validationRules?.enforceEquipmentPPLimit === false;
  const h = char.header;
  metrics(ws, [
    [2, pt ? 'Pontos de poder' : labels.powerPoints, { formula: 'D15', result: s.totalSpent }],
    [4, unlimited ? (pt ? 'Orçamento' : 'Budget') : labels.remaining, unlimited ? '∞' : s.remaining],
    [7, labels.sheetEquipment, s.totalEPUsed],
    [10, labels.heroPoints, h.heroPoints],
  ]);
  ws.getCell('A5').numFmt = unlimited ? pp : '0 "/ ' + s.totalAvailable + ' PP"';
  ws.getCell('E5').numFmt = freeEP ? '0 "EP / ∞"' : '0 "/ ' + s.equipmentEPLimit + ' EP"';
  if (!unlimited) {
    if (Number.isInteger(s.remaining)) ws.getCell('C5').numFmt = pp;
    warn(ws, 'C5', 'C5<0');
  }
  if (!freeEP) warn(ws, 'E5', 'E5>' + s.equipmentEPLimit);
  band(ws, 7, 1, 4, pt ? 'Distribuição dos PP' : 'Power point breakdown', 'section');
  band(ws, 7, 6, 10, pt ? 'Dados do personagem' : 'Character details', 'section');
  line(ws, 8, [labels.section, pt ? 'Proporção' : 'Share', '%', 'PP'], 'header');
  const costs: [string, number, string?][] = [
    [labels.sheetAbilities, s.abilitiesCost], [labels.sheetDefenses, s.defensesCost],
    [labels.sheetSkills, s.skillsCost], [labels.sheetAdvantages, s.advantagesCost],
    [labels.sheetPowers, s.powersCost - s.resourcePPUsed], [l('Devices'), s.resourcePPUsed, labels.sheetEquipment],
  ];
  costs.forEach(([name, value, dest], index) => {
    const r = 9 + index;
    const share = s.totalSpent > 0 ? value / s.totalSpent : 0;
    const jump = dest && !char.resourceLinks?.length && !char.equipment?.length && !char.equipmentNotes?.trim() ? name : link(dest ?? name, name);
    line(ws, r, [jump, { formula: 'C' + r, result: share },
      { formula: 'IF($D$15>0,D' + r + '/$D$15,0)', result: share }, value]);
    ws.getCell(r, 2).numFmt = ';;;';
    ws.getCell(r, 3).numFmt = '0.0%;-0.0%;"–"';
    if (typeof jump !== 'string') ws.getCell(r, 1).font = { ...ws.getCell(r, 1).font, color: { argb: 'FF20578A' }, underline: true };
  });
  const bars: ExcelJS.DataBarRuleType & {color: Partial<ExcelJS.Color>} = {
    type: 'dataBar', priority: 3, showValue: false, gradient: false,
    cfvo: [{ type: 'num', value: 0 }, { type: 'num', value: 1 }], color: { argb: 'FF3D76AF' },
  };
  ws.addConditionalFormatting({ ref: 'B9:B14', rules: [bars] });
  line(ws, 15, [l('Total'), '', { formula: 'SUM(C9:C14)', result: s.totalSpent > 0 ? 1 : 0 },
    { formula: 'SUM(D9:D14)', result: s.totalSpent }], 'total');
  ws.getCell('C15').numFmt = '0%;"–";"–"';
  const fields = [
    [labels.player, h.player], [labels.identity, [h.identity, h.identityType && '(' + labels.identityTypes[h.identityType] + ')'].filter(Boolean).join(' ')],
    [labels.base, h.base], [labels.groupAffiliation, h.groupAffiliation], [labels.gender, h.gender],
    [labels.age, h.age], [labels.height, h.height], [labels.weight, h.weight], [labels.eyes, h.eyes],
    [labels.hair, h.hair], [labels.series, h.series], [labels.gameMaster, h.gameMaster],
  ];
  let r = 8;
  for (const [key, value] of fields) {
    if (!value) continue;
    band(ws, r, 6, 7, key, 'label');
    band(ws, r, 8, 10, value, r % 2 ? 'odd' : 'even');
    r++;
  }
  r = Math.max(13, r + 1);
  band(ws, r, 6, 10, labels.sheetDefenses, 'section');
  const keys = ['dodge', 'parry', 'fortitude', 'will', 'toughness'] as const;
  keys.forEach((k, i) => {
    band(ws, r + 1, i + 6, i + 6, labels.defenseNames[k] ?? l('Toughness'), 'header');
    band(ws, r + 2, i + 6, i + 6, defenses[`${k}Total`] ?? '—', 'even');
  });
}

function buildAbilitiesSheet(wb: ExcelJS.Workbook, char: ICharacter, labels: ExportLabels, effective: ICharacter, l: PDFLabels) {
  const ws = page(wb, labels.sheetAbilities, [13, 26, 16, 19, 16, 21], char, labels, 4);
  table(ws, 4, ['ID', labels.colName, l('Base'), l('Granted'), labels.colTotal, labels.colCost], 8);
  const keys = ['str', 'sta', 'agl', 'dex', 'fgt', 'int', 'awe', 'pre'] as const;
  keys.forEach((key, i) => {
    const absent = char.absentAbilities.includes(key);
    const base = char.abilities[key], total = effective.abilities[key];
    line(ws, 5 + i, [key.toUpperCase(), labels.abilityNames[key] || key, absent ? null : base,
      absent ? null : total - base, absent ? labels.absent : total, absent ? -10 : base * 2]).getCell(6).numFmt = pp;
  });
  line(ws, 13, [l('Total'), '', '', '', '', { formula: 'SUM(F5:F12)', result: calculateAbilitiesCost(char.abilities, char.absentAbilities) }], 'total').getCell(6).numFmt = pp;
}

export function buildDefensesSheet(wb: ExcelJS.Workbook, char: ICharacter, labels: ExportLabels, gameData: GameDataRefs,
  resources: IResource[], l = createPDFLabels('en')) {
  const effective = effectiveTraitCharacter(char, resources);
  const values = deriveCharacterDefenses(char, gameData.powerDefs, resources);
  const ws = page(wb, labels.sheetDefenses, [22, 19, 19, 17, 15, 20], char, labels, 4);
  line(ws, 4, [labels.colName, labels.colAbility, l('Purchased'), l('Granted'), labels.colTotal, labels.colCost], 'header');
  const ability = (key: keyof ICharacter['abilities']) => char.absentAbilities.includes(key) ? '—' :
    key.toUpperCase() + ' ' + getEffectiveAbilityRank(effective.abilities, effective.absentAbilities, key);
  const defs = [['dodge','agl'], ['parry','fgt'], ['fortitude','sta'], ['will','awe']] as const;
  defs.forEach(([key, stat], i) => {
    const paid = char.defenses[key];
    line(ws, 5 + i, [labels.defenseNames[key] || key, ability(stat), paid, effective.defenses[key] - paid,
      values[`${key}Total`] ?? '—', paid]).getCell(6).numFmt = pp;
  });
  line(ws, 9, [l('Total'), '', '', '', '', { formula: 'SUM(F5:F8)', result: calculateDefensesCost(char.defenses) }], 'total').getCell(6).numFmt = pp;
  band(ws, 11, 1, 6, l('Derived stats'), 'section');
  line(ws, 12, [labels.colName, labels.colAbility, labels.colBonus, labels.colTotal, '', ''], 'header');
  line(ws, 13, [l('Toughness'), ability('sta'), values.toughnessBonus, values.toughnessTotal, '', '']);
  line(ws, 14, [l('Initiative'), ability('agl'), values.initiativeTotal - getEffectiveAbilityRank(effective.abilities, effective.absentAbilities, 'agl'),
    values.initiativeTotal, '', '']).getCell(4).numFmt = signed;
}

function buildSkillsSheet(wb: ExcelJS.Workbook, char: ICharacter, labels: ExportLabels, data: GameDataRefs, lang: string, effective: ICharacter) {
  const ws = page(wb, labels.sheetSkills, [36, 19, 20, 18, 15, 16], char, labels, 7, true);
  const l = createPDFLabels(lang);
  const total = char.skills.reduce((n, sk) => n + sk.ranks, 0);
  const granted = effective.skills.reduce((n, sk) => n + sk.ranks, 0) - total;
  const count = effective.skills.length;
  const sum = (col: string, result: number) => count ? { formula: 'SUM(' + col + '8:' + col + (7 + count) + ')', result } : 0;
  metrics(ws, [[2, l('Purchased'), sum('C', total)], [4, l('Granted'), sum('D', granted)], [6, l('Cost'), calculateSkillsCost(total)]]);
  ws.getCell('E5').numFmt = pp;
  table(ws, 7, [labels.colName, labels.colAbility, l('Purchased'), l('Granted'), l('Other'), lang.startsWith('pt') ? 'Teste' : 'Check'], count);
  effective.skills.forEach((sk, i) => {
    const def = data.skillDefs.find(d => d.id === sk.skillId);
    const name = [def ? locName(def, lang) : sk.skillId, sk.subtype].filter(Boolean).join(': ');
    const check = def && calculateSkillCheck(effective, sk, def);
    const other = (check?.other ?? sk.otherBonus ?? 0) + (check?.advantage ?? 0) + (check?.circumstance ?? 0);
    // The projection preserves purchased order and appends new granted entries.
    const purchased = char.skills[i]?.ranks ?? 0;
    const row = line(ws, i + 8, [name, def ? def.baseAbility.toUpperCase() + ' ' + check?.ability : '—',
      purchased, sk.ranks - purchased, other, check?.unavailable ? '—' : check?.total ?? sk.ranks + other]);
    row.getCell(6).numFmt = signed;
    row.getCell(6).font = { ...row.getCell(6).font, bold: true, color: { argb: 'FF00665D' } };
  });
  band(ws, 9 + count, 1, 6, lang.startsWith('pt') ? 'Cada duas graduações compradas custam 1 PP. O arredondamento é feito sobre o total.'
    : 'Every two purchased ranks cost 1 PP. Round up once for the entire sheet.', 'even');
}

function buildAdvantagesSheet(wb: ExcelJS.Workbook, char: ICharacter, labels: ExportLabels, data: GameDataRefs, lang: string, effective: ICharacter) {
  const l = createPDFLabels(lang);
  const ws = page(wb, labels.sheetAdvantages, [29, 19, 17, 14, 59], char, labels, 4, true);
  table(ws, 4, [labels.colName, l('Purchased'), l('Granted'), labels.colTotal, labels.colDescription], effective.advantages.length);
  effective.advantages.forEach((adv, i) => {
    const def = data.advantageDefs.find(d => d.id === adv.advantageId);
    const name = (def ? locName(def, lang) : adv.advantageId) + (adv.subtype ? ' (' + adv.subtype + ')' : '');
    const paid = char.advantages[i]?.ranks ?? 0;
    line(ws, i + 5, [name, paid, adv.ranks - paid, adv.ranks, def ? locDesc(def, lang) : '']);
  });
  const n = effective.advantages.length;
  const cost = calculateAdvantagesCost(char.advantages);
  line(ws, n + 5, [l('Total'), n ? { formula: 'SUM(B5:B' + (4 + n) + ')', result: cost } : cost, '', '', ''], 'total').getCell(2).numFmt = pp;
}

export function buildPowersSheet(wb: ExcelJS.Workbook, char: ICharacter, labels: ExportLabels, gameData: GameDataRefs,
  lang: string, summary: CharacterPointSummary, resources: IResource[] = []) {
  const ws = page(wb, labels.sheetPowers, [28, 24, 55, 15, 16], char, labels, 2, true);
  const l = createPDFLabels(lang), pt = lang.startsWith('pt');
  const defs = localizePDFPowers(gameData.powerDefs, lang);
  const mods = localizePDFModifiers(gameData.modifierDefs, lang);
  let r = 4;
  char.powers.forEach((power, index) => {
    const price = summary.powerPricing[index];
    const tags = [...(power.descriptors ?? [])];
    if (power.activation === 'move' || power.activation === 'standard') {
      tags.push(formatPowerLevelModifierBadge('activation', power.activation, mods.find(m => m.id === 'activation')?.name ?? l('Activation'), l));
    }
    if (power.removable === 'removable') tags.push(labels.removable);
    if (power.removable === 'easily_removable') tags.push(labels.easilyRemovable);
    band(ws, r, 1, 2, power.name || '—', 'section');
    band(ws, r, 3, 4, tags.join(' · '), 'section');
    band(ws, r++, 5, 5, price.total, 'section', 'right').numFmt = pp;
    const first = r;
    line(ws, r++, [pt ? 'Componente' : 'Component', labels.colEffect, pt ? 'Detalhes' : 'Details',
      pt ? 'PP integral' : 'Full PP', pt ? 'PP pagos' : 'Paid PP'], 'header');
    function componentRow(name: string, c: ICharacterPower['components'][number], full: number, paid: number | null, relation = '') {
      const def = defs.find(d => d.id === c.effectId);
      const effect = (def?.name ?? c.effectId) + ' ' + displayRanks(c, def);
      const formatted = formatComponentDetails({ ...c, modifiers: [] }, defs, mods, l, lang);
      const modifiers = formatComponentModifiers(c, def, mods, lang, l);
      const details = [relation, formatted.startsWith(effect) ? formatted.slice(effect.length).trim() : formatted,
        c.enhancedTarget && excelTraitName(c.enhancedTarget, gameData, lang),
        modifiers === '—' ? '' : modifiers].filter(Boolean).join(' · ');
      const row = line(ws, r++, [name, effect, details || '—', full, paid]);
      if (relation) row.getCell(5).numFmt = signed;
    }
    power.components.forEach((c, i) => {
      const cost = price.components[i].total;
      componentRow(i ? (pt ? 'Vinculado' : 'Linked') : l('Base'), c, cost, cost);
    });
    if (power.baseDynamic) line(ws, r++, [l('Dynamic base effect'), '', '', null, 1]);
    power.alternateEffects.forEach((alt, i) => {
      const branch = price.alternateEffects[i];
      const fee = calculateArrayCost(0, 1, alt.dynamic ? 1 : 0);
      const relation = l(alt.dynamic ? 'Dynamic Alternate Effect' : 'Alternate Effect');
      const name = alt.name || relation;
      if (alt.components.length === 1) componentRow(name, alt.components[0], branch.total, fee, relation);
      else {
        line(ws, r++, [name, '', relation, branch.total, fee]).getCell(5).numFmt = signed;
        alt.components.forEach((c, j) => componentRow('    ' + name, c, branch.components[j].total, null, pt ? 'Vinculado' : 'Linked'));
      }
      if (alt.notes) r = paragraphs(ws, r, 5, alt.notes);
    });
    if (price.adjustedArrayCost !== price.arrayCost) {
      line(ws, r++, [price.activationDiscount ? l('Activation') : l('Cost'), '', '', null, price.adjustedArrayCost - price.arrayCost]);
    }
    if (price.total !== price.adjustedArrayCost) {
      line(ws, r++, [power.removable === 'removable' ? labels.removable : labels.easilyRemovable, '', '', null, price.total - price.adjustedArrayCost]);
    }
    if (power.notes) r = paragraphs(ws, r, 5, power.notes);
    for (let i = first; i < r; i++) ws.getRow(i).outlineLevel = 1;
    ws.getRow(r++).height = 10;
  });
  ws.properties.outlineLevelRow = 1;
  band(ws, r, 1, 4, l('Total'), 'total');
  band(ws, r++, 5, 5, summary.powersCost - summary.resourcePPUsed, 'total', 'right').numFmt = pp;
  band(ws, r++, 1, 5, pt ? 'PP integral indica o custo isolado. Apenas os PP pagos entram no total.'
    : 'Full PP shows the standalone cost. Only paid PP counts toward the total.', 'even');
  const reserves = describePDFReserves(char, resources, l);
  if (reserves.length) {
    band(ws, ++r, 1, 5, l('Variable reserves'), 'section');
    for (const item of reserves) band(ws, ++r, 1, 5, item, 'even');
  }
}

function buildComplicationsSheet(wb: ExcelJS.Workbook, char: ICharacter, labels: ExportLabels, l: PDFLabels) {
  const ws = page(wb, labels.sheetComplications, [23, 29, 64], char, labels, 4);
  table(ws, 4, [labels.colType, labels.colTitle, labels.colDescription], char.complications.length);
  char.complications.forEach((c, i) => line(ws, i + 5, [
    c.type ? l(c.type.replace('_', ' ').replace(/^./, key => key.toUpperCase())) : '', c.title, c.description,
  ]));
}

function buildOffenseSheet(wb: ExcelJS.Workbook, char: ICharacter, profiles: IOffenseEntry[], labels: ExportLabels, lang: string, data: GameDataRefs) {
  const ws = page(wb, labels.sheetOffense, [30, 14, 18, 24, 23, 10, 30], char, labels, 2, true);
  const l = createPDFLabels(lang), pt = lang.startsWith('pt');
  let r = 4;
  for (const attack of [true, false]) {
    const rows = profiles.filter(p => p.requiresAttackCheck === attack);
    if (!rows.length) continue;
    const title = attack ? (pt ? 'Testes de ataque' : 'Attack checks') : (pt ? 'Sem teste de ataque' : 'No attack check');
    band(ws, r++, 1, 7, title, 'section');
    line(ws, r++, [labels.colName, l('Attack'), labels.colRange, labels.colEffect, l('Resistance'), l('DC'), labels.colNotes], 'header');
    for (const p of rows) {
      const source = p.sourceType === 'unarmed' ? l('Unarmed') : p.sourceName || p.name;
      const name = p.isAE ? source + ' ↳ ' + p.name + (p.relationship === 'dynamic-alternate' ? ' ' + labels.dynamic : '') : source;
      const def = !p.isManual && data.powerDefs.find(item => p.effect.startsWith(item.name + ' '));
      const effect = def ? locName(def, lang) + p.effect.slice(def.name.length) : p.effect;
      const match = p.resistance?.match(/^(.+?) DC (-?\d+)$/);
      const notes = [p.tags.map(l).join(', '), p.heldObjectOnly && l('Roll only for an object held or worn by another character.'), p.notes].filter(Boolean);
      line(ws, r++, [name, attack ? p.bonusValue ?? p.bonus : '—', l(p.range), effect,
        match ? l(match[1]) : formatResistanceDescription(p.resistance, l), match ? Number(match[2]) : '—', notes.join(' · ')]).getCell(2).numFmt = signed;
    }
    r++;
  }
}

function buildNotesSheet(wb: ExcelJS.Workbook, char: ICharacter, labels: ExportLabels) {
  const ws = page(wb, labels.sheetNotes, [72, 28], char, labels);
  paragraphs(ws, 4, 2, char.notes ?? '', 72);
}

export function buildEquipmentSheet(wb: ExcelJS.Workbook, char: ICharacter, labels: ExportLabels, resources: IResource[],
  gameData: GameDataRefs, language: string, summary = calculateCharacterPointSummary(char, resources, gameData.powerDefs, gameData.modifierDefs)) {
  const ws = page(wb, labels.sheetEquipment, [33, 25, 75], char, labels, 2, true);
  const l = createPDFLabels(language);
  const powers = localizePDFPowers(gameData.powerDefs, language), modifiers = localizePDFModifiers(gameData.modifierDefs, language);
  const charges = getLinkedResourceCharges(char, resources, gameData.powerDefs, gameData.modifierDefs);
  let r = 4;
  for (const unit of ['EP', 'PP']) {
    const items = charges.filter(item => item.unit === unit);
    if (unit === 'PP' && !items.length) continue;
    band(ws, r, 1, 2, unit === 'EP' ? labels.sheetEquipment : l('Devices'), 'section');
    const limit = char.validationRules?.enforceEquipmentPPLimit === false ? '∞' : summary.equipmentEPLimit;
    const value = unit === 'EP' ? summary.totalEPUsed : summary.resourcePPUsed;
    const total = band(ws, r++, 3, 3, value, 'section', 'right');
    total.numFmt = unit === 'EP' ? '0 "/ ' + limit + ' EP"' : pp;
    if (unit === 'EP' && limit !== '∞') warn(ws, total.address, total.address + '>' + limit);
    line(ws, r++, [labels.colName, l('Cost') + ' (' + unit + ')', labels.colNotes], 'header');
    if (unit === 'EP') char.equipment?.forEach((eq, i) => {
      line(ws, r++, [eq.name, summary.equipmentPricing[i].equipmentTotal, eq.notes ?? '']).getCell(2).numFmt = '0 "EP"';
    });
    for (const { resource, link: association, charged, alternate, total: full } of items) {
      const detail = describeResource(resource, powers, modifiers, l).join(' · ');
      const ownership = association.isFree ? l('Free') : alternate ? l('Alternate') : unit === 'EP' && association.contributionEP !== undefined ? l('Shared') : '';
      const note = [l('Total') + ': ' + full + ' ' + unit, detail, resource.notes].filter(Boolean).join('\n');
      line(ws, r++, [resource.name || l('Unnamed Resource'), charged, note]).getCell(2).numFmt =
        '0 "' + unit + (ownership ? ' (' + ownership + ')' : '') + '"';
    }
    r++;
  }
  if (char.equipmentNotes?.trim()) {
    band(ws, r++, 1, 3, labels.colNotes, 'section');
    paragraphs(ws, r, 3, char.equipmentNotes);
  }
}

export function buildCampaignSheet(wb: ExcelJS.Workbook, char: ICharacter, labels: ExportLabels, summary: CharacterPointSummary, translate = createPDFLabels('en')) {
  const unlimited = char.validationRules?.enforcePPBudget === false;
  const l = labels.campaign ?? { sheet: 'Campaign', initialPP: 'Starting PP', initialPL: 'Starting PL', active: 'Campaign active', date: 'Date', session: 'Session', type: 'Type', award: 'Award', adjustment: 'Adjustment', amount: 'Amount', running: 'Campaign budget after entry', available: 'Available PP' };
  const ws = page(wb, l.sheet, [18, 18, 21, 44, 19, 25], char, labels, 9, true);
  const rows = [
    [l.active, char.campaignMode ? labels.yes : labels.no, l.initialPP, campaignInitialPP(char)],
    [l.initialPL, char.campaign?.initialPowerLevel ?? char.header.powerLevel, l.available, unlimited ? translate('Unlimited PP') : summary.totalAvailable],
    [labels.powerLevel, char.header.powerLevel, labels.totalSpent, summary.totalSpent],
    ['', '', labels.remaining, unlimited ? '∞' : summary.remaining],
  ];
  rows.forEach(([key, value, name, amount], i) => {
    band(ws, 4 + i, 1, 2, key, 'label');
    band(ws, 4 + i, 3, 3, value, 'even');
    band(ws, 4 + i, 4, 4, name, 'label');
    band(ws, 4 + i, 5, 6, amount, 'even', 'right');
  });
  if (!unlimited) warn(ws, 'E7', 'E7<0');
  line(ws, 9, [l.date, l.session, l.type, labels.colNotes, l.amount, l.running], 'header');
  let running = campaignInitialPP(char);
  for (const entry of char.ppLog ?? []) {
    running += entry.amount;
    line(ws, ws.rowCount + 1, [entry.date, entry.session ?? '', entry.kind ? l[entry.kind] : '', entry.note, entry.amount, running]);
  }
}

function formatComponentModifiers(component: ICharacterPower['components'][number], effectDef: IPowerEffect | undefined,
  localizedModifiers: IModifierDef[], lang: string, pdfLabels: PDFLabels): string {
  if (!component.modifiers.length) return '—';
  return component.modifiers
    .map(applied => {
      const def = effectDef
        ? resolveModifierDefinition(applied, effectDef, localizedModifiers).definition
        : undefined;
      const badge = formatAppliedModifierBadge(applied, def, lang, pdfLabels);
      if (!def) return badge;
      const costValue = def.costType === 'per_rank'
        ? getPerRankModifierCost(applied, def, effectDef && componentBaseAction(effectDef, component))
        : calcModifierCost(applied, def);
      const sign = costValue >= 0 ? '+' : '';
      const costStr = def.costType === 'per_rank'
        ? `${sign}${costValue}/${pdfLabels('rank')}`
        : `${sign}${costValue} ${pdfLabels('flat')}`;
      return `${badge} (${costStr})`;
    })
    .join(', ');
}
