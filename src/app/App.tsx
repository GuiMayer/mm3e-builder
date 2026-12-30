import { revealKeyboardFocus } from '../shared/hooks/useViewPosition';
import { ViewContext, ViewSession } from '../shared/hooks/viewSession';
import { lazy, Suspense, useState, useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { MenuBar } from '../shared/ui/MenuBar'
import { SheetView } from '../features/sheet-core/SheetView'
import { SheetStartScreen } from '../features/sheet-core/SheetStartScreen'
import { CharacterTabs } from '../features/sheet-core/CharacterTabs'
import { resolveOpenCharacter, useTabSessionStore } from '../features/sheet-core/tabSessionStore'
import { createDefaultCharacter } from '../entities/characterDefaults'
import { commitCharacterCreation } from '../features/character-creation/commitCharacterCreation'
import { ErrorBoundary } from '../shared/ui/ErrorBoundary'
import { ErrorFallback } from '../shared/ui/ErrorBoundary/ErrorFallback'
import { usePDFExport } from '../shared/hooks/usePDFExport'
import { useTheme } from '../shared/hooks/useTheme'
import { AppDialogProvider } from '../shared/ui/AppDialog'
import { DraftStorageStatus } from '../shared/ui/DraftStorageStatus'
import { DraftPersistenceController } from '../shared/ui/DraftPersistenceController'
import { DraftStartupController } from '../shared/ui/DraftStartupController'
import { PointCalculationUpdateNotice } from '../shared/ui/PointCalculationUpdateNotice'
import { DiceRoller } from '../features/dice-roller/DiceRoller'
import { ResourceStorageStatus } from '../shared/ui/ResourceStorageStatus'
import { ResourceReviewController } from '../features/resources/ResourceReviewController'
import type { ResourceEditTarget } from '../shared/lib/resourcePowers'
import type { ResourceType } from '../entities/types'
import { ModifierRecoveryNotice } from '../shared/ui/ModifierRecoveryNotice'
import { ToastViewport } from '../shared/ui/Toast'
import { useCharactersStore } from '../store/charactersStore'
import { resolveLibraryPowerSave, type LibraryPowerEdit } from '../features/power-library/libraryCharacterEditing'

const PDFPreviewDialog = lazy(() => import('../features/sheet-core/PDFPreviewDialog').then((module) => ({ default: module.PDFPreviewDialog })));
const PDFOverflowModal = lazy(() => import('../features/sheet-core/PDFOverflowModal').then((module) => ({ default: module.PDFOverflowModal })));

const ReferencesView = lazy(() =>
  import('../features/references/ReferencesView').then((module) => ({ default: module.ReferencesView }))
);
const ResourcesView = lazy(() =>
  import('../features/resources/ResourcesView').then((module) => ({ default: module.ResourcesView }))
);
const Packs = lazy(()=>import('../features/content-packs/Packs'));
const PowerLibraryView = lazy(() => import('../features/power-library/PowerLibraryView').then(module => ({ default: module.PowerLibraryView })));
const PowerBuilderOverlay = lazy(() => import('../features/power-builder/PowerBuilderOverlay').then(module => ({ default: module.PowerBuilderOverlay })));
const CharacterCreationDialog = lazy(() => import('../features/character-creation/CharacterCreationDialog').then(module => ({ default: module.CharacterCreationDialog })));

export type AppView = 'sheet' | 'resources' | 'power-library' | 'packs' | 'references';

export function App() {
  const { t, i18n } = useTranslation()
  const transfer = useRef<{ open: (mode: "models" | "import") => void }>(null);
  const roster = useRef<{ open: () => void }>(null);
  const creatingBlankRef = useRef(false);
  const [activeView, setActiveView] = useState<AppView>('sheet');
  const [session, setSession] = useState(() => new ViewSession());
  const tabs = useCharactersStore(s => s.tabs);
  const activeId = useCharactersStore(s => s.activeCharacterId);
  const isDraftHydrated = useCharactersStore(s => s.isDraftHydrated);
  const canUndoDelete = useCharactersStore(s => s.closedTabHistory.past.length > 0);
  const hiddenTabIds = useTabSessionStore(s => s.hiddenTabIds);
  const { visibleTabs, hasOpenCharacter } = resolveOpenCharacter(tabs, activeId, hiddenTabIds);
  const [generation, setGeneration] = useState(0);
  const [archetypeDialogOpen, setArchetypeDialogOpen] = useState(false);
  const [creationError, setCreationError] = useState<string | null>(null);
  useEffect(() => {
    if (!isDraftHydrated) return;
    useTabSessionStore.getState().pruneHiddenTabs(new Set(tabs.map(tab => tab.id)));
  }, [isDraftHydrated, tabs]);
  useEffect(() => {
    if (!isDraftHydrated || visibleTabs.length === 0) return;
    if (!activeId || hiddenTabIds.includes(activeId)) {
      useCharactersStore.getState().setActiveCharacter(visibleTabs[0].id);
    }
  }, [isDraftHydrated, visibleTabs, activeId, hiddenTabIds]);
  useEffect(() => useCharactersStore.subscribe((state, previous) => {
    const loading = state.sheetLoadVersion !== previous.sheetLoadVersion;
    if (!loading && state.tabs.length === previous.tabs.length) return;
    const ids = new Set(state.tabs.map(tab => tab.id));
    const replaced = new Set<string>();
    if (loading) {
      for (const tab of state.tabs) {
        const old = previous.tabs.find(item => item.id === tab.id);
        if (old && old.character !== tab.character) replaced.add(tab.id);
      }
    }
    session.reconcile(ids, replaced);
    if (state.activeCharacterId && replaced.has(state.activeCharacterId)) setGeneration(n => n + 1);
  }), [session]);
  const memory = activeView === 'sheet' ? session.sheet(activeId ?? '')
    : activeView === 'power-library' ? session.library : session[activeView];
  const [resourceEditTarget, setResourceEditTarget] = useState<ResourceEditTarget>();
  const [resourceCreateType, setResourceCreateType] = useState<ResourceType>();
  const [powerEdit, setPowerEdit] = useState<LibraryPowerEdit | null>(null);
  const [powerEditError, setPowerEditError] = useState<string | null>(null);
  
  const navigate = (view: AppView, target?: ResourceEditTarget, createType?: ResourceType) => {
    if (view !== activeView) window.dispatchEvent(new Event('mm3e:save-view-position'));
    setResourceEditTarget(target);
    setResourceCreateType(createType);
    setActiveView(view);
  };

  const handleCreateBlank = () => {
    if (creatingBlankRef.current || !isDraftHydrated) return;
    creatingBlankRef.current = true;
    setCreationError(null);
    try {
      const id = commitCharacterCreation({ character: createDefaultCharacter(), resources: [] });
      useTabSessionStore.getState().showTab(id);
      useCharactersStore.getState().setActiveCharacter(id);
      setActiveView('sheet');
    } catch (cause) {
      setCreationError(
        cause instanceof Error && ['creation.startupPending', 'creation.recoveryError'].includes(cause.message)
          ? cause.message
          : 'creation.storageError',
      );
    } finally {
      creatingBlankRef.current = false;
    }
  };

  const handleUndoDelete = () => {
    useCharactersStore.getState().undoClosedTab();
    const reopenedId = useCharactersStore.getState().activeCharacterId;
    if (reopenedId) useTabSessionStore.getState().showTab(reopenedId);
  };

  // PDF export with preview dialog
  const {
    exportPDF,
    isPreviewOpen,
    isGeneratingPreview,
    pdfPreviewUrl,
    pdfCharacterName,
    customizationOptions,
    handleCustomizationChange,
    generateAndOpenPdf,
    downloadHtmlFromPreview,
    closePreview,
    pdfOverflow,
    confirmAndExportPDF,
    clearOverflow,
  } = usePDFExport();

  // Sync <html lang> and <title> with the active i18n language
  useEffect(() => {
    document.documentElement.lang = i18n.language
    document.title = t('app.title') + ' — ' + t('app.subtitle')
  }, [i18n.language, t])

  // Apply persisted theme on mount and changes
  useTheme();

  return (
    <ErrorBoundary
      fallback={(error) => <ErrorFallback error={error} />}
      onError={(error, errorInfo) => {
        // Log errors in development
        if (import.meta.env.DEV) {
          console.error('App Error Boundary caught:', error, errorInfo);
        }
      }}
    >
      <AppDialogProvider>
      <DraftStartupController />
      <DraftPersistenceController />
      <DraftStorageStatus />
      <ResourceStorageStatus />
      <ResourceReviewController />
      <PointCalculationUpdateNotice />
      <ToastViewport />
      <div className="app-root">
        <MenuBar transferRef={transfer} rosterRef={roster}
          onRestore={() => {
            useTabSessionStore.getState().showAllTabs();
            setPowerEdit(null);
            setResourceEditTarget(undefined);
            setResourceCreateType(undefined);
            setSession(new ViewSession());
            setGeneration(n => n + 1);
            setActiveView('sheet');
          }}
          activeView={activeView} 
          onViewChange={navigate}
          onExportPDF={exportPDF}
          isGeneratingPreview={isGeneratingPreview}
        />
        {activeView === 'sheet' && <CharacterTabs />}
        <ErrorBoundary
          fallback={(error) => <ErrorFallback error={error} />}
          resetKeys={[activeView]}
        >
          <main className="app-main" onFocusCapture={event => revealKeyboardFocus(event.target)}>
            <ModifierRecoveryNotice />
            <ViewContext.Provider value={memory}>
              {activeView === 'sheet' ? (
              !isDraftHydrated ? (
                <div className="panel sheet-loading" role="status">{t('common.loading')}</div>
              ) : !hasOpenCharacter ? (
                <SheetStartScreen
                  mode={tabs.length === 0 ? 'first-access' : 'closed-tabs'}
                  savedCount={tabs.length}
                  canUndoDelete={canUndoDelete}
                  hydrated={isDraftHydrated}
                  creationError={creationError}
                  onCreateBlank={handleCreateBlank}
                  onChooseArchetype={() => { setCreationError(null); setArchetypeDialogOpen(true); }}
                  onImport={() => transfer.current?.open('import')}
                  onOpenRoster={() => roster.current?.open()}
                  onUndoDelete={handleUndoDelete}
                />
              ) : (
                <SheetView key={JSON.stringify([activeId, generation])} explicit={!!powerEdit}
                  onEditResource={target => navigate('resources', target)}
                  onCreateResource={type => navigate('resources', undefined, type)}
                />
              )
            ) : activeView === 'resources' ? (
              <Suspense fallback={<div className="panel">{t('common.loading')}</div>}>
                <ResourcesView initialEditTarget={resourceEditTarget} initialCreateType={resourceCreateType}/>
              </Suspense>
            ) : activeView === 'packs' ? <Suspense fallback={null}><Packs/></Suspense> : activeView === 'power-library' ? (
              <Suspense fallback={<div className="panel">{t('common.loading')}</div>}>
                <PowerLibraryView onTransfer={mode => transfer.current?.open(mode)} onOpenPower={edit => {
                  const store = useCharactersStore.getState();
                  if (!store.tabs.some(tab => tab.id === edit.tabId)) return;
                  useTabSessionStore.getState().showTab(edit.tabId);
                  store.setActiveCharacter(edit.tabId); setPowerEditError(null); setPowerEdit(edit); navigate('sheet');
                }}/>
              </Suspense>
            ) : (
              <Suspense fallback={<div className="panel">{t('common.loading')}</div>}>
                <ReferencesView />
              </Suspense>
            )}
            </ViewContext.Provider>
          </main>
        </ErrorBoundary>

        <DiceRoller />
        {powerEdit && <Suspense fallback={<div role="status">{t('common.loading')}</div>}>
          <PowerBuilderOverlay existingPower={powerEdit.draft} isNewPower={!powerEdit.original} sourceCharacterId={powerEdit.tabId} saveError={powerEditError} onClose={() => setPowerEdit(null)} onSave={power => {
            const store = useCharactersStore.getState();
            const next = resolveLibraryPowerSave(store.tabs, powerEdit, power);
            if (!next) { setPowerEditError('personalLibrary.stalePower'); return; }
            store.updateCharacter(powerEdit.tabId, { powers: next.powers }); setPowerEdit(null);
          }}/>
        </Suspense>}

        {archetypeDialogOpen && (
          <Suspense fallback={<div role="status">{t('common.loading')}</div>}>
            <CharacterCreationDialog
              initialStage="archetypes"
              onClose={() => setArchetypeDialogOpen(false)}
              onCreated={(tabId) => {
                setArchetypeDialogOpen(false);
                useTabSessionStore.getState().showTab(tabId);
                useCharactersStore.getState().setActiveCharacter(tabId);
                setActiveView('sheet');
              }}
            />
          </Suspense>
        )}
        {isPreviewOpen && (
          <Suspense fallback={<div role="status">{t('common.loading')}</div>}>
            <PDFPreviewDialog
              isOpen={isPreviewOpen}
              isGenerating={isGeneratingPreview}
              pdfUrl={pdfPreviewUrl}
              characterName={pdfCharacterName}
              customizationOptions={customizationOptions}
              onCustomizationChange={handleCustomizationChange}
              onClose={closePreview}
              onGeneratePdf={generateAndOpenPdf}
              onDownloadHtml={downloadHtmlFromPreview}
            />
          </Suspense>
        )}
        {pdfOverflow.length > 0 && (
          <Suspense fallback={<div role="status">{t('common.loading')}</div>}>
            <PDFOverflowModal
              report={pdfOverflow}
              onConfirm={confirmAndExportPDF}
              onCancel={clearOverflow}
            />
          </Suspense>
        )}
      </div>
      </AppDialogProvider>

      <style>{`
        /* Global mobile UX improvements */
        @media (max-width: 768px) {
          @media (prefers-reduced-motion: no-preference) { html {
            scroll-behavior: smooth;
          } }

          /* Optimize touch scrolling */
          * {
            -webkit-overflow-scrolling: touch;
          }

          /* Prevent text size adjustment on orientation change */
          html {
            -webkit-text-size-adjust: 100%;
            text-size-adjust: 100%;
          }

          /* Improve tap highlight */
          * {
            -webkit-tap-highlight-color: rgba(var(--c-primary-rgb, 59, 130, 246), 0.1);
          }

          /* Better focus visibility for keyboard navigation */
          *:focus-visible {
            outline: 2px solid var(--c-primary);
            outline-offset: 2px;
          }
        }
      `}</style>
    </ErrorBoundary>
  )
}
