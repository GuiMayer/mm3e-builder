import { createContext, useContext, useLayoutEffect, useState } from 'react';
import type { Category } from '../../features/references/referenceNavigation';
import type { ResourceAcquisitionFilter, ResourceTypeFilter } from '../../features/resources/resourceSearch';

export type LibrarySection = 'profiles' | 'characters' | 'models';
export type CostSection = 'abilities' | 'defenses' | 'advantages' | 'skills' | 'resources' | 'powers';
interface Fields extends Record<`cost:${CostSection}`, boolean> {
  query: string;
  selectedResource: string;
  resourceDetail: boolean;
  resourceFiltersOpen: boolean;
  resourceScroll: number;
  resourceUsage: string;
  resourceSort: 'name' | 'cost' | 'recent';
  typeFilter: ResourceTypeFilter;
  acquisitionFilter: ResourceAcquisitionFilter;
  category: Category;
  expanded: Set<string>;
  searchCollapsed: Set<string>;
  section: LibrarySection;
  profile: string;
  recipe: string;
  characterFilter: string;
  characterQuery: string;
  modelQuery: string;
  selectedModel: string;
  selectedPower: string;
  conditions: boolean;
  notes: boolean;
  campaign: boolean;
  offense: 'all' | 'attack' | 'resistance' | 'area' | 'affects-others';
}

export interface Position {
  y: number;
  anchors: { id: string; offset: number }[];
  lists: Record<string, number>;
}

export class ViewMemory {
  readonly fields: Partial<Fields> = {};
  readonly positions = new Map<LibrarySection | 'page', Position>();

  remember<K extends keyof Fields>(key: K, value: Fields[K]) {
    this.fields[key] = value;
  }
}

export class ViewSession {
  readonly sheets = new Map<string, ViewMemory>();
  readonly resources = new ViewMemory();
  readonly packs = new ViewMemory();
  readonly references = new ViewMemory();
  readonly library = new ViewMemory();

  sheet(id: string) {
    const memory = this.sheets.get(id) ?? new ViewMemory();
    this.sheets.set(id, memory);
    return memory;
  }

  reconcile(ids: Set<string>, replaced: Set<string>) {
    for (const key of this.sheets.keys()) {
      if (!ids.has(key) || replaced.has(key)) this.sheets.delete(key);
    }
    const fields = this.library.fields;
    if (fields.characterFilter && !ids.has(fields.characterFilter)) fields.characterFilter = '';
    if (fields.selectedPower && !Array.from(ids).some(id =>
      !replaced.has(id) && fields.selectedPower?.startsWith(id + ':'))) fields.selectedPower = '';
  }
}

export const ViewContext = createContext<ViewMemory | null>(null);

// Only explicitly registered display values survive an unmount. Never store drafts.
export function useViewState<K extends keyof Fields>(key: K, initial: Fields[K], enabled = true) {
  const memory = useContext(ViewContext);
  const [value, setValue] = useState<Fields[K]>(() =>
    enabled ? memory?.fields[key] ?? initial : initial);
  useLayoutEffect(() => {
    if (enabled) memory?.remember(key, value);
  }, [enabled, key, memory, value]);
  return [value, setValue] as const;
}

export function resolveScroll(position: Position, tops: Map<string, number>, max: number) {
  const anchor = position.anchors.find(item => tops.has(item.id));
  const y = anchor ? tops.get(anchor.id)! - anchor.offset : position.y;
  // Fractional sticky header heights can otherwise drift a pixel on every return.
  const stable = Math.abs(y - position.y) <= 1 ? position.y : y;
  return Math.min(Math.max(0, max), Math.max(0, stable));
}
