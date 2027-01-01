import { englishPDFLabels, type PDFLabels } from '../pdfMessages';
/* ================================================
   Complications Section Component
   List of character complications
   ================================================ */

import type { ICharacter, IComplication } from '../../../entities/types';
import { escapeHtml } from './utils';
import { writingLine } from './worksheet';

export interface ComplicationsSectionData {
  labels?: PDFLabels;
  worksheet?: boolean;
  character: ICharacter;
}

/**
 * Render the complications section
 */
export function renderComplicationsSection(data: ComplicationsSectionData): string {
  const labels = data.labels ?? englishPDFLabels;
  const { character } = data;
  const { complications } = character;

  if (complications.length === 0 && !data.worksheet) {
    return `
      <div class="pdf-section">
        <div class="pdf-section-title">${labels('Complications')}</div>
        <p class="text-muted">${labels('No complications defined.')}</p>
      </div>
    `.trim();
  }

  const complicationsHtml = complications
    .map(comp => data.worksheet ? `<div class="complication-item">${writingLine(labels('Name'), complicationName(comp, labels))}${writingLine(labels('Description'), comp.description)}</div>` : renderComplicationItem(comp, labels))
    .join('') + (data.worksheet ? Array.from({ length: complications.length ? 1 : 2 }, () => `<div class="complication-item">${writingLine(labels('Name'))}${writingLine(labels('Description'))}</div>`).join('') : '');

  return `
    <div class="pdf-section">
      <div class="pdf-section-title">${labels('Complications')}</div>
      <div class="complications-list">
        ${complicationsHtml}
      </div>
    </div>
  `.trim();
}

function complicationName(comp: IComplication, labels: PDFLabels) {
  if (comp.title?.trim()) return comp.title.trim();
  if (!comp.type) return '';
  const type = comp.type.replace('_', ' ');
  return labels(type[0].toUpperCase() + type.slice(1));
}

function renderComplicationItem(complication: IComplication, labels: PDFLabels): string {
  const displayText = [complicationName(complication, labels), complication.description?.trim()].filter(Boolean).join(': ');
  return `
    <div class="complication-item">
      <span class="complication-name">${escapeHtml(displayText)}</span>
    </div>
  `;
}
