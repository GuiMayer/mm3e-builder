import type { ICharacter, IResource } from '../../../entities/types';
import { getLinkedResourceCharges } from '../../../shared/lib/resourceCalculations';

export function getLegacyEquipmentLines(character: ICharacter, resources: IResource[]): string[] {
  const notes = (character.equipmentNotes ?? '').split('\n').map(line => line.trim()).filter(Boolean);
  const linked = getLinkedResourceCharges(character, resources).map(({ resource, link, charged, unit, alternate }) => {
    const status = link.isFree ? ' (Free)' : alternate ? ' (Alternate)'
      : unit === 'EP' && link.contributionEP !== undefined ? ' (Shared)' : '';
    return `${resource.name || 'Unnamed resource'} — ${charged} ${unit}${status}`;
  });
  const legacy = (character.equipment ?? []).map(item => {
    const effects = item.components.map(c => c.effectId + ' ' + c.ranks).join(' + ');
    return [item.name || 'Equipment', effects].filter(Boolean).join(' — ');
  });
  return [...notes, ...legacy, ...linked];
}
