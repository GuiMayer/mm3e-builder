import { useSheetResources, useSheetStores } from '../../store/sheetScope';
import { useMemo } from 'react';
import { useCharacterSelector } from './useActiveCharacter';
import { useValidationRules } from './useValidationRules';
import { POWER_DEFS, MODIFIER_DEFS } from '../../entities/gameDataLoaders';
import { budgetStatus, createCharacterPointSummarySelector } from '../lib/pointSummary';

// Simultaneously mounted sheets need independent, stable useSyncExternalStore snapshots.
const selectors = new WeakMap<object, ReturnType<typeof createCharacterPointSummarySelector>>();
function selectorFor(store: object) {
  let selector = selectors.get(store);
  if (!selector) {
    selector = createCharacterPointSummarySelector(POWER_DEFS, MODIFIER_DEFS);
    selectors.set(store, selector);
  }
  return selector;
}

/**
 * Hook that reactively calculates total PP spent across all sections.
 * When enforcePPBudget is disabled, isOverBudget will always be false.
 * Also tracks Equipment Points (EP) budget from the Equipment advantage.
 */
export function useCalculatedPP() {
  const selectPointSummary = selectorFor(useSheetStores().characters);
  const validationRules = useValidationRules();
  const resources = useSheetResources((s) => s.resources);
  const summary = useCharacterSelector((character) => selectPointSummary(character, resources));

  return useMemo(
    () => ({ ...summary, ...budgetStatus(summary, validationRules) }),
    [summary, validationRules],
  );
}
