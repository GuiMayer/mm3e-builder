import { useTranslation } from 'react-i18next';
import type { ICharacter, ICharacterPowerComponent } from '../../../entities/types';
import { attackNameKey, type IOffenseEntry } from '../../../shared/lib/offenseSummary';
import './configurableFields.css';

export type AttackProfiles = readonly (IOffenseEntry & { fixedAttack?: boolean })[];
type Fields = NonNullable<ICharacterPowerComponent['fieldValues']>;

interface Props {
  component: ICharacterPowerComponent;
  character: ICharacter;
  profiles: AttackProfiles;
  onChange: (fields: Fields) => void;
}

// Missing means automatic (including older saves). An empty string opts out of name matching.
export function AttackSkillEditor({ component, character, profiles, onChange }: Props) {
  const { t } = useTranslation();
  const attacks = profiles.filter(row => row.componentId === component.id && row.requiresAttackCheck && row.bonusValue !== null);
  if (!attacks.length) return null;

  const ranges = new Set(attacks.map(row => row.range));
  const options = new Map<string, string>();
  for (const skill of attacks[0].combatSkills ?? character.skills) {
    const compatible = (skill.skillId === 'close_combat' && ranges.has('close'))
      || (skill.skillId === 'ranged_combat' && ranges.has('ranged'));
    const name = skill.subtype?.trim();
    if (compatible && name) options.set(attackNameKey(name), name);
  }
  const saved = component.fieldValues?.attackSkill;
  const current = typeof saved === 'string' ? saved : undefined;
  const selected = current === undefined ? 'auto' : current === '' ? 'none' : 'skill:' + attackNameKey(current);
  const unavailable = current && !options.has(attackNameKey(current));
  function select(value: string) {
    const fields = { ...component.fieldValues };
    if (value === 'auto') delete fields.attackSkill;
    else if (value === 'none') fields.attackSkill = '';
    else fields.attackSkill = options.get(value.slice(6))!;
    onChange(fields);
  }

  return <div className="configurable-fields compact-field-group attack-skill-editor">
    {!attacks[0].fixedAttack && <label className="configurable-field">
      <span className="build-label">{t('builder.attackSkill')}</span>
      <select className="app-select field-dropdown" value={selected} onChange={event => select(event.target.value)}>
        <option value="auto">{t('builder.attackSkillDefault')}</option>
        <option value="none">{t('builder.attackSkillNone')}</option>
        {unavailable && <option value={selected} disabled>{t('builder.attackSkillUnavailable', { name: current })}</option>}
        {[...options].sort((a, b) => a[1].localeCompare(b[1])).map(([key, name]) =>
          <option key={key} value={'skill:' + key}>{name}</option>)}
      </select>
    </label>}
    <div className="configurable-field" aria-live="polite">
      <span className="build-label">{t('builder.attackBonus')}</span>
      {attacks.map(row => <div className="attack-skill-breakdown" key={row.id}>
        <strong>{row.bonus}</strong>
        <span>{attacks.length > 1 && `${row.range === 'close' ? t('offense.range_close') : t('offense.range_ranged')} · ${row.effect} · `}{row.bonusBreakdown}</span>
      </div>)}
    </div>
    {attacks.some(row => row.heldObjectOnly) && <small>{t('targeted.heldObjectOnly')}</small>}
  </div>;
}
