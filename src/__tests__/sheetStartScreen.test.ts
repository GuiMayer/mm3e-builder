import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDefaultCharacter } from '../entities/characterDefaults';
import type { CharacterTab } from '../entities/characterTab';
import { CharacterCreationDialog } from '../features/character-creation/CharacterCreationDialog';
import { SheetStartScreen } from '../features/sheet-core/SheetStartScreen';
import {
  HIDDEN_TABS_STORAGE_KEY,
  resolveOpenCharacter,
  useTabSessionStore,
} from '../features/sheet-core/tabSessionStore';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params?.count !== undefined ? `${key}:${params.count}` : key,
    i18n: { language: 'en', resolvedLanguage: 'en' },
  }),
}));

vi.mock('../store/charactersStore', async () => {
  const actual = await vi.importActual<typeof import('../store/charactersStore')>('../store/charactersStore');
  const wrapped = Object.assign(
    (selector?: (state: ReturnType<typeof actual.useCharactersStore.getState>) => unknown) => {
      const state = actual.useCharactersStore.getState();
      return selector ? selector(state) : state;
    },
    actual.useCharactersStore,
  );
  return { ...actual, useCharactersStore: wrapped };
});

const repoRoot = resolve(__dirname, '../..');
const readSource = (relativePath: string) => readFileSync(resolve(repoRoot, relativePath), 'utf8');

function makeTab(id: string, name: string): CharacterTab {
  return {
    id,
    character: createDefaultCharacter({
      characterId: `char-${id}`,
      header: {
        name,
        player: '',
        identity: '',
        base: '',
        powerLevel: 10,
        heroPoints: 1,
      },
    }),
    label: name,
    isDirty: false,
    lastModified: 1000,
  };
}

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: vi.fn((key: string) => map.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      map.set(key, value);
    }),
    removeItem: vi.fn((key: string) => {
      map.delete(key);
    }),
    clear: vi.fn(() => {
      map.clear();
    }),
  };
}

describe('tabSessionStore and resolveOpenCharacter', () => {
  const storage = createMemoryStorage();

  beforeEach(() => {
    storage.clear();
    vi.stubGlobal('localStorage', storage);
    useTabSessionStore.getState().showAllTabs();
  });

  afterEach(() => {
    useTabSessionStore.getState().showAllTabs();
    vi.unstubAllGlobals();
  });

  it('hides, shows, clears, and prunes hidden tabs while persisting to localStorage', () => {
    const store = useTabSessionStore.getState();

    store.hideTab('a');
    store.hideTab('a');
    store.hideTab('b');
    expect(useTabSessionStore.getState().hiddenTabIds).toEqual(['a', 'b']);
    expect(storage.setItem).toHaveBeenLastCalledWith(
      HIDDEN_TABS_STORAGE_KEY,
      JSON.stringify(['a', 'b']),
    );

    store.pruneHiddenTabs(new Set(['b', 'c']));
    expect(useTabSessionStore.getState().hiddenTabIds).toEqual(['b']);

    store.showTab('b');
    expect(useTabSessionStore.getState().hiddenTabIds).toEqual([]);

    store.hideTab('c');
    store.hideTab('d');
    store.hideTab('e');
    store.showTabs(['c', 'e']);
    expect(useTabSessionStore.getState().hiddenTabIds).toEqual(['d']);

    store.showAllTabs();
    expect(useTabSessionStore.getState().hiddenTabIds).toEqual([]);
  });

  it('resolves first-access, closed-tabs, hidden active tab, and open character states', () => {
    const tabA = makeTab('a', 'Aurora');
    const tabB = makeTab('b', 'Atlas');

    expect(resolveOpenCharacter([], null, [])).toEqual({
      visibleTabs: [],
      openTab: undefined,
      hasOpenCharacter: false,
    });

    expect(resolveOpenCharacter([tabA, tabB], 'a', ['a', 'b'])).toEqual({
      visibleTabs: [],
      openTab: undefined,
      hasOpenCharacter: false,
    });

    const activeHidden = resolveOpenCharacter([tabA, tabB], 'a', ['a']);
    expect(activeHidden.visibleTabs.map((t) => t.id)).toEqual(['b']);
    expect(activeHidden.openTab).toBeUndefined();
    expect(activeHidden.hasOpenCharacter).toBe(false);

    const open = resolveOpenCharacter([tabA, tabB], 'b', ['a']);
    expect(open.visibleTabs.map((t) => t.id)).toEqual(['b']);
    expect(open.openTab?.id).toBe('b');
    expect(open.hasOpenCharacter).toBe(true);
  });
});

describe('SheetStartScreen SSR', () => {
  it('renders first-access mode with 3 creation choices and optional undo-delete', () => {
    const baseHtml = renderToStaticMarkup(
      createElement(SheetStartScreen, {
        mode: 'first-access',
        savedCount: 0,
        canUndoDelete: false,
        hydrated: true,
        creationError: null,
        onCreateBlank: () => {},
        onChooseArchetype: () => {},
        onImport: () => {},
        onOpenRoster: () => {},
        onUndoDelete: () => {},
      }),
    );
    expect(baseHtml).toContain('sheetStart.firstAccessTitle');
    expect(baseHtml).toContain('sheetStart.blank');
    expect(baseHtml).toContain('sheetStart.archetype');
    expect(baseHtml).toContain('sheetStart.import');
    expect(baseHtml).not.toContain('sheet-start-action--primary');
    expect(baseHtml).not.toContain('sheetStart.openSaved');
    expect(baseHtml).not.toContain('sheetStart.undoDelete');
    expect(baseHtml).not.toContain('role="alert"');

    const withUndoAndError = renderToStaticMarkup(
      createElement(SheetStartScreen, {
        mode: 'first-access',
        savedCount: 0,
        canUndoDelete: true,
        hydrated: false,
        creationError: 'creation.storageError',
        onCreateBlank: () => {},
        onChooseArchetype: () => {},
        onImport: () => {},
        onOpenRoster: () => {},
        onUndoDelete: () => {},
      }),
    );
    expect(withUndoAndError).toContain('sheetStart.undoDelete');
    expect(withUndoAndError).toContain('role="alert"');
    expect(withUndoAndError).toContain('creation.storageError');
    expect(withUndoAndError).toContain('disabled=""');
  });

  it('renders minimalist closed-tabs mode with open-saved action and 3 creation choices', () => {
    const html = renderToStaticMarkup(
      createElement(SheetStartScreen, {
        mode: 'closed-tabs',
        savedCount: 3,
        canUndoDelete: true,
        hydrated: true,
        creationError: null,
        onCreateBlank: () => {},
        onChooseArchetype: () => {},
        onImport: () => {},
        onOpenRoster: () => {},
        onUndoDelete: () => {},
      }),
    );
    expect(html).toContain('sheetStart.closedTabsTitle');
    expect(html).toContain('sheetStart.openSaved:3');
    expect(html).toContain('sheetStart.blank');
    expect(html).toContain('sheetStart.archetype');
    expect(html).toContain('sheetStart.import');
    expect(html).not.toContain('sheet-start-action--primary');
    expect(html).not.toContain('sheetStart.undoDelete');
  });
});

describe('CharacterCreationDialog direct archetype stage', () => {
  it('opens directly in the archetypes catalog when initialStage is archetypes', () => {
    const html = renderToStaticMarkup(
      createElement(CharacterCreationDialog, {
        initialStage: 'archetypes',
        onClose: () => {},
        onCreated: () => {},
      }),
    );
    expect(html).toContain('creation.archetypes');
    expect(html).toContain('creation.search');
    expect(html).not.toContain('creation.blankHelp');
  });
});

describe('Empty/closed-tabs structural integration', () => {
  it('gates SheetView behind hydration and open character state in App.tsx', () => {
    const appSource = readSource('src/app/App.tsx');
    expect(appSource).toContain('resolveOpenCharacter(tabs, activeId, hiddenTabIds)');
    expect(appSource).toMatch(/if \(!isDraftHydrated\) return;\s+useTabSessionStore\.getState\(\)\.pruneHiddenTabs/);
    expect(appSource).toContain('!isDraftHydrated ?');
    expect(appSource).toContain('!hasOpenCharacter ?');
    expect(appSource).toContain('<SheetStartScreen');
    expect(appSource).toContain("mode={tabs.length === 0 ? 'first-access' : 'closed-tabs'}");
    expect(appSource).toContain('useTabSessionStore.getState().showAllTabs()');
    expect(appSource).toContain('useTabSessionStore.getState().showTab(edit.tabId)');
    expect(appSource).toContain('initialStage="archetypes"');
  });

  it('auto-collapses CharacterTabs when empty and expands only on 0 -> >0 transition', () => {
    const tabsSource = readSource('src/features/sheet-core/CharacterTabs.tsx');
    expect(tabsSource).toContain('useTabSessionStore');
    expect(tabsSource).toContain('if (!isDraftHydrated) return null;');
    expect(tabsSource).toContain('if (currentVisibleCount === 0) {');
    expect(tabsSource).toContain('setCollapsed(true);');
    expect(tabsSource).toContain('} else if (prevVisibleCount === 0 && currentVisibleCount !== null && currentVisibleCount > 0) {');
    expect(tabsSource).toContain('setCollapsed(false);');
    expect(tabsSource).toContain('const fromKeyboard = e.detail === 0;');
    expect(tabsSource).toContain('} else if (fromKeyboard) {');
    expect(tabsSource).toContain('.sheet-start-primary-action');
  });

  it('disables sheet-dependent actions and updates badge when no character tab is open', () => {
    const menuBarSource = readSource('src/shared/ui/MenuBar.tsx');
    const historySource = readSource('src/shared/hooks/useCharacterHistory.ts');
    const pdfSource = readSource('src/shared/hooks/usePDFExport.ts');
    const excelSource = readSource('src/shared/hooks/useExcelExport.ts');

    expect(menuBarSource).toContain('menu.characterBadge.closedTabs');
    expect(menuBarSource).toContain("activeView !== 'sheet' || !hasOpenCharacter");
    expect(menuBarSource).toContain('canChangeCampaign={hasOpenCharacter}');
    expect(menuBarSource).toContain('useCharacterHistory(activeView === \'sheet\', hasOpenCharacter)');
    expect(historySource).toContain('hasOpenCharacter && (history?.past.length ?? 0) > 0');
    expect(pdfSource).toContain('hiddenTabIds.includes(characterId)');
    expect(excelSource).toContain('hiddenTabIds.includes(characterId)');
  });
});
