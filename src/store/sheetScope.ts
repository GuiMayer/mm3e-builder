import { createContext, useContext } from 'react';
import { useCharactersStore } from './charactersStore';
import { useResourcesStore } from './resourcesStore';

export interface SheetStores {
  draft?: boolean;
  characters: typeof useCharactersStore;
  resources: typeof useResourcesStore;
}

// Portals inherit React context. A nested builder must edit the same draft as its parent.
export const SheetScope = createContext<SheetStores | null>(null);
export function useSheetStores(): SheetStores {
  return useContext(SheetScope) ?? { characters: useCharactersStore, resources: useResourcesStore };
}
export function useSheetCharacters<T>(select: (state: ReturnType<typeof useCharactersStore.getState>) => T) {
  const useScoped = useSheetStores().characters;
  return useScoped(select);
}
export function useSheetResources<T>(select: (state: ReturnType<typeof useResourcesStore.getState>) => T) {
  const useScoped = useSheetStores().resources;
  return useScoped(select);
}
