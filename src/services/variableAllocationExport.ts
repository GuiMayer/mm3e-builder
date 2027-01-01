import type { ICharacter, IPowerEffect, IResource } from '../entities/types';
import { containsVariable, getPowerSources, getActiveVariableAllocations, resolveVariableReserves } from '../shared/lib/powerUsage';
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

/** Purchased reserves are independent of saved configurations and current allocations. */
export function describePDFReserves(character: ICharacter, resources: IResource[], labels: PDFLabels = englishPDFLabels) {
  return getPowerSources(character, resources).filter(source => containsVariable(source.power)).flatMap(source =>
    resolveVariableReserves(source).map(({ component, budget }) => {
      const name = component.fieldValues?.variable_name;
      const scope = component.fieldValues?.variable_scope;
      const branch = source.power.alternateEffects.find(a => a.components.some(c => c.id === component.id));
      return [source.name, branch?.name,
        typeof name === 'string' && name.trim() ? name.trim() : labels('Variable'),
        `${budget} PP`, typeof scope === 'string' ? scope.trim() : ''].filter(Boolean).join(' · ');
    })
  );
}
