import { useActiveCharacter } from '../../shared/hooks/useActiveCharacter';
import { auditWarnings } from './auditWarnings';
import { AuditToast } from './AuditToast';
import { useState } from 'react';
import { useAppStore } from '../../store/appStore';
import { useResourcesStore } from '../../store/resourcesStore';
import { getActiveValidationRules } from '../../shared/lib/validationRules';
import { SheetAudit, type AuditTab } from './SheetAudit';
import { allAlternateWarnings } from './auditCosts';
import './audit.css';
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
import { ConditionsPanel } from './ConditionsPanel';
import { NotesPanel } from './NotesPanel';
import { useTranslation } from 'react-i18next';
import type { ResourceEditTarget } from '../../shared/lib/resourcePowers';
import type { ResourceType } from '../../entities/types';

export function SheetView({
  onEditResource,
  onCreateResource,
}: {
  onEditResource: (target: ResourceEditTarget) => void;
  onCreateResource: (type: ResourceType) => void;
}) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<AuditTab>();
  const audit = useSheetAudit();
  const { character } = useActiveCharacter();
  const resources = useResourcesStore((s) => s.resources);
  const enabled = useAppStore((s) => getActiveValidationRules(s.validationRules).enforceAlternateEffectCap);
  const pp = useCalculatedPP();

  const alternates = allAlternateWarnings(character, resources, pp, enabled);
  const alerts = auditWarnings(audit, pp, alternates, character, t);
  const pct = pp.totalAvailable > 0 ? Math.min(100, (pp.totalSpent / pp.totalAvailable) * 100) : 0;
  const isOver = pp.isOverBudget;

  return (
    <div className="sheet">
      <HeaderPanel review={setTab} count={alerts.length} />
      {tab && (
        <SheetAudit
          checks={audit.checks}
          pp={pp}
          tab={tab}
          setTab={setTab}
          close={() => setTab(undefined)}
          alerts={alerts}
        />
      )}
      <AuditToast alerts={alerts} suppressed={Boolean(tab)} onReview={() => setTab('overview')} />
      <PPLogPanel />
      <OffensePanel />
      <ConditionsPanel />
      <AbilitiesPanel cost={pp.abilitiesCost} />
      <DefensesPanel cost={pp.defensesCost} />
      <SkillsPanel cost={pp.skillsCost} />
      <AdvantagesPanel cost={pp.advantagesCost} />
      <PowersList />
      <ComplicationsPanel />
      <ResourcesPanel onEditResource={onEditResource} onCreateResource={onCreateResource} />
      <NotesPanel />

      {/* PP Summary Footer */}
      <div className="pp-summary-footer">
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
        <div className="pp-summary-item">
          <span className="pp-summary-label">{t('summary.totalSpent')}</span>
          <span
            className={`pp-summary-value ${pp.isBudgetEnforced && isOver ? 'pp-summary-value--error' : 'pp-summary-value--primary'}`}
          >
            {pp.totalSpent}
          </span>
        </div>
        <div className="pp-summary-item">
          <span className="pp-summary-label">{t('summary.remaining')}</span>
          <span
            className={`pp-summary-value ${pp.isBudgetEnforced && isOver ? 'pp-summary-value--error' : 'pp-summary-value--success'}`}
          >
            {pp.isBudgetEnforced ? pp.remaining : <span className="infinity-symbol">∞</span>}
          </span>
        </div>
      </div>

      <div className="pp-progress-bar">
        <div
          className={`pp-progress-fill ${!pp.isBudgetEnforced ? 'pp-progress-fill--limitless' : ''}`}
          style={{ width: pp.isBudgetEnforced ? `${Math.min(100, pct)}%` : '100%' }}
          data-over={pp.isBudgetEnforced && isOver}
        />
      </div>

      <style>{`
        .sheet {
          display: flex;
          flex-direction: column;
          gap: var(--s-lg);
          padding-bottom: var(--s-3xl);
          animation: fadeIn 0.3s ease;
        }
        @keyframes pulse-glow {
          0%, 100% { opacity: 0.8; text-shadow: 0 0 8px rgba(var(--c-primary-rgb), 0.4); }
          50% { opacity: 1; text-shadow: 0 0 16px rgba(var(--c-primary-rgb), 0.8); }
        }
        .infinity-symbol {
          display: inline-block;
          animation: pulse-glow 2s ease-in-out infinite;
          color: var(--c-primary);
          font-weight: bold;
        }
        .pp-progress-fill--limitless {
          animation: pulse-glow-bar 2s ease-in-out infinite;
        }
        @keyframes pulse-glow-bar {
          0%, 100% { opacity: 0.8; }
          50% { opacity: 1; }
        }

        /* Mobile responsive layout */
        @media (max-width: 768px) {
          .sheet {
            gap: var(--s-md);
            padding-bottom: var(--s-2xl);
          }
          .pp-summary-footer {
            flex-wrap: wrap;
            gap: var(--s-xs);
          }
          .pp-summary-item {
            flex: 1 1 calc(50% - var(--s-xs));
            min-width: 120px;
          }
        }
      `}</style>
    </div>
  );
}
