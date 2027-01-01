import { CONDITIONS } from '../../data/conditions';
import type { ICharacterAdvantage } from '../../entities/types';

export const DEBILITATED_ABILITIES = ['str', 'sta', 'agl', 'dex', 'fgt', 'int', 'awe', 'pre'] as const;
export type DebilitatedAbility = (typeof DEBILITATED_ABILITIES)[number];
export type BlockReason = 'stunned' | 'debilitatedFgt';
export type CheckKind = 'ability' | 'skill' | 'attack' | 'resistance' | 'initiative';
export type PlayCheck = { kind: CheckKind; key?: string; range?: string };
export type Penalty = 'disabled' | 'impaired';
export type Scope = 'all' | Exclude<CheckKind, 'initiative'> | `skill:${string}` | `ability:${string}`;
export type Scopes = Partial<Record<Penalty, Scope[]>>;
export type Adjustment = { value: number; reasons: string[]; blocked: boolean; blockReason?: BlockReason };

export function getDebilitatedDerivedConditions(abilities: readonly DebilitatedAbility[]): string[] {
  const derived = new Set<string>();
  for (const ability of abilities) {
    if (ability === 'str' || ability === 'agl' || ability === 'dex') {
      derived.add('defenseless');
      derived.add('immobile');
      derived.add('stunned');
    } else if (ability === 'sta') {
      derived.add('dying');
      derived.add('defenseless');
      derived.add('stunned');
      derived.add('unaware');
    } else if (ability === 'fgt') {
      derived.add('dazed');
      derived.add('defenseless');
    } else {
      derived.add('unaware');
    }
  }
  return [...derived];
}

export function skillKey(skill: { skillId: string; subtype?: string | null }) {
  return JSON.stringify([skill.skillId, skill.subtype || '']);
}
export function attackCheck(profile: { range: string; attackSkillEntry?: { skillId: string; subtype?: string | null } }): PlayCheck {
  return { kind: 'attack', range: profile.range, key: profile.attackSkillEntry && skillKey(profile.attackSkillEntry) };
}
export function matchesScope(scope: Scope, check: PlayCheck) {
  return scope === 'all' || scope === check.kind || scope === check.kind + ':' + check.key
    || (check.kind === 'attack' && !!check.key && scope === 'skill:' + check.key);
}

// This layer belongs only to the live sheet. Never mutate the character or the catalog.
export function resolveConditions(
  ids: ReadonlySet<string>,
  scopes: Scopes = {},
  advantages: readonly ICharacterAdvantage[] = [],
  debilitatedAbilities: readonly DebilitatedAbility[] = [],
) {
  const has = (key: string) => advantages.some(a => a.advantageId === key && a.ranks > 0);
  const origins = new Map<string, Set<string>>();
  for (const id of ids) {
    const condition = CONDITIONS.find(c => c.id === id);
    if (!condition) continue;
    const derived = id === 'debilitated'
      ? getDebilitatedDerivedConditions(debilitatedAbilities)
      : [...condition.components ?? [], ...(id === 'fatigued' ? ['hindered'] : [])];
    for (const effect of [id, ...derived]) {
      if (id === 'surprised' && effect === 'vulnerable' && has('uncanny_dodge')) continue;
      const sources = origins.get(effect) ?? new Set<string>();
      sources.add(id);
      origins.set(effect, sources);
    }
  }
  const closeAttacksBlocked = ids.has('debilitated') && debilitatedAbilities.includes('fgt');
  const defense = origins.has('defenseless') ? 'defenseless' : origins.has('vulnerable') ? 'vulnerable' : undefined;
  const prone = origins.has('prone') && !has('prone_fighting');
  const applies = (id: Penalty, check: PlayCheck) => {
    const sources = origins.get(id);
    if (!sources) return false;
    // A combined condition has its own scope, independent of a second, targeted penalty.
    return sources.size > 1 || !sources.has(id) || (scopes[id] ?? ['all']).some(scope => matchesScope(scope, check));
  };
  function activeDefense(rank: number) {
    if (defense === 'defenseless') return 0;
    if (defense === 'vulnerable') return Math.ceil(rank / 2);
    return rank;
  }
  function adjust(base: number, check: PlayCheck, rollLoss = 0): Adjustment {
    let value = base;
    const reasons: string[] = [];
    if (check.kind === 'resistance' && defense) {
      if (check.key === 'dodge' || check.key === 'parry') value = activeDefense(base);
      if (check.key === 'toughness') value -= rollLoss;
      if (value !== base) reasons.push(defense);
    }
    if (applies('disabled', check)) { value -= 5; reasons.push('disabled'); }
    else if (applies('impaired', check)) { value -= 2; reasons.push('impaired'); }
    if (prone && check.kind === 'attack' && check.range === 'close') {
      value -= 5;
      reasons.push('prone');
    }
    const stunnedBlocked = origins.has('stunned') && check.kind !== 'resistance' && check.kind !== 'initiative';
    const closeBlocked = !stunnedBlocked && closeAttacksBlocked && check.kind === 'attack' && check.range === 'close';
    const blockReason: BlockReason | undefined = stunnedBlocked ? 'stunned' : closeBlocked ? 'debilitatedFgt' : undefined;
    return { value, reasons, blocked: Boolean(blockReason), blockReason };
  }
  function superseded(id: string) {
    return CONDITIONS.find(c => c.id === id)?.supersededBy?.find(other => {
      if (id === 'impaired' && other === 'disabled') {
        return origins.has('disabled') && (scopes.impaired ?? ['all']).every(scope =>
          (scopes.disabled ?? ['all']).some(d => d === 'all' || d === scope || scope.startsWith(d + ':')));
      }
      // Debilitation can concern an unrelated ability.
      return other !== 'debilitated' && origins.has(other);
    });
  }
  return { origins, defense, prone, activeDefense, adjust, superseded };
}
