import type { ICharacter, IResource } from '../entities/types';

/**
 * The absence of usage selects the base branch at purchased ranks, the default
 * recipient and no Variable grants. The equipment resolver picks the first
 * valid link of each set when none is marked active.
 */
export function neutralExportCharacter(character: ICharacter): ICharacter {
  if (!character.powerUsage && !character.traitModifiers && !character.resourceLinks?.some(link => link.alternateActive !== undefined)) {
    return character;
  }
  const result = { ...character };
  delete result.powerUsage;
  delete result.traitModifiers;
  if (result.resourceLinks) result.resourceLinks = result.resourceLinks.map(link => {
    const copy = { ...link };
    delete copy.alternateActive;
    return copy;
  });
  return result;
}

/** Pin the source before lazy imports, customization or legacy confirmation. */
export function createNeutralExportSnapshot(character: ICharacter, resources: IResource[]) {
  const linked = new Set(character.resourceLinks?.map(link => link.resourceId));
  return structuredClone({
    character: neutralExportCharacter(character),
    resources: resources.filter(resource => linked.has(resource.id)),
  });
}

export { neutralExportCharacter as neutralPDFCharacter, createNeutralExportSnapshot as createNeutralPDFSnapshot };
