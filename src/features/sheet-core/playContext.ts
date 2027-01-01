import { createContext, useContext } from 'react';
import { DEBILITATED_ABILITIES, resolveConditions, type DebilitatedAbility, type PlayCheck, type Scope } from '../../shared/lib/playConditions';
import type { useDerivedDefenses } from '../../shared/hooks/useDerivedDefenses';

export type Target = { scope: Scope; label: string; value: number };
export type PlayState = {
  effects: ReturnType<typeof resolveConditions>;
  defenses?: ReturnType<typeof useDerivedDefenses>;
  targets: Target[];
  availableAbilities: readonly DebilitatedAbility[];
};
export const PlayContext = createContext<PlayState>({
  effects: resolveConditions(new Set()),
  targets: [],
  availableAbilities: DEBILITATED_ABILITIES,
});
export function usePlayCheck(value: number, check?: PlayCheck) {
  const { effects, defenses } = useContext(PlayContext);
  return check ? effects.adjust(value, check, defenses?.defensiveRollLoss)
    : { value, reasons: [], blocked: false, blockReason: undefined };
}
