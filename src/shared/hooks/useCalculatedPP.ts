import { useMemo } from 'react';
import { useCharacterSelector } from './useActiveCharacter';
import { useValidationRules } from './useValidationRules';
import { useResourcesStore } from '../../store/resourcesStore';
import { POWER_DEFS, MODIFIER_DEFS } from '../../entities/gameDataLoaders';
import { budgetStatus, createCharacterPointSummarySelector } from '../lib/pointSummary';

const selectPointSummary = createCharacterPointSummarySelector(POWER_DEFS, MODIFIER_DEFS);

/**
 * Hook that reactively calculates total PP spent across all sections.
 * When enforcePPBudget is disabled, isOverBudget will always be false.
 * Also tracks Equipment Points (EP) budget from the Equipment advantage.
 */
export function useCalculatedPP() {
  const validationRules = useValidationRules();
  const resources = useResourcesStore((s) => s.resources);
  const summary = useCharacterSelector((character) => selectPointSummary(character, resources));

  return useMemo(
    () => ({ ...summary, ...budgetStatus(summary, validationRules) }),
    [summary, validationRules],
  );
}
