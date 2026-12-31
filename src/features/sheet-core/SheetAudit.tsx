import { useSheetResources } from '../../store/sheetScope';
import { SlidersHorizontal } from 'lucide-react';
import { SheetRulesDialog } from '../../shared/ui/RuleEditor';
import { useState } from 'react';
import { ArrowUpRight, ChevronRight, CircleCheck, TriangleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Modal } from '../../shared/ui/Modal';
import { useActiveCharacter } from '../../shared/hooks/useActiveCharacter';
import { useLocalizedData } from '../../shared/hooks/useLocalizedData';
import { ADVANTAGE_DEFS, SKILL_DEFS } from '../../entities/gameDataLoaders';
import { getPowerSources, resolveVariableReserves } from '../../shared/lib/powerUsage';
import type { useCalculatedPP } from '../../shared/hooks/useCalculatedPP';
import type { LimitCheck, useSheetAudit } from '../../shared/hooks/usePLValidation';
import { checkLabel, type AuditWarning } from './auditWarnings';
import { auditCosts } from './auditCosts';
import { PowerPrice, type PriceDetail } from './PowerPrice';

const tabs = ['overview', 'limits', 'costs'] as const;
export type AuditTab = (typeof tabs)[number];
function actual(check: LimitCheck) {
  return check.terms.reduce((a, b) => a + b, 0);
}

export function SheetAudit({
  tab,
  setTab,
  close,
  pp,
  checks,
  alerts,
}: Pick<ReturnType<typeof useSheetAudit>, 'checks'> & {
  tab: AuditTab;
  setTab: (tab: AuditTab) => void;
  close: () => void;
  pp: ReturnType<typeof useCalculatedPP>;
  alerts: AuditWarning[];
}) {
  const { t, i18n } = useTranslation();
  const { character: c, characterId } = useActiveCharacter();
  const [showRules,setShowRules] = useState(false);
  const resources = useSheetResources((s) => s.resources);
  const skills = useLocalizedData(SKILL_DEFS);
  const advantages = useLocalizedData(ADVANTAGE_DEFS);
  const [detail, setDetail] = useState<PriceDetail>();
  const [selected, select] = useState<LimitCheck>();

  const available = pp.isBudgetEnforced ? pp.totalAvailable : '∞';
  const progress =
    pp.totalAvailable > 0
      ? Math.max(0, Math.min(100, (100 * pp.totalSpent) / pp.totalAvailable))
      : pp.totalSpent > 0
        ? 100
        : 0;
  function jump(target: string, group: string) {
    const root = document.querySelector('.arch-sheet') ?? document;
    if (group === 'targeted' && !root.querySelector('[data-audit="' + CSS.escape(target) + '"]'))
      root.querySelector<HTMLButtonElement>('[data-effect-filter="all"]')?.click();
    close();
    requestAnimationFrame(() => {
      const find = (id: string) => root.querySelector<HTMLElement>('[data-audit="' + CSS.escape(id) + '"]');
      const node = find(target) ?? find(group);
      if (!node) return;
      node.tabIndex = -1;
      node.focus({ preventScroll: true });
      node.scrollIntoView({
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        block: 'center',
      });
      node.classList.add('audit-focus');
      setTimeout(() => node.classList.remove('audit-focus'), 1800);
    });
  }
  function showWarning(alert: AuditWarning) {
    switch (alert.kind) {
      case 'absent':
        return jump(alert.target, 'abilities');
      case 'limit':
        select(alert.check);
        return setTab('limits');
      case 'pp':
        return setTab('costs');
      case 'ep':
        return jump('resources', 'resources');
      case 'alternate':
        return setDetail(alert.detail);
    }
  }
  return (
    <div className="sheet-audit">
      <Modal isOpen compact title={t('audit.title') + ' · ' + c.header.name} onClose={close}>
        <button type="button" className="cfg-audit" onClick={()=>setShowRules(true)}><SlidersHorizontal size={15}/>{t('menu.validationRules')}</button>
        <div className="audit-switch">
          <i style={{ transform: 'translateX(' + tabs.indexOf(tab) * 100 + '%)' }} />
          {tabs.map((key) => (
            <button
              type="button"
              key={key}
              aria-pressed={key === tab}
              onClick={() => {
                select(undefined);
                setTab(key);
              }}
            >
              {t(`audit.${key}`)}
            </button>
          ))}
        </div>
        <div key={tab} className="audit-page">
          {tab === 'overview' && (
            <>
              <button className="audit-budget" onClick={() => setTab('costs')}>
                <span className="audit-line">
                  <span>{t('header.powerPoints')}</span>
                  <strong>
                    {pp.totalSpent} / {available} PP <ChevronRight size={15} />
                  </strong>
                </span>
                {pp.isBudgetEnforced && (
                  <>
                    <span className="audit-track">
                      <i style={{ width: progress + '%' }} />
                    </span>
                    <small>
                      {c.campaignMode
                        ? pp.totalAvailable - pp.ppEarned + ' + (' + pp.ppEarned + ')'
                        : c.header.powerLevel + ' × 15'}{' '}
                      = {available} PP · {t('summary.remaining')} {pp.remaining} PP
                    </small>
                  </>
                )}
              </button>
              <h3>
                {t('audit.alerts')} · {alerts.length}
              </h3>
              {alerts.length === 0 && (
                <p className="audit-line">
                  <CircleCheck size={16} />
                  {t('audit.clear')}
                </p>
              )}
              {alerts.map((alert) => (
                <button key={alert.id} className="audit-line audit-alert" onClick={() => showWarning(alert)}>
                  <TriangleAlert size={16} />
                  <span>{alert.label}</span>
                  <b>{alert.text}</b>
                  <ChevronRight size={15} />
                </button>
              ))}
              {checks.length > 0 && (
                <button className="audit-line audit-link" onClick={() => setTab('limits')}>
                  {t('audit.limits')} · {checks.length} {t('audit.checks')}
                  <ChevronRight size={16} />
                </button>
              )}
            </>
          )}
          {tab === 'limits' && (
            <>
              <p>{checks.length ? t('audit.margin') : t('audit.off')}</p>
              {(['defenses', 'targeted', 'skills', 'advantages'] as const).map((group) => {
                const rows = checks
                  .filter((check) => check.group === group)
                  .sort((a, b) => a.limit - actual(a) - (b.limit - actual(b)));
                if (!rows.length) return null;
                return (
                  <div key={group}>
                    <h3>{t(`${group}.title`)}</h3>
                    {rows.map((row, i) => {
                      const value = actual(row),
                        margin = row.limit - value;
                      return (
                        <details
                          key={i}
                          open={selected === row}
                          ref={(node) => {
                            if (node && row === selected) node.scrollIntoView({ block: 'nearest' });
                          }}
                        >
                          <summary tabIndex={0}>
                            <span>{checkLabel(row, t)}</span>
                            <b>
                              {value} / {row.limit}
                            </b>
                            <em className={margin < 0 ? 'over' : ''}>
                              {margin > 0 ? '+' : ''}
                              {margin}
                            </em>
                          </summary>
                          <div className="audit-inside">
                            {row.origin && <small>{row.origin}</small>}
                            <div>
                              {group === 'skills'
                                ? t('audit.skillTerms')
                                : group === 'targeted'
                                  ? t(row.terms.length === 2 ? 'audit.attack' : 'validation.resistedEffect')
                                  : t(row.rule)}
                            </div>
                            <strong>
                              {row.terms.length > 1 ? row.terms.join(' + ') + ' = ' : ''}
                              {value} {margin < 0 ? '>' : '≤'} {row.limit}
                            </strong>{' '}
                            {row.rule !== 'diagnostic.advLimit' && <>· {t('header.powerLevel')}
                            {group === 'skills'
                              ? ' + 10'
                              : group === 'advantages'
                                ? ' ÷ 2 ↓'
                                : row.terms.length === 2
                                  ? ' × 2'
                                  : ''}</>}
                            <button className="audit-link" onClick={() => jump(row.target, row.group)}>
                              {t('audit.jump')} <ArrowUpRight size={14} />
                            </button>
                          </div>
                        </details>
                      );
                    })}
                  </div>
                );
              })}
            </>
          )}
          {tab === 'costs' && (
            <>
              <div className="audit-line">
                <strong>{t('summary.totalSpent')}</strong>
                <b>
                  {pp.totalSpent} / {available} PP
                </b>
              </div>
              {auditCosts(c, resources, pp, t, skills, advantages).map((group) => {
                const ep = group.key === 'resources.characterTitle',
                  unit = ep ? 'EP' : 'PP';
                return (
                  <details key={group.key}>
                    <summary tabIndex={0}>
                      <span>{t(group.key)}</span>
                      {!ep && (
                        <span className="audit-track">
                          <i
                            style={{
                              width: Math.min(100, Math.max(0, (100 * group.total) / Math.max(1, pp.totalSpent))) + '%',
                            }}
                          />
                        </span>
                      )}
                      <b>
                        {group.total} {unit}
                      </b>
                    </summary>
                    {group.note && (
                      <p>
                        {group.note}
                        {ep && pp.isEquipmentEnforced
                          ? ' ' + pp.equipmentRanks + ' × 5 = ' + pp.equipmentEPLimit + ' EP'
                          : ''}
                      </p>
                    )}
                    {group.rows.map((r, i) => {
                      const content = (
                        <>
                          <span>{r.name}</span>
                          <small>{r.formula}</small>
                          <b>
                            {r.amount.toLocaleString(i18n.language)} {unit}
                          </b>
                        </>
                      );
                      return r.detail ? (
                        <button key={i} className="audit-line audit-link" onClick={() => setDetail(r.detail)}>
                          {content}
                          <ChevronRight size={14} />
                        </button>
                      ) : (
                        <div key={i} className="audit-line">
                          {content}
                        </div>
                      );
                    })}
                  </details>
                );
              })}
              {getPowerSources(c, resources).flatMap((source) =>
                resolveVariableReserves(source, c.powerUsage?.[source.key]).map((reserve) => (
                  <div key={source.key + reserve.component.id} className="audit-component">
                    <div className="audit-line">
                      <strong>
                        {source.power.name} ·{' '}
                        {String(reserve.component.fieldValues?.variable_name || t('audit.reserve'))}
                      </strong>
                      <b>
                        {reserve.spent} / {reserve.budget} PP
                      </b>
                    </div>
                    <small>
                      {reserve.active?.name || t('audit.inactive')} · {t('audit.included')}
                    </small>
                  </div>
                )),
              )}
            </>
          )}
        </div>
      </Modal>
      {showRules && characterId && <SheetRulesDialog tabId={characterId} close={()=>setShowRules(false)}/>}
      {detail && <PowerPrice {...detail} onClose={() => setDetail(undefined)} />}
    </div>
  );
}
