import type { ICharacterAdvantage, ICharacterSkill, ISkillDef } from '../../entities/types';
import type { RuleDiagnostic } from './diagnostics';

export function hasEideticMemory(advantages: ICharacterAdvantage[]) {
  return advantages.some(a => a.advantageId === 'eidetic_memory' && a.ranks > 0);
}

export type MemoryCheck = 'information' | 'recall' | 'resistMemory';

export function memoryBonus(check: MemoryCheck) {
  return check === 'information' ? 0 : 5;
}

export function memoryChoices(advantages: ICharacterAdvantage[], kind: 'expertise' | 'int' | 'resistance' | undefined): MemoryCheck[] {
  if (!kind || !hasEideticMemory(advantages)) return [];
  if (kind === 'resistance') return ['resistMemory'];
  return kind === 'expertise' ? ['information', 'recall'] : ['recall'];
}

/** Advisory eligibility; purchased ranks and Jack-of-all-trades grant training. */
export function getSkillTrainingWarning(skill: ICharacterSkill, definition: ISkillDef, advantages: ICharacterAdvantage[], enabled: boolean, context?: MemoryCheck): RuleDiagnostic | null {
  if (!enabled || !definition.trainedOnly || skill.ranks > 0 || advantages.some(advantage => advantage.advantageId === 'jack_of_all_trades' && advantage.ranks > 0)) return null;
  if (definition.id === 'expertise' && hasEideticMemory(advantages)) {
    if (context === 'information' || context === 'recall') return null;
    return { message: 'Eidetic Memory permits knowledge checks. Practical tasks still require training.', messageKey: 'skills.memoryTraining' };
  }
  return { message: `${definition.name} requires training; this check is untrained. Ask the GM to review it.`, messageKey: 'skills.trainingWarning', names: { skill: { kind: 'skill', id: definition.id } } };
}
