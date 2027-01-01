/* ================================================
   PDF Fill Service — Orchestrator (Phase 3)
   Pure coordinator: no field-setting logic here.
   All field logic lives in the sections/ modules.
   ================================================ */

import type { ICharacter, IResource } from '../../entities/types';
import { buildOffenseSummary } from '../../shared/lib/offenseSummary';
import type { IOffenseEntry } from '../../shared/lib/offenseSummary';
import { POWER_DEFS, MODIFIER_DEFS, SKILL_DEFS, ADVANTAGE_DEFS } from '../../entities/gameDataLoaders';
import { deriveCharacterDefenses } from '../../shared/lib/derivedDefenses';
import { calculateCharacterPointSummary } from '../../shared/lib/pointSummary';
import { effectiveTraitCharacter } from '../../shared/lib/traitValues';
import { neutralPDFCharacter } from '../pdfSnapshot';
import { describePDFReserves } from '../variableAllocationExport';

import { loadPDFTemplate } from './pdfTemplateLoader';
import { sliceWithOverflow } from './helpers';
import { checkPDFOverflow, PDF_LIMITS } from './overflowCollector';
import { sanitizeFileName } from '../downloadHelper';

import { fillHeader }     from './sections/headerSection';
import { fillAbilities }  from './sections/abilitiesSection';
import { fillDefenses }   from './sections/defensesSection';
import { fillOffense }    from './sections/offenseSection';
import { fillSkills }     from './sections/skillsSection';
import { fillAdvantages }    from './sections/advantagesSection';
import { fillEquipment }     from './sections/equipmentSection';
import { fillComplications } from './sections/complicationsSection';
import { fillNotes }         from './sections/notesSection';
import { fillPowerPointTotals } from './sections/powerPointTotalsSection';

// Re-export for MenuBar to use without importing from overflowCollector directly
export { checkPDFOverflow } from './overflowCollector';
export type { PDFOverflowReport } from './overflowCollector';

function getLegacyPDFOffense(character: ICharacter, resources: IResource[]): IOffenseEntry[] {
  return buildOffenseSummary(character, POWER_DEFS, SKILL_DEFS, ADVANTAGE_DEFS, MODIFIER_DEFS, undefined, resources);
}

export function getLegacyPDFOverflow(original: ICharacter, resources: IResource[] = []) {
  const character = neutralPDFCharacter(original);
  return checkPDFOverflow(effectiveTraitCharacter(character, resources), getLegacyPDFOffense(character, resources), resources);
}

/**
 * Fill the official M&M 3e PDF character sheet and trigger a browser download.
 * Pre-flight overflow check should be done separately via checkPDFOverflow()
 * so the caller can show a confirmation modal first.
 *
 * @param character - Full character data from charStore
 */
export async function fillAndDownloadPDF(original: ICharacter, resources: IResource[] = []): Promise<void> {
  const character = neutralPDFCharacter(original);
  const effective = effectiveTraitCharacter(character, resources);
  // ── 1. Derive offense entries (pure function, no React) ───────
  const offenseEntries = getLegacyPDFOffense(character, resources);

  // ── 2. Load fresh template ────────────────────────────────────
  const pdfDoc = await loadPDFTemplate();
  const form   = pdfDoc.getForm();

  // ── 3. Derive calculated PP values ────────────────────────────
  const {
    abilitiesCost,
    defensesCost,
    skillsCost,
    advantagesCost,
    powersCost,
    totalSpent,
    totalAvailable,
    remaining,
  } = calculateCharacterPointSummary(
    character,
    resources,
    POWER_DEFS,
    MODIFIER_DEFS
  );

  // ── 4. Derive toughness and initiative ────────────────────────
  const { toughnessTotal, initiativeTotal } = deriveCharacterDefenses(character, POWER_DEFS, resources);

  // ── 5. Handle overflow for attacks ────────────────────────────
  const { overflow: attackOverflow } = sliceWithOverflow(offenseEntries, PDF_LIMITS.attacks);

  // ── 6. Fill each section ──────────────────────────────────────
  fillHeader(form, character.header, { totalAvailable, totalSpent, remaining });

  fillAbilities(form, effective.abilities, character.absentAbilities, { abilitiesCost });

  fillDefenses(
    form,
    effective.abilities,
    character.absentAbilities,
    effective.defenses,
    toughnessTotal,
    initiativeTotal,
    { defensesCost }
  );

  const equipmentOverflow = fillEquipment(form, character, resources);
  const reserves = describePDFReserves(character, resources);
  const exportCharacter = reserves.length ? { ...effective, notes: [
    character.notes, '--- Variable reserves ---', ...reserves,
  ].filter(Boolean).join('\n') } : effective;
  fillOffense(form, { offenseEntries, character: exportCharacter, attackOverflow, equipmentOverflow });

  // ── Phase 2: Page 2 sections ──────────────────────────────
  fillSkills(form, effective, SKILL_DEFS);

  const { overflowLines: advantageOverflow } = fillAdvantages(form, effective, ADVANTAGE_DEFS);

  // ── Phase 3: Complications, Notes ────────────────────────
  fillComplications(form, character);

  fillNotes(form, character, advantageOverflow);

  // ── Phase 4: Power Point Totals (must be last to overwrite descriptive text) ──
  fillPowerPointTotals(form, {
    abilitiesCost,
    powersCost,
    advantagesCost,
    skillsCost,
    defensesCost,
    totalSpent,
  });

  // ── 7. Serialise and download ─────────────────────────────────
  const pdfBytes = await pdfDoc.save();
  // Cast needed: pdf-lib returns Uint8Array<ArrayBufferLike>, Blob requires ArrayBuffer
  const blob     = new Blob([pdfBytes.buffer as ArrayBuffer], { type: 'application/pdf' });
  const url      = URL.createObjectURL(blob);
  const link     = document.createElement('a');
  link.href      = url;
  link.download  = `${sanitizeFileName(character.header.name)}.pdf`;
  link.click();
  URL.revokeObjectURL(url);
}
