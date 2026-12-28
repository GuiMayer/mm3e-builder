import { useId, useRef, useState, type ReactNode } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Database,
  Info,
  Palette,
  Settings,
  SlidersHorizontal,
  LockKeyhole,
  X,
  Archive,
  FileText,
  ExternalLink,
  History,
  CodeXml,
  Globe,
  Mail,
  Download,
  Trash2,
  Upload,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { UsageStatisticsSettings } from '../../features/usage-statistics/UsageStatisticsSettings';
import { useAppStore } from '../../store/appStore';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { useCharactersStore } from '../../store/charactersStore';
import { useCalculatedPP } from '../hooks/useCalculatedPP';
import { CharacterAvatar } from '../../features/character-roster/CharacterAvatar';
import { RuleEditor } from './RuleEditor';
import { campaignInitialPP } from '../lib/campaign';
import { FeedbackLink } from './FeedbackLink';
import './desktopSettingsPanel.css';

const pages = {
  sheet: [ShieldCheck, 'menu.validationRules'],
  campaign: [BookOpen, 'menu.campaignMode'],
  defaults: [SlidersHorizontal, 'cfg.defaults'],
  appearance: [Palette, 'menu.settings.appearance'],
  data: [Database, 'menu.settings.exportData'],
  privacy: [LockKeyhole, 'menu.settings.privacy'],
  about: [Info, 'cfg.about'],
} as const;
type Page = keyof typeof pages;

export function DesktopSettingsPanel({
  themeControl,
  languageControl,
  campaignMode,
  canChangeCampaign,
  onCampaign,
  onBackup,
  onExportDraft,
  onImportDraft,
  onClearDraft,
  onClose,
  onChooseCharacter,
  id,
  tabId = null,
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
  onChooseCharacter?: () => void;
  id: string;
  tabId?: string | null;
}) {
  const { t } = useTranslation();
  const headingId = useId();
  const panel = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useDialogFocus(panel, true, onClose);
  const character = useCharactersStore((s) => s.tabs.find((tab) => tab.id === tabId)?.character);
  const pp = useCalculatedPP();
  const legacyPdf = useAppStore((state) => state.useLegacyPdfExporter);
  const setLegacyPdf = useAppStore((state) => state.setUseLegacyPdfExporter);
  const [current, setPage] = useState<Page>('sheet');
  const [menu, setMenu] = useState(false);
  const [hasNavigated, setHasNavigated] = useState(false);
  const page = !character && (current === 'sheet' || current === 'campaign') ? 'defaults' : current;
  const title = t(pages[page][1]);
  const choose = (next: Page) => {
    if (menu || next !== page) setHasNavigated(true);
    setPage(next);
    setMenu(false);
    requestAnimationFrame(() => {
      const target = heading.current?.getClientRects().length
        ? heading.current
        : panel.current?.querySelector<HTMLElement>('.cfg-top h2');
      target?.focus({ preventScroll: true });
    });
  };
  const link = (key: Page) => {
    const [Icon, label] = pages[key];
    return (
      <button
        key={key}
        type="button"
        data-page={key}
        aria-current={page === key ? 'page' : undefined}
        onClick={() => choose(key)}
      >
        <Icon size={17} />
        {t(label)}
      </button>
    );
  };
  const profile = character && (
    <button type="button" className="cfg-profile cfg-profile-select" onClick={onChooseCharacter} aria-label={t('roster.title')}>
      <CharacterAvatar
        variant="list"
        name={character.header.name}
        characterId={character.characterId}
        portraitUrl={character.header.portraitUrl}
        portraitFit={character.header.portraitFit}
      />
      <div>
        <b>{character.header.name || t('resources.unnamed')}</b>
        <small>
          {t('cfg.level')} {character.header.powerLevel} · {pp.totalSpent}{' '}
          {pp.isBudgetEnforced ? '/ ' + pp.totalAvailable + ' PP' : 'PP · ∞'}
        </small>
      </div>
      <ChevronRight size={16} />
    </button>
  );
  return (
    <div
      className="cfg-overlay"
      onClick={(e) => {
        if (e.currentTarget === e.target) onClose();
      }}
    >
      <section
        ref={panel}
        className="desktop-settings"
        id={id}
        data-menu={menu}
        data-navigated={hasNavigated}
        data-mm-modal
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        tabIndex={-1}
      >
        <header className="cfg-top">
          {!menu && (
            <button
              className="cfg-back"
              aria-label={t('menu.settings')}
              onClick={() => {
                setMenu(true);
                requestAnimationFrame(() =>
                  panel.current?.querySelector<HTMLButtonElement>('nav [aria-current]')?.focus(),
                );
              }}
            >
              <ChevronLeft size={21} />
            </button>
          )}
          <Settings size={20} />
          <h2 id={headingId} tabIndex={-1}>
            <span className="cfg-wide">{t('menu.settings')}</span>
            <span className="cfg-mobile">{menu ? t('menu.settings') : title}</span>
          </h2>
          <button aria-label={t('common.close')} onClick={onClose}>
            <X size={20} />
          </button>
        </header>
        <div className="cfg-body">
          <nav aria-label={t('menu.settings')}>
            {character && (
              <>
                {profile}
                <h3>{t('cfg.sheet')}</h3>
                {link('campaign')}
                {link('sheet')}
              </>
            )}
            <h3>{t('cfg.app')}</h3>
            {link('defaults')}
            {link('appearance')}
            {link('data')}
            {link('privacy')}
            {link('about')}
          </nav>
          <div className="cfg-page" key={page}>
            <h2 tabIndex={-1} ref={heading}>
              {title}
            </h2>
            {(page === 'sheet' || page === 'campaign') && <div className="cfg-mobile">{profile}</div>}
            {(page === 'sheet' || page === 'defaults') && (
              <RuleEditor tabId={page === 'defaults' ? null : tabId} />
            )}
            {page === 'sheet' && (
              <button className="cfg-link" onClick={() => choose('defaults')}>
                <SlidersHorizontal size={16} />
                {t('cfg.defaults')}
                <ChevronRight size={16} />
              </button>
            )}
            {page === 'appearance' && (
              <>
                <section className="cfg-group cfg-options">
                  <h3>
                    <Palette size={16} />
                    {t('menu.theme')}
                  </h3>
                  {themeControl}
                </section>
                <section className="cfg-group cfg-options">
                  <h3>
                    <Globe size={16} />
                    {t('menu.language')}
                  </h3>
                  {languageControl}
                </section>
              </>
            )}
            {page === 'campaign' && character && (
              <>
                <label className="cfg-summary cfg-switch desktop-settings__toggle">
                  <BookOpen size={18} />
                  <div>
                    <b>{t('cfg.campaignSwitch')}</b>
                    <small>{t('cfg.sheetOnly', { name: character.header.name || t('resources.unnamed') })}</small>
                  </div>
                  <input
                    type="checkbox"
                    role="switch"
                    checked={campaignMode}
                    onChange={onCampaign}
                    disabled={!canChangeCampaign}
                  />
                </label>
                <section className="cfg-group cfg-options">
                  <h3>
                    <Database size={16} />
                    {t('cfg.budget')}
                  </h3>
                  <dl className="cfg-stats">
                    {campaignMode ? (
                      <>
                        <div>
                          <dt>{t('campaign.initialPP')}</dt>
                          <dd>{campaignInitialPP(character)} PP</dd>
                        </div>
                        <div>
                          <dt>{t('campaign.adjustments')}</dt>
                          <dd>{pp.totalAvailable - campaignInitialPP(character)} PP</dd>
                        </div>
                      </>
                    ) : (
                      <div>
                        <dt>{t('campaign.standardPP')}</dt>
                        <dd>
                          {t('cfg.level')} {character.header.powerLevel} × 15
                        </dd>
                      </div>
                    )}
                    <div>
                      <dt>{t('cfg.totalBudget')}</dt>
                      <dd>{pp.isBudgetEnforced ? pp.totalAvailable + ' PP' : '∞'}</dd>
                    </div>
                    <div>
                      <dt>{t('campaign.spent')}</dt>
                      <dd>{pp.totalSpent} PP</dd>
                    </div>
                  </dl>
                  {!pp.isBudgetEnforced && (
                    <button className="cfg-action" onClick={() => choose('sheet')}>
                      <ShieldCheck size={17} />
                      {t('campaign.validationOff')}
                      <ChevronRight size={16} />
                    </button>
                  )}
                  <p className="cfg-note">{t('menu.campaignMode.hint')}</p>
                </section>
              </>
            )}
            {page === 'data' && (
              <>
                <button className="cfg-summary cfg-action" type="button" onClick={onBackup ?? onExportDraft}>
                  <Archive size={19} />
                  <div>
                    <b>{t('transfer.backup')}</b>
                    <small>{t('cfg.backupHint')}</small>
                  </div>
                  <ChevronRight size={17} />
                </button>
                <section className="cfg-group cfg-options">
                  <h3>
                    <Database size={16} />
                    {t('cfg.transfer')}
                  </h3>
                  <button className="cfg-action" type="button" onClick={onExportDraft}>
                    <Download size={17} />
                    <div>
                      <b>{t('transfer.export')}</b>
                      <small>{t('cfg.exportHint')}</small>
                    </div>
                    <ChevronRight size={16} />
                  </button>
                  <button className="cfg-action" type="button" onClick={onImportDraft}>
                    <Upload size={17} />
                    <div>
                      <b>{t('transfer.import')}</b>
                      <small>{t('cfg.importHint')}</small>
                    </div>
                    <ChevronRight size={16} />
                  </button>
                </section>
                <section className="cfg-group cfg-options">
                  <h3>
                    <FileText size={16} />
                    {t('menu.pdfExporter')}
                  </h3>
                  <div className="cfg-choices" role="group" aria-label={t('menu.pdfExporter')}>
                    {[false, true].map((legacy) => (
                      <button
                        key={String(legacy)}
                        aria-pressed={legacyPdf === legacy}
                        onClick={() => setLegacyPdf(legacy)}
                      >
                        {legacy ? t('menu.settings.pdfLegacy') : t('menu.settings.pdfCurrent')}
                      </button>
                    ))}
                  </div>
                </section>
                <button className="cfg-action cfg-delete" type="button" onClick={onClearDraft}>
                  <Trash2 size={17} />
                  <div>
                    <b>{t('draft.clearTitle')}</b>
                    <small>{t('cfg.deleteHint')}</small>
                  </div>
                  <ChevronRight size={16} />
                </button>
              </>
            )}
            {page === 'privacy' && <UsageStatisticsSettings />}
            {page === 'about' && (
              <>
                <div className="cfg-summary">
                  <ShieldCheck size={20} />
                  <div>
                    <b>{t('app.title')}</b>
                    <small>{t('feedback.version', { version: __APP_VERSION__ })}</small>
                  </div>
                </div>
                <section className="cfg-group cfg-options">
                  <h3>
                    <Mail size={16} />
                    {t('cfg.contact')}
                  </h3>
                  <FeedbackLink />
                  <p className="cfg-note">{t('cfg.mailHint')}</p>
                </section>
                <section className="cfg-group cfg-options">
                  <h3>
                    <Info size={16} />
                    {t('cfg.project')}
                  </h3>
                  <a
                    className="cfg-action"
                    target="_blank"
                    rel="noopener"
                    href="https://github.com/GuiMayer/mm3e-builder/blob/main/CHANGELOG.md"
                  >
                    <History size={17} />
                    {t('cfg.changes')}
                    <ExternalLink size={15} />
                  </a>
                  <a
                    className="cfg-action"
                    target="_blank"
                    rel="noopener"
                    href="https://github.com/GuiMayer/mm3e-builder"
                  >
                    <CodeXml size={17} />
                    GitHub
                    <ExternalLink size={15} />
                  </a>
                </section>
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
