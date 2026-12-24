import { ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useCalculatedPP } from '../../shared/hooks/useCalculatedPP';
import './powerPointReview.css';

export function PowerPointReview({ warnings, onReview }: { warnings: number; onReview: () => void }) {
  const { t } = useTranslation();
  const { totalSpent, totalAvailable, remaining, isBudgetEnforced, isOverBudget } = useCalculatedPP();
  const unlimited = !isBudgetEnforced;
  const percent = totalAvailable > 0 ? Math.round((100 * totalSpent) / totalAvailable) : null;
  const fill = unlimited || isOverBudget ? 100 : Math.min(100, Math.max(0, percent ?? 0));
  const balance = t(remaining < 0 ? 'audit.excess' : 'audit.available', { value: Math.abs(remaining) });
  const budget = unlimited ? t('audit.unlimited') : `/ ${totalAvailable} PP · ${balance}`;
  const label = [t('audit.title'), `${totalSpent} ${unlimited ? 'PP · ' : ''}${budget}`];
  if (warnings) label.push(`${t('audit.alerts')} · ${warnings}`);

  return (
    <button
      type="button"
      className="pp-review"
      data-unlimited={unlimited}
      data-over={isOverBudget}
      title={t('audit.title')}
      aria-label={label.join(' · ')}
      aria-haspopup="dialog"
      onClick={onReview}
    >
      <span className="pp-dial" aria-hidden="true">
        <svg viewBox="0 0 48 48" width="48" height="48" fill="none">
          <circle className="pp-track" cx="24" cy="24" r="21" strokeWidth="4" />
          <circle className="pp-meter" cx="24" cy="24" r="21" pathLength="100" strokeDasharray="100"
            strokeDashoffset={100 - fill} strokeLinecap={fill ? 'round' : 'butt'} transform="rotate(-90 24 24)" />
          <path className="pp-infinity" d="M24 24 C20 17 13 17 13 24 S20 31 24 24 S35 17 35 24 S28 31 24 24"
            strokeWidth="2.5" strokeLinecap="round" />
        </svg>
        <span className="pp-percent">{percent === null ? '—' : percent + '%'}</span>
      </span>
      <span className="pp-values" aria-hidden="true">
        <span className="pp-amount">
          <strong>{totalSpent}</strong>
          <span className="pp-limit"><span>/ {totalAvailable}</span></span>
          PP
        </span>
        <span className="pp-balance"><span>{balance}</span></span>
      </span>
      <span className="pp-review-end" aria-hidden="true">
        {warnings > 0 && <span>{warnings}</span>}
        <ChevronRight size={17} />
      </span>
    </button>
  );
}
