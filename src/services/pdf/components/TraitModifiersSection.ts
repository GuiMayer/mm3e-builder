import type { ICharacter, IResource } from '../../../entities/types';
import { resolveTraitState } from '../../../shared/lib/traitValues';
import { traitTargetName } from '../../../shared/lib/traitLabels';
import { escapeHtml, formatBonus } from './utils';
import type { PDFLabels } from '../pdfMessages';

export function renderTraitModifiersSection(character: ICharacter, resources: IResource[], labels: PDFLabels): string {
  const state = resolveTraitState(character, resources);
  const rows = [
    ...state.contributions.map(item => `${traitTargetName(item.target, labels)} ${formatBonus(item.ranks)} · ${item.name}`),
  ];
  return rows.length ? `<div class="pdf-section"><div class="pdf-section-title">${labels('Trait modifiers')}</div><p class="text-muted">${labels('Purchased ranks retain their original cost.')}</p>${rows.map(row => `<div>${escapeHtml(row)}</div>`).join('')}</div>` : '';
}
