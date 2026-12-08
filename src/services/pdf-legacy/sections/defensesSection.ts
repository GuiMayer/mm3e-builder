/* ================================================
   Defenses Section — Page 1
   Fields: Dodge, Parry, Fortitude, Will, Toughness,
   Defenses (PP cost), Initiative.
   ================================================ */

import type { PDFForm } from 'pdf-lib';
import type { Abilities, AbilityKey, IDefenses } from '../../../entities/types';
import { setField, fmtBonus } from '../helpers';
import { getPurchasedDefenseTotal } from '../../../shared/lib/derivedDefenses';

interface DefensesPP {
  defensesCost: number;
}

export function fillDefenses(
  form: PDFForm,
  abilities: Abilities,
  absentAbilities: AbilityKey[],
  defenses: IDefenses,
  toughnessTotal: number,
  initiativeTotal: number,
  pp: DefensesPP
): void {
  const character = { abilities, absentAbilities, defenses };
  setField(form, 'Dodge',     String(getPurchasedDefenseTotal(character, 'dodge') ?? '—'));
  setField(form, 'Parry',     String(getPurchasedDefenseTotal(character, 'parry') ?? '—'));
  setField(form, 'Fortitude', String(getPurchasedDefenseTotal(character, 'fortitude') ?? '—'));
  setField(form, 'Will',      String(getPurchasedDefenseTotal(character, 'will') ?? '—'));
  setField(form, 'Toughness', String(toughnessTotal));

  // PP cost
  setField(form, 'Defenses', String(pp.defensesCost));

  // Initiative (AGL + Initiative advantage bonus)
  setField(form, 'Initiative', fmtBonus(initiativeTotal));
}
