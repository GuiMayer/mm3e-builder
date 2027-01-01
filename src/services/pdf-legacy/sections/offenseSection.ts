/* ================================================
   Offense Section — Page 1
   Fields: Attack 1-4, Offense 1-4, Description 1-4.
   Plus free-text fields: Skills, Advantages, Powers,
   Notes and Conditions.
   ================================================ */

import { PDFTextField, type PDFForm } from 'pdf-lib';
import type { IOffenseEntry } from '../../../shared/lib/offenseSummary';
import type { ICharacter } from '../../../entities/types';
import { setField, fmtOffenseEntry, sliceWithOverflow } from '../helpers';
import { PDF_LIMITS } from '../overflowCollector';

interface OffenseSectionOptions {
  offenseEntries: IOffenseEntry[];
  character: ICharacter;
  /** Extra lines to append to Notes and Conditions when attack overflow occurs. */
  attackOverflow: IOffenseEntry[];
  equipmentOverflow?: string[];
}

export function fillOffense(form: PDFForm, opts: OffenseSectionOptions): void {
  const { offenseEntries, character, attackOverflow, equipmentOverflow = [] } = opts;
  const { kept } = sliceWithOverflow(offenseEntries, PDF_LIMITS.attacks);

  // ── Attack table (4 rows max) ──────────────────────────────
  for (let i = 0; i < PDF_LIMITS.attacks; i++) {
    const entry = kept[i];
    if (!entry) {
      setField(form, `Attack ${i + 1}`,      '');
      setField(form, `Offense ${i + 1}`,     '');
      setField(form, `Description ${i + 1}`, '');
      continue;
    }
    const { main, desc } = fmtOffenseEntry(entry);
    setField(form, `Attack ${i + 1}`,      entry.name);
    setField(form, `Offense ${i + 1}`,     main);
    setField(form, `Description ${i + 1}`, desc);
  }

  // ── Free-text summary fields (page 1 compact view) ────────
  fillFreeTextSummaries(form, character, attackOverflow, equipmentOverflow);
}

/** Fill the three large free-text blocks on page 1: Skills, Advantages, Powers. */
function fillFreeTextSummaries(
  form: PDFForm,
  character: ICharacter,
  attackOverflow: IOffenseEntry[],
  equipmentOverflow: string[],
): void {
  // Skills — compact list: "Acrobatics +8, Deception +6, ..."
  const skillsSummary = character.skills
    .filter((s) => s.ranks > 0)
    .map((s) => {
      const label = s.subtype ? `${s.skillId} (${s.subtype})` : s.skillId;
      return `${label} +${s.ranks}`;
    })
    .join(', ');
  setField(form, 'Skills', skillsSummary);

  // Advantages — compact list: "Accurate Attack, Close Attack 3, ..."
  const advSummary = character.advantages
    .map((a) => (a.ranks > 1 ? `${a.advantageId} ${a.ranks}` : a.advantageId))
    .join(', ');
  setField(form, 'Advantages', advSummary);

  // Each slot describes one purchase. Alternatives are listed, never stacked.
  const powerLines = character.powers.map(power => {
    const describe = (branch: Pick<typeof power, 'components'>) =>
      branch.components.map(component => component.effectId + ' ' + component.ranks).join(' + ');
    const alternatives = (power.alternateEffects ?? []).map(branch =>
      `AE ${branch.name}: ${describe(branch)}`);
    return [`${power.name}: ${describe(power)}`, ...alternatives].join(' / ');
  });
  setField(form, 'Powers', powerLines.join('\n'));
  const { kept: keptPowers } = sliceWithOverflow(powerLines, PDF_LIMITS.powers);
  for (let i = 0; i < PDF_LIMITS.powers; i++) {
    setField(form, `Powers and Devices ${i + 1}`, keptPowers[i] ?? '');
  }

  // Notes and Conditions = character.notes + attack overflow
  const notesLines: string[] = [];
  if (character.notes) {
    notesLines.push(character.notes);
  }
  if (attackOverflow.length > 0) {
    notesLines.push('--- Overflow Attacks ---');
    attackOverflow.forEach((entry) => {
      const { main } = fmtOffenseEntry(entry);
      notesLines.push(`${entry.name}: ${main}`);
    });
  }
  if (equipmentOverflow.length) notesLines.push('--- Overflow Equipment ---', ...equipmentOverflow);
  const notesField = form.getFieldMaybe('Notes and Conditions');
  if (notesField instanceof PDFTextField) {
    notesField.enableMultiline();
    if (notesLines.length > 6) notesField.setFontSize(0);
    notesField.setText(notesLines.join('\n'));
  }
}
