import type { ICharacter, IResource } from '../../entities/types';
import { ADVANTAGE_DEFS, SKILL_DEFS } from '../../entities/gameDataLoaders';
import type { IOffenseEntry } from '../../shared/lib/offenseSummary';
import { calculateSkillCheck } from '../../shared/lib/skillCheck';
import { fmtAdvantage } from './sections/advantagesSection';
import { fmtComplication } from './sections/complicationsSection';
import { getLegacyEquipmentLines } from './sections/equipmentSection';
import { attackColumns } from './sections/offenseSection';
import { SPECIALIZATIONS } from './sections/skillsSection';
import { fmtBonus, printable, textWidth, wrapText } from './helpers';
import { PDF_LIMITS } from './limits';

export interface PDFOverflowReport {
  section: string;
  limit: number;
  count: number;
  overflowItems: string[];
  destination: string;
}

const skillNames = { close_combat: 'Close Combat', ranged_combat: 'Ranged Combat', expertise: 'Expertise' };
const advantages = new Map(ADVANTAGE_DEFS.map(def => [def.id, def]));

/** Plan every variable-length field before writing the form. Widths are in
 * template points with a small inset for the PDF widget's padding. */
export function planLegacyLayout(
  character: ICharacter,
  offenseEntries: IOffenseEntry[],
  resources: IResource[] = [],
  reserves: string[] = [],
  equipmentOwner = character,
) {
  const fields = new Map<string, string>();
  const reports: PDFOverflowReport[] = [];
  const personal = wrapText(character.notes ?? '', 500, 10);
  const notes = personal.slice(0, PDF_LIMITS.notes);
  const mechanical: string[] = [];
  const supplement: string[] = [];

  function distribute(section: string, count: number, limit: number, items: string[], preferSecond = false) {
    if (!items.length) return;
    const destinations = new Set<string>();
    for (const item of items) {
      const text = section + ': ' + item;
      const first = wrapText(text, 430, 8);
      const second = wrapText(text, 500, 10);
      const fitsFirst = mechanical.length + first.length <= PDF_LIMITS.mechanical;
      const fitsSecond = notes.length + second.length <= PDF_LIMITS.notes;
      if (fitsSecond && (preferSecond || !fitsFirst)) {
        notes.push(...second);
        destinations.add('Notes (p. 2)');
      } else if (fitsFirst) {
        mechanical.push(...first);
        destinations.add('Notes and Conditions (p. 1)');
      } else {
        supplement.push(...wrapText(text, 505, 10));
        destinations.add('Supplement');
      }
    }
    reports.push({ section, count, limit, overflowItems: items, destination: [...destinations].join(', ') });
  }

  const reserveLines = reserves.flatMap(line => wrapText(line, 430, 8));
  mechanical.push(...reserveLines.slice(0, PDF_LIMITS.mechanical));
  distribute('Variable', reserveLines.length, PDF_LIMITS.mechanical, reserveLines.slice(PDF_LIMITS.mechanical));

  if (personal.length > PDF_LIMITS.notes) {
    const extra = personal.slice(PDF_LIMITS.notes);
    const continuation = wrapText('Notes (continued): ' + extra.join('\n'), 430, 8);
    const fits = mechanical.length + continuation.length <= PDF_LIMITS.mechanical;
    if (fits) mechanical.push(...continuation);
    else supplement.push('Notes (continued)', ...extra);
    reports.push({ section: 'Notes', count: personal.length, limit: PDF_LIMITS.notes,
      overflowItems: extra, destination: fits ? 'Notes and Conditions (p. 1)' : 'Supplement' });
  }

  const attacks = offenseEntries.map(attackColumns);
  const extraAttacks: string[] = [];
  attacks.forEach(({ name, bonus, description }, i) => {
    const full = [name, bonus, description].filter(Boolean).join(' · ');
    if (i >= PDF_LIMITS.attacks) {
      extraAttacks.push(full);
      return;
    }
    const longName = textWidth(printable(name).replace(/\n/g, ' '), 8) > 104;
    const longDetail = textWidth(printable(description).replace(/\n/g, ' '), 8) > 286;
    fields.set('Attack ' + (i + 1), longName ? 'Attack ' + (i + 1) : name);
    fields.set('Offense ' + (i + 1), bonus);
    fields.set('Description ' + (i + 1), longDetail || longName ? 'See attack ' + (i + 1) + ' details' : description);
    if (longName || longDetail) extraAttacks.push('#' + (i + 1) + ' ' + full);
  });
  distribute('Attacks', attacks.length, PDF_LIMITS.attacks, extraAttacks);

  function rows(section: string, prefix: string, items: string[], limit: number, width: number) {
    const lines = items.flatMap(item => wrapText(item, width, 10));
    lines.slice(0, limit).forEach((line, i) => fields.set(prefix + ' ' + (i + 1), line));
    distribute(section, lines.length, limit, lines.slice(limit), section === 'Advantages');
  }
  rows('Equipment', 'Equipment', getLegacyEquipmentLines(equipmentOwner, resources), PDF_LIMITS.equipment, 270);
  rows('Advantages', 'Advantages', character.advantages.map(a => fmtAdvantage(a, advantages.get(a.advantageId))),
    PDF_LIMITS.advantages, 270);
  rows('Complications', 'Complications', character.complications.map(fmtComplication), PDF_LIMITS.complications, 270);
  const powers = character.powers.map(power => {
    const describe = (branch: Pick<typeof power, 'components'>) =>
      branch.components.map(c => c.effectId + ' ' + c.ranks).join(' + ');
    const alternatives = (power.alternateEffects ?? []).map(branch => 'AE ' + branch.name + ': ' + describe(branch));
    return [power.name + ': ' + describe(power), ...alternatives].join(' / ');
  });
  rows('Powers', 'Powers and Devices', powers, PDF_LIMITS.powers, 350);

  for (const { skillId, slots } of SPECIALIZATIONS) {
    const def = SKILL_DEFS.find(skill => skill.id === skillId)!;
    const entries = character.skills.filter(skill => skill.skillId === skillId && skill.subtype);
    const extra = entries.slice(slots).map(entry => {
      const check = calculateSkillCheck(character, entry, def);
      return entry.subtype + ' ' + (check.unavailable ? '-' : fmtBonus(check.total)) + ' (' + entry.ranks + ' ranks)';
    });
    distribute(skillNames[skillId], entries.length, slots, extra);
  }
  notes.forEach((line, i) => fields.set('Notes ' + (i + 1), line));
  return { fields, mechanical, supplement, reports };
}

export function checkPDFOverflow(character: ICharacter, attacks: IOffenseEntry[], resources: IResource[] = []) {
  return planLegacyLayout(character, attacks, resources).reports;
}
