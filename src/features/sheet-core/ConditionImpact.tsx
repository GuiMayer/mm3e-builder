import { useContext, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { autoUpdate, flip, offset, shift, useFloating } from '@floating-ui/react';
import { ChevronRight, Plus, X } from 'lucide-react';
import { Button } from '../../shared/ui/Button';
import { useDialogFocus } from '../../shared/hooks/useDialogFocus';
import type { DebilitatedAbility, Penalty, Scope, Scopes } from '../../shared/lib/playConditions';
import { PlayContext } from './playContext';

const DEBILITATED_GROUPS: Array<{
  id: 'physical' | 'sta' | 'fgt' | 'mental';
  keys: readonly DebilitatedAbility[];
  textKey: string;
}> = [
  { id: 'physical', keys: ['str', 'agl', 'dex'], textKey: 'play.debilitatedPhysical' },
  { id: 'sta', keys: ['sta'], textKey: 'play.debilitatedStamina' },
  { id: 'fgt', keys: ['fgt'], textKey: 'play.debilitatedFighting' },
  { id: 'mental', keys: ['int', 'awe', 'pre'], textKey: 'play.debilitatedMental' },
];

const options = ['all', 'attack', 'resistance', 'ability', 'skill', 'ability:', 'skill:'] as const;
const signed = (value: number) => value >= 0 ? '+' + value : String(value);
const key = (scope: Scope) => scope.includes(':') ? scope.split(':')[0] + ':' : scope;
const label = (scope: Scope) => 'play.' + key(scope).replace(':', 'One');

function ScopeEditor({ id, initial, anchor, close, save, remove }: {
  id: Penalty; initial: Scope; anchor: HTMLElement; close: () => void;
  save: (value: Scope) => void; remove?: () => void;
}) {
  const { t } = useTranslation();
  const uid = useId();
  const { targets } = useContext(PlayContext);
  const [scope, set] = useState<Scope>(initial);
  const target = targets.find(item => item.scope === scope);
  const penalty = id === 'disabled' ? 5 : 2;
  const ref = useRef<HTMLDivElement>(null);
  const [floating, setFloating] = useState<HTMLDivElement | null>(null);
  const { floatingStyles } = useFloating({
    strategy: 'fixed', placement: 'bottom-start', elements: { reference: anchor, floating },
    middleware: [offset(6), flip(), shift({ padding: 12, crossAxis: true })], whileElementsMounted: autoUpdate,
    transform: false,
  });
  useDialogFocus(ref, true, close);
  return createPortal(<div className="scope-overlay" onClick={close}>
    <div className="scope-position" ref={setFloating} style={floatingStyles}>
      <div className="scope-editor" role="dialog" aria-modal="true" aria-labelledby={uid}
        tabIndex={-1} ref={ref} onClick={e => e.stopPropagation()}>
        <header><h3 id={uid}>{t(`conditions.${id}`)}</h3>
          <button type="button" aria-label={t('builder.close')} onClick={close}><X size={18} /></button>
        </header>
        <fieldset><legend>{t('play.which', { penalty })}</legend>
          {options.map(option => {
            const single = option.endsWith(':');
            const choices = single ? targets.filter(item => item.scope.startsWith(option)) : [];
            if (single && !choices.length) return null;
            return <label key={option}>
              <input type="radio" name={uid} checked={key(scope) === option}
                onChange={() => set(choices[0]?.scope ?? option)} />
              {t(label(option))}
            </label>;
          })}
        </fieldset>
        {scope.includes(':') && <select value={scope} aria-label={t(label(scope))} onChange={e => set(e.target.value as Scope)}>
          {!target && <option value={scope} disabled>{t('play.missing')}</option>}
          {targets.filter(item => item.scope.startsWith(key(scope))).map(item =>
            <option key={item.scope} value={item.scope}>{item.label}</option>)}
        </select>}
        <footer>
          {remove && <button type="button" className="scope-remove" onClick={remove}>{t('common.remove')}</button>}
          <b aria-live="polite">{target ? signed(target.value) + ' → ' + signed(target.value - penalty) : '−' + penalty}</b>
          <Button variant="primary" size="md" disabled={scope.includes(':') && !target}
            onClick={() => save(scope)}>{t('play.apply')}</Button>
        </footer>
      </div>
    </div>
  </div>, document.body);
}

function ScopePicker({ id, scopes, update, automatic }: {
  id: Penalty; scopes: Scopes; update: (id: Penalty, targets: Scope[]) => void; automatic: boolean;
}) {
  const { t } = useTranslation();
  const { targets, effects } = useContext(PlayContext);
  const [edit, setEdit] = useState<{ anchor: HTMLElement; index: number }>();
  const selected = scopes[id] ?? ['all'];
  function change(index: number, next?: Scope) {
    const list = selected.filter((_, i) => i !== index);
    if (next) list.splice(index, 0, next);
    update(id, list.includes('all') ? ['all'] : [...new Set(list)]);
    setEdit(undefined);
  }
  return <>
    {selected.map((scope, index) => {
      const target = targets.find(item => item.scope === scope);
      const result = target && effects.adjust(target.value, { kind: scope.startsWith('ability:') ? 'ability' : 'skill', key: scope.slice(scope.indexOf(':') + 1) });
      return <div className="scope-choice" key={scope}>
        <button type="button" aria-haspopup="dialog" onClick={e => setEdit({ index, anchor: e.currentTarget })}>
          {target?.label ?? t(scope.includes(':') ? 'play.missing' : label(scope))}<ChevronRight size={15} />
        </button>
        {automatic && target && result && result.reasons.includes(id) &&
          <b>{signed(target.value)} → {signed(result.value)}</b>}
      </div>;
    })}
    {!selected.includes('all') && <button type="button" aria-label={t('play.addScope')}
      onClick={e => setEdit({ index: selected.length, anchor: e.currentTarget })}><Plus size={16} /></button>}
    {edit && <ScopeEditor anchor={edit.anchor} id={id} initial={selected[edit.index] ?? 'attack'}
      close={() => setEdit(undefined)} save={value => change(edit.index, value)}
      remove={selected.length > 1 && edit.index < selected.length ? () => change(edit.index) : undefined} />}
  </>;
}

function DefenseBadges() {
  const { t } = useTranslation();
  const { effects, defenses } = useContext(PlayContext);
  if (!defenses) return null;
  return <>
    {(['dodge', 'parry'] as const).map(key => {
      const rank = defenses[`${key}Total`];
      const extra = defenses[`${key}Circumstance`];
      return rank !== null && rank !== effects.activeDefense(rank) && (
        <b key={key}>{t(`defenses.${key}`)} {rank + extra} → {effects.activeDefense(rank) + extra}</b>
      );
    })}
    {defenses.defensiveRollLoss > 0 && (
      <b>{t('defenses.toughness')} {defenses.toughnessTotal} → {defenses.toughnessTotal - defenses.defensiveRollLoss}</b>
    )}
  </>;
}

export function ConditionImpact({
  id,
  automatic,
  scopes,
  update,
  debilitatedAbilities = [],
  setDebilitatedAbilities,
}: {
  id: string;
  automatic: boolean;
  scopes: Scopes;
  update: (id: Penalty, scopes: Scope[]) => void;
  debilitatedAbilities?: readonly DebilitatedAbility[];
  setDebilitatedAbilities?: (abilities: DebilitatedAbility[]) => void;
}) {
  const { t } = useTranslation();
  const { effects, defenses, availableAbilities } = useContext(PlayContext);
  const applicable = effects.defense && effects.origins.get(effects.defense)?.has(id);
  if (id === 'impaired' || id === 'disabled') return <div className="condition-impact">
    <ScopePicker id={id} scopes={scopes} update={update} automatic={automatic} />
  </div>;
  if (id === 'debilitated') {
    const selected = debilitatedAbilities.filter(key => availableAbilities.includes(key));
    const consequences = DEBILITATED_GROUPS
      .map(group => ({ ...group, matched: group.keys.filter(key => selected.includes(key)) }))
      .filter(group => group.matched.length > 0);
    const toggleAbility = (ability: DebilitatedAbility) => {
      if (!setDebilitatedAbilities) return;
      const next = selected.includes(ability)
        ? selected.filter(item => item !== ability)
        : [...selected, ability];
      setDebilitatedAbilities(next);
    };
    return <div className="condition-impact condition-impact--debilitated">
      <div className="debilitated-abilities" role="group" aria-label={t('play.debilitatedAbilities')}>
        {availableAbilities.map(ability => {
          const active = selected.includes(ability);
          return <button
            key={ability}
            type="button"
            className="debilitated-ability-btn"
            aria-pressed={active}
            aria-label={t(`abilities.${ability}`)}
            title={t(`abilities.${ability}`)}
            onClick={() => toggleAbility(ability)}
          >
            {ability.toUpperCase()}
          </button>;
        })}
      </div>
      {consequences.length === 0 ? (
        <p className="debilitated-hint">{t('play.debilitatedPrompt')}</p>
      ) : (
        <div className="debilitated-effects">
          {consequences.map(group => (
            <p key={group.id}>
              <strong>{group.matched.map(key => key.toUpperCase()).join(', ')}:</strong>{' '}
              {t(group.textKey)}
            </p>
          ))}
        </div>
      )}
      {automatic && applicable && defenses && (
        <div className="debilitated-defenses">
          <DefenseBadges />
        </div>
      )}
    </div>;
  }
  if (!automatic || !applicable || !defenses) return null;
  return <div className="condition-impact">
    <DefenseBadges />
  </div>;
}
