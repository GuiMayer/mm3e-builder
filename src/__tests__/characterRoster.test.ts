import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDefaultCharacter } from '../entities/characterDefaults';
import type { CharacterTab } from '../entities/characterTab';
import { MODIFIER_DEFS, POWER_DEFS } from '../entities/gameDataLoaders';
import {
  getCharacterGroupKey,
  useCharacterGroupsStore,
} from '../features/character-roster/characterGroupsStore';
import {
  buildRosterEntries,
  filterAndSortRosterEntries,
  loadRosterSortPreference,
  loadRosterViewPreference,
  partitionRosterByGroups,
  saveRosterSortPreference,
  saveRosterViewPreference,
} from '../features/character-roster/rosterModel';
import { CharacterRosterModal } from '../features/character-roster/CharacterRosterModal';
import { useCharactersStore } from '../store/charactersStore';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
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

vi.mock('../features/character-roster/characterGroupsStore', async () => {
  const actual = await vi.importActual<typeof import('../features/character-roster/characterGroupsStore')>('../features/character-roster/characterGroupsStore');
  const wrapped = Object.assign(
    (selector?: (state: ReturnType<typeof actual.useCharacterGroupsStore.getState>) => unknown) => {
      const state = actual.useCharacterGroupsStore.getState();
      return selector ? selector(state) : state;
    },
    actual.useCharacterGroupsStore,
  );
  return { ...actual, useCharacterGroupsStore: wrapped };
});

vi.mock('../shared/ui/appDialogContext', () => ({
  useAppDialog: () => ({
    confirm: async () => true,
    alert: async () => {},
    choose: async () => null,
    reviewModifierSources: async <T,>(value: T) => value,
  }),
}));

const repoRoot = resolve(__dirname, '../..');
const readSource = (relativePath: string) => readFileSync(resolve(repoRoot, relativePath), 'utf8');

function makeTab(id: string, name: string, overrides?: {
  characterId?: string;
  powerLevel?: number;
  lastModified?: number;
  identity?: string;
  groupAffiliation?: string;
  player?: string;
  stamina?: number;
}): CharacterTab {
  const character = createDefaultCharacter({
    characterId: overrides?.characterId ?? `char-${id}`,
    header: {
      name,
      player: overrides?.player ?? '',
      identity: overrides?.identity ?? '',
      base: '',
      powerLevel: overrides?.powerLevel ?? 10,
      heroPoints: 1,
      groupAffiliation: overrides?.groupAffiliation ?? '',
    },
  });
  if (overrides?.stamina !== undefined) {
    character.abilities.sta = overrides.stamina;
  }
  return {
    id,
    character,
    label: name,
    isDirty: false,
    lastModified: overrides?.lastModified ?? 1000,
  };
}

describe('characterGroupsStore', () => {
  beforeEach(() => {
    useCharacterGroupsStore.getState().resetGroups();
  });

  it('creates, renames, assigns, copies, removes, and deletes groups safely', () => {
    const store = useCharacterGroupsStore.getState();

    expect(store.createGroup('   ')).toBeNull();
    const g1 = store.createGroup('  Justice League  ');
    const g2 = store.createGroup('Villains');
    expect(g1).toBeTruthy();
    expect(g2).toBeTruthy();
    expect(useCharacterGroupsStore.getState().groups.map((g) => g.name)).toEqual(['Justice League', 'Villains']);

    store.renameGroup(g1!, 'Sentinels');
    store.renameGroup(g1!, '   ');
    expect(useCharacterGroupsStore.getState().groups[0].name).toBe('Sentinels');

    store.assignCharacterToGroup('char-a', g1!);
    store.assignCharacterToGroup('char-a', g1!); // no duplicates
    expect(useCharacterGroupsStore.getState().groups[0].characterIds).toEqual(['char-a']);

    store.copyGroupAssignment('char-a', 'char-a-copy');
    expect(useCharacterGroupsStore.getState().groups[0].characterIds).toEqual(['char-a', 'char-a-copy']);

    // Reassigning moves character cleanly out of previous group.
    store.assignCharacterToGroup('char-a-copy', g2!);
    expect(useCharacterGroupsStore.getState().groups[0].characterIds).toEqual(['char-a']);
    expect(useCharacterGroupsStore.getState().groups[1].characterIds).toEqual(['char-a-copy']);

    // Reorder within a group and move between groups / to ungrouped.
    store.assignCharacterToGroup('char-b', g1!);
    store.assignCharacterToGroup('char-c', g1!);
    store.reorderCharacterInGroup('char-c', 'char-a', g1!);
    expect(useCharacterGroupsStore.getState().groups[0].characterIds).toEqual(['char-c', 'char-a', 'char-b']);

    store.reorderCharacterInGroup('char-a-copy', 'char-a', g1!);
    expect(useCharacterGroupsStore.getState().groups[0].characterIds).toEqual(['char-c', 'char-a-copy', 'char-a', 'char-b']);
    expect(useCharacterGroupsStore.getState().groups[1].characterIds).toEqual([]);

    store.reorderCharacterInGroup('char-a-copy', '', null);
    expect(useCharacterGroupsStore.getState().groups[0].characterIds).toEqual(['char-c', 'char-a', 'char-b']);

    store.removeCharacterFromGroups('char-a');
    expect(useCharacterGroupsStore.getState().groups[0].characterIds).toEqual(['char-c', 'char-b']);

    store.deleteGroup(g2!);
    expect(useCharacterGroupsStore.getState().groups.map((g) => g.id)).toEqual([g1]);
  });
});

describe('rosterModel', () => {
  it('filters accent-insensitively across character and group fields and supports all sort modes', () => {
    const tabs = [
      makeTab('1', 'Águia Dourada', { powerLevel: 10, lastModified: 200, stamina: 2 }),
      makeTab('2', 'Lord Pumpkin', { powerLevel: 6, lastModified: 500, identity: 'Jack', groupAffiliation: 'Cabal', stamina: 10 }),
      makeTab('3', 'Techmaster', { powerLevel: 12, lastModified: 100, player: 'Guilherme' }),
    ];
    const groups = [{ id: 'g1', name: 'Heróis Clássicos', characterIds: [getCharacterGroupKey(tabs[0])] }];

    const entries = buildRosterEntries(tabs, groups, [], true, POWER_DEFS, MODIFIER_DEFS, 'Unnamed');
    expect(entries[0].groupName).toBe('Heróis Clássicos');
    expect(entries[1].groupId).toBeNull();
    expect(entries[1].isOverBudget).toBe(false);

    // Search by accented name without accent.
    expect(filterAndSortRosterEntries(entries, 'aguia', 'name').map((e) => e.tab.id)).toEqual(['1']);
    // Search by group name.
    expect(filterAndSortRosterEntries(entries, 'herois classicos', 'name').map((e) => e.tab.id)).toEqual(['1']);
    // Search by affiliation.
    expect(filterAndSortRosterEntries(entries, 'cabal', 'name').map((e) => e.tab.id)).toEqual(['2']);
    // Search by player.
    expect(filterAndSortRosterEntries(entries, 'guilherme', 'name').map((e) => e.tab.id)).toEqual(['3']);

    expect(filterAndSortRosterEntries(entries, '', 'name').map((e) => e.tab.id)).toEqual(['1', '2', '3']);
    expect(filterAndSortRosterEntries(entries, '', 'powerLevel').map((e) => e.tab.id)).toEqual(['3', '1', '2']);
    expect(filterAndSortRosterEntries(entries, '', 'recent').map((e) => e.tab.id)).toEqual(['2', '1', '3']);
    expect(filterAndSortRosterEntries(entries, '', 'ppSpent')[0].tab.id).toBe('2');
  });

  it('partitions groups preserving empty groups without query and filtering cleanly with query', () => {
    const tabs = [
      makeTab('1', 'Alpha'),
      makeTab('2', 'Beta'),
    ];
    const groups = [
      { id: 'g1', name: 'Team One', characterIds: [getCharacterGroupKey(tabs[0])] },
      { id: 'g2', name: 'Empty Squad', characterIds: [] },
    ];
    const all = buildRosterEntries(tabs, groups, [], true, POWER_DEFS, MODIFIER_DEFS, 'Unnamed');

    const fullPartition = partitionRosterByGroups(all, all, groups, false, '');
    expect(fullPartition.groupSections.map((s) => s.group.id)).toEqual(['g1', 'g2']);
    expect(fullPartition.ungrouped.map((e) => e.tab.id)).toEqual(['2']);

    const filtered = filterAndSortRosterEntries(all, 'empty', 'name');
    const queryPartition = partitionRosterByGroups(all, filtered, groups, true, 'empty');
    expect(queryPartition.groupSections.map((s) => s.group.id)).toEqual(['g2']);
    expect(queryPartition.ungrouped).toEqual([]);
  });

  it('marks over-budget only when PP budget enforcement is enabled and persists view mode safely', () => {
    const tab = makeTab('1', 'Over', { powerLevel: 1, stamina: 10 }); // 20 PP spent vs 15 PP available
    const enforced = buildRosterEntries([tab], [], [], true, POWER_DEFS, MODIFIER_DEFS, 'Unnamed');
    const unenforced = buildRosterEntries([tab], [], [], false, POWER_DEFS, MODIFIER_DEFS, 'Unnamed');
    expect(enforced[0].isOverBudget).toBe(true);
    expect(unenforced[0].isOverBudget).toBe(false);

    // Safe default in Node without localStorage.
    expect(loadRosterViewPreference()).toBe('card');
    expect(() => saveRosterViewPreference('library')).not.toThrow();
    expect(loadRosterSortPreference()).toBe('name');
    expect(() => saveRosterSortPreference('recent')).not.toThrow();
  });
});

describe('CharacterRosterModal SSR and structural integration', () => {
  beforeEach(() => {
    const tabA = makeTab('tab-a', 'Lord Pumpkin', { powerLevel: 6, identity: 'Jack' });
    const tabB = makeTab('tab-b', 'Techmaster', { powerLevel: 10 });
    useCharactersStore.getState().loadCharacters([tabA, tabB], 'tab-a');
    useCharacterGroupsStore.getState().resetGroups();
    const groupId = useCharacterGroupsStore.getState().createGroup('Defenders');
    useCharacterGroupsStore.getState().assignCharacterToGroup(getCharacterGroupKey(tabA), groupId);
  });

  afterEach(() => {
    useCharacterGroupsStore.getState().resetGroups();
    useCharactersStore.getState().clearAllCharacters();
  });

  it('renders list, card, and library modes with groups without crashing', () => {
    const listHtml = renderToStaticMarkup(
      createElement(CharacterRosterModal, {
        isOpen: true,
        onClose: () => {},
        onSelectCharacter: () => {},
        initialViewMode: 'list',
      }),
    );
    expect(listHtml).toContain('roster-folder');
    expect(listHtml).toContain('Defenders');
    expect(listHtml).toContain('roster.openGroupTabs · Defenders');
    expect(listHtml).not.toContain('roster.sort.tabs');
    expect(listHtml).toContain('roster.sort.name');
    expect(listHtml).toContain('roster.sort.powerLevel');
    expect(listHtml).toContain('roster.sort.recent');
    expect(listHtml).toContain('roster.sort.ppSpent');

    const cardHtml = renderToStaticMarkup(
      createElement(CharacterRosterModal, {
        isOpen: true,
        onClose: () => {},
        onSelectCharacter: () => {},
        initialViewMode: 'card',
      }),
    );
    expect(cardHtml).toContain('roster-group-card');
    expect(cardHtml).toContain('roster-card-grid');
    expect(cardHtml).toContain('roster.openGroupTabs · Defenders');

    const libraryHtml = renderToStaticMarkup(
      createElement(CharacterRosterModal, {
        isOpen: true,
        onClose: () => {},
        onSelectCharacter: () => {},
        initialViewMode: 'library',
      }),
    );
    expect(libraryHtml).toContain('roster-shelf');
    expect(libraryHtml).toContain('roster-poster-card');
    expect(libraryHtml).toContain('roster.openGroupTabs · Defenders');
    // Character without subtitle (Techmaster) must leave subtitle empty instead of showing power count.
    expect(libraryHtml).toContain('roster-entry-subtitle--empty');
    expect(libraryHtml).not.toContain('<p class="roster-entry-subtitle">roster.powersCount</p>');
    // Square group picker button replaces the wide <select>.
    expect(libraryHtml).toContain('aria-haspopup="menu"');
    expect(libraryHtml).not.toContain('roster-group-select');

    // Empty group disables the open-all action.
    useCharacterGroupsStore.getState().createGroup('Empty Squad');
    const emptyGroupHtml = renderToStaticMarkup(
      createElement(CharacterRosterModal, {
        isOpen: true,
        onClose: () => {},
        onSelectCharacter: () => {},
        initialViewMode: 'list',
      }),
    );
    expect(emptyGroupHtml).toMatch(/disabled=""[^>]*aria-label="roster\.openGroupTabs · Empty Squad"|aria-label="roster\.openGroupTabs · Empty Squad"[^>]*disabled=""/);
  });

  it('shows CharacterTabs on the sheet with a square floating collapse toggle and MenuBar badge', () => {
    const appSource = readSource('src/app/App.tsx');
    const menuBarSource = readSource('src/shared/ui/MenuBar.tsx');
    const tabsSource = readSource('src/features/sheet-core/CharacterTabs.tsx');

    expect(appSource).toContain('<CharacterTabs />');
    expect(appSource).toContain("{activeView === 'sheet' && <CharacterTabs />}");

    expect(menuBarSource).toContain('className="menubar-character-badge"');
    expect(menuBarSource).toContain('justify-self: center;');
    expect(menuBarSource).toContain("onViewChange('sheet');");
    expect(menuBarSource).not.toContain('CharacterAvatar');
    expect(menuBarSource).not.toContain('menubar-character-divider');

    expect(tabsSource).toContain('className="character-tabs-collapse-toggle"');
    expect(tabsSource).toContain('position: sticky;');
    expect(tabsSource).toContain('top: var(--menubar-height, 57px);');
    expect(tabsSource).toContain('inert={collapsed}');
    expect(tabsSource).toContain('grid-template-rows: 0fr;');
    expect(menuBarSource).toContain("document.documentElement.style.setProperty('--menubar-height'");

    const rosterCss = readSource('src/features/character-roster/characterRoster.css');
    const avatarSource = readSource('src/features/character-roster/CharacterAvatar.tsx');
    const overlayBlock = rosterCss.match(/\.roster-overlay\s*\{([^}]*)\}/)?.[1] ?? '';
    const modalBlock = rosterCss.match(/\.roster-modal\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(overlayBlock).toContain('position: fixed;');
    expect(overlayBlock).toContain('inset: 0;');
    expect(overlayBlock).toContain('z-index: 1000;');
    expect(modalBlock).toContain('background: var(--c-surface);');
    expect(modalBlock).toContain('animation: slideUp 0.25s ease;');
    expect(avatarSource).toContain('draggable={false}');
    expect(rosterCss).toContain('-webkit-user-drag: none;');
    expect(rosterCss).toContain('pointer-events: none;');
  });
});
