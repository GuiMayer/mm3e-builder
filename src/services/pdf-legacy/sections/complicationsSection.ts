import type { ComplicationType, IComplication } from '../../../entities/types';

const COMPLICATION_TYPE_LABEL: Record<ComplicationType, string> = {
  motivation:    'Motivation',
  enemy:         'Enemy',
  identity:      'Identity',
  relationship:  'Relationship',
  responsibility:'Responsibility',
  secret:        'Secret',
  weakness:      'Weakness',
  accident:      'Accident',
  social:        'Social',
  disability:    'Disability',
  power_loss:    'Power Loss',
};

/**
 * Format a single complication for the PDF.
 * With a type: "[Type]: Description"
 * Without:     "Description"
 */
export function fmtComplication(c: IComplication): string {
  const text = [c.title, c.description].filter(Boolean).join(' — ');
  if (c.type) {
    const label = COMPLICATION_TYPE_LABEL[c.type] ?? c.type;
    return `${label}: ${text}`;
  }
  return text;
}
