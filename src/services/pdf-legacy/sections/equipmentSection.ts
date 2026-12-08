import type { PDFForm } from 'pdf-lib';
import type { ICharacter, IResource } from '../../../entities/types';
import { setField } from '../helpers';
import { getLegacyEquipmentLines, PDF_LIMITS } from '../overflowCollector';

/** Fill Equipment 1..10 and return the lines for Notes and Conditions. */
export function fillEquipment(form: PDFForm, character: ICharacter, resources: IResource[] = []): string[] {
  const lines = getLegacyEquipmentLines(character, resources);

  for (let i = 1; i <= PDF_LIMITS.equipment; i++) {
    setField(form, `Equipment ${i}`, lines[i - 1] ?? '');
  }
  return lines.slice(PDF_LIMITS.equipment);
}
