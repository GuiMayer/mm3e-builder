import { displayRanks } from '../shared/lib/componentRanks';
import { neutralExportCharacter } from './pdfSnapshot';
import { circumstanceBonus, effectiveTraitCharacter, resolveTraitState } from '../shared/lib/traitValues';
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

// ── Theme Colors ──

const COLORS = {
  headerFill: '6C63FF',
  headerFont: 'FFFFFF',
  accentFill: 'E8E5FF',
  borderColor: 'D0CCF0',
  costPositive: '22C55E',
  costNegative: 'EF4444',
  altRowFill: 'F5F3FF',
};

// ── Helper: style a header row ──

function styleHeaderRow(row: ExcelJS.Row, colCount: number) {
  for (let i = 1; i <= colCount; i++) {
    const cell = row.getCell(i);
    cell.font = { bold: true, color: { argb: COLORS.headerFont }, size: 11 };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: COLORS.headerFill },
    };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = {
      bottom: { style: 'thin', color: { argb: COLORS.borderColor } },
    };
  }
  row.height = 24;
}

function autoWidth(ws: ExcelJS.Worksheet, minWidth = 12, maxWidth = 50) {
  ws.columns.forEach((col) => {
    let max = minWidth;
    col.eachCell?.({ includeEmpty: false }, (cell) => {
      const len = cell.value ? String(cell.value).length + 2 : 0;
      if (len > max) max = len;
    });
    col.width = Math.min(max, maxWidth);
  });
}

// ── Resolve localized name from game data with i18n field ──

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

  // ── 1. SUMMARY SHEET ──
  buildSummarySheet(wb, character, labels, pointSummary, l);

  // ── 2. ABILITIES SHEET ──
  buildAbilitiesSheet(wb, character, labels, effective, l);

  // ── 3. DEFENSES SHEET ──
  buildDefensesSheet(wb, character, labels, gameData, resources, l);

  // ── 4. SKILLS SHEET ──
  buildSkillsSheet(wb, character, labels, gameData, language, effective);

  // ── 5. ADVANTAGES SHEET ──
  buildAdvantagesSheet(wb, character, labels, gameData, language, effective);

  // ── 6. POWERS SHEET ──
  buildPowersSheet(wb, character, labels, gameData, language, pointSummary, resources);

  // ── 7. COMPLICATIONS SHEET ──
  buildComplicationsSheet(wb, character, labels, l);

  // ??? 8. EQUIPMENT SHEET ???
  if ((character.equipment && character.equipment.length > 0) || character.equipmentNotes?.trim() || (character.resourceLinks?.length ?? 0) > 0) {
    buildEquipmentSheet(wb, character, labels, resources, gameData, language, pointSummary);
  }

  // ?? 9. TARGETED EFFECTS SHEET ??
  const targetedProfiles = buildTargetedEffectProfiles(
    character,
    gameData.powerDefs,
    gameData.skillDefs,
    gameData.advantageDefs,
    gameData.modifierDefs,
    undefined,
    resources
  );
  buildOffenseSheet(wb, targetedProfiles, labels, language, gameData);

  // ?? 10. NOTES SHEET ??
  if (character.notes?.trim()) {
    buildNotesSheet(wb, character, labels);
  }

  // ── 9. PP LOG SHEET (Campaign Mode only) ──
  if (character.campaignMode || character.campaign || character.ppLog?.length) {
    buildCampaignSheet(wb, character, labels, pointSummary, l);
  }

  const traits = resolveTraitState(character, resources);
  if (traits.contributions.length) {
    const sheet = wb.addWorksheet(createPDFLabels(language)('Trait modifiers'));
    sheet.addRow([labels.colName, labels.colRanks, labels.colDescription]);
    for (const item of traits.contributions) sheet.addRow([excelTraitName(item.target, gameData, language), item.ranks, item.name]);
    autoWidth(sheet);
  }

  // ── Download ──
  preserveLongText(wb, l);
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

// Excel caps cell text at 32,767 UTF-16 units. Keep overflow in order without
// adding rows inside a table or splitting a surrogate pair across cells.
function preserveLongText(wb: ExcelJS.Workbook, l: PDFLabels) {
  let extra: ExcelJS.Worksheet | undefined;
  for (const sheet of wb.worksheets) {
    sheet.eachRow(row => row.eachCell(cell => {
      if (cell.master !== cell || typeof cell.value !== 'string' || cell.value.length <= 32767) return;
      if (!extra) {
        extra = wb.addWorksheet(l('Continuation'));
        styleHeaderRow(extra.addRow([l('Cell'), l('Continuation')]), 2);
        extra.getColumn(1).width = 32;
        extra.getColumn(2).width = 80;
      }
      let remaining = cell.value;
      for (let part = 0; remaining; part++) {
        const size = /[\uD800-\uDBFF]/.test(remaining.charAt(32766)) ? 32766 : 32767;
        const text = remaining.slice(0, size);
        if (!part) cell.value = text;
        else extra.addRow([`${sheet.name}!${cell.address}`, text]);
        remaining = remaining.slice(size);
      }
    }));
  }
}

function buildSummarySheet(
  wb: ExcelJS.Workbook,
  char: ICharacter,
  labels: ExportLabels,
  pointSummary: CharacterPointSummary,
  l: PDFLabels
) {
  const ws = wb.addWorksheet(labels.sheetSummary, { properties: { tabColor: { argb: '6C63FF' } } });

  // Title row
  ws.mergeCells('A1:C1');
  const titleCell = ws.getCell('A1');
  titleCell.value = `${char.header.name || 'Character'} — M&M 3e`;
  titleCell.font = { bold: true, size: 16, color: { argb: COLORS.headerFill } };
  titleCell.alignment = { horizontal: 'center' };
  ws.getRow(1).height = 30;

  // Character info
  const identityTypeStr = char.header.identityType
    ? ` (${labels.identityTypes[char.header.identityType]})`
    : '';
  const info: [string, string | number | undefined][] = [
    [labels.heroName,        char.header.name],
    [labels.player,          char.header.player],
    [labels.identity,        char.header.identity + identityTypeStr],
    [labels.base,            char.header.base],
    [labels.powerLevel,      char.header.powerLevel],
    [labels.heroPoints,      char.header.heroPoints],
    // F-07: only emit rows when the field has a value
    ...(char.header.gender           ? [[labels.gender,           char.header.gender          ]] as [string, string][] : []),
    ...(char.header.age              ? [[labels.age,              char.header.age             ]] as [string, string][] : []),
    ...(char.header.height           ? [[labels.height,           char.header.height          ]] as [string, string][] : []),
    ...(char.header.weight           ? [[labels.weight,           char.header.weight          ]] as [string, string][] : []),
    ...(char.header.eyes             ? [[labels.eyes,             char.header.eyes            ]] as [string, string][] : []),
    ...(char.header.hair             ? [[labels.hair,             char.header.hair            ]] as [string, string][] : []),
    ...(char.header.groupAffiliation ? [[labels.groupAffiliation, char.header.groupAffiliation]] as [string, string][] : []),
    ...(char.header.series           ? [[labels.series,           char.header.series          ]] as [string, string][] : []),
    ...(char.header.gameMaster       ? [[labels.gameMaster,       char.header.gameMaster      ]] as [string, string][] : []),
  ];
  info.forEach(([label, val], i) => {
    const row = ws.getRow(i + 3);
    row.getCell(1).value = label as string;
    row.getCell(1).font = { bold: true, size: 10 };
    row.getCell(2).value = val as string | number;
  });

  // PP Summary
  const {
    abilitiesCost: abCost,
    defensesCost: defCost,
    skillsCost: skCost,
    advantagesCost: advCost,
    powersCost: pwrCost,
    totalSpent,
    totalAvailable,
  } = pointSummary;

  const summaryStart = Math.max(11, info.length + 4);
  const headerRow = ws.getRow(summaryStart);
  headerRow.values = [labels.section, labels.colCost];
  styleHeaderRow(headerRow, 2);

  const sections = [
    [labels.sheetAbilities, abCost],
    [labels.sheetDefenses, defCost],
    [labels.sheetSkills, skCost],
    [labels.sheetAdvantages, advCost],
    [labels.sheetPowers, pwrCost - pointSummary.resourcePPUsed],
    ...(pointSummary.resourcePPUsed ? [[l('Devices'), pointSummary.resourcePPUsed]] : []),
  ];

  sections.forEach(([name, cost], i) => {
    const row = ws.getRow(summaryStart + 1 + i);
    row.getCell(1).value = name;
    row.getCell(2).value = cost;
    row.getCell(2).numFmt = '0 "PP"';
    if (i % 2 === 1) {
      row.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.altRowFill } };
      row.getCell(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.altRowFill } };
    }
  });

  // Totals
  const totalRow = ws.getRow(summaryStart + 1 + sections.length);
  totalRow.getCell(1).value = labels.totalSpent;
  totalRow.getCell(1).font = { bold: true };
  totalRow.getCell(2).value = totalSpent;
  totalRow.getCell(2).font = { bold: true };
  totalRow.getCell(2).numFmt = '0 "PP"';

  const remRow = ws.getRow(summaryStart + 2 + sections.length);
  if (char.validationRules?.enforcePPBudget === false) {
    remRow.getCell(1).value = l('Unlimited PP');
    remRow.getCell(2).value = '∞';
  } else {
    remRow.getCell(1).value = `${labels.remaining} / ${totalAvailable} PP`;
    remRow.getCell(2).value = pointSummary.remaining;
    remRow.getCell(2).font = {
      bold: true,
      color: { argb: pointSummary.remaining >= 0 ? COLORS.costPositive : COLORS.costNegative },
    };
    if (Number.isInteger(pointSummary.remaining)) remRow.getCell(2).numFmt = '0 "PP"';
  }
  addEquipmentBudget(ws, remRow.number + 2, char, labels, pointSummary, l);
  autoWidth(ws);
}

function addEquipmentBudget(ws: ExcelJS.Worksheet, index: number, char: ICharacter, labels: ExportLabels,
  summary: CharacterPointSummary, l: PDFLabels) {
  const limit = char.validationRules?.enforceEquipmentPPLimit === false
    ? l('Unlimited EP') : `${summary.equipmentEPLimit} EP`;
  const row = ws.getRow(index);
  row.values = [`${labels.sheetEquipment} / ${limit}`, summary.totalEPUsed];
  row.getCell(2).numFmt = '0 "EP"';
}

function buildAbilitiesSheet(wb: ExcelJS.Workbook, char: ICharacter, labels: ExportLabels, effective: ICharacter, l: PDFLabels) {
  const ws = wb.addWorksheet(labels.sheetAbilities);

  const header = ws.getRow(1);
  header.values = ['', labels.colName, labels.colTotal, labels.colCost, l('Base'), l('Granted')];
  styleHeaderRow(header, 6);

  const KEYS = ['str', 'sta', 'agl', 'dex', 'fgt', 'int', 'awe', 'pre'] as const;
  KEYS.forEach((key, i) => {
    const row = ws.getRow(i + 2);
    const isAbsent = char.absentAbilities.includes(key);
    row.getCell(1).value = key.toUpperCase();
    row.getCell(1).font = { bold: true, size: 10 };
    row.getCell(2).value = labels.abilityNames[key] || key;
    row.getCell(3).value = isAbsent ? labels.absent : effective.abilities[key];
    if (!isAbsent) {
      row.getCell(5).value = char.abilities[key];
      row.getCell(6).value = effective.abilities[key] - char.abilities[key];
    }
    row.getCell(4).value = isAbsent ? -10 : char.abilities[key] * 2;
    row.getCell(4).numFmt = '0 "PP"';
    if (i % 2 === 1) {
      for (let c = 1; c <= 6; c++) {
        row.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.altRowFill } };
      }
    }
  });

  // Total row
  const totalRow = ws.getRow(KEYS.length + 2);
  totalRow.getCell(2).value = 'Total';
  totalRow.getCell(2).font = { bold: true };
  totalRow.getCell(4).value = calculateAbilitiesCost(char.abilities, char.absentAbilities);
  totalRow.getCell(4).font = { bold: true };
  totalRow.getCell(4).numFmt = '0 "PP"';

  autoWidth(ws);
}

export function buildDefensesSheet(wb: ExcelJS.Workbook, char: ICharacter, labels: ExportLabels, gameData: GameDataRefs, resources: IResource[], l = createPDFLabels('en')) {
  const effective = effectiveTraitCharacter(char, resources);
  const values = deriveCharacterDefenses(char, gameData.powerDefs, resources);
  const ws = wb.addWorksheet(labels.sheetDefenses);

  const header = ws.getRow(1);
  header.values = [labels.colName, labels.colAbility, l('Purchased'), labels.colTotal, labels.colCost, l('Granted')];
  styleHeaderRow(header, 6);

  const defs = [
    { key: 'dodge', ability: 'agl', abilityVal: getEffectiveAbilityRank(effective.abilities, effective.absentAbilities, 'agl'), bought: char.defenses.dodge },
    { key: 'parry', ability: 'fgt', abilityVal: getEffectiveAbilityRank(effective.abilities, effective.absentAbilities, 'fgt'), bought: char.defenses.parry },
    { key: 'fortitude', ability: 'sta', abilityVal: getEffectiveAbilityRank(effective.abilities, effective.absentAbilities, 'sta'), bought: char.defenses.fortitude },
    { key: 'will', ability: 'awe', abilityVal: getEffectiveAbilityRank(effective.abilities, effective.absentAbilities, 'awe'), bought: char.defenses.will },
  ] as const;

  defs.forEach((d, i) => {
    const row = ws.getRow(i + 2);
    row.getCell(1).value = labels.defenseNames[d.key] || d.key;
    row.getCell(1).font = { bold: true };
    row.getCell(2).value = `${d.ability.toUpperCase()} ${d.abilityVal}`;
    row.getCell(3).value = d.bought;
    row.getCell(4).value = values[`${d.key}Total` as 'dodgeTotal' | 'parryTotal' | 'fortitudeTotal' | 'willTotal'] ?? '—';
    row.getCell(4).font = { bold: true };
    row.getCell(6).value = effective.defenses[d.key] - d.bought;
    row.getCell(5).value = d.bought;
    row.getCell(5).numFmt = '0 "PP"';
    if (i % 2 === 1) {
      for (let c = 1; c <= 6; c++) {
        row.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.altRowFill } };
      }
    }
  });

  const totalRow = ws.getRow(6);
  totalRow.getCell(1).value = 'Total';
  totalRow.getCell(1).font = { bold: true };
  totalRow.getCell(5).value = calculateDefensesCost(char.defenses);
  totalRow.getCell(5).font = { bold: true };
  totalRow.getCell(5).numFmt = '0 "PP"';

  // Add derived stats section
  const derivedHeaderRow = ws.getRow(8);
  derivedHeaderRow.getCell(1).value = l('Derived stats');
  derivedHeaderRow.getCell(3).value = labels.colBonus;
  derivedHeaderRow.getCell(1).font = { bold: true, size: 12 };
  

  const toughnessRow = ws.getRow(9);
  const staAbsent = char.absentAbilities.includes('sta');
  const toughness = values.toughnessTotal;
  toughnessRow.getCell(1).value = l('Toughness');
  toughnessRow.getCell(3).value = values.toughnessBonus;
  toughnessRow.getCell(1).font = { bold: true };
  toughnessRow.getCell(2).value = staAbsent ? '–' : `STA ${effective.abilities.sta}`;
  toughnessRow.getCell(4).value = toughness;
  toughnessRow.getCell(4).font = { bold: true };
  
  // Show the effective base and any additional initiative bonus separately.
  const initiativeRow = ws.getRow(10);
  const aglAbsent = char.absentAbilities.includes('agl');
  const initiative = values.initiativeTotal;
  initiativeRow.getCell(1).value = l('Initiative');
  initiativeRow.getCell(1).font = { bold: true };
  initiativeRow.getCell(2).value = aglAbsent ? '–' : `AGL ${effective.abilities.agl}`;
  if (!aglAbsent) initiativeRow.getCell(3).value = initiative - effective.abilities.agl;
  initiativeRow.getCell(4).value = initiative > 0 ? `+${initiative}` : String(initiative);
  initiativeRow.getCell(4).font = { bold: true };

  autoWidth(ws);
}

function buildSkillsSheet(
  wb: ExcelJS.Workbook,
  char: ICharacter,
  labels: ExportLabels,
  gameData: GameDataRefs,
  lang: string,
  effective: ICharacter,
) {
  const ws = wb.addWorksheet(labels.sheetSkills);

  const l = createPDFLabels(lang);
  const skillHeader = ws.getRow(1);
  skillHeader.values = [labels.colName, labels.colAbility, l('Purchased'), l('Other'), labels.colTotal, l('Granted')];
  styleHeaderRow(skillHeader, 6);

  effective.skills.forEach((sk, i) => {
    const def = gameData.skillDefs.find((d) => d.id === sk.skillId);
    const row = ws.getRow(i + 2);
    let name = def ? locName(def, lang) : sk.skillId;
    if (sk.subtype) name += `: ${sk.subtype}`;
    const check = def ? calculateSkillCheck(effective, sk, def) : undefined;
    const abilityVal = check?.ability ?? 0;
    const other = (check?.other ?? sk.otherBonus ?? 0) + (check?.advantage ?? 0) + (check?.circumstance ?? circumstanceBonus(char, { kind: 'skill', skillId: sk.skillId, subtype: sk.subtype }));

    row.getCell(1).value = name;
    row.getCell(2).value = def ? `${def.baseAbility.toUpperCase()} ${abilityVal}` : '';
    // The trait projection keeps original rows in order and appends granted entries.
    const purchased = char.skills[i]?.ranks ?? 0;
    row.getCell(3).value = purchased;
    row.getCell(6).value = sk.ranks - purchased;
    row.getCell(4).value = other !== 0 ? other : null;
    row.getCell(5).value = check?.unavailable ? '—' : check?.total ?? sk.ranks + other;
    row.getCell(5).font = { bold: true };
    if (i % 2 === 1) {
      for (let c = 1; c <= 6; c++) {
        row.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.altRowFill } };
      }
    }
  });

  const totalRanks = char.skills.reduce((s, sk) => s + sk.ranks, 0);
  const totalRow = ws.getRow(effective.skills.length + 2);
  totalRow.getCell(1).value = 'Total';
  totalRow.getCell(1).font = { bold: true };
  totalRow.getCell(3).value = totalRanks;
  totalRow.getCell(5).value = `${calculateSkillsCost(totalRanks)} PP`;
  totalRow.getCell(5).font = { bold: true };

  autoWidth(ws);
}

function buildAdvantagesSheet(
  wb: ExcelJS.Workbook,
  char: ICharacter,
  labels: ExportLabels,
  gameData: GameDataRefs,
  lang: string,
  effective: ICharacter
) {
  const l = createPDFLabels(lang);
  const ws = wb.addWorksheet(labels.sheetAdvantages);

  const header = ws.getRow(1);
  header.values = [labels.colName, labels.colRanks, labels.colDescription, l('Purchased'), l('Granted')];
  styleHeaderRow(header, 5);

  effective.advantages.forEach((adv, i) => {
    const def = gameData.advantageDefs.find((d) => d.id === adv.advantageId);
    const row = ws.getRow(i + 2);
    const baseName = def ? locName(def, lang) : adv.advantageId;
    const displayName = adv.subtype ? `${baseName} (${adv.subtype})` : baseName;
    row.getCell(1).value = displayName;
    const purchased = char.advantages[i]?.ranks ?? 0;
    row.getCell(2).value = adv.ranks;
    row.getCell(4).value = purchased;
    row.getCell(5).value = adv.ranks - purchased;
    row.getCell(3).value = def ? locDesc(def, lang) : '';
    row.getCell(3).alignment = { wrapText: true };
    if (i % 2 === 1) {
      for (let c = 1; c <= 5; c++) {
        row.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.altRowFill } };
      }
    }
  });

  const totalRow = ws.getRow(effective.advantages.length + 2);
  totalRow.getCell(1).value = 'Total';
  totalRow.getCell(1).font = { bold: true };
  totalRow.getCell(2).value = `${calculateAdvantagesCost(char.advantages)} PP`;
  totalRow.getCell(2).font = { bold: true };

  autoWidth(ws);
}

export function buildPowersSheet(
  wb: ExcelJS.Workbook,
  char: ICharacter,
  labels: ExportLabels,
  gameData: GameDataRefs,
  lang: string,
  pointSummary: CharacterPointSummary,
  resources: IResource[] = []
) {
  const ws = wb.addWorksheet(labels.sheetPowers, { properties: { tabColor: { argb: 'FF2D6B' } } });

  const header = ws.getRow(1);
  header.values = [
    labels.colName,
    labels.colEffect,
    labels.colRanks,
    labels.colModifiers,
    labels.colAlternateEffects,
    labels.colNotes,
    labels.colCost,
  ];
  styleHeaderRow(header, 7);

  let rowIdx = 2;

  char.powers.forEach((power, powerIndex) => {
    const totalCost = pointSummary.powerPricing[powerIndex]?.total ?? 0;

    // Build effect display from all components
    const effectNames = power.components
      .map((c) => {
        const def = gameData.powerDefs.find((d) => d.id === c.effectId);
        if (!def) return null;
        
        const option = c.variableCostOption ? ` [${c.variableCostOption}]` : '';
        return `${locName(def, lang)} ${displayRanks(c, def)}${option}`;
      })
      .filter(Boolean)
      .join(' + ');

    // Handle field values if present (from effect options)
    const pdfLabels = createPDFLabels(lang);
    const localizedModifiers = localizePDFModifiers(gameData.modifierDefs, lang);
    const localizedPowers = localizePDFPowers(gameData.powerDefs, lang);
    const fieldValuesText = power.components
      .filter(component => component.enhancedTarget || component.senseTraits?.length || Object.keys(component.fieldValues ?? {}).length)
      .map(component => [
        formatComponentDetails(component, localizedPowers, localizedModifiers, pdfLabels, lang),
        component.enhancedTarget && excelTraitName(component.enhancedTarget, gameData, lang),
      ].filter(Boolean).join(' · '))
      .join('\n');

    // Format power name with activation and removable tags
    let powerName = power.name || '—';
    const powerTags: string[] = [];
    if (power.baseDynamic) powerTags.push(`${pdfLabels('Dynamic base effect')} +1 PP`);
    if (power.activation === 'move' || power.activation === 'standard') {
      const activationDef = localizedModifiers.find(def => def.id === 'activation');
      powerTags.push(
        formatPowerLevelModifierBadge(
          'activation',
          power.activation,
          activationDef?.name ?? pdfLabels('Activation'),
          pdfLabels
        )
      );
    }
    if (power.removable === 'removable') powerTags.push(labels.removable);
    else if (power.removable === 'easily_removable') powerTags.push(labels.easilyRemovable);
    if (powerTags.length > 0) {
      powerName += ` (${powerTags.join(', ')})`;
    }

    // Format notes with descriptors and field values
    let notes = power.notes || '';
    if (power.descriptors && power.descriptors.length > 0) {
      const descriptorsText = `${labels.descriptors}: [${power.descriptors.join(', ')}]`;
      notes = notes ? `${descriptorsText}\n\n${notes}` : descriptorsText;
    }
    if (fieldValuesText) {
      notes = notes ? `${fieldValuesText}\n\n${notes}` : fieldValuesText;
    }

    const row = ws.getRow(rowIdx);
    row.getCell(1).value = powerName;
    row.getCell(1).font = { bold: true };
    row.getCell(2).value = effectNames || '—';
    const first = power.components[0];
    row.getCell(3).value = power.components.length > 1
      ? `${power.components.length} ${pdfLabels('effects')}`
      : first ? displayRanks(first, gameData.powerDefs.find(def => def.id === first.effectId)) : 0;
    row.getCell(4).value = formatPowerModifiers(power, gameData, lang);
    row.getCell(4).alignment = { wrapText: true };
    row.getCell(5).value = formatAlternates(power, gameData, lang, labels, pointSummary.powerPricing[powerIndex]);
    row.getCell(5).alignment = { wrapText: true };
    row.getCell(6).value = notes;
    row.getCell(6).alignment = { wrapText: true };
    row.getCell(7).value = totalCost;
    row.getCell(7).numFmt = '0 "PP"';
    row.getCell(7).font = { bold: true };

    rowIdx++;
  });

  // Total
  const totalRow = ws.getRow(rowIdx);
  totalRow.getCell(1).value = 'Total';
  totalRow.getCell(1).font = { bold: true, size: 11 };
  totalRow.getCell(7).value = pointSummary.powersCost - pointSummary.resourcePPUsed;
  totalRow.getCell(7).font = { bold: true, size: 11 };
  totalRow.getCell(7).numFmt = '0 "PP"';

  const allocationLabels = createPDFLabels(lang);
  const allocations = describePDFReserves(char, resources, allocationLabels);
  if (allocations.length) {
    const section = ws.getRow(rowIdx + 2);
    section.getCell(1).value = allocationLabels('Variable reserves');
    section.getCell(1).font = { bold: true };
    allocations.forEach((item, index) => {
      ws.getRow(rowIdx + 3 + index).values = [item];
    });
  }

  autoWidth(ws, 14, 40);
}

function buildComplicationsSheet(wb: ExcelJS.Workbook, char: ICharacter, labels: ExportLabels, l: PDFLabels) {
  const ws = wb.addWorksheet(labels.sheetComplications);

  const header = ws.getRow(1);
  header.values = [labels.colType, labels.colTitle, labels.colDescription];
  styleHeaderRow(header, 3);

  char.complications.forEach((comp, i) => {
    const row = ws.getRow(i + 2);
    row.getCell(1).value = comp.type ? l(comp.type.replace('_', ' ').replace(/^./, c => c.toUpperCase())) : '';
    row.getCell(2).value = comp.title;
    row.getCell(2).font = { bold: true };
    row.getCell(3).value = comp.description;
    row.getCell(3).alignment = { wrapText: true };
    if (i % 2 === 1) {
      for (let c = 1; c <= 3; c++) {
        row.getCell(c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.altRowFill } };
      }
    }
  });

  autoWidth(ws, 20, 60);
}

function buildOffenseSheet(wb: ExcelJS.Workbook, profiles: IOffenseEntry[], labels: ExportLabels, lang: string, gameData: GameDataRefs) {
  const l = createPDFLabels(lang);
  const ws = wb.addWorksheet(labels.sheetOffense);

  // Title row
  ws.mergeCells('A1:E1');
  const titleCell = ws.getCell('A1');
  titleCell.value = labels.sheetOffense;
  titleCell.font = { bold: true, size: 13, color: { argb: COLORS.headerFill } };
  ws.getRow(1).height = 22;

  // Header row
  const headerRow = ws.getRow(2);
  headerRow.values = [labels.colName, labels.colBonus, labels.colRange, labels.colEffect, labels.colNotes];
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: COLORS.headerFill },
    };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = {
      bottom: { style: 'thin', color: { argb: COLORS.borderColor } },
    };
  });
  headerRow.height = 20;

  // Data rows
  let currentRow = 3;
  profiles.forEach((profile) => {
    const row = ws.getRow(currentRow);
    const source = profile.sourceType === 'unarmed' ? l('Unarmed') : profile.sourceName || profile.name;
    const relation = profile.relationship === 'dynamic-alternate' ? labels.dynamic : '';
    const name = profile.isAE ? `${source} ↳ ${profile.name} ${relation}`.trim() : source;
    const def = !profile.isManual && gameData.powerDefs.find(item => profile.effect.startsWith(`${item.name} `));
    const notes = [
      profile.tags.map(l).join(', '),
      profile.resistance ? formatResistanceDescription(profile.resistance, l) : undefined,
      profile.heldObjectOnly ? l('Roll only for an object held or worn by another character.') : '',
      profile.notes,
    ].filter(Boolean).join(' · ');
    row.values = [
      name,
      profile.requiresAttackCheck ? profile.bonus : '—',
      l(profile.range),
      def ? locName(def, lang) + profile.effect.slice(def.name.length) : profile.effect,
      notes,
    ];

    const borderConfig: Partial<ExcelJS.Borders> = {
      bottom: { style: 'thin', color: { argb: COLORS.borderColor } }
    };
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      if (colNumber <= 5) {
        cell.border = borderConfig;
      }
    });

    currentRow++;
  });

  autoWidth(ws, 15, 60);
  ws.getColumn(1).width = 30; // Attack Name
  ws.getColumn(2).width = 15; // Bonus
  ws.getColumn(3).width = 15; // Range
  ws.getColumn(4).width = 30; // Effect
  ws.getColumn(5).width = 40; // Notes
}

function buildNotesSheet(wb: ExcelJS.Workbook, char: ICharacter, labels: ExportLabels) {
  const ws = wb.addWorksheet(labels.sheetNotes);

  // Title row
  ws.mergeCells('A1:A1');
  const titleCell = ws.getCell('A1');
  titleCell.value = labels.sheetNotes;
  titleCell.font = { bold: true, size: 13, color: { argb: COLORS.headerFill } };
  ws.getRow(1).height = 22;

  // Notes content in a large merged cell
  ws.mergeCells('A2:H20');
  const notesCell = ws.getCell('A2');
  notesCell.value = char.notes;
  notesCell.alignment = { wrapText: true, vertical: 'top', horizontal: 'left' };
  notesCell.font = { size: 11 };
}

export function buildEquipmentSheet(wb: ExcelJS.Workbook, char: ICharacter, labels: ExportLabels, resources: IResource[], gameData: GameDataRefs, language: string,
  summary = calculateCharacterPointSummary(char, resources, gameData.powerDefs, gameData.modifierDefs)) {
  const l = createPDFLabels(language);
  const ws = wb.addWorksheet(labels.sheetEquipment);

  // Title row
  ws.mergeCells('A1:C1');
  const titleCell = ws.getCell('A1');
  titleCell.value = labels.sheetEquipment;
  titleCell.font = { bold: true, size: 13, color: { argb: COLORS.headerFill } };
  ws.getRow(1).height = 22;

  let currentRow = 2;

  if (char.equipment && Array.isArray(char.equipment) && char.equipment.length > 0) {
    const headerRow = ws.getRow(currentRow);
    headerRow.values = [labels.colName, `${l('Cost')} (EP)`, labels.colNotes];
    headerRow.eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: COLORS.headerFill },
      };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      cell.border = {
        bottom: { style: 'thin', color: { argb: COLORS.borderColor } },
      };
    });
    headerRow.height = 20;
    currentRow++;

    char.equipment.forEach((eq, index) => {
      const row = ws.getRow(currentRow);
      row.values = [eq.name, summary.equipmentPricing[index].equipmentTotal, eq.notes];
      row.getCell(2).numFmt = '0 "EP"';
      row.getCell(1).font = { bold: true };
      row.getCell(2).alignment = { horizontal: 'center' };
      row.getCell(3).alignment = { wrapText: true };
      row.getCell(3).font = { size: 10 };
      
      const borderConfig: Partial<ExcelJS.Borders> = {
        bottom: { style: 'thin', color: { argb: COLORS.borderColor } }
      };
      row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        if (colNumber <= 3) {
          cell.border = borderConfig;
        }
      });
      currentRow++;
    });
    
    currentRow++; // Empty row
  }

  const linkedResources = getLinkedResourceCharges(char, resources, gameData.powerDefs, gameData.modifierDefs);
  if (linkedResources.length > 0) {
    const powers = localizePDFPowers(gameData.powerDefs, language), modifiers = localizePDFModifiers(gameData.modifierDefs, language);
    const headerRow = ws.getRow(currentRow++);
    headerRow.values = [labels.colName, l('Cost'), labels.colNotes];
    headerRow.eachCell((cell) => { cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }; cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLORS.headerFill } }; });
    for (const { resource, link, charged, unit, alternate, total } of linkedResources) {
      const detail = describeResource(resource, powers, modifiers, l).join(' · ');
      const ownership = link.isFree ? l('Free') : alternate ? l('Alternate') : unit === 'EP' && link.contributionEP !== undefined ? l('Shared') : '';
      const row = ws.getRow(currentRow++);
      row.values = [resource.name || l('Unnamed Resource'), `${charged} ${unit}${ownership ? ` (${ownership})` : ''}`, [`${l('Total')}: ${total} ${unit}`, detail, resource.notes].filter(Boolean).join('\n')];
      row.getCell(1).font = { bold: true }; row.getCell(2).alignment = { horizontal: 'center' }; row.getCell(3).alignment = { wrapText: true };
    }
    currentRow++;
  }

  addEquipmentBudget(ws, currentRow++, char, labels, summary, l);
  if (summary.resourcePPUsed) {
    const devices = ws.getRow(currentRow++);
    devices.values = [l('Devices'), summary.resourcePPUsed];
    devices.getCell(2).numFmt = '0 "PP"';
  }
  if (char.equipmentNotes?.trim()) {
    // Title for legacy notes
    ws.mergeCells(`A${currentRow}:C${currentRow}`);
    const legacyTitleCell = ws.getCell(`A${currentRow}`);
    legacyTitleCell.value = labels.colNotes;
    legacyTitleCell.font = { bold: true, size: 12, color: { argb: COLORS.headerFill } };
    ws.getRow(currentRow).height = 20;
    currentRow++;

    // Notes in a merged tall cell
    ws.mergeCells(`A${currentRow}:C${currentRow}`);
    const notesCell = ws.getCell(`A${currentRow}`);
    notesCell.value = char.equipmentNotes;
    notesCell.alignment = { wrapText: true, vertical: 'top' };
    notesCell.font = { size: 10 };
    ws.getRow(currentRow).height = 120;
  }

  autoWidth(ws, 15, 60);
  ws.getColumn(1).width = 30; // Name
  ws.getColumn(2).width = 15; // Cost
  ws.getColumn(3).width = 60; // Description/Notes
}

export function buildCampaignSheet(wb: ExcelJS.Workbook, char: ICharacter, labels: ExportLabels, summary: CharacterPointSummary, translate = createPDFLabels('en')) {
  const unlimited = char.validationRules?.enforcePPBudget === false;
  const l = labels.campaign ?? { sheet: 'Campaign', initialPP: 'Starting PP', initialPL: 'Starting PL', active: 'Campaign active', date: 'Date', session: 'Session', type: 'Type', award: 'Award', adjustment: 'Adjustment', amount: 'Amount', running: 'Campaign budget after entry', available: 'Available PP' };
  const ws = wb.addWorksheet(l.sheet);
  ws.addRow([l.active, char.campaignMode ? labels.yes : labels.no]);
  ws.addRow([l.initialPL, char.campaign?.initialPowerLevel ?? char.header.powerLevel]);
  ws.addRow([labels.powerLevel, char.header.powerLevel]);
  ws.addRow([l.initialPP, campaignInitialPP(char)]);
  ws.addRow([l.available, unlimited ? translate('Unlimited PP') : summary.totalAvailable]);
  ws.addRow([labels.totalSpent, summary.totalSpent]);
  ws.addRow([labels.remaining, unlimited ? '∞' : summary.remaining]);
  ws.addRow([]);
  const header = ws.addRow([l.date, l.session, l.type, labels.colNotes, l.amount, l.running]);
  styleHeaderRow(header, 6);
  let running = campaignInitialPP(char);
  for (const entry of char.ppLog ?? []) {
    running += entry.amount;
    const row = ws.addRow([entry.date, entry.session ?? '', entry.kind ? l[entry.kind] : '', entry.note, entry.amount, running]);
    // General formatting preserves historical fractions without rounding display.
    row.getCell(5).numFmt = 'General';
    row.getCell(5).font = { bold: true, color: { argb: entry.amount < 0 ? COLORS.costNegative : COLORS.costPositive } };
    row.getCell(4).alignment = { wrapText: true, vertical: 'top' };
  }
  ws.views = [{ state: 'frozen', ySplit: header.number }];
  autoWidth(ws);
  ws.getColumn(4).width = 50;
}

// ── Helper: format modifier list as text ──

function formatPowerModifiers(power: ICharacterPower, gameData: GameDataRefs, lang: string): string {
  const pdfLabels = createPDFLabels(lang);
  const localizedModifiers = localizePDFModifiers(gameData.modifierDefs, lang);
  const localizedPowers = localizePDFPowers(gameData.powerDefs, lang);
  const modifiers = power.components.flatMap((component) => {
    const effectDef = localizedPowers.find(
      (definition) => definition.id === component.effectId
    );
    return component.modifiers.map((applied) => ({ applied, effectDef, component }));
  });
  if (modifiers.length === 0) return '—';
  return modifiers
    .map(({ applied, effectDef, component }) => {
      const def = effectDef
        ? resolveModifierDefinition(applied, effectDef, localizedModifiers).definition
        : undefined;
      const prefix = power.components.length > 1 ? `${effectDef?.name ?? component.effectId}: ` : '';
      const badge = prefix + formatAppliedModifierBadge(applied, def, lang, pdfLabels);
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

// ── Helper: format alternate effects as text ──

function formatAlternates(
  power: ICharacterPower,
  gameData: GameDataRefs,
  lang: string,
  labels: ExportLabels,
  pricing: CharacterPointSummary['powerPricing'][number]
): string {
  if (power.alternateEffects.length === 0) return '—';
  const l = createPDFLabels(lang);
  const localizedPowers = localizePDFPowers(gameData.powerDefs, lang);
  const localizedModifiers = localizePDFModifiers(gameData.modifierDefs, lang);
  return power.alternateEffects
      .map((alt) => {
        // v2 format: components[]
        const effectNames = alt.components
          .map((comp) => {
            const eDef = gameData.powerDefs.find((d) => d.id === comp.effectId);
            if (!eDef) return comp.effectId;
            return [
              formatComponentDetails(comp, localizedPowers, localizedModifiers, l, lang),
              comp.enhancedTarget && excelTraitName(comp.enhancedTarget, gameData, lang),
            ].filter(Boolean).join(' · ');
          })
          .filter(Boolean)
          .join(' + ');
        const name = alt.name || effectNames || '—';
        const cost = pricing.alternateEffects.find(item => item.alternateEffectId === alt.id)?.total ?? 0;
        const dyn = alt.dynamic ? ` [${labels.dynamic}]` : '';
        const notesStr = alt.notes ? `\n  ${alt.notes}` : '';
        const increment = calculateArrayCost(0, 1, alt.dynamic ? 1 : 0);
        return `${name}: ${effectNames} [${l('Cost')}: ${cost} PP · +${increment} PP]${dyn}${notesStr}`;
      })
    .join('\n');
}
