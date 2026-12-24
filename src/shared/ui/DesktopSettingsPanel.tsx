import { useId, type ReactNode, type Ref } from 'react';
import { ChevronDown, Download, Trash2, Upload } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { UsageStatisticsSettings } from '../../features/usage-statistics/UsageStatisticsSettings';
import { useAppStore } from '../../store/appStore';
import { DEFAULT_VALIDATION_RULES } from '../lib/validationRules';
import { SettingsFeedbackFooter } from './FeedbackLink';
import './desktopSettingsPanel.css';

const ruleKeys = [
  'enforcePLLimits', 'enforcePPBudget', 'enforceMinimumAbilityScore',
  'enforceAlternateEffectCap', 'enforceEquipmentPPLimit', 'enforceDuplicateModifiers',
  'enforceTrainedOnlySkills', 'enforceAfflictionProgression',
] as const;

function SettingsSwitch({ label, checked, onChange, hint, disabled }: {
  label: string;
  checked: boolean;
  onChange: () => void;
  hint?: string;
  disabled?: boolean;
}) {
  return <label className="desktop-settings__row desktop-settings__toggle">
    <span>{label}</span>
    <input type="checkbox" role="switch" checked={checked} onChange={onChange} disabled={disabled} title={hint} />
  </label>;
}

export function DesktopSettingsPanel({
  themeControl, languageControl, campaignMode, canChangeCampaign, onCampaign,
  onBackup, onExportDraft, onImportDraft, onClearDraft, onClose, id, panelRef,
}: {
  themeControl: ReactNode;
  languageControl: ReactNode;
  campaignMode: boolean;
  canChangeCampaign: boolean;
  onCampaign: () => void;
  onBackup?: () => void;
  onExportDraft: () => void;
  onImportDraft: () => void;
  onClearDraft: () => void;
  onClose: () => void;
  id: string;
  panelRef?: Ref<HTMLElement>;
}) {
  const { t } = useTranslation();
  const headingId = useId();
  const rules = useAppStore(state => state.validationRules);
  const setRules = useAppStore(state => state.setValidationRules);
  const legacyPdf = useAppStore(state => state.useLegacyPdfExporter);
  const setLegacyPdf = useAppStore(state => state.setUseLegacyPdfExporter);
  const absentAbilities = Boolean(rules?.enforceAbsentAbilityRestrictions || rules?.enforceSkillAbilityRequirements);
  const isEnabled = (key: typeof ruleKeys[number]) => rules?.[key] ?? DEFAULT_VALIDATION_RULES[key];
  const activeCount = ruleKeys.filter(isEnabled).length + Number(absentAbilities);

  return <section ref={panelRef} className="desktop-settings" id={id} aria-labelledby={headingId} onKeyDown={event => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    event.stopPropagation();
    onClose();
  }}>
    <h2 id={headingId} className="desktop-settings__title">{t('menu.settings')}</h2>

    <div className="desktop-settings__section">
      <h3>{t('menu.settings.appearance')}</h3>
      <div className="desktop-settings__row"><span>{t('menu.theme')}</span>{themeControl}</div>
      <div className="desktop-settings__row"><span>{t('menu.language')}</span>{languageControl}</div>
    </div>

    <div className="desktop-settings__section">
      <h3>{t('menu.settings.game')}</h3>
      <SettingsSwitch label={t('menu.campaignMode')} checked={campaignMode} onChange={onCampaign} disabled={!canChangeCampaign} />
      <p className="field-description">{t('menu.campaignMode.hint')}</p>
      <details className="desktop-settings__rules">
        <summary>
          <span>{t('menu.validationRules')}</span>
          <span className="desktop-settings__count">{t('menu.settings.activeRules', { active: activeCount, total: ruleKeys.length + 1 })}</span>
          <ChevronDown size={16} aria-hidden="true" />
        </summary>
        <div className="desktop-settings__rule-list">
          {ruleKeys.map(key => (
            <SettingsSwitch key={key} label={t(`menu.validationRules.${key}`)} checked={isEnabled(key)}
              onChange={() => setRules({ [key]: !isEnabled(key) })}
              hint={key === 'enforceTrainedOnlySkills' ? t('menu.validationRules.trainingHint') : undefined} />
          ))}
          <SettingsSwitch label={t('menu.validationRules.absentAbilityWarnings')} checked={absentAbilities}
            onChange={() => setRules({ enforceAbsentAbilityRestrictions: !absentAbilities, enforceSkillAbilityRequirements: !absentAbilities })} />
        </div>
      </details>
    </div>

    <div className="desktop-settings__section">
      <h3>{t('menu.settings.exportData')}</h3>
      <label className="desktop-settings__row">
        <span>{t('menu.pdfExporter')}</span>
        <select className="app-select" value={legacyPdf ? 'legacy' : 'current'} onChange={event => setLegacyPdf(event.target.value === 'legacy')}>
          <option value="current">{t('menu.settings.pdfCurrent')}</option>
          <option value="legacy">{t('menu.settings.pdfLegacy')}</option>
        </select>
      </label>
      <div className="desktop-settings__draft-actions">
        <button type="button" onClick={onExportDraft}><Download size={15} />{t('transfer.export')}</button>
        <button type="button" onClick={onBackup ?? onExportDraft}><Download size={15} />{t('transfer.backup')}</button>
        <button type="button" onClick={onImportDraft}><Upload size={15} />{t('transfer.import')}</button>
      </div>
      <p className="field-description">{t('transfer.hint')}</p>
      <button className="desktop-settings__danger" type="button" onClick={onClearDraft}><Trash2 size={15} />{t('draft.clearAction')}</button>
    </div>

    <div className="desktop-settings__section">
      <h3>{t('menu.settings.privacy')}</h3>
      <UsageStatisticsSettings description={t('menu.settings.analyticsDescription')} />
    </div>
    <SettingsFeedbackFooter />
  </section>;
}
