import type { ICharacter, IPowerEffect, IResource } from '../entities/types';
import { getActiveVariableAllocations } from '../shared/lib/powerUsage';
import { englishPDFLabels, type PDFLabels } from './pdf/pdfMessages';

export function describeActiveVariableAllocations(
  character: ICharacter,
  resources: IResource[],
  powerDefs: IPowerEffect[],
  labels: PDFLabels = englishPDFLabels,
) {
  const effectNames = new Map(powerDefs.map(effect => [effect.id, effect.name]));
  return getActiveVariableAllocations(character, resources).map(reserve => {
    const configured = reserve.component.fieldValues?.variable_name;
    const name = typeof configured === 'string' && configured.trim() ? configured.trim() : labels('Variable');
    const effects = reserve.components.map(component => `${effectNames.get(component.effectId) ?? component.effectId} ${component.ranks}`).join(' + ');
    return {
      source: `${reserve.source.name} · ${name}`,
      configuration: reserve.active.name || labels('Unnamed Power'),
      allocation: `${reserve.spent}/${reserve.budget} PP`,
      effects,
    };
  });
}
