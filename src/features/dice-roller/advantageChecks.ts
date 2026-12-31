import type { ICharacterAdvantage, ICharacterSkill, ISkillDef } from '../../entities/types';

const SKILL_ACTIONS: Record<string, string[]> = {
  assessment: ['insight'], agile_feint: ['acrobatics'], startle: ['intimidation'],
  taunt: ['deception'], tracking: ['perception'], inventor: ['technology'],
  ritualist: ['expertise'], well_informed: ['investigation', 'persuasion'],
};

import { matchesReference, skillDisplayName } from '../../shared/lib/advantageChoices';
export { skillDisplayName };

/** Explicit check mappings; advantage ranks themselves are never treated as a check bonus. */
export function advantageSkillChecks(advantage: ICharacterAdvantage, skills: ICharacterSkill[], definitions: ISkillDef[]) {
  const scoped = ['skill_mastery', 'fascinate', 'daze'].includes(advantage.advantageId);
  const allowedIds = advantage.advantageId === 'daze' ? ['deception', 'intimidation'] : SKILL_ACTIONS[advantage.advantageId];
  if (!scoped && !allowedIds) return [];
  return definitions.flatMap(definition => {
    if (allowedIds && !allowedIds.includes(definition.id)) return [];
    const entries = skills.filter(skill => skill.skillId === definition.id);
    const candidates = entries.length ? entries : definition.subtyped ? [] : [{ skillId: definition.id, ranks: 0, subtype: null }];
    return candidates.filter(skill => !scoped || (!!advantage.subtype && matchesReference(advantage.subtype, skill, definition)))
      .map(skill => ({ skill, definition, routine: advantage.advantageId === 'skill_mastery' }));
  });
}
