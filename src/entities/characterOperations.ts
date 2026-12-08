import type { ICharacter, ICharacterPower, IVariableReserve } from './types';
import { createId } from '../shared/lib/identity';

export function getDuplicateCharacterName(
  sourceName: string,
  existingNames: string[]
): string {
  const baseName = sourceName || 'Unnamed Character';
  const copyMatch = baseName.match(/^(.+?)(?: \(Copy(?: (\d+))?\))?$/);
  if (!copyMatch) return `${baseName} (Copy)`;

  const base = copyMatch[1];
  const copyNumbers = existingNames
    .filter((name) => name.startsWith(`${base} (Copy`))
    .map((name) => {
      const match = name.match(/\(Copy(?: (\d+))?\)$/);
      return match ? (match[1] ? Number.parseInt(match[1], 10) : 1) : 0;
    });
  const nextNumber = Math.max(0, ...copyNumbers) + 1;
  return nextNumber === 1 ? `${base} (Copy)` : `${base} (Copy ${nextNumber})`;
}

function remapPowerIds(power: ICharacterPower, idFor: (previous: string) => string): void {
  power.id = idFor(power.id);
  for (const component of power.components ?? []) component.id = idFor(component.id);
  for (const alternate of power.alternateEffects ?? []) {
    alternate.id = idFor(alternate.id);
    for (const component of alternate.components ?? []) component.id = idFor(component.id);
  }
}

function remapVariableReserveIds(reserve: IVariableReserve): IVariableReserve {
  const ids = new Map<string, string>();
  const idFor = (id: string) => {
    const updated = ids.get(id) ?? createId();
    ids.set(id, updated);
    return updated;
  };
  reserve.configurations.forEach(configuration => remapPowerIds(configuration, idFor));
  if (reserve.appliedConfiguration) remapPowerIds(reserve.appliedConfiguration, idFor);
  return { ...reserve,
    activeId: reserve.activeId && ids.get(reserve.activeId),
    branchId: reserve.branchId === 'base' ? 'base' : reserve.branchId && ids.get(reserve.branchId),
  };
}

/** Deep-clones a character and regenerates every identity owned by the copy. */
export function duplicateCharacterWithNewIds(
  character: ICharacter,
  name: string
): ICharacter {
  const clone = JSON.parse(JSON.stringify(character)) as ICharacter;
  clone.header.name = name;
  clone.characterId = createId();
  const powerIds = new Map<string, string>();
  const newPowerId = (old: string) => { const id = createId(); powerIds.set(old, id); return id; };

  for (const power of [...(clone.powers ?? []), ...(clone.equipment ?? [])]) remapPowerIds(power, newPowerId);

  const alternateSetIds = new Map<string, string>();
  for (const link of clone.resourceLinks ?? []) {
    link.id = createId();
    if (link.alternateSetId) {
      const replacementId = alternateSetIds.get(link.alternateSetId) ?? createId();
      alternateSetIds.set(link.alternateSetId, replacementId);
      link.alternateSetId = replacementId;
    }
  }

  for (const row of clone.manualOffenseRows ?? []) {
    row.id = createId();
  }

  const newLogIds = (clone.ppLog ?? []).map(() => createId());
  const logIds = new Map<string, string>();
  (clone.ppLog ?? []).forEach((entry, index) => { if (!logIds.has(entry.id)) logIds.set(entry.id, newLogIds[index]); });
  for (const [index, entry] of (clone.ppLog ?? []).entries()) {
    entry.id = newLogIds[index];
    if (entry.reversesEntryId) entry.reversesEntryId = logIds.get(entry.reversesEntryId) ?? entry.reversesEntryId;
  }

  if (clone.traitModifiers) clone.traitModifiers = clone.traitModifiers.map(modifier => ({ ...modifier, id: createId() }));
  if (clone.powerUsage) clone.powerUsage = Object.fromEntries(Object.entries(clone.powerUsage).map(([key, usage]) => [
    key.split(':').map(part => powerIds.get(part) ?? part).join(':'),
    { ...usage, ...(usage.branchId ? { branchId: powerIds.get(usage.branchId) ?? usage.branchId } : {}),
      ...(usage.allocations ? { allocations: Object.fromEntries(Object.entries(usage.allocations).map(([id, ranks]) => [powerIds.get(id) ?? id, ranks])) } : {}),
      ...(usage.variable ? { variable: Object.fromEntries(Object.entries(usage.variable).map(([id, reserve]) => [powerIds.get(id) ?? id, remapVariableReserveIds(reserve)])) } : {}) },
  ]));

  return clone;
}
