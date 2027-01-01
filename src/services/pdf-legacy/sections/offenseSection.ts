import type { IOffenseEntry } from '../../../shared/lib/offenseSummary';

export function attackColumns(entry: IOffenseEntry) {
  const range = entry.range.charAt(0).toUpperCase() + entry.range.slice(1);
  const bonus = entry.requiresAttackCheck ? entry.bonus : '';
  const description = [
    range + ', ' + entry.effect,
    entry.resistance,
    entry.notes,
  ].filter(Boolean).join(' · ');
  return { name: entry.name, bonus, description };
}
