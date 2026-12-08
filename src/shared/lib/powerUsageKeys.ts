import type { ICharacter } from '../../entities/types';

export function equipmentPowerUsageKey(powerId: string): string {
  return `equipment:${powerId}`;
}

export function resourcePowerUsageKey(resourceId: string, powerId: string): string {
  return `resource:${resourceId}:${powerId}`;
}

export function remapPowerUsage(
  usage: NonNullable<ICharacter['powerUsage']>,
  keys: ReadonlyMap<string, string>,
): NonNullable<ICharacter['powerUsage']> {
  return Object.fromEntries(Object.entries(usage).map(([key, selection]) => [keys.get(key) ?? key, selection]));
}
