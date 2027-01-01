import { type ReactNode, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useSessionStore } from '../../store/sessionStore';
import { useTraitValues } from '../../shared/hooks/useTraitValues';
import { useDerivedDefenses } from '../../shared/hooks/useDerivedDefenses';
import { SKILL_DEFS } from '../../entities/gameDataLoaders';
import { useLocalizedData } from '../../shared/hooks/useLocalizedData';
import { calculateSkillCheck } from '../../shared/lib/skillCheck';
import { circumstanceBonus } from '../../shared/lib/traitValues';
import { DEBILITATED_ABILITIES, resolveConditions, skillKey } from '../../shared/lib/playConditions';
import { PlayContext, type Target } from './playContext';
import './playConditions.css';

export function PlayProvider({ editor, children }: { editor: boolean; children: ReactNode }) {
  return editor ? children : <LiveSheet>{children}</LiveSheet>;
}

function LiveSheet({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const { activeConditions, automatic, scopes, debilitatedAbilities } = useSessionStore();
  const { character } = useTraitValues();
  const defenses = useDerivedDefenses();
  const defs = useLocalizedData(SKILL_DEFS);
  const availableAbilities = useMemo(
    () => DEBILITATED_ABILITIES.filter(key => !character.absentAbilities.includes(key)),
    [character.absentAbilities],
  );
  const activeDebilitated = debilitatedAbilities.filter(key => availableAbilities.includes(key));
  const needsTargets = activeConditions.has('impaired') || activeConditions.has('disabled');
  const targets = useMemo(() => {
    if (!needsTargets) return [];
    const result: Target[] = [];
    for (const def of defs) {
      if (character.absentAbilities.includes(def.baseAbility)) continue;
      const skills = character.skills.filter(s => s.skillId === def.id);
      if (!def.subtyped && !skills.length) skills.push({ skillId: def.id, ranks: 0, subtype: null });
      for (const skill of skills) {
        result.push({ scope: `skill:${skillKey(skill)}`, label: def.name + (skill.subtype ? ': ' + skill.subtype : ''),
          value: calculateSkillCheck(character, skill, def).total });
      }
    }
    for (const key of Object.keys(character.abilities) as (keyof typeof character.abilities)[]) {
      if (!character.absentAbilities.includes(key)) result.push({
        scope: `ability:${key}`, label: t(`abilities.${key}`),
        value: character.abilities[key] + circumstanceBonus(character, { kind: 'ability', key }),
      });
    }
    return result;
  }, [needsTargets, character, defs, t]);
  const effects = resolveConditions(
    automatic ? activeConditions : new Set(),
    scopes,
    character.advantages,
    automatic ? activeDebilitated : [],
  );
  return <PlayContext.Provider value={{ effects, defenses, targets, availableAbilities }}>{children}</PlayContext.Provider>;
}
