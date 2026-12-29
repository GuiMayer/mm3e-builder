import type { ICharacterPower, IResource, ResourceType } from '../../entities/types';
import { createId } from '../../shared/lib/identity';

export function blankPower(): ICharacterPower {
  return {
    id: createId(),
    name: '',
    components: [{ id: createId(), effectId: '', ranks: 1, modifiers: [], fieldValues: {} }],
    notes: '',
    alternateEffects: [],
  };
}
export function makeResource(type: ResourceType, level: number): IResource {
  const base = {
    id: createId(),
    name: '',
    notes: '',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  if (type === 'vehicle')
    return {
      ...base,
      type,
      size: 'medium',
      strength: 0,
      speed: 0,
      defense: 0,
      toughness: 5,
      features: [],
      systems: [],
    };
  if (type === 'headquarters')
    return { ...base, type, size: 'small', toughness: 6, powerLevel: level, features: [], effects: [] };
  return {
    ...base,
    type,
    costMode: type === 'gadget' ? 'device' : 'equipment',
    power: { ...blankPower(), ...(type === 'gadget' ? { removable: 'removable' as const } : {}) },
  };
}
