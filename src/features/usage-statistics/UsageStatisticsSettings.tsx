import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppStore } from '../../store/appStore';
import { analyticsEnabledAtStartup } from './startup';
import { ChartColumn, ExternalLink, LockKeyhole, ShieldCheck } from 'lucide-react';

export function UsageStatisticsSettings() {
  const { t } = useTranslation();
  const id = useId();
  const enabled = useAppStore((s) => s.analyticsEnabled !== false);
  const setEnabled = useAppStore((s) => s.setAnalyticsEnabled);
  const pending = enabled !== analyticsEnabledAtStartup;

  return (
    <>
      <label className="cfg-summary cfg-switch desktop-settings__toggle">
        <ChartColumn size={18} />
        <div>
          <b>{t('analytics.allow')}</b>
          <small>{t('cfg.analyticsScope')}</small>
        </div>
        <input
          type="checkbox"
          role="switch"
          checked={enabled}
          aria-describedby={pending ? id : undefined}
          onChange={(event) => setEnabled(event.target.checked)}
        />
      </label>
      {pending && (
        <p className="cfg-note" id={id} role="status">
          {t('analytics.pending')}
        </p>
      )}
      <section className="cfg-group cfg-options">
        <h3>
          <ShieldCheck size={16} />
          {t('cfg.protection')}
        </h3>
        <p className="cfg-note">{t('cfg.privateHint')}</p>
        <a
          className="cfg-action"
          href="https://www.cloudflare.com/trust-hub/gdpr/"
          target="_blank"
          rel="noopener noreferrer"
        >
          <LockKeyhole size={16} />
          {t('analytics.privacy')}
          <ExternalLink size={15} />
        </a>
      </section>
    </>
  );
}
