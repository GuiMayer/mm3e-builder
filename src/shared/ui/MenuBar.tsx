import { snapshotReviewPayload, applySnapshotReview } from '../lib/modifierSourceRecovery';
import { validateImportedReferences } from '../../services/character-file/validateImportedReferences';
import { clearPortraits } from '../../services/storage/portraitStorage';
import { lazy, Suspense, useState, useRef, useEffect, useLayoutEffect, useImperativeHandle, useId, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { AppView } from '../../app/App';

import './menuBar.css';
import { useAppStore } from '../../store/appStore';
import { useActiveCharacter } from '../hooks/useActiveCharacter';
import { useCharacterActions } from '../hooks/useCharacterActions';
import { useCalculatedPP } from '../hooks/useCalculatedPP';
import { useCharacterHistory } from '../hooks/useCharacterHistory';
import { useResourceHistory } from '../hooks/useResourceHistory';
import { useFileOperations } from '../hooks/useFileOperations';
import { useExcelExport } from '../hooks/useExcelExport';
import { MobileDrawer } from './MobileDrawer';
import { DesktopSettingsPanel } from './DesktopSettingsPanel';
import { FeedbackNotice } from './FeedbackNotice';
import { CharacterImportConflictDialog } from './CharacterImportConflictDialog';
import { ResourceImportConflictDialog } from './ResourceImportConflictDialog';
import { ThemeSelector } from './ThemeSelector';
import { PRESET_THEMES } from '../../features/themes/themeModel';
import { LanguageSelector } from './LanguageSelector';
import { useIsMobile } from '../hooks/useIsMobile';
import { ViewTabs } from './ViewTabs';
import { Settings, Download, Upload, Eraser, FileSpreadsheet, FileText, Loader2, Menu, Undo2, Redo2, ChevronsUpDown, Plus, Users } from 'lucide-react';
import { useTabSessionStore } from '../../features/sheet-core/tabSessionStore';
import i18n from '../../locales';
import { clearDraftMulti, I18nError } from '../../services/fileService';
import { useCharactersStore } from '../../store/charactersStore';
import { useAppDialog } from './appDialogContext';
import { parseDraftStorageSnapshot, restoreDraftStorageSnapshot } from '../../services/storage/draftUpdateBackup';
import { withImportedPortraits } from '../../services/portraitBundle';

const IMPORT_BACKUP_KEY = 'mm3e-draft-import-backup-v1';
const FEEDBACK_NOTICE_QUERY = '(min-width: 1101px) and (hover: hover) and (pointer: fine)';

function subscribeToFeedbackNoticeViewport(callback: () => void) {
  const query = window.matchMedia(FEEDBACK_NOTICE_QUERY);
  query.addEventListener('change', callback);
  return () => query.removeEventListener('change', callback);
}

const THEMES = [...PRESET_THEMES];

const CharacterRosterModal = lazy(() => import('../../features/character-roster/CharacterRosterModal').then(module => ({ default: module.CharacterRosterModal })));

// Display labels for each registered language.
// To add a new language: register it in src/locales/index.ts AND add a label here.
const LANGUAGE_LABELS: Record<string, string> = {
  en: 'English',
  'pt-BR': 'Português (BR)',
};

// Automatically derived from the languages registered in i18n —
// no manual LANGUAGES array to maintain.
const LANGUAGES = Object.keys(i18n.options.resources ?? {}).map((id) => ({
  id,
  label: LANGUAGE_LABELS[id] ?? id, // fallback to language code if no label
}));

import type { Request, Preset } from './TransferCenter';

interface MenuBarProps {
  onRestore?: () => void;
  transferRef?: React.Ref<{ open: (mode: 'models' | 'import') => void }>;
  rosterRef?: React.Ref<{ open: () => void }>;
  activeView: AppView;
  onViewChange: (v: AppView) => void;
  onExportPDF: () => void;
  isGeneratingPreview: boolean;
}

export function MenuBar({ onRestore, transferRef, rosterRef, activeView, onViewChange, onExportPDF, isGeneratingPreview }: MenuBarProps) {
  const { t, i18n: i18nInstance } = useTranslation();
  
  // Store
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);
  const useLegacyPdfExporter = useAppStore((s) => s.useLegacyPdfExporter);
  const { character, characterId, exists } = useActiveCharacter();
  const activeCharacterId = useCharactersStore((s) => s.activeCharacterId);
  const characterCount = useCharactersStore((s) => s.tabs.length);
  const hiddenTabIds = useTabSessionStore((s) => s.hiddenTabIds);
  const hasOpenCharacter = exists && characterId !== null && !hiddenTabIds.includes(characterId);
  const { setCampaignMode, resetCharacter } = useCharacterActions();
  const campaignMode = character.campaignMode ?? false;
  
  // Hooks
  const { totalSpent, totalAvailable, remaining, isBudgetEnforced } = useCalculatedPP();
  const characterHistory = useCharacterHistory(activeView === 'sheet', hasOpenCharacter);
  const resourceHistory = useResourceHistory(activeView === 'resources');
  const history = activeView === 'resources' ? resourceHistory : characterHistory;
  const {
    importCharacter,
    fileInputRef,
    pendingImport,
    isImporting,
    resourceConflicts,
    resolveResourceConflict,
    updateCharacterFromPendingImport,
    openPendingImportAsCopy,
    cancelPendingImport,
  } = useFileOperations();
  const { exportExcel } = useExcelExport();

  // Local state
  const [settingsOpen, setSettingsOpen] = useState(false);
  const showFeedbackNotice = useSyncExternalStore(subscribeToFeedbackNoticeViewport, () => window.matchMedia(FEEDBACK_NOTICE_QUERY).matches, () => false);
  const desktopSettingsId = useId();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [ThemeEditor, setThemeEditor] = useState<typeof import('../../features/themes/CustomThemeEditor').CustomThemeEditor | null>(null);
  const pendingEditor = useRef(0);
  const [rosterOpen, setRosterOpen] = useState(false);
  const rosterFromSettings = useRef(false);
  const headerRef = useRef<HTMLElement>(null);
  const settingsTriggerRef = useRef<HTMLButtonElement>(null);
  const mobile = useIsMobile();
  const mobileTriggerRef = useRef<HTMLButtonElement>(null);
  const characterBadgeRef = useRef<HTMLButtonElement>(null);
  const dialog = useAppDialog();
  async function openThemeEditor() {
    const token = ++pendingEditor.current;
    try {
      const { CustomThemeEditor } = await import('../../features/themes/CustomThemeEditor');
      if (token !== pendingEditor.current) return;
      setSettingsOpen(false);
      setThemeEditor(() => CustomThemeEditor);
    } catch {
      if (token === pendingEditor.current) void dialog.alert({ message: t('menu.dialogLoadError') });
    }
  }
  function closeThemeEditor() {
    setThemeEditor(null);
    requestAnimationFrame(() => (window.innerWidth <= 768 ? mobileTriggerRef : settingsTriggerRef).current?.focus());
  }
  function handleThemeChange(value: string) {
    try { setTheme(value); } catch { void dialog.alert({ message: t('theme.selectionError') }); }
  }

  // Ensure i18n is synced with store on mount
  useEffect(() => {
    if (i18nInstance.language !== language) {
      i18nInstance.changeLanguage(language);
    }
  }, [language, i18nInstance]);

  const [transfer, setTransfer] = useState<Request | null>(null);
  const [TransferCenter, setTransferCenter] = useState<typeof import('./TransferCenter').default | null>(null);
  async function showTransfer(request: Request) {
    const token = ++pendingEditor.current;
    try {
      const module = await import('./TransferCenter');
      if (token !== pendingEditor.current) return;
      setTransferCenter(() => module.default);
      setTransfer(request);
      setSettingsOpen(false);
      setDrawerOpen(false);
    } catch {
      if (token === pendingEditor.current) void dialog.alert({ message: t('menu.dialogLoadError') });
    }
  }
  function openTransfer(mode: Preset | 'import') {
    if (mode !== 'import') return void showTransfer({ preset: mode });
    pendingEditor.current++;
    setSettingsOpen(false);
    setDrawerOpen(false);
    fileInputRef.current?.click();
  }
  useImperativeHandle(transferRef, () => ({ open: openTransfer }));
  useImperativeHandle(rosterRef, () => ({ open: () => setRosterOpen(true) }));
  const exportHere = () => activeView==='packs'?document.querySelector<HTMLButtonElement>('.cp-export')?.click():openTransfer(activeView === 'resources' ? 'resources' : activeView === 'power-library' ? 'models' : hasOpenCharacter ? 'current' : 'custom');
  const importHere = () => openTransfer('import');

  useEffect(() => {
    if (!useLegacyPdfExporter) return;
    void import('../../services/pdf-legacy').then(({ prefetchPDFTemplate }) => {
      prefetchPDFTemplate();
    });
  }, [useLegacyPdfExporter]);

  useLayoutEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const syncHeight = () => {
      const height = Math.round(header.getBoundingClientRect().height);
      if (height > 0) document.documentElement.style.setProperty('--menubar-height', `${height}px`);
    };
    syncHeight();
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncHeight) : null;
    observer?.observe(header);
    window.addEventListener('resize', syncHeight);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', syncHeight);
    };
  }, []);

  function handleLanguageChange(lang: string) {
    setLanguage(lang);
    i18nInstance.changeLanguage(lang);
  }

  async function handleCampaignModeToggle() {
    const targetId = activeCharacterId;
    if (!targetId) return;
    if (campaignMode) {
      const confirmed = await dialog.confirm({ message: t('menu.campaignMode.confirmDisable', { before: totalAvailable, after: character.header.powerLevel * 15 }) });
      if (!confirmed) return;
    }
    setCampaignMode(!campaignMode, targetId);
  }

  async function handleClearDraft() {
    const next = await dialog.choose({ title: t('draft.clearTitle'), message: t('transfer.beforeClear'), choices: [
      { value: 'backup', label: t('transfer.backup') }, { value: 'clear', label: t('transfer.continue') },
    ] });
    if (next === 'backup') return openTransfer('full');
    if (next !== 'clear') return;
    const confirmed = await dialog.confirm({ title: t('draft.clearTitle'), message: `${t('draft.clearMessage')}\n\n${t('portrait.clearNotice')}`, confirmLabel: t('draft.clearAction'), danger: true, requireAcknowledgement: true, acknowledgementLabel: t('draft.clearAcknowledgement') });
    if (!confirmed) return;
    try {
      const {clearArchetypes} = await import('../../features/character-creation/archetypeStore');
      await (await import('../../features/content-packs/store')).clearPacks();
      await clearArchetypes();
      await clearPortraits();
      localStorage.clear();
      clearDraftMulti();
      window.location.reload();
    } catch {
      await dialog.alert({ message: t('portrait.clearError') });
    }
  }

  async function handleDraftImport(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      if (/\.mm3epack(?:\.zip)?$/i.test(file.name)){
        (await import('../../features/content-packs/store')).usePacks.setState({file});
        onViewChange('packs');return;
      }
      const { readTransfer } = await import('../../services/dataTransfer');
      const parsed = await readTransfer(file);
      if (parsed.type === 'character') return await importCharacter(file);
      if (parsed.type === 'selection') {
        const { tabs, activeId, resources } = parsed.data;
        const reviewed = await dialog.reviewModifierSources({ tabs, activeId, resources }, parsed.text);
        if (!reviewed) return;
        validateImportedReferences(reviewed.tabs.map(tab => tab.character), reviewed.resources);
        void showTransfer({ incoming: { ...parsed.data, ...reviewed }, name: file.name, samePhotos: parsed.samePhotos });
        return;
      }
      const text = parsed.text;
      const snapshot = parsed.type === 'raw-snapshot' ? parsed.snapshot : parseDraftStorageSnapshot(text);
      if (snapshot) {
        const payload = snapshotReviewPayload(snapshot);
        const reviewed = await dialog.reviewModifierSources(payload, text);
        if (!reviewed) return;
        const restoredSnapshot = applySnapshotReview(snapshot, payload, reviewed);
        if (!await dialog.confirm({ title: t('draft.restoreTitle'), message: t('draft.restoreSnapshotMessage'), confirmLabel: t('draft.restoreAction'), danger: true })) return;
        localStorage.setItem(IMPORT_BACKUP_KEY, JSON.stringify({
          exportedAt: new Date().toISOString(),
          draft: localStorage.getItem('mm3e-draft-characters'),
          resources: localStorage.getItem('mm3e-resource-library'),
          groups: localStorage.getItem('mm3e-character-groups-v1'),
        }));
        const commitRestore = () => {
          if (!restoreDraftStorageSnapshot(restoredSnapshot)) throw new I18nError('draft.error.storageWrite');
        };
        if (parsed.type === 'raw-snapshot' && parsed.portraits.length > 0) {
          await withImportedPortraits(parsed.portraits, commitRestore);
        } else {
          commitRestore();
        }
        window.location.reload();
        return;
      }
    } catch (error) {
      await dialog.alert({ title: t('transfer.import'), message: error instanceof I18nError ? t(error.i18nKey, error.i18nParams) : t('transfer.importError') });
    }
  }

  async function handleClearCharacter() {
    const confirmed = await dialog.confirm({ message: t('menu.clear.confirm'), danger: true });
    if (!confirmed) return;
    resetCharacter();
  }

  return (
    <>
      {transfer && TransferCenter && <TransferCenter onRestore={onRestore} request={transfer} close={() => setTransfer(null)} />}
      {ThemeEditor && <ThemeEditor onClose={closeThemeEditor} />}
      {/* Mobile Drawer - rendered outside header to avoid position conflicts */}
      <MobileDrawer
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onClear={handleClearCharacter}
        onUndo={history.undo}
        onRedo={history.redo}
        canUndo={history.canUndo}
        canRedo={history.canRedo}
        onExport={exportHere}
        onImport={importHere}
        onExportExcel={exportExcel}
        onExportPDF={onExportPDF}
        isGeneratingPreview={isGeneratingPreview}
        onSettings={() => setSettingsOpen(true)}
        actionsDisabled={activeView === 'references'}
        canClear={activeView === 'sheet' && hasOpenCharacter}
        canExportDocuments={activeView === 'sheet' && hasOpenCharacter}
      />

      <CharacterImportConflictDialog
        pendingImport={pendingImport}
        busy={isImporting}
        onUpdate={updateCharacterFromPendingImport}
        onOpenAsCopy={openPendingImportAsCopy}
        onCancel={cancelPendingImport}
      />
      <ResourceImportConflictDialog conflicts={resourceConflicts} onChoose={resolveResourceConflict} />

      {showFeedbackNotice && <FeedbackNotice />}
      <header ref={headerRef} className="menubar">
        <div className="menubar-left">
        {/* Compact actions menu */}
        <button
          className="menubar-hamburger"
          onClick={() => setDrawerOpen(true)}
          ref={mobileTriggerRef}
          aria-label={t('menu.open')}
          aria-expanded={drawerOpen}
        >
          <Menu size={24} />
        </button>

        <h1 className="menubar-title">{t('app.title')}</h1>
        {!mobile && <ViewTabs activeView={activeView} onViewChange={onViewChange} />}
        {activeView === 'sheet' && <button
          ref={characterBadgeRef}
          type="button"
          className="menubar-character-badge"
          data-over={hasOpenCharacter && isBudgetEnforced && remaining < 0}
          aria-haspopup="dialog"
          aria-expanded={rosterOpen}
          title={t('menu.characterBadge.open', { count: characterCount })}
          onClick={() => setRosterOpen(true)}
        >
          {hasOpenCharacter ? (
            <>
              <span className="menubar-character-chip">
                <span className="menubar-character-name">{character.header.name.trim() || t('tabs.unnamed')}</span>
                <span className="menubar-character-pl">{t('roster.plShort')} {character.header.powerLevel}</span>
              </span>
              <span
                className="menubar-pp"
                data-over={isBudgetEnforced && remaining < 0}
                data-unlimited={!isBudgetEnforced}
              >
                <strong>{totalSpent}</strong>{' '}
                /{' '}
                <span className="menubar-pp-limit">
                  <span className="menubar-pp-total" aria-hidden={!isBudgetEnforced}>{totalAvailable}</span>
                  <span className="menubar-pp-infinity" aria-hidden={isBudgetEnforced}>∞</span>
                </span>{' '}
                {t('common.pp')}
                <span
                  className="menubar-pp-delta"
                  data-visible={isBudgetEnforced && remaining < 0}
                  aria-hidden={!(isBudgetEnforced && remaining < 0)}
                >
                  <span className="menubar-pp-warning">{`\u00A0(${remaining})`}</span>
                </span>
              </span>
              <ChevronsUpDown size={14} className="menubar-character-chevron" aria-hidden="true" />
            </>
          ) : characterCount > 0 ? (
            <>
              <span className="menubar-character-chip">
                <Users size={14} aria-hidden="true" />
                <span>{t('menu.characterBadge.closedTabs', { count: characterCount })}</span>
              </span>
              <ChevronsUpDown size={14} className="menubar-character-chevron" aria-hidden="true" />
            </>
          ) : (
            <span className="menubar-character-chip">
              <Plus size={14} aria-hidden="true" />
              <span>{t('menu.characterBadge.empty')}</span>
            </span>
          )}
        </button>}
      </div>

      <nav className="menubar-actions" aria-label={t('menu.actions')}>
        <button
          className="menubar-btn"
          onClick={history.undo}
          disabled={!history.canUndo}
          title={`${t('menu.undo')} (Ctrl+Z)`}
          aria-label={`${t('menu.undo')} (Ctrl+Z)`}
        >
          <Undo2 size={18} /> <span>{t('menu.undo')}</span>
        </button>
        <button
          className="menubar-btn"
          onClick={history.redo}
          disabled={!history.canRedo}
          title={`${t('menu.redo')} (Ctrl+Shift+Z)`}
          aria-label={`${t('menu.redo')} (Ctrl+Shift+Z)`}
        >
          <Redo2 size={18} /> <span>{t('menu.redo')}</span>
        </button>
        <button className="menubar-btn" onClick={handleClearCharacter} disabled={activeView !== 'sheet' || !hasOpenCharacter} title={t('menu.clear')} aria-label={t('menu.clear')}>
          <Eraser size={18} /> <span>{t('menu.clear')}</span>
        </button>
        <button className="menubar-btn" onClick={exportHere} disabled={activeView === 'references'} title={t('menu.export')} aria-label={t('menu.export')}>
          <Download size={18} /> <span>{t('menu.export')}</span>
        </button>
        <button className="menubar-btn menubar-btn--excel" onClick={exportExcel} disabled={activeView !== 'sheet' || !hasOpenCharacter} title={t('menu.exportExcel')} aria-label={t('menu.exportExcel')}>
          <FileSpreadsheet size={18} /> <span>{t('menu.exportExcel')}</span>
        </button>
        <button
          id="btn-export-pdf"
          className={`menubar-btn menubar-btn--pdf ${isGeneratingPreview ? 'menubar-btn--loading' : ''}`}
          onClick={onExportPDF}
          disabled={isGeneratingPreview || activeView !== 'sheet' || !hasOpenCharacter}
          title={t('menu.exportPdf')}
          aria-label={isGeneratingPreview ? t('pdf.generating') : t('menu.exportPdf')}
        >
          {isGeneratingPreview
            ? <Loader2 size={18} className="spin" />
            : <FileText size={18} />}
          <span>{isGeneratingPreview ? t('pdf.generating') : t('menu.exportPdf')}</span>
        </button>
        <button className="menubar-btn" onClick={importHere} disabled={activeView === 'references'} title={t('menu.import')} aria-label={t('menu.import')}>
          <Upload size={18} /> <span>{t('menu.import')}</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,.jsonl,.zip,application/zip,application/json,application/x-ndjson"
          onChange={handleDraftImport}
          style={{ display: 'none' }}
        />

        {/* Settings dialog trigger */}
        <div className="menubar-dropdown-wrapper">
          <button
            className="menubar-btn"
            ref={settingsTriggerRef}
            onClick={() => setSettingsOpen(!settingsOpen)}
            title={t('menu.settings')}
            aria-label={t('menu.settings')}
            aria-expanded={settingsOpen}
            aria-controls={settingsOpen ? desktopSettingsId : undefined}
          >
            <Settings size={18} />
          </button>
        </div>
      </nav>

      </header>
      {mobile && <ViewTabs activeView={activeView} onViewChange={onViewChange} />}
      {settingsOpen && (
        <DesktopSettingsPanel
          id={desktopSettingsId}
          tabId={hasOpenCharacter ? characterId : null}
          themeControl={<ThemeSelector theme={theme} onThemeChange={handleThemeChange} themes={THEMES} onCustomize={openThemeEditor} />}
          languageControl={<LanguageSelector language={language} onLanguageChange={handleLanguageChange} languages={LANGUAGES} label={t('menu.language')} />}
          campaignMode={campaignMode}
          canChangeCampaign={hasOpenCharacter}
          onCampaign={handleCampaignModeToggle}
          onBackup={() => openTransfer('full')}
          onExportDraft={() => openTransfer('custom')}
          onImportDraft={importHere}
          onClearDraft={handleClearDraft}
          onChooseCharacter={() => {
            rosterFromSettings.current = true;
            setSettingsOpen(false);
            setRosterOpen(true);
          }}
          onClose={() => { pendingEditor.current++; setSettingsOpen(false); (window.innerWidth <= 768 ? mobileTriggerRef : settingsTriggerRef).current?.focus(); }}
        />
      )}
      {rosterOpen && (
        <Suspense fallback={null}>
          <CharacterRosterModal
            isOpen={rosterOpen}
            onClose={() => {
              setRosterOpen(false);
              if (rosterFromSettings.current) {
                rosterFromSettings.current = false;
                setSettingsOpen(true);
              } else requestAnimationFrame(() => characterBadgeRef.current?.focus());
            }}
            onSelectCharacter={(tabId) => {
              useTabSessionStore.getState().showTab(tabId);
              useCharactersStore.getState().setActiveCharacter(tabId);
              onViewChange('sheet');
              setRosterOpen(false);
              if (rosterFromSettings.current) {
                rosterFromSettings.current = false;
                setSettingsOpen(true);
              }
            }}
          />
        </Suspense>
      )}
    </>
  );
}
