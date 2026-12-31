import type { ICharacterSkill, ISkillDef } from '../../entities/types';

export function skillDisplayName(skill: ICharacterSkill, definition: ISkillDef): string {
  return skill.subtype ? `${definition.name}: ${skill.subtype}` : definition.name;
}

function normalize(value: string): string {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
}

export function matchesReference(reference: string, skill: ICharacterSkill, definition: ISkillDef): boolean {
  // Subtypes were historically saved as displayed strings in either language.
  const translated = definition as ISkillDef & { i18n?: Record<string, { name?: string }> };
  const names = [definition.id, definition.name, ...Object.values(translated.i18n ?? {}).map(value => value.name).filter((name): name is string => !!name)];
  return names.some(name => normalize(skillDisplayName(skill, { ...definition, name })) === normalize(reference));
}

export const preciseChoices = [
  ['Close: Cover', 'diagnostic.closeCover'],
  ['Close: Concealment', 'diagnostic.closeConceal'],
  ['Ranged: Cover', 'diagnostic.rangedCover'],
  ['Ranged: Concealment', 'diagnostic.rangedConceal'],
] as const;

export function choiceSkill(reference: string, definitions: ISkillDef[]) {
  const suffix = reference.split(':').slice(1).join(':').trim();
  return definitions.find(definition => (!suffix || definition.subtyped) &&
    matchesReference(reference, { skillId: definition.id, ranks: 0, subtype: suffix }, definition));
}
