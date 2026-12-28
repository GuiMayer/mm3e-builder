import { createContext, useContext, useMemo } from 'react';
import type { IValidationRules } from '../../entities/types';
import { useAppStore } from '../../store/appStore';
import { useCharacterSelector } from './useActiveCharacter';
import { getActiveValidationRules } from '../lib/validationRules';

export const BuilderRules = createContext<IValidationRules | null>(null);

export function useValidationRules() {
  const context = useContext(BuilderRules);
  const sheet = useCharacterSelector((character) => character.validationRules);
  const defaults = useAppStore((state) => state.validationRules);
  const source = context ?? sheet ?? defaults;
  return useMemo(() => getActiveValidationRules(source), [source]);
}
