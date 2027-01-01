import { createPortal } from 'react-dom';
import { useViewPosition } from '../../shared/hooks/useViewPosition';
import { useActiveCharacter } from '../../shared/hooks/useActiveCharacter';
import { auditWarnings } from './auditWarnings';
import { AuditToast } from './AuditToast';
import type { Section } from '../character-creation/personalArchetypes';
import { useState, type ReactNode } from 'react';
import { useValidationRules } from '../../shared/hooks/useValidationRules';
import { useResourcesStore } from '../../store/resourcesStore';
import { SheetAudit, type AuditTab } from './SheetAudit';
import { allAlternateWarnings } from './auditCosts';
import './audit.css';
import './pointSummary.css';
import { useIsMobile } from '../../shared/hooks/useIsMobile';
import { useSheetAudit } from '../../shared/hooks/usePLValidation';
import { useCalculatedPP } from '../../shared/hooks/useCalculatedPP';
import { AbilitiesPanel } from './AbilitiesPanel';
import { DefensesPanel } from './DefensesPanel';
import { SkillsPanel } from './SkillsPanel';
import { AdvantagesPanel } from './AdvantagesPanel';
import { PowersList } from './PowersList';
import { ComplicationsPanel } from './ComplicationsPanel';
import { HeaderPanel } from './HeaderPanel';
import { OffensePanel } from './OffensePanel';
import { ResourcesPanel } from './ResourcesPanel';
import { PPLogPanel } from './PPLogPanel';
import { PlayProvider } from './PlayProvider';
import { ConditionsPanel } from './ConditionsPanel';
import { NotesPanel } from './NotesPanel';
import { useTranslation } from 'react-i18next';
import type { ResourceEditTarget } from '../../shared/lib/resourcePowers';
import type { ResourceType } from '../../entities/types';

export function SheetView({
  explicit, editor,
  onEditResource,
  onCreateResource,
}: {
  explicit?: boolean;
  editor?: {
    included: Section[];
    header: (review:()=>void, count:number)=>ReactNode;
    extras: ReactNode;
  };
  onEditResource: (target: ResourceEditTarget) => void;
  onCreateResource: (type: ResourceType) => void;
}) {
  useViewPosition('page', explicit);
  const { t } = useTranslation();
  const [tab, setTab] = useState<AuditTab>();
  const audit = useSheetAudit();
  const { character } = useActiveCharacter();
  const resources = useResourcesStore((s) => s.resources);
  const enabled = useValidationRules().enforceAlternateEffectCap;
  const pp = useCalculatedPP();

  const alternates = allAlternateWarnings(character, resources, pp, enabled);
  const alerts = auditWarnings(audit, pp, alternates, character, t);
  const pct = pp.totalAvailable > 0 ? Math.min(100, (pp.totalSpent / pp.totalAvailable) * 100) : 0;
  const isOver = pp.isOverBudget;
  const mobile = useIsMobile();
  const progress = (
    <div
      className="pp-progress-bar"
      data-unlimited={!pp.isBudgetEnforced}
      data-over={pp.isBudgetEnforced && isOver}
    >
      <div
        className="pp-progress-fill"
        style={{ width: pp.isBudgetEnforced && !isOver ? `${Math.max(0, pct)}%` : '100%' }}
        data-over={pp.isBudgetEnforced && isOver}
        data-unlimited={!pp.isBudgetEnforced}
      />
    </div>
  );

  function section(id: Section, children: ReactNode) {
    if (!editor) return children;
    return editor.included.includes(id) ? <div tabIndex={-1} data-arch-section={id}>{children}</div> : null;
  }
  return (
    <PlayProvider editor={!!editor}>
    <div className="sheet">
      {editor ? editor.header(()=>setTab('overview'),alerts.length) : <HeaderPanel review={setTab} count={alerts.length} />}
      {tab && createPortal(
        <SheetAudit
          checks={audit.checks}
          pp={pp}
          tab={tab}
          setTab={setTab}
          close={() => setTab(undefined)}
          alerts={alerts}
        />,
        document.body,
      )}
      {!editor && <>
        <AuditToast alerts={alerts} suppressed={Boolean(tab)} onReview={() => setTab('overview')} />
        <PPLogPanel />
      </>}
      {!editor && <OffensePanel />}
      {!editor && <ConditionsPanel />}
      {section('abilities', <AbilitiesPanel cost={pp.abilitiesCost} />)}
      {section('defenses', <DefensesPanel cost={pp.defensesCost} />)}
      {section('skills', <SkillsPanel cost={pp.skillsCost} />)}
      {section('advantages', <AdvantagesPanel cost={pp.advantagesCost} />)}
      {section('powers', <PowersList />)}
      {!editor && <ComplicationsPanel />}
      {section('resources', <ResourcesPanel onEditResource={onEditResource} onCreateResource={onCreateResource} />)}
      {editor && section('attacks', <OffensePanel />)}
      {editor && section('complications', <ComplicationsPanel />)}
      {section('notes', <NotesPanel />)}
      {editor?.extras}

      {/* PP Summary Footer */}
      <div
        className="pp-summary-footer"
        data-unlimited={!pp.isBudgetEnforced}
        data-over={pp.isBudgetEnforced && isOver}
      >
        <div className="pp-summary-item">
          <span className="pp-summary-label">{t('summary.abilities')}</span>
          <span className="pp-summary-value">{pp.abilitiesCost}</span>
        </div>
        <div className="pp-summary-item">
          <span className="pp-summary-label">{t('summary.defenses')}</span>
          <span className="pp-summary-value">{pp.defensesCost}</span>
        </div>
        <div className="pp-summary-item">
          <span className="pp-summary-label">{t('summary.skills')}</span>
          <span className="pp-summary-value">{pp.skillsCost}</span>
        </div>
        <div className="pp-summary-item">
          <span className="pp-summary-label">{t('summary.advantages')}</span>
          <span className="pp-summary-value">{pp.advantagesCost}</span>
        </div>
        <div className="pp-summary-item">
          <span className="pp-summary-label">{t('summary.powers')}</span>
          <span className="pp-summary-value">{pp.powersCost}</span>
        </div>
        <div className="pp-summary-budget">
          <div className="pp-summary-item">
            <span className="pp-summary-label">{t('summary.totalSpent')}</span>
            <span
              className={`pp-summary-value ${pp.isBudgetEnforced && isOver ? 'pp-summary-value--error' : 'pp-summary-value--primary'}`}
            >
              {pp.totalSpent}
              {mobile && <small>{pp.isBudgetEnforced ? ` / ${pp.totalAvailable} PP` : ' PP'}</small>}
            </span>
          </div>
          <div className="pp-summary-item">
            <span className="pp-summary-label">{t('summary.remaining')}</span>
            <span
              className={`pp-summary-value pp-summary-morph ${
                !pp.isBudgetEnforced
                  ? 'pp-summary-value--primary'
                  : isOver
                    ? 'pp-summary-value--error'
                    : 'pp-summary-value--success'
              }`}
            >
              <span className="pp-summary-num" aria-hidden={!pp.isBudgetEnforced}>
                {mobile ? t(isOver ? 'audit.excess' : 'summary.left', { value: Math.abs(pp.remaining) }) : pp.remaining}
              </span>
              <span
                className="pp-summary-infinity"
                role="img"
                aria-label={t('audit.unlimited')}
                aria-hidden={pp.isBudgetEnforced}
              >
                <svg viewBox="0 0 28 16" width="24" height="14" fill="none" aria-hidden="true">
                  <path
                    d="M14 8 C10.8 2.4 4.5 2.4 4.5 8 S10.8 13.6 14 8 S23.5 2.4 23.5 8 S17.2 13.6 14 8"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </span>
          </div>
        </div>
        {mobile && progress}
      </div>

      {!mobile && progress}

      <style>{`
        .sheet {
          display: flex;
          flex-direction: column;
          gap: var(--s-lg);
          padding-bottom: var(--s-3xl);
          animation: fadeIn 0.3s ease;
        }

        /* Mobile responsive layout */
        @media (max-width: 768px) {
          .sheet {
            gap: var(--s-md);
            padding-bottom: var(--s-2xl);
          }
        }
      `}</style>
    </div>
    </PlayProvider>
  );
}
