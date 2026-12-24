import { useViewState } from '../../shared/hooks/viewSession';
import { Tooltip } from '../../shared/ui/Tooltip';
import { useId } from 'react';
import { useSessionStore } from '../../store/sessionStore';
import { useTranslation } from 'react-i18next';
import { CONDITIONS, BASIC_CONDITIONS, COMBINED_CONDITIONS } from '../../data/conditions';
import { ChevronDown, ChevronRight, X } from 'lucide-react';
import './sheetDisclosure.css';

/**
 * F-16: Active Conditions Tracker
 * Session-only state — never persisted to the character save file.
 * Shows a grid of clickable condition badges with hover tooltip.
 */
export function ConditionsPanel() {
  const { t } = useTranslation();
  const activeConditions = useSessionStore((s) => s.activeConditions);
  const toggleCondition = useSessionStore((s) => s.toggleCondition);
  const clearConditions = useSessionStore((s) => s.clearConditions);

  const [open, setOpen] = useViewState('conditions', true);
  const bodyId = useId();
  const titleId = `${bodyId}-title`;
  const statusId = `${bodyId}-status`;

  // Only count non-'normal' active conditions
  const realActive = [...activeConditions].filter((id) => id !== 'normal').length;

  return (
    <section data-landmark="conditions" className="panel conditions-panel">
      <div className={`panel-header sheet-disclosure-header${open ? '' : ' sheet-disclosure-header--collapsed'}`}>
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
            <span id={statusId} className={`sheet-disclosure-status${realActive > 0 ? ' conditions-badge--alert' : ''}`}>
              {realActive > 0 ? t('conditions.activeCount', { count: realActive }) : t('conditions.normal')}
            </span>
            {open ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
          </button>
        </h2>
      </div>

      <div id={bodyId} hidden={!open}>
        {open && <div className="conditions-body">
          {/* Basic conditions */}
          <div className="conditions-section-heading">
            <h3 className="conditions-section-label">{t('conditions.basic')}</h3>
            <button type="button" className="conditions-clear-btn" onClick={clearConditions} disabled={realActive === 0}>
              <X size={13} aria-hidden="true" /> {t('conditions.clearAll')}
            </button>
          </div>
          <div className="conditions-grid">
            {BASIC_CONDITIONS.filter((c) => c.id !== 'normal').map((cond) => {
              const isActive = activeConditions.has(cond.id);
              return (
                <Tooltip key={cond.id} content={cond.description}><button
                  className={`condition-badge ${isActive ? 'condition-badge--active' : ''}`}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => toggleCondition(cond.id)}
                >
                  {t(`conditions.${cond.id}`, { defaultValue: cond.name })}
                </button></Tooltip>
              );
            })}
          </div>

          {/* Combined conditions */}
          <h3 className="conditions-section-label">{t('conditions.combined')}</h3>
          <div className="conditions-grid">
            {COMBINED_CONDITIONS.map((cond) => {
              const isActive = activeConditions.has(cond.id);
              return (
                <Tooltip key={cond.id} content={`${cond.description}${cond.components ? `\n\n= ${cond.components.map((id) => t(`conditions.${id}`, { defaultValue: CONDITIONS.find((c) => c.id === id)?.name ?? id })).join(' + ')}` : ''}`}><button
                  className={`condition-badge condition-badge--combined ${isActive ? 'condition-badge--active' : ''}`}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => toggleCondition(cond.id)}
                >
                  {t(`conditions.${cond.id}`, { defaultValue: cond.name })}
                </button></Tooltip>
              );
            })}
          </div>

        </div>}
      </div>

      <style>{`
        .conditions-panel {
          background: var(--c-surface);
          border: 1px solid var(--c-border);
          border-radius: var(--r-lg);
          overflow: hidden;
        }
        .conditions-badge--alert {
          background: rgba(var(--c-error-rgb, 239, 68, 68), 0.15);
          border: 1px solid rgba(var(--c-error-rgb, 239, 68, 68), 0.4);
          color: var(--c-status-error, #ef4444);
        }
        .conditions-clear-btn {
          display: flex;
          align-items: center;
          gap: 4px;
          background: transparent;
          border: 1px solid var(--c-border);
          border-radius: var(--r-sm);
          padding: 2px var(--s-sm);
          color: var(--c-text-muted);
          font-family: var(--f-body);
          font-size: 0.72rem;
          min-height: 28px;
          cursor: pointer;
          transition: all var(--t-fast);
          flex-shrink: 0;
        }
        .conditions-clear-btn:disabled { opacity: .55; cursor: default; }
        .conditions-panel button:focus-visible { outline: 2px solid var(--c-primary); outline-offset: 2px; }
        .conditions-clear-btn:hover:not(:disabled) {
          color: var(--c-error);
          border-color: var(--c-error);
        }

        .conditions-body {
          display: flex;
          flex-direction: column;
          gap: var(--s-sm);
        }
        .conditions-section-heading { display: flex; align-items: center; justify-content: space-between; gap: var(--s-sm); }
        .conditions-section-label {
          font-size: 0.68rem;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.07em;
          color: var(--c-text-muted);
          margin: 0;
        }
        .conditions-grid {
          display: flex;
          flex-wrap: wrap;
          gap: var(--s-xs);
          margin-bottom: var(--s-sm);
        }
        .condition-badge {
          padding: 4px 10px;
          border-radius: var(--r-full);
          border: 1px solid var(--c-border);
          background: var(--c-bg);
          color: var(--c-text-secondary);
          font-family: var(--f-body);
          font-size: 0.78rem;
          cursor: pointer;
          transition: all var(--t-fast);
          user-select: none;
        }
        .condition-badge:hover {
          border-color: var(--c-primary);
          color: var(--c-text);
          background: var(--c-primary-muted);
        }
        .condition-badge--combined {
          border-style: dashed;
          opacity: 0.85;
        }
        .condition-badge--active {
          background: rgba(var(--c-error-rgb, 239, 68, 68), 0.12);
          border-color: rgba(var(--c-error-rgb, 239, 68, 68), 0.5);
          color: var(--c-status-error, #ef4444);
          font-weight: 600;
          border-style: solid;
          opacity: 1;
          box-shadow: 0 0 6px rgba(var(--c-error-rgb, 239, 68, 68), 0.15);
        }
        .condition-badge--active:hover {
          background: rgba(var(--c-error-rgb, 239, 68, 68), 0.2);
        }
        .conditions-grid:last-child { margin-bottom: 0; }
        @media (pointer: coarse) {
          .conditions-clear-btn, .condition-badge { min-height: var(--touch-target-min); }
        }
      `}</style>
    </section>
  );
}
