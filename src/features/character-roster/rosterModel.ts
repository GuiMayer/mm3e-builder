import type { CharacterTab } from '../../entities/characterTab';
import type { IModifierDef, IPowerEffect, IResource } from '../../entities/types';
import {
  calculateCharacterPointSummary,
  type CharacterPointSummary,
} from '../../shared/lib/pointSummary';
import { getCharacterGroupKey, type CharacterGroup } from './characterGroupsStore';

export type RosterViewMode = 'list' | 'card' | 'library';
export type RosterSortMode = 'name' | 'powerLevel' | 'recent' | 'ppSpent';

export const ROSTER_VIEW_STORAGE_KEY = 'mm3e-character-roster-view';
export const ROSTER_SORT_STORAGE_KEY = 'mm3e-character-roster-sort';
const VALID_VIEW_MODES: ReadonlyArray<RosterViewMode> = ['list', 'card', 'library'];
const VALID_SORT_MODES: ReadonlyArray<RosterSortMode> = ['name', 'powerLevel', 'recent', 'ppSpent'];

export function loadRosterViewPreference(): RosterViewMode {
  try {
    if (typeof localStorage !== 'undefined') {
      const value = localStorage.getItem(ROSTER_VIEW_STORAGE_KEY);
      if (value && VALID_VIEW_MODES.includes(value as RosterViewMode)) {
        return value as RosterViewMode;
      }
    }
  } catch { /* fall back to default */ }
  return 'card';
}

export function saveRosterViewPreference(mode: RosterViewMode): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ROSTER_VIEW_STORAGE_KEY, mode);
    }
  } catch { /* ignore quota or private-mode errors */ }
}

export function loadRosterSortPreference(): RosterSortMode {
  try {
    if (typeof localStorage !== 'undefined') {
      const value = localStorage.getItem(ROSTER_SORT_STORAGE_KEY);
      if (value && VALID_SORT_MODES.includes(value as RosterSortMode)) {
        return value as RosterSortMode;
      }
    }
  } catch { /* fall back to default */ }
  return 'name';
}

export function saveRosterSortPreference(mode: RosterSortMode): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(ROSTER_SORT_STORAGE_KEY, mode);
    }
  } catch { /* ignore quota or private-mode errors */ }
}

export function normalizeSearchText(value: string): string {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
}

export interface RosterEntry {
  tab: CharacterTab;
  key: string;
  tabIndex: number;
  name: string;
  identity: string;
  player: string;
  groupAffiliation: string;
  series: string;
  powerLevel: number;
  campaignMode: boolean;
  powerCount: number;
  groupId: string | null;
  groupName: string | null;
  summary: CharacterPointSummary;
  budgetEnabled: boolean;
  isOverBudget: boolean;
}

export function buildRosterEntries(
  tabs: ReadonlyArray<CharacterTab>,
  groups: ReadonlyArray<CharacterGroup>,
  resources: IResource[],
  enforcePPBudget: boolean,
  powerDefs: IPowerEffect[],
  modifierDefs: IModifierDef[],
  unnamedLabel: string,
): RosterEntry[] {
  const groupByCharacterKey = new Map<string, CharacterGroup>();
  for (const group of groups) {
    for (const characterKey of group.characterIds) {
      if (!groupByCharacterKey.has(characterKey)) {
        groupByCharacterKey.set(characterKey, group);
      }
    }
  }

  return tabs.map((tab, tabIndex) => {
    const key = getCharacterGroupKey(tab);
    const group = groupByCharacterKey.get(key) ?? null;
    const summary = calculateCharacterPointSummary(tab.character, resources, powerDefs, modifierDefs);
    const name = tab.character.header.name.trim() || tab.label.trim() || unnamedLabel;
    return {
      tab,
      key,
      tabIndex,
      name,
      identity: tab.character.header.identity?.trim() ?? '',
      player: tab.character.header.player?.trim() ?? '',
      groupAffiliation: tab.character.header.groupAffiliation?.trim() ?? '',
      series: tab.character.header.series?.trim() ?? '',
      powerLevel: tab.character.header.powerLevel,
      campaignMode: Boolean(tab.character.campaignMode),
      powerCount: tab.character.powers.length,
      groupId: group?.id ?? null,
      groupName: group?.name ?? null,
      summary,
      budgetEnabled: tab.character.validationRules?.enforcePPBudget ?? enforcePPBudget,
      isOverBudget: (tab.character.validationRules?.enforcePPBudget ?? enforcePPBudget) && summary.remaining < 0,
    };
  });
}

export function filterAndSortRosterEntries(
  entries: ReadonlyArray<RosterEntry>,
  query: string,
  sort: RosterSortMode,
): RosterEntry[] {
  const normalizedQuery = normalizeSearchText(query);
  const filtered = normalizedQuery
    ? entries.filter((entry) => {
        const haystack = normalizeSearchText(
          [
            entry.name,
            entry.identity,
            entry.player,
            entry.groupAffiliation,
            entry.series,
            entry.groupName ?? '',
          ].join(' '),
        );
        return haystack.includes(normalizedQuery);
      })
    : [...entries];

  filtered.sort((a, b) => {
    switch (sort) {
      case 'powerLevel':
        return b.powerLevel - a.powerLevel || a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
      case 'recent':
        return b.tab.lastModified - a.tab.lastModified || a.tabIndex - b.tabIndex;
      case 'ppSpent':
        return b.summary.totalSpent - a.summary.totalSpent || a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
      case 'name':
      default:
        return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || a.tabIndex - b.tabIndex;
    }
  });

  return filtered;
}

export interface RosterGroupSection {
  group: CharacterGroup;
  entries: RosterEntry[];
  totalCount: number;
}

export function partitionRosterByGroups(
  allEntries: ReadonlyArray<RosterEntry>,
  filteredEntries: ReadonlyArray<RosterEntry>,
  groups: ReadonlyArray<CharacterGroup>,
  hasQuery: boolean,
  query = '',
): { groupSections: RosterGroupSection[]; ungrouped: RosterEntry[] } {
  const normalizedQuery = normalizeSearchText(query);
  const totalByGroup = new Map<string, number>();
  for (const entry of allEntries) {
    if (entry.groupId) {
      totalByGroup.set(entry.groupId, (totalByGroup.get(entry.groupId) ?? 0) + 1);
    }
  }

  const filteredByGroup = new Map<string, RosterEntry[]>();
  const ungrouped: RosterEntry[] = [];
  for (const entry of filteredEntries) {
    if (entry.groupId) {
      const bucket = filteredByGroup.get(entry.groupId);
      if (bucket) bucket.push(entry);
      else filteredByGroup.set(entry.groupId, [entry]);
    } else {
      ungrouped.push(entry);
    }
  }

  const groupSections: RosterGroupSection[] = [];
  for (const group of groups) {
    const entries = filteredByGroup.get(group.id) ?? [];
    const nameMatches = Boolean(normalizedQuery) && normalizeSearchText(group.name).includes(normalizedQuery);
    if (!hasQuery || entries.length > 0 || nameMatches) {
      groupSections.push({
        group,
        entries,
        totalCount: totalByGroup.get(group.id) ?? 0,
      });
    }
  }

  return { groupSections, ungrouped };
}
