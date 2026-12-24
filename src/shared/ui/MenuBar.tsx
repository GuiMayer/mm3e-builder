import { snapshotReviewPayload, applySnapshotReview } from '../lib/modifierSourceRecovery';
import { validateImportedReferences } from '../../services/character-file/validateImportedReferences';
import { clearPortraits } from '../../services/storage/portraitStorage';
import { lazy, Suspense, useState, useRef, useEffect, useLayoutEffect, useImperativeHandle, useId, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { AppView } from '../../app/App';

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
const CustomThemeEditor = lazy(() => import('../../features/themes/CustomThemeEditor').then(module => ({ default: module.CustomThemeEditor })));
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
const TransferCenter = lazy(() => import('./TransferCenter'));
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
  const validationRules = useAppStore((s) => s.validationRules);
  const setValidationRules = useAppStore((s) => s.setValidationRules);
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
  const [themeEditorOpen, setThemeEditorOpen] = useState(false);
  const [rosterOpen, setRosterOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const settingsTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileTriggerRef = useRef<HTMLButtonElement>(null);
  const characterBadgeRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const settingsPanelRef = useRef<HTMLElement>(null);
  const dialog = useAppDialog();
  function openThemeEditor() { setSettingsOpen(false); setDrawerOpen(false); setThemeEditorOpen(true); }
  function closeThemeEditor() {
    setThemeEditorOpen(false);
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
  function openTransfer(mode: Preset | 'import') {
    setSettingsOpen(false);
    setDrawerOpen(false);
    if (mode === 'import') fileInputRef.current?.click();
    else setTransfer({ preset: mode });
  }
  useImperativeHandle(transferRef, () => ({ open: openTransfer }));
  useImperativeHandle(rosterRef, () => ({ open: () => setRosterOpen(true) }));
  const exportHere = () => openTransfer(activeView === 'resources' ? 'resources' : activeView === 'power-library' ? 'models' : hasOpenCharacter ? 'current' : 'custom');
  const importHere = () => openTransfer('import');

  useEffect(() => {
    if (!useLegacyPdfExporter) return;
    void import('../../services/pdf-legacy').then(({ prefetchPDFTemplate }) => {
      prefetchPDFTemplate();
    });
  }, [useLegacyPdfExporter]);

  // Close dropdown on outside click
  useEffect(() => {
    if (!settingsOpen) return;
    function handleClick(e: MouseEvent) {
      const target = e.target as Node;
      if (dropdownRef.current?.contains(target) || settingsPanelRef.current?.contains(target)) {
        return;
      }
      setSettingsOpen(false);
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [settingsOpen]);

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

  useLayoutEffect(() => {
    if (!settingsOpen) return;
    function positionPanel(closeIfHidden: boolean) {
      const trigger = settingsTriggerRef.current;
      const panel = settingsPanelRef.current;
      if (!trigger || !panel) return;
      const rect = trigger.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) {
        if (closeIfHidden) setSettingsOpen(false);
        return;
      }
      panel.style.setProperty('--settings-top', `${Math.round(rect.bottom + 8)}px`);
      panel.style.setProperty('--settings-right', `${Math.max(16, Math.round(window.innerWidth - rect.right))}px`);
    }
    const onResize = () => positionPanel(true);
    const onScroll = () => positionPanel(false);
    positionPanel(false);
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll);
    };
  }, [settingsOpen]);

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
      const { readTransfer } = await import('../../services/dataTransfer');
      const parsed = await readTransfer(file);
      if (parsed.type === 'character') return await importCharacter(file);
      if (parsed.type === 'selection') {
        const { tabs, activeId, resources } = parsed.data;
        const reviewed = await dialog.reviewModifierSources({ tabs, activeId, resources }, parsed.text);
        if (!reviewed) return;
        validateImportedReferences(reviewed.tabs.map(tab => tab.character), reviewed.resources);
        setTransfer({ incoming: { ...parsed.data, ...reviewed }, name: file.name, samePhotos: parsed.samePhotos });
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
      {transfer && <Suspense fallback={null}><TransferCenter onRestore={onRestore} request={transfer} close={() => setTransfer(null)} /></Suspense>}
      {themeEditorOpen && <Suspense fallback={null}><CustomThemeEditor onClose={closeThemeEditor} /></Suspense>}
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
        theme={theme}
        onThemeChange={handleThemeChange}
        onCustomizeTheme={openThemeEditor}
        themes={THEMES}
        language={language}
        onLanguageChange={handleLanguageChange}
        languages={LANGUAGES}
        campaignMode={campaignMode}
        onCampaignModeToggle={handleCampaignModeToggle}
        validationRules={validationRules}
        onValidationRulesChange={setValidationRules}
        onClearDraft={handleClearDraft}
        onBackup={() => openTransfer('full')} onExportDraft={() => openTransfer('custom')}
        onImportDraft={importHere}
        actionsDisabled={activeView === 'references'}
        canClear={activeView === 'sheet' && hasOpenCharacter}
        canExportDocuments={activeView === 'sheet' && hasOpenCharacter}
        canChangeCampaign={hasOpenCharacter}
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
        <ViewTabs activeView={activeView} onViewChange={onViewChange} />
        <button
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
        </button>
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

        {/* Settings Dropdown */}
        <div className="menubar-dropdown-wrapper" ref={dropdownRef}>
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

      <style>{`
        .menubar {
          display: grid;
          grid-template-areas: "title tabs points actions";
          grid-template-columns: max-content max-content minmax(0, 1fr) max-content;
          align-items: center;
          gap: var(--s-sm);
          padding: var(--s-sm) var(--s-md);
          background: var(--c-surface);
          border-bottom: 1px solid var(--c-border);
          position: sticky;
          top: 0;
          z-index: 200;
          backdrop-filter: blur(12px);
        }
        .menubar-left { display: contents; }
        .menubar-title {
          grid-area: title;
          min-width: 0;
          margin: 0;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          font-family: var(--f-heading);
          font-size: 1.1rem;
          font-weight: 800;
          background: linear-gradient(135deg, var(--c-primary), var(--c-accent));
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
        }
        .menubar-tabs {
          grid-area: tabs;
          min-width: 0;
          max-width: 100%;
          width: max-content;
          overflow-x: auto;
          scrollbar-width: thin;
          display: flex;
          align-items: center;
          gap: 2px;
          background: var(--c-bg);
          border: 1px solid var(--c-border);
          border-radius: var(--r-md);
          padding: 2px;
        }
        .menubar-tab {
          flex-shrink: 0;
          min-height: 36px;
          display: flex;
          align-items: center;
          gap: var(--s-xs);
          padding: 4px var(--s-sm);
          background: transparent;
          border: none;
          border-radius: var(--r-sm);
          color: var(--c-text-muted);
          font-family: var(--f-body);
          font-size: 0.78rem;
          font-weight: 500;
          cursor: pointer;
          transition: all var(--t-fast);
          white-space: nowrap;
        }
        .menubar-tab-label--compact { display: none; }
        .menubar-tab:hover { color: var(--c-text); background: var(--c-surface-elevated); }
        .menubar-tab--active {
          background: var(--c-surface-elevated);
          color: var(--c-text);
          font-weight: 600;
        }
        .menubar-character-badge {
          grid-area: points;
          justify-self: center;
          display: inline-flex;
          align-items: center;
          gap: 2px;
          min-width: 0;
          max-width: 100%;
          min-height: 40px;
          padding: 2px;
          background: var(--c-bg);
          border: 1px solid var(--c-border);
          border-radius: var(--r-md);
          color: var(--c-text);
          font-family: var(--f-body);
          cursor: pointer;
          transition: border-color var(--t-fast), box-shadow var(--t-fast);
        }
        .menubar-character-badge:hover {
          border-color: var(--c-primary);
        }
        .menubar-character-badge:focus-visible {
          outline: 2px solid var(--c-primary);
          outline-offset: 2px;
        }
        .menubar-character-badge[data-over="true"] {
          border-color: color-mix(in srgb, var(--c-error) 65%, var(--c-border));
        }
        .menubar-character-chip {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          min-width: 0;
          min-height: 34px;
          padding: 4px 10px;
          background: var(--c-surface-elevated);
          border-radius: var(--r-sm);
          font-size: 0.8rem;
          font-weight: 600;
          color: var(--c-text);
          white-space: nowrap;
        }
        .menubar-character-name {
          min-width: 0;
          max-width: 22ch;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .menubar-character-pl {
          flex-shrink: 0;
          font-size: 0.7rem;
          font-weight: 600;
          color: var(--c-text-muted);
          font-variant-numeric: tabular-nums;
        }
        .menubar-character-chevron {
          flex-shrink: 0;
          margin-inline-end: 6px;
          color: var(--c-text-muted);
        }
        .menubar-pp {
          --pp-ease: 380ms cubic-bezier(.22, .8, .25, 1);
          display: inline-flex;
          align-items: baseline;
          flex-shrink: 0;
          padding: 4px 6px 4px 8px;
          white-space: nowrap;
          font-size: 0.82rem;
          color: var(--c-text-secondary);
          font-variant-numeric: tabular-nums;
          transition: color var(--pp-ease);
        }
        .menubar-pp strong {
          margin-inline-end: 0.25ch;
          transition: color var(--pp-ease);
        }
        .menubar-pp[data-over="true"] {
          color: var(--c-error);
        }
        .menubar-pp-limit {
          display: inline-grid;
          align-items: baseline;
          justify-items: center;
          margin-inline: 0.25ch;
        }
        .menubar-pp-total,
        .menubar-pp-infinity {
          grid-area: 1 / 1;
          transform-origin: center;
          transition: opacity 220ms ease, transform var(--pp-ease);
        }
        .menubar-pp-infinity {
          color: var(--c-primary);
          font-weight: bold;
          opacity: 0;
          transform: scale(0.45);
          animation: none;
          pointer-events: none;
        }
        .menubar-pp[data-unlimited="true"] .menubar-pp-total {
          opacity: 0;
          transform: scale(0.55);
        }
        .menubar-pp[data-unlimited="true"] .menubar-pp-infinity {
          opacity: 1;
          transform: scale(1);
          transition-delay: 80ms;
          animation: menubar-pp-glow 2s ease-in-out infinite;
        }
        .menubar-pp-delta {
          display: inline-grid;
          grid-template-columns: 0fr;
          vertical-align: baseline;
          opacity: 0;
          transform: translateX(-4px);
          transition: grid-template-columns var(--pp-ease), opacity 220ms ease, transform var(--pp-ease);
        }
        .menubar-pp-delta[data-visible="true"] {
          grid-template-columns: 1fr;
          opacity: 1;
          transform: translateX(0);
        }
        .menubar-pp-warning {
          min-width: 0;
          overflow: hidden;
          white-space: nowrap;
          color: var(--c-error);
          font-weight: 600;
        }
        @media (prefers-reduced-motion: reduce) {
          .menubar-pp,
          .menubar-pp strong,
          .menubar-pp-total,
          .menubar-pp-infinity,
          .menubar-pp-delta {
            transition: opacity 120ms linear, color 120ms linear;
            transform: none;
          }
          .menubar-pp[data-unlimited="true"] .menubar-pp-infinity {
            animation: none;
          }
        }
        .menubar-actions {
          grid-area: actions;
          display: flex;
          align-items: center;
          gap: var(--s-xs);
        }
        .menubar-btn {
          flex-shrink: 0;
          min-height: 40px;
          white-space: nowrap;
          display: flex;
          align-items: center;
          gap: var(--s-xs);
          padding: var(--s-xs) var(--s-sm);
          background: transparent;
          border: 1px solid transparent;
          border-radius: var(--r-md);
          color: var(--c-text-secondary);
          font-family: var(--f-body);
          font-size: 0.8rem;
          cursor: pointer;
          transition: all var(--t-fast);
        }
        .menubar-btn:hover {
          background: var(--c-primary-muted);
          color: var(--c-text);
          border-color: var(--c-primary);
        }
        .menubar-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }
        .menubar-btn--excel:hover {
          background: var(--c-success-muted);
          border-color: var(--c-success);
        }
        .menubar-btn--pdf:hover {
          background: var(--c-error-muted);
          border-color: var(--c-error);
        }
        .menubar-btn--loading {
          pointer-events: none;
        }
        .menubar-dropdown-wrapper {
          position: relative;
        }
        .menubar-setting {
          width: 100%;
        }
        .menubar-setting label {
          display: flex;
          align-items: center;
          gap: var(--s-xs);
          width: 100%;
          padding: var(--s-xs) var(--s-sm);
          color: var(--c-text);
          font-size: 0.8rem;
        }
        .menubar-setting select {
          flex: 1;
          background: var(--c-bg);
          border: 1px solid var(--c-border);
          border-radius: var(--r-sm);
          color: var(--c-text);
          font-family: var(--f-body);
          font-size: 0.8rem;
          padding: 2px var(--s-xs);
          cursor: pointer;
        }
        .menubar-setting select:hover {
          border-color: var(--c-primary);
        }
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .spin {
          animation: spin 1s linear infinite;
        }
        @keyframes menubar-pp-glow {
          0%, 100% { text-shadow: 0 0 8px rgba(var(--c-primary-rgb), 0.4); }
          50% { text-shadow: 0 0 16px rgba(var(--c-primary-rgb), 0.8); }
        }

        /* Hamburger button - hidden on desktop */
        .menubar-hamburger {
          grid-area: menu;
          display: none;
          align-items: center;
          justify-content: center;
          width: 44px;
          height: 44px;
          background: transparent;
          border: none;
          color: var(--c-text-secondary);
          cursor: pointer;
          border-radius: var(--r-md);
          transition: all var(--t-fast);
          flex-shrink: 0;
        }

        .menubar-hamburger:hover {
          background: var(--c-primary-muted);
          color: var(--c-text);
        }

        /* Give navigation its own row before labels compete for space. */
        @media (max-width: 1439px) {
          .menubar {
            grid-template-areas: "title points actions" "tabs tabs tabs";
            grid-template-columns: minmax(0, 1fr) minmax(0, auto) max-content;
          }
          .menubar-character-name { max-width: 16ch; }
          .menubar-tabs { width: 100%; }
          .menubar-tab { flex: 1 0 auto; justify-content: center; }
        }

        /* Preserve every action with a named icon in narrower desktop windows. */
        @media (max-width: 1100px) {
          .menubar-btn { min-width: 40px; justify-content: center; padding: var(--s-xs); }
          .menubar-btn > span { display: none; }
        }

        @media (max-width: 768px) {
          .menubar {
            grid-template-areas: "menu title points" "tabs tabs tabs";
            grid-template-columns: 44px minmax(0, 1fr) max-content;
            gap: var(--s-xs) var(--s-sm);
            padding: var(--s-xs) var(--s-sm);
          }
          .menubar-hamburger { display: flex; }
          .menubar-actions { display: none; }
          .menubar-title { font-size: 0.95rem; }
          .menubar-character-badge { justify-self: end; min-height: 36px; }
          .menubar-character-chip { min-height: 30px; padding: 3px 8px; }
          .menubar-character-name { max-width: 10ch; }
          .menubar-character-pl { display: none; }
          .menubar-pp { font-size: 0.75rem; padding: 3px 4px 3px 6px; }
          .menubar-tab {
            min-height: var(--touch-target-min);
            padding: 4px var(--s-xs);
            font-size: 0.75rem;
          }
          .menubar-tab svg { width: 12px; height: 12px; }
        }
              @media (max-width: 480px) {
          .menubar-character-chip { display: none; }
          .menubar-tab-label--full { display: none; }
          .menubar-tab-label--compact { display: inline; }
        }
      `}</style>
      </header>
      {settingsOpen && (
        <DesktopSettingsPanel
          id={desktopSettingsId}
          panelRef={settingsPanelRef}
          themeControl={<ThemeSelector theme={theme} onThemeChange={handleThemeChange} themes={THEMES} onCustomize={openThemeEditor} />}
          languageControl={<LanguageSelector language={language} onLanguageChange={handleLanguageChange} languages={LANGUAGES} label={t('menu.language')} />}
          campaignMode={campaignMode}
          canChangeCampaign={hasOpenCharacter}
          onCampaign={handleCampaignModeToggle}
          onBackup={() => openTransfer('full')}
          onExportDraft={() => openTransfer('custom')}
          onImportDraft={importHere}
          onClearDraft={handleClearDraft}
          onClose={() => { setSettingsOpen(false); settingsTriggerRef.current?.focus(); }}
        />
      )}
      {rosterOpen && (
        <Suspense fallback={null}>
          <CharacterRosterModal
            isOpen={rosterOpen}
            onClose={() => {
              setRosterOpen(false);
              requestAnimationFrame(() => characterBadgeRef.current?.focus());
            }}
            onSelectCharacter={(tabId) => {
              useTabSessionStore.getState().showTab(tabId);
              useCharactersStore.getState().setActiveCharacter(tabId);
              onViewChange('sheet');
              setRosterOpen(false);
            }}
          />
        </Suspense>
      )}
    </>
  );
}
