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
import { planLegacyLayout } from './overflowCollector';
import { sanitizeFileName } from '../downloadHelper';

import { fillHeader }     from './sections/headerSection';
import { fillAbilities }  from './sections/abilitiesSection';
import { fillDefenses }   from './sections/defensesSection';
import { fillSkills } from './sections/skillsSection';
import { fillLayout } from './sections/notesSection';
import { fillPowerPointTotals } from './sections/powerPointTotalsSection';

// Re-export for MenuBar to use without importing from overflowCollector directly
export { checkPDFOverflow } from './overflowCollector';
export type { PDFOverflowReport } from './overflowCollector';

function getLegacyPDFOffense(character: ICharacter, resources: IResource[]): IOffenseEntry[] {
  return buildOffenseSummary(character, POWER_DEFS, SKILL_DEFS, ADVANTAGE_DEFS, MODIFIER_DEFS, undefined, resources);
}

function prepareSheet(original: ICharacter, resources: IResource[]) {
  const character = neutralPDFCharacter(original);
  const effective = effectiveTraitCharacter(character, resources);
  const layout = planLegacyLayout(effective, getLegacyPDFOffense(character, resources),
    resources, describePDFReserves(character, resources), character);
  return { character, effective, layout };
}

export function getLegacyPDFOverflow(original: ICharacter, resources: IResource[] = []) {
  return prepareSheet(original, resources).layout.reports;
}

export async function fillAndDownloadPDF(original: ICharacter, resources: IResource[] = []): Promise<void> {
  const { character, effective, layout } = prepareSheet(original, resources);
  const pdfDoc = await loadPDFTemplate();
  const form = pdfDoc.getForm();
  const pp = calculateCharacterPointSummary(character, resources, POWER_DEFS, MODIFIER_DEFS);
  const { toughnessTotal, initiativeTotal } = deriveCharacterDefenses(character, POWER_DEFS, resources);

  fillHeader(form, character.header, pp);
  fillAbilities(form, effective.abilities, character.absentAbilities);
  fillDefenses(form, effective.abilities, character.absentAbilities, effective.defenses, toughnessTotal, initiativeTotal);
  fillSkills(form, effective, SKILL_DEFS);
  fillPowerPointTotals(form, pp);
  await fillLayout(pdfDoc, layout);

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
