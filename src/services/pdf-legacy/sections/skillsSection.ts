import type { PDFForm } from 'pdf-lib';
import type { ICharacter, ICharacterSkill, ISkillDef } from '../../../entities/types';
import { getEffectiveAbilityRank } from '../../../shared/lib/abilityRanks';
import { calculateSkillCheck } from '../../../shared/lib/skillCheck';
import { setField } from '../helpers';
import { PDF_LIMITS } from '../overflowCollector';

const FIXED_SKILL_PREFIX: Record<string, string> = {
  acrobatics: 'Acro',
  athletics: 'Ath',
  deception: 'Dec',
  insight: 'Ins',
  intimidation: 'Int',
  investigation: 'Inv',
  perception: 'Perc',
  persuasion: 'Pers',
  sleight_of_hand: 'SOH',
  stealth: 'St',
  technology: 'Te',
  treatment: 'Tr',
  vehicles: 'Ve',
};

const SPECIALIZATIONS = [
  { skillId: 'close_combat', prefix: 'CC', label: 'CC', slots: PDF_LIMITS.closeCombat },
  { skillId: 'ranged_combat', prefix: 'RC', label: 'RC', slots: PDF_LIMITS.rangedCombat },
  { skillId: 'expertise', prefix: 'Ex', label: 'EX', slots: PDF_LIMITS.expertise },
] as const;

export function fillSkills(form: PDFForm, character: ICharacter, skillDefs: ISkillDef[]): void {
  const definitions = new Map(skillDefs.map(definition => [definition.id, definition]));

  function fillCheck(prefix: string, suffix: string, definition: ISkillDef, entry?: ICharacterSkill) {
    if (suffix && !entry) {
      const ability = getEffectiveAbilityRank(character.abilities, character.absentAbilities, definition.baseAbility);
      setField(form, prefix + 'Ab' + suffix, String(ability));
      setField(form, prefix + 'Ra' + suffix, '');
      setField(form, prefix + 'Oth' + suffix, '');
      setField(form, prefix + 'Total' + suffix, String(ability));
      return;
    }

    const check = calculateSkillCheck(character, entry ?? { skillId: definition.id, ranks: 0, subtype: null }, definition);
    const other = check.other + (check.advantage ?? 0) + (check.circumstance ?? 0);
    setField(form, prefix + 'Ab' + suffix, String(check.ability));
    setField(form, prefix + 'Ra' + suffix, check.ranks !== 0 || suffix !== '' ? String(check.ranks) : '');
    setField(form, prefix + 'Oth' + suffix, other ? String(other) : '');
    setField(form, prefix + 'Total' + suffix, check.unavailable ? '-' : String(check.total));
  }

  for (const [skillId, prefix] of Object.entries(FIXED_SKILL_PREFIX)) {
    const definition = definitions.get(skillId);
    if (definition) fillCheck(prefix, '', definition, character.skills.find(skill => skill.skillId === skillId && !skill.subtype));
  }

  for (const { skillId, prefix, label, slots } of SPECIALIZATIONS) {
    const definition = definitions.get(skillId);
    if (!definition) continue;
    const entries = character.skills.filter(skill => skill.skillId === skillId && skill.subtype);
    for (let index = 0; index < slots; index++) {
      const entry = entries[index];
      const suffix = ' ' + (index + 1);
      setField(form, label + suffix, entry?.subtype ?? '');
      fillCheck(prefix, suffix, definition, entry);
    }
  }
}
