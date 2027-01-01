import { useViewState } from '../../shared/hooks/viewSession';
import { ConditionImpact } from './ConditionImpact';
import { PlayContext } from './playContext';
import { resolveConditions } from '../../shared/lib/playConditions';
import { useContext, useId, useRef, useState } from 'react';
import { useSessionStore } from '../../store/sessionStore';
import { useTranslation } from 'react-i18next';
import { CONDITIONS, type ICondition } from '../../data/conditions';
import { ChevronRight, ChevronUp, Info, Plus, Search, X } from 'lucide-react';
import { Modal } from '../../shared/ui/Modal';
import { useSlidingSelection } from '../../shared/ui/useSlidingSelection';
import './sheetDisclosure.css';
import './conditions.css';

const catalog = CONDITIONS.filter((c) => c.id !== 'normal');
const categories = ['all', 'basic', 'combined'] as const;
type Category = (typeof categories)[number];
const normalize = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

function ConditionPicker({
  show,
  add,
  active,
}: {
  show: (c: ICondition) => void;
  add: (id: string) => void;
  active: Set<string>;
}) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category>('all');
  const slider = useSlidingSelection<HTMLDivElement>(category);
  const list = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const term = normalize(query);
  const matches = catalog.filter(
    (c) =>
      !active.has(c.id) &&
      (category === 'all' || c.combined === (category === 'combined')) &&
      (normalize(t(`conditions.${c.id}`)).includes(term) || normalize(c.name).includes(term)),
  );
  function choose(id: string, index: number) {
    add(id);
    requestAnimationFrame(() => {
      const buttons = list.current?.querySelectorAll<HTMLButtonElement>('.condition-add');
      const next = buttons?.[index] ?? buttons?.[index - 1];
      if (next) next.focus({ preventScroll: true });
      else search.current?.focus({ preventScroll: true });
    });
  }
  return (
    <div className="condition-picker">
      <div className="condition-tools">
        <label className="condition-search">
          <Search size={16} aria-hidden />
          <input
            type="search"
            ref={search}
            value={query}
            placeholder={t('conditions.search')}
            aria-label={t('conditions.search')}
            onChange={(e) => {
              setQuery(e.target.value);
              list.current?.scrollTo(0, 0);
            }}
          />
        </label>
        <div
          className="condition-tabs sliding-selection"
          ref={slider}
          role="group"
          aria-label={t('conditions.title')}
        >
          {categories.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={category === k}
              onClick={() => {
                setCategory(k);
                list.current?.scrollTo(0, 0);
              }}
            >
              {t(`conditions.${k}`)}
            </button>
          ))}
        </div>
      </div>
      <div className="condition-results" ref={list}>
        {matches.map((c, index) => (
          <div key={c.id} className="condition-option">
            <button className="condition-add" type="button" onClick={() => choose(c.id, index)}>
              {t(`conditions.${c.id}`)}
              <small>{t(c.combined ? 'conditions.combinedLabel' : 'conditions.basicLabel')}</small>
            </button>
            <RuleButton condition={c} show={show} />
          </div>
        ))}
        {!matches.length && <p role="status">{t('conditions.none')}</p>}
      </div>
    </div>
  );
}

function RuleButton({ condition, show }: { condition: ICondition; show: (c: ICondition) => void }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      className="condition-icon"
      aria-label={t('conditions.info', {
        name: t(`conditions.${condition.id}`),
        type: t(condition.combined ? 'conditions.combinedLabel' : 'conditions.basicLabel'),
      })}
      onClick={() => show(condition)}
    >
      <Info size={16} />
    </button>
  );
}

export function ConditionsPanel() {
  const { t } = useTranslation();
  const { activeConditions, toggleCondition, clearConditions, automatic, setAuto, setScope, scopes = {}, owner, notes, setNote, debilitatedAbilities, setDebilitatedAbilities } = useSessionStore();
  const { effects } = useContext(PlayContext);
  const [open, setOpen] = useViewState('conditions', true);
  const [expanded, setExpanded] = useState(false);
  const [rule, show] = useState<ICondition>();
  const trigger = useRef<HTMLButtonElement>(null);
  const bodyId = useId();
  const titleId = bodyId + '-title',
    statusId = bodyId + '-status',
    pickerId = bodyId + '-picker';
  const active = [...activeConditions].flatMap((id) => catalog.filter((c) => c.id === id));
  const status = automatic ? effects : resolveConditions(activeConditions, scopes, [], debilitatedAbilities);
  const realActive = active.length;
  return (
    <section data-landmark="conditions" className="panel conditions-panel">
      <div
        className={`panel-header sheet-disclosure-header${open ? '' : ' sheet-disclosure-header--collapsed'}`}
      >
        <h2 className="panel-title">
          <button
            type="button"
            className="sheet-disclosure-toggle"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls={bodyId}
            aria-labelledby={titleId}
            aria-describedby={statusId}
          >
            <span className="sheet-disclosure-title" id={titleId}>
              {t('conditions.title')}
            </span>
            <span
              id={statusId}
              aria-live="polite"
              className={`sheet-disclosure-status${realActive > 0 ? ' conditions-badge--alert' : ''}`}
            >
              {realActive > 0 ? t('conditions.activeCount', { count: realActive }) : t('conditions.normal')}
            </span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </h2>
        <button type="button" className="condition-auto" role="switch" aria-checked={!!automatic}
          onClick={() => setAuto(!automatic)}>{t('play.auto')}<span /></button>
      </div>

      <div id={bodyId} className="sheet-disclosure-body" inert={!open}>
        <div>
          {realActive > 0 && (
            <div className="condition-cards">
              {active.map((c) => {
                const superseding = status.superseded(c.id);
                const summary = automatic && c.id === 'surprised' && !effects.origins.get('vulnerable')?.has(c.id)
                  ? 'play.uncanny' : automatic && c.id === 'prone' && !effects.prone ? 'play.proneFighting'
                  : `conditions.summary.${c.id}`;
                const name = t(`conditions.${c.id}`),
                  type = t(c.combined ? 'conditions.combinedLabel' : 'conditions.basicLabel');
                return (
                  <article key={owner + ':' + c.id} className="condition-card">
                    <div>
                      <strong>{name}</strong>
                      <small>{type}</small>
                      <RuleButton condition={c} show={show} />
                      <button
                        type="button"
                        className="condition-icon condition-remove"
                        aria-label={t('conditions.remove', { name, type })}
                        onClick={(e) => {
                          const card = e.currentTarget.closest('article');
                          const next = (
                            card?.nextElementSibling ?? card?.previousElementSibling
                          )?.querySelector<HTMLButtonElement>('.condition-remove');
                          toggleCondition(c.id);
                          (next ?? trigger.current)?.focus({ preventScroll: true });
                        }}
                      >
                        <X size={16} />
                      </button>
                    </div>
                    <p>{superseding
                      ? t('conditions.superseded', { name: t(`conditions.${superseding}`) })
                      : t(summary)}</p>
                    {['transformed', 'debilitated', 'weakened', 'unaware'].includes(c.id) && (
                      <input className="condition-note" aria-label={name + ' · ' + t('play.note')}
                        placeholder={t('play.note')} value={notes?.[c.id] ?? ''} maxLength={240}
                        onChange={event => setNote(c.id, event.target.value)} />
                    )}
                    {setScope && (
                      <ConditionImpact
                        id={c.id}
                        automatic={automatic && !superseding}
                        scopes={scopes}
                        update={setScope}
                        debilitatedAbilities={debilitatedAbilities}
                        setDebilitatedAbilities={setDebilitatedAbilities}
                      />
                    )}
                  </article>
                );
              })}
            </div>
          )}
          <div className="condition-actions">
            {realActive > 0 && (
              <button
                type="button"
                className="conditions-clear-btn"
                onClick={() => {
                  clearConditions();
                  trigger.current?.focus({ preventScroll: true });
                }}
              >
                <X size={15} />
                {t('conditions.clearAll')}
              </button>
            )}
            <button
              type="button"
              ref={trigger}
              className="condition-trigger"
              aria-expanded={expanded}
              aria-controls={pickerId}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? <ChevronUp size={16} /> : <Plus size={16} />}
              {t(expanded ? 'conditions.closePicker' : 'conditions.add')}
            </button>
          </div>
          <div
            id={pickerId}
            hidden={!expanded}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                setExpanded(false);
                trigger.current?.focus();
              }
            }}
          >
            {expanded && <ConditionPicker active={activeConditions} add={toggleCondition} show={show} />}
          </div>
        </div>
      </div>
      {rule && (
        <Modal compact isOpen onClose={() => show(undefined)} title={t(`conditions.${rule.id}`)}>
          <div className="condition-rule">
            <strong>{t(rule.combined ? 'conditions.combinedLabel' : 'conditions.basicLabel')}</strong>
            {rule.components && <p>{rule.components.map((id) => t(`conditions.${id}`)).join(' + ')}</p>}
            <p>{t(`conditions.desc.${rule.id}`, { defaultValue: rule.description })}</p>
          </div>
        </Modal>
      )}
    </section>
  );
}
