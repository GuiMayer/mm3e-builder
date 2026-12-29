import { useSlidingSelection } from '../../shared/ui/useSlidingSelection';
import { SlidersHorizontal, Ellipsis, BookOpen, BookPlus } from 'lucide-react';
import { ruleDifferences } from '../../shared/lib/ruleGroups';
import { SheetRulesDialog } from '../../shared/ui/RuleEditor';
import { lazy, Suspense, useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  ExternalLink,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  LayoutGrid,
  LibraryBig,
  List,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { MODIFIER_DEFS, POWER_DEFS } from '../../entities/gameDataLoaders';
import { copyCharacterPortrait } from '../../services/portraits/portraitLifecycle';
import { useDialogFocus } from '../../shared/hooks/useDialogFocus';
import { useToast } from '../../shared/hooks/useToast';
import { getActiveValidationRules } from '../../shared/lib/validationRules';
import { useAppDialog } from '../../shared/ui/appDialogContext';
import { useAppStore } from '../../store/appStore';
import { useCharactersStore } from '../../store/charactersStore';
import { useTabSessionStore } from '../sheet-core/tabSessionStore';
import { useResourcesStore } from '../../store/resourcesStore';
import { CharacterAvatar } from './CharacterAvatar';
import {
  getCharacterGroupKey,
  useCharacterGroupsStore,
  type CharacterGroup,
} from './characterGroupsStore';
import {
  buildRosterEntries,
  filterAndSortRosterEntries,
  loadRosterSortPreference,
  loadRosterViewPreference,
  partitionRosterByGroups,
  saveRosterSortPreference,
  saveRosterViewPreference,
  type RosterEntry,
  type RosterSortMode,
  type RosterViewMode,
} from './rosterModel';
import './characterRoster.css';

const CharacterCreationDialog = lazy(() =>
  import('../character-creation/CharacterCreationDialog').then((module) => ({
    default: module.CharacterCreationDialog,
  })),
);

export interface CharacterRosterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectCharacter: (tabId: string) => void;
  initialViewMode?: RosterViewMode;
}

const ArchetypeEditor=lazy(()=>import('../character-creation/ArchetypeEditor'));
type GroupMenuState = {
  actions?: RosterEntry;
  entryKey: string;
  currentGroupId: string | null;
  top: number;
  left: number;
};

type DropTargetState =
  | { kind: 'group'; groupId: string | null }
  | { kind: 'entry'; tabId: string }
  | null;

function toggleSetMember(prev: Set<string>, id: string): Set<string> {
  const next = new Set(prev);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

function formatPPReadout(entry: RosterEntry, enforcePPBudget: boolean, ppLabel: string) {
  if (!enforcePPBudget) {
    return `${entry.summary.totalSpent} ${ppLabel} · ∞`;
  }
  const base = `${entry.summary.totalSpent} / ${entry.summary.totalAvailable} ${ppLabel}`;
  return entry.summary.remaining < 0 ? `${base} (${entry.summary.remaining})` : base;
}

function budgetRatio(entry: RosterEntry): number {
  if (entry.summary.totalAvailable <= 0) return entry.summary.totalSpent > 0 ? 100 : 0;
  return Math.min(100, Math.max(0, Math.round((entry.summary.totalSpent / entry.summary.totalAvailable) * 100)));
}

export function CharacterRosterModal({
  isOpen,
  onClose,
  onSelectCharacter,
  initialViewMode,
}: CharacterRosterModalProps) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const dialog = useAppDialog();
  const contentRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const newGroupInputRef = useRef<HTMLInputElement>(null);
  const groupMenuRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  const tabs = useCharactersStore((s) => s.tabs);
  const activeCharacterId = useCharactersStore((s) => s.activeCharacterId);
  const duplicateCharacter = useCharactersStore((s) => s.duplicateCharacter);
  const removeCharacter = useCharactersStore((s) => s.removeCharacter);
  const resources = useResourcesStore((s) => s.resources);
  const validationRules = useAppStore((s) => s.validationRules);
  const enforcePPBudget = getActiveValidationRules(validationRules).enforcePPBudget;

  const groups = useCharacterGroupsStore((s) => s.groups);
  const createGroup = useCharacterGroupsStore((s) => s.createGroup);
  const renameGroup = useCharacterGroupsStore((s) => s.renameGroup);
  const deleteGroup = useCharacterGroupsStore((s) => s.deleteGroup);
  const assignCharacterToGroup = useCharacterGroupsStore((s) => s.assignCharacterToGroup);
  const reorderCharacterInGroup = useCharacterGroupsStore((s) => s.reorderCharacterInGroup);
  const copyGroupAssignment = useCharacterGroupsStore((s) => s.copyGroupAssignment);
  const removeCharacterFromGroups = useCharacterGroupsStore((s) => s.removeCharacterFromGroups);

  const [viewMode, setViewMode] = useState<RosterViewMode>(() => initialViewMode ?? loadRosterViewPreference());
  const viewSelectionRef = useSlidingSelection<HTMLDivElement>(viewMode);
  const [sortMode, setSortMode] = useState<RosterSortMode>(loadRosterSortPreference);
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [ruleTarget, setRuleTarget] = useState<string>();
  const [personal,setPersonal]=useState(false);
  const [draft,setDraft]=useState<import('../character-creation/archetypeDraft').DraftSource>();
  const [creatingCharacter, setCreatingCharacter] = useState(false);

  const [creatingGroup, setCreatingGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [pendingAssignKey, setPendingAssignKey] = useState<string | null>(null);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editingGroupName, setEditingGroupName] = useState('');

  const [groupMenu, setGroupMenu] = useState<GroupMenuState | null>(null);
  const [draggedTabId, setDraggedTabId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<DropTargetState>(null);

  const [expandedListGroups, setExpandedListGroups] = useState<Set<string>>(() => new Set());
  const [expandedCardGroups, setExpandedCardGroups] = useState<Set<string>>(() => new Set());
  const [collapsedShelves, setCollapsedShelves] = useState<Set<string>>(() => new Set());

  const inlineFormActive = creatingGroup || editingGroupId !== null || groupMenu !== null;
  useDialogFocus(contentRef, isOpen, onClose, !creatingCharacter && !inlineFormActive, groupMenuRef);

  useEffect(() => {
    if (!groupMenu) return;
    const trigger = contentRef.current?.querySelector<HTMLElement>('[aria-haspopup="menu"][aria-expanded="true"]');
    groupMenuRef.current?.querySelector<HTMLElement>('[aria-checked="true"],button:first-child')?.focus({ preventScroll: true });
    function handleOutside(event: MouseEvent) {
      if (groupMenuRef.current?.contains(event.target as Node)) return;
      setGroupMenu(null);
    }
    function handleKeyDown(event: KeyboardEvent) {
      const items = Array.from(groupMenuRef.current?.querySelectorAll('button') ?? []);
      if (items.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
        event.preventDefault();
        const current = items.findIndex(item => item === document.activeElement);
        items[(current + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
        return;
      }
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setGroupMenu(null);
    }
    function handleScroll() {
      setGroupMenu(null);
    }
    const body = bodyRef.current;
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKeyDown, true);
    body?.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      if (document.activeElement === document.body) trigger?.focus({ preventScroll: true });
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKeyDown, true);
      body?.removeEventListener('scroll', handleScroll);
    };
  }, [groupMenu]);

  const allEntries = useMemo(
    () =>
      buildRosterEntries(
        tabs,
        groups,
        resources,
        enforcePPBudget,
        POWER_DEFS,
        MODIFIER_DEFS,
        t('tabs.unnamed'),
      ),
    [tabs, groups, resources, enforcePPBudget, t],
  );

  const filteredEntries = useMemo(
    () => filterAndSortRosterEntries(allEntries, deferredQuery, sortMode),
    [allEntries, deferredQuery, sortMode],
  );

  const hasQuery = deferredQuery.trim().length > 0;
  const { groupSections, ungrouped } = useMemo(
    () => partitionRosterByGroups(allEntries, filteredEntries, groups, hasQuery, deferredQuery),
    [allEntries, filteredEntries, groups, hasQuery, deferredQuery],
  );

  if (!isOpen) return null;

  const ppLabel = t('common.pp');
  const plShort = t('roster.plShort');

  function changeViewMode(next: RosterViewMode) {
    setGroupMenu(null);
    setViewMode(next);
    saveRosterViewPreference(next);
  }

  function changeSortMode(next: RosterSortMode) {
    setGroupMenu(null);
    setSortMode(next);
    saveRosterSortPreference(next);
  }

  function handleOpenNewGroup(assignKey: string | null = null) {
    setGroupMenu(null);
    setPendingAssignKey(assignKey);
    setCreatingGroup(true);
    setNewGroupName('');
    requestAnimationFrame(() => newGroupInputRef.current?.focus());
  }

  function submitNewGroup(event: React.FormEvent) {
    event.preventDefault();
    const id = createGroup(newGroupName);
    if (!id) return;
    if (pendingAssignKey) {
      assignCharacterToGroup(pendingAssignKey, id);
      setPendingAssignKey(null);
    }
    setCreatingGroup(false);
    setNewGroupName('');
    setExpandedListGroups((prev) => new Set(prev).add(id));
    setExpandedCardGroups((prev) => new Set(prev).add(id));
  }

  function startRenameGroup(event: React.MouseEvent, group: CharacterGroup) {
    event.stopPropagation();
    setGroupMenu(null);
    setEditingGroupId(group.id);
    setEditingGroupName(group.name);
  }

  function commitRenameGroup(groupId: string) {
    renameGroup(groupId, editingGroupName);
    setEditingGroupId(null);
    setEditingGroupName('');
  }

  async function handleDeleteGroup(event: React.MouseEvent, group: CharacterGroup) {
    event.stopPropagation();
    setGroupMenu(null);
    const confirmed = await dialog.confirm({
      title: t('roster.deleteGroup'),
      message: t('roster.deleteGroupConfirm', { name: group.name }),
      confirmLabel: t('roster.delete'),
      danger: true,
    });
    if (!confirmed) return;
    deleteGroup(group.id);
  }

  function handleDuplicateCharacter(event: React.MouseEvent, entry: RosterEntry) {
    event.stopPropagation();
    setGroupMenu(null);
    const sourceTab = useCharactersStore.getState().getCharacterById(entry.tab.id);
    const copyId = duplicateCharacter(entry.tab.id);
    if (copyId) useTabSessionStore.getState().showTab(copyId);
    const copyTab = useCharactersStore.getState().getCharacterById(copyId);
    if (sourceTab && copyTab) {
      copyGroupAssignment(getCharacterGroupKey(sourceTab), getCharacterGroupKey(copyTab));
      void copyCharacterPortrait(sourceTab.character, copyTab.character).catch(() =>
        showToast(t('portrait.copyError'), 'error'),
      );
    }
  }

  async function handleDeleteCharacter(event: React.MouseEvent, entry: RosterEntry) {
    event.stopPropagation();
    setGroupMenu(null);
    const confirmed = await dialog.confirm({
      title: t('tabs.closeTitle'),
      message: t('roster.deleteCharacterConfirm', { name: entry.name }),
      confirmLabel: t('roster.delete'),
      danger: true,
    });
    if (!confirmed) return;
    removeCharacter(entry.tab.id);
    removeCharacterFromGroups(entry.key);
  }

  function openGroupMenu(event: React.MouseEvent<HTMLButtonElement>, entry: RosterEntry) {
    event.stopPropagation();
    if (groupMenu?.entryKey === entry.key) {
      setGroupMenu(null);
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const menuWidth = Math.min(236,window.innerWidth-24);
    const estimatedHeight = Math.min(260, 200 + groups.length * 36);
    const left = Math.max(12, Math.min(window.innerWidth - menuWidth - 12, rect.left));
    const openAbove = rect.bottom + estimatedHeight > window.innerHeight - 12 && rect.top > estimatedHeight;
    const top = openAbove ? Math.max(12, rect.top - estimatedHeight - 4) : Math.min(window.innerHeight - 12, rect.bottom + 4);
    setGroupMenu({ actions:entry, entryKey: entry.key, currentGroupId: entry.groupId, top, left });
  }

  function handleCharacterDragStart(event: React.DragEvent, entry: RosterEntry) {
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, input, select')) {
      event.preventDefault();
      return;
    }
    setGroupMenu(null);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', entry.tab.id);
    setDraggedTabId(entry.tab.id);
  }

  function clearDragState() {
    setDraggedTabId(null);
    setDropTarget(null);
  }

  function findDraggedEntry(event: React.DragEvent): RosterEntry | undefined {
    const id = draggedTabId || event.dataTransfer.getData('text/plain');
    return id ? allEntries.find((entry) => entry.tab.id === id) : undefined;
  }

  function handleDropOnGroup(event: React.DragEvent, targetGroupId: string | null) {
    event.preventDefault();
    event.stopPropagation();
    const draggedEntry = findDraggedEntry(event);
    clearDragState();
    if (!draggedEntry) return;
    assignCharacterToGroup(draggedEntry.key, targetGroupId);
    if (targetGroupId !== null) {
      setExpandedListGroups((prev) => new Set(prev).add(targetGroupId));
      setExpandedCardGroups((prev) => new Set(prev).add(targetGroupId));
    }
  }

  function handleDropOnEntry(event: React.DragEvent, targetEntry: RosterEntry) {
    event.preventDefault();
    event.stopPropagation();
    const draggedEntry = findDraggedEntry(event);
    clearDragState();
    if (!draggedEntry || draggedEntry.tab.id === targetEntry.tab.id) return;
    moveEntry(draggedEntry, targetEntry);
  }

  function moveEntry(draggedEntry: RosterEntry, targetEntry: RosterEntry) {
    reorderCharacterInGroup(draggedEntry.key, targetEntry.key, targetEntry.groupId);
    const currentTabs = useCharactersStore.getState().tabs;
    const fromIndex = currentTabs.findIndex((tab) => tab.id === draggedEntry.tab.id);
    const toIndex = currentTabs.findIndex((tab) => tab.id === targetEntry.tab.id);
    if (fromIndex !== -1 && toIndex !== -1 && fromIndex !== toIndex) {
      const nextOrder = [...currentTabs];
      const [moved] = nextOrder.splice(fromIndex, 1);
      nextOrder.splice(toIndex, 0, moved);
      useCharactersStore.getState().reorderTabs(nextOrder.map((tab) => tab.id));
    }
  }

  function isGroupTargeted(groupId: string | null): boolean {
    return dropTarget?.kind === 'group' && dropTarget.groupId === groupId;
  }

  function isEntryTargeted(tabId: string): boolean {
    return dropTarget?.kind === 'entry' && dropTarget.tabId === tabId;
  }

  function selectButton(entry: RosterEntry) {
    return <button type="button" className="roster-select"
      aria-current={entry.tab.id === activeCharacterId ? 'true' : undefined}
      onClick={event => { event.stopPropagation(); onSelectCharacter(entry.tab.id); }}>
      {entry.name}
    </button>;
  }

  function renderCharacterActions(entry: RosterEntry) {
    const differences = ruleDifferences(entry.tab.character.validationRules, validationRules);
    const ruleTitle = t('menu.validationRules') + (differences.length ? ' · '+differences.map(k=>t(`cfg.${k}`)).join(', ') : '');
    const isMenuOpen = groupMenu?.entryKey === entry.key;
    return (
      <div className="roster-entry-actions" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="roster-icon-btn"
          title={ruleTitle} aria-label={ruleTitle+' · '+entry.name} data-rules={differences.length?'custom':'default'}
          onClick={() => setRuleTarget(entry.tab.id)}><SlidersHorizontal size={15}/></button>
        <button type="button" className="roster-icon-btn" title={t('arch.more')}
          aria-label={t('arch.more')+' · '+entry.name} aria-haspopup="menu" aria-expanded={isMenuOpen}
          onClick={e=>openGroupMenu(e,entry)}><Ellipsis size={17}/></button>
      </div>
    );
  }

  function renderGroupNameOrEditor(group: CharacterGroup) {
    if (editingGroupId === group.id) {
      return (
        <input
          type="text"
          className="roster-inline-input"
          autoFocus
          maxLength={60}
          aria-label={t('roster.renameGroup')}
          value={editingGroupName}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => setEditingGroupName(e.target.value)}
          onBlur={() => commitRenameGroup(group.id)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Enter') {
              e.preventDefault();
              commitRenameGroup(group.id);
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setEditingGroupId(null);
              setEditingGroupName('');
            }
          }}
        />
      );
    }
    return <span className="roster-group-title">{group.name}</span>;
  }

  function handleOpenGroup(event: React.MouseEvent, group: CharacterGroup) {
    event.stopPropagation();
    setGroupMenu(null);
    const order = new Map(group.characterIds.map((id, index) => [id, index]));
    const memberTabIds = allEntries
      .filter((entry) => entry.groupId === group.id)
      .sort((a, b) => (order.get(a.key) ?? Number.MAX_SAFE_INTEGER) - (order.get(b.key) ?? Number.MAX_SAFE_INTEGER))
      .map((entry) => entry.tab.id);
    if (memberTabIds.length === 0) return;
    useTabSessionStore.getState().showTabs(memberTabIds);
    const targetTabId =
      activeCharacterId && memberTabIds.includes(activeCharacterId)
        ? activeCharacterId
        : memberTabIds[0];
    onSelectCharacter(targetTabId);
  }

  function renderGroupManageButtons(group: CharacterGroup, totalCount: number) {
    return (
      <div className="roster-group-actions" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="roster-icon-btn"
          disabled={totalCount === 0}
          title={t('roster.openGroupTabs')}
          aria-label={`${t('roster.openGroupTabs')} · ${group.name}`}
          onClick={(e) => handleOpenGroup(e, group)}
        >
          <ExternalLink size={13} />
        </button>
        <button
          type="button"
          className="roster-icon-btn"
          title={t('roster.renameGroup')}
          aria-label={t('roster.renameGroup')}
          onClick={(e) => startRenameGroup(e, group)}
        >
          <Pencil size={13} />
        </button>
        <button
          type="button"
          className="roster-icon-btn roster-icon-btn--danger"
          title={t('roster.deleteGroup')}
          aria-label={t('roster.deleteGroup')}
          onClick={(e) => void handleDeleteGroup(e, group)}
        >
          <Trash2 size={13} />
        </button>
      </div>
    );
  }

  function renderSubtitle(entry: RosterEntry): string {
    const parts = [entry.identity, entry.groupAffiliation, entry.series].filter(Boolean);
    return parts.join(' · ');
  }

  function renderListRow(entry: RosterEntry) {
    const isActive = entry.tab.id === activeCharacterId;
    const subtitle = renderSubtitle(entry);
    const dragging = draggedTabId === entry.tab.id;
    const targeted = isEntryTargeted(entry.tab.id);
    return (
      <div
        key={entry.tab.id}
        draggable
        className={`roster-list-row ${isActive ? 'roster-list-row--active' : ''} ${dragging ? 'roster-item--dragging' : ''} ${targeted ? 'roster-item--drop-target' : ''}`}
        onClick={() => onSelectCharacter(entry.tab.id)}
        onDragStart={(e) => handleCharacterDragStart(e, entry)}
        onDragEnd={clearDragState}
        onDragOver={(e) => {
          if (!draggedTabId || draggedTabId === entry.tab.id) return;
          e.preventDefault();
          e.stopPropagation();
          e.dataTransfer.dropEffect = 'move';
          setDropTarget({ kind: 'entry', tabId: entry.tab.id });
        }}
        onDrop={(e) => handleDropOnEntry(e, entry)}
      >
        <CharacterAvatar
          characterId={entry.tab.character.characterId}
          portraitUrl={entry.tab.character.header.portraitUrl}
          portraitFit={entry.tab.character.header.portraitFit}
          name={entry.name}
          variant="list"
        />
        <div className="roster-list-identity">
          <span className="roster-entry-name">
            {selectButton(entry)}
            {entry.tab.isDirty && <span className="roster-dirty-dot" title={t('roster.unsavedChanges')}>•</span>}
            {isActive && <span className="roster-pill roster-pill--active">{t('roster.active')}</span>}
          </span>
          {subtitle && <span className="roster-entry-subtitle">{subtitle}</span>}
        </div>
        <div className="roster-list-meta">
          <span className="roster-pill">{plShort} {entry.powerLevel}</span>
          <span className={`roster-pp ${entry.isOverBudget ? 'roster-pp--over' : ''}`}>
            {formatPPReadout(entry, entry.budgetEnabled, ppLabel)}
          </span>
          <span className="roster-powers-count">{t('roster.powersCount', { count: entry.powerCount })}</span>
        </div>
        {renderCharacterActions(entry)}
      </div>
    );
  }

  function renderCharacterCard(entry: RosterEntry, groupedLabel?: string) {
    const isActive = entry.tab.id === activeCharacterId;
    const subtitle = renderSubtitle(entry);
    const ratio = budgetRatio(entry);
    const dragging = draggedTabId === entry.tab.id;
    const targeted = isEntryTargeted(entry.tab.id);
    return (
      <article
        key={entry.tab.id}
        draggable
        className={`roster-card ${isActive ? 'roster-card--active' : ''} ${groupedLabel ? 'roster-card--grouped' : ''} ${dragging ? 'roster-item--dragging' : ''} ${targeted ? 'roster-item--drop-target' : ''}`}
        onClick={() => onSelectCharacter(entry.tab.id)}
        onDragStart={(e) => handleCharacterDragStart(e, entry)}
        onDragEnd={clearDragState}
        onDragOver={(e) => {
          if (!draggedTabId || draggedTabId === entry.tab.id) return;
          e.preventDefault();
          e.stopPropagation();
          e.dataTransfer.dropEffect = 'move';
          setDropTarget({ kind: 'entry', tabId: entry.tab.id });
        }}
        onDrop={(e) => handleDropOnEntry(e, entry)}
      >
        <div className="roster-card-top">
          <CharacterAvatar
            characterId={entry.tab.character.characterId}
            portraitUrl={entry.tab.character.header.portraitUrl}
            portraitFit={entry.tab.character.header.portraitFit}
            name={entry.name}
            variant="card"
          />
          <div className="roster-card-heading">
            <h4 className="roster-entry-name">
              {selectButton(entry)}
              {entry.tab.isDirty && <span className="roster-dirty-dot">•</span>}
            </h4>
            {subtitle && <p className="roster-entry-subtitle">{subtitle}</p>}
          </div>
        </div>
        <div className="roster-card-pills">
          <span className="roster-pill">{plShort} {entry.powerLevel}</span>
          {isActive && <span className="roster-pill roster-pill--active">{t('roster.active')}</span>}
          {entry.campaignMode && (
            <span className="roster-pill roster-pill--campaign">
              <Sparkles size={11} aria-hidden="true" />
              {t('menu.campaignMode')}
            </span>
          )}
          {groupedLabel && <span className="roster-pill roster-pill--group">{groupedLabel}</span>}
        </div>
        <div className="roster-budget">
          <div className="roster-budget-text">
            <span className={`roster-pp ${entry.isOverBudget ? 'roster-pp--over' : ''}`}>
              {formatPPReadout(entry, entry.budgetEnabled, ppLabel)}
            </span>
            <span className="roster-powers-count">{t('roster.powersCount', { count: entry.powerCount })}</span>
          </div>
          {entry.budgetEnabled && (
            <div className="roster-budget-bar" aria-hidden="true">
              <span
                className={entry.isOverBudget ? 'roster-budget-fill roster-budget-fill--over' : 'roster-budget-fill'}
                style={{ width: `${ratio}%` }}
              />
            </div>
          )}
        </div>
        {renderCharacterActions(entry)}
      </article>
    );
  }

  function renderPosterCard(entry: RosterEntry) {
    const isActive = entry.tab.id === activeCharacterId;
    const subtitle = renderSubtitle(entry);
    const ratio = budgetRatio(entry);
    const dragging = draggedTabId === entry.tab.id;
    const targeted = isEntryTargeted(entry.tab.id);
    return (
      <article
        key={entry.tab.id}
        draggable
        className={`roster-poster-card ${isActive ? 'roster-poster-card--active' : ''} ${dragging ? 'roster-item--dragging' : ''} ${targeted ? 'roster-item--drop-target' : ''}`}
        onClick={() => onSelectCharacter(entry.tab.id)}
        onDragStart={(e) => handleCharacterDragStart(e, entry)}
        onDragEnd={clearDragState}
        onDragOver={(e) => {
          if (!draggedTabId || draggedTabId === entry.tab.id) return;
          e.preventDefault();
          e.stopPropagation();
          e.dataTransfer.dropEffect = 'move';
          setDropTarget({ kind: 'entry', tabId: entry.tab.id });
        }}
        onDrop={(e) => handleDropOnEntry(e, entry)}
      >
        <div className="roster-poster-media">
          <CharacterAvatar
            characterId={entry.tab.character.characterId}
            portraitUrl={entry.tab.character.header.portraitUrl}
            portraitFit={entry.tab.character.header.portraitFit}
            name={entry.name}
            variant="poster"
          />
          <div className="roster-poster-scrim" aria-hidden="true" />
          <div className="roster-poster-badges">
            <span className="roster-pill roster-pill--overlay">{plShort} {entry.powerLevel}</span>
            {isActive && <span className="roster-pill roster-pill--active">{t('roster.active')}</span>}
          </div>
        </div>
        <div className="roster-poster-body">
          <h4 className="roster-entry-name">
            {selectButton(entry)}
            {entry.tab.isDirty && <span className="roster-dirty-dot">•</span>}
          </h4>
          {subtitle ? (
            <p className="roster-entry-subtitle">{subtitle}</p>
          ) : (
            <p className="roster-entry-subtitle roster-entry-subtitle--empty" aria-hidden="true" />
          )}
          <div className="roster-budget">
            <div className="roster-budget-text">
              <span className={`roster-pp ${entry.isOverBudget ? 'roster-pp--over' : ''}`}>
                {formatPPReadout(entry, entry.budgetEnabled, ppLabel)}
              </span>
              <span className="roster-powers-count">{t('roster.powersCount', { count: entry.powerCount })}</span>
            </div>
            {entry.budgetEnabled && (
              <div className="roster-budget-bar" aria-hidden="true">
                <span
                  className={entry.isOverBudget ? 'roster-budget-fill roster-budget-fill--over' : 'roster-budget-fill'}
                  style={{ width: `${ratio}%` }}
                />
              </div>
            )}
          </div>
          {renderCharacterActions(entry)}
        </div>
      </article>
    );
  }

  function renderUngroupedDropzone() {
    if (!draggedTabId || groups.length === 0) return null;
    return (
      <div
        className={`roster-ungrouped-dropzone ${isGroupTargeted(null) ? 'roster-drop-target' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          setDropTarget({ kind: 'group', groupId: null });
        }}
        onDrop={(e) => handleDropOnGroup(e, null)}
      >
        {t('roster.dropToUngroup')}
      </div>
    );
  }

  function renderListView() {
    return (
      <div className="roster-list">
        {groupSections.map(({ group, entries, totalCount }) => {
          const isExpanded = hasQuery || expandedListGroups.has(group.id);
          return (
            <div
              key={group.id}
              className={`roster-folder ${isGroupTargeted(group.id) ? 'roster-drop-target' : ''}`}
              data-open={isExpanded}
              onDragOver={(e) => {
                if (!draggedTabId) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                setDropTarget({ kind: 'group', groupId: group.id });
              }}
              onDrop={(e) => handleDropOnGroup(e, group.id)}
            >
              <div className="roster-folder-header">
                <button
                  type="button"
                  className="roster-folder-row"
                  aria-expanded={isExpanded}
                  onClick={() => setExpandedListGroups((prev) => toggleSetMember(prev, group.id))}
                >
                  {isExpanded ? <ChevronDown size={16} aria-hidden="true" /> : <ChevronRight size={16} aria-hidden="true" />}
                  {isExpanded ? <FolderOpen size={17} aria-hidden="true" /> : <Folder size={17} aria-hidden="true" />}
                  {renderGroupNameOrEditor(group)}
                  <span className="roster-count-pill">{hasQuery ? `${entries.length}/${totalCount}` : totalCount}</span>
                </button>
                {renderGroupManageButtons(group, totalCount)}
              </div>
              <div className="roster-folder-collapse" inert={!isExpanded}>
                <div className="roster-folder-children">
                  {entries.length > 0 ? (
                    entries.map(renderListRow)
                  ) : (
                    <p className="roster-empty-group">{t('roster.emptyGroup')}</p>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        {ungrouped.length > 0 && groups.length > 0 && (
          <div className="roster-section-label">{t('roster.ungrouped')}</div>
        )}
        {ungrouped.map(renderListRow)}
        {renderUngroupedDropzone()}
      </div>
    );
  }

  function renderCardView() {
    return (
      <>
        <div className="roster-card-grid">
          {groupSections.flatMap(({ group, entries, totalCount }) => {
            const isExpanded = hasQuery || expandedCardGroups.has(group.id);
            const previewMembers = entries.slice(0, 4);
            const groupCard = (
              <article
                key={`group:${group.id}`}
                className={`roster-group-card ${isExpanded ? 'roster-group-card--open' : ''} ${isGroupTargeted(group.id) ? 'roster-drop-target' : ''}`}
                onClick={() => setExpandedCardGroups((prev) => toggleSetMember(prev, group.id))}
                onDragOver={(e) => {
                  if (!draggedTabId) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  setDropTarget({ kind: 'group', groupId: group.id });
                }}
                onDrop={(e) => handleDropOnGroup(e, group.id)}
              >
                <div className="roster-group-card-top">
                  <div className="roster-group-mosaic" aria-hidden="true">
                    {previewMembers.length > 0 ? (
                      previewMembers.map((member) => (
                        <CharacterAvatar
                          key={member.tab.id}
                          characterId={member.tab.character.characterId}
                          portraitUrl={member.tab.character.header.portraitUrl}
                          portraitFit={member.tab.character.header.portraitFit}
                          name={member.name}
                          variant="mosaic"
                        />
                      ))
                    ) : (
                      <Folder size={22} />
                    )}
                  </div>
                  <div className="roster-card-heading">
                    <span className="roster-group-kicker">
                      {isExpanded ? <FolderOpen size={12} aria-hidden="true" /> : <Folder size={12} aria-hidden="true" />}
                      {t('roster.groupLabel')}
                    </span>
                    <h4 className="roster-group-card-name">{editingGroupId === group.id ? renderGroupNameOrEditor(group) :
                      <button type="button" className="roster-select" aria-expanded={isExpanded}
                        onClick={event => { event.stopPropagation(); setExpandedCardGroups(prev => toggleSetMember(prev, group.id)); }}>
                        {group.name}
                      </button>}</h4>
                  </div>
                  {isExpanded ? <ChevronDown size={18} aria-hidden="true" /> : <ChevronRight size={18} aria-hidden="true" />}
                </div>
                <div className="roster-group-card-footer">
                  <span className="roster-count-pill">
                    {t('roster.membersCount', { count: hasQuery ? entries.length : totalCount })}
                  </span>
                  {renderGroupManageButtons(group, totalCount)}
                </div>
              </article>
            );
            if (!isExpanded) return [groupCard];
            return [groupCard, ...entries.map((entry) => renderCharacterCard(entry, group.name))];
          })}
          {ungrouped.map((entry) => renderCharacterCard(entry))}
        </div>
        {draggedTabId && groups.length > 0 && (
          <div style={{ marginTop: 12 }}>{renderUngroupedDropzone()}</div>
        )}
      </>
    );
  }

  function renderShelf(
    shelfKey: string,
    targetGroupId: string | null,
    label: React.ReactNode,
    countLabel: string,
    entries: RosterEntry[],
    actions?: React.ReactNode,
    isGroupShelf = false,
  ) {
    const collapsed = collapsedShelves.has(shelfKey);
    return (
      <section
        key={shelfKey}
        className={`roster-shelf ${isGroupTargeted(targetGroupId) ? 'roster-drop-target' : ''}`}
        data-collapsed={collapsed}
        onDragOver={(e) => {
          if (!draggedTabId) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          setDropTarget({ kind: 'group', groupId: targetGroupId });
        }}
        onDrop={(e) => handleDropOnGroup(e, targetGroupId)}
      >
        <div className="roster-shelf-header">
          <div className="roster-shelf-title-wrap">
            {isGroupShelf ? <FolderOpen size={16} aria-hidden="true" /> : <LibraryBig size={16} aria-hidden="true" />}
            {label}
            <span className="roster-count-pill">{countLabel}</span>
          </div>
          <div className="roster-shelf-controls">
            {actions}
            <button
              type="button"
              className="roster-shelf-toggle"
              aria-expanded={!collapsed}
              onClick={() => setCollapsedShelves((prev) => toggleSetMember(prev, shelfKey))}
            >
              <span>{t(collapsed ? 'roster.expandShelf' : 'roster.collapseShelf')}</span>
              {collapsed ? <ChevronRight size={15} aria-hidden="true" /> : <ChevronDown size={15} aria-hidden="true" />}
            </button>
          </div>
        </div>
        {entries.length > 0 ? (
          <div className="roster-shelf-grid">
            {entries.map(renderPosterCard)}
          </div>
        ) : (
          <p className="roster-empty-group">{t('roster.emptyGroup')}</p>
        )}
      </section>
    );
  }

  function renderLibraryView() {
    return (
      <div className="roster-library">
        {groupSections.map(({ group, entries, totalCount }) =>
          renderShelf(
            `group:${group.id}`,
            group.id,
            renderGroupNameOrEditor(group),
            hasQuery ? `${entries.length}/${totalCount}` : String(totalCount),
            entries,
            renderGroupManageButtons(group, totalCount),
            true,
          ),
        )}
        {(ungrouped.length > 0 || groupSections.length === 0 || Boolean(draggedTabId)) &&
          renderShelf(
            'ungrouped',
            null,
            <span className="roster-group-title">{t(groups.length > 0 ? 'roster.ungrouped' : 'roster.allCharacters')}</span>,
            String(ungrouped.length),
            ungrouped,
            undefined,
            false,
          )}
      </div>
    );
  }

  const noResults = filteredEntries.length === 0 && groupSections.length === 0;

  return (
    <>
      <div className="modal-overlay roster-overlay" onClick={onClose}>
        <div
          ref={contentRef}
          data-mm-modal
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          className="modal-content roster-modal"
          onClick={(e) => e.stopPropagation()}
        >
          <header className="roster-header">
            <div className="roster-header-title">
              <h2 id={titleId}>{t('roster.title')}</h2>
              <span className="roster-count-pill">{tabs.length}</span>
            </div>
            <div className="roster-header-actions">
              <button type="button" className="roster-btn roster-btn--secondary" aria-label={t('creation.archetypes')}
                onClick={()=>{setPersonal(true);setCreatingCharacter(true);}}>
                <BookOpen size={15}/><span>{t('creation.archetypes')}</span>
              </button>
              <button type="button" className="roster-btn roster-btn--secondary" onClick={() => handleOpenNewGroup(null)}>
                <FolderPlus size={15} aria-hidden="true" />
                <span>{t('roster.newGroup')}</span>
              </button>
              <button type="button" className="roster-btn roster-btn--primary" onClick={() => setCreatingCharacter(true)}>
                <Plus size={16} aria-hidden="true" />
                <span>{t('tabs.newCharacter')}</span>
              </button>
              <button type="button" className="modal-close" onClick={onClose} aria-label={t('builder.close')}>
                <X size={20} />
              </button>
            </div>
          </header>

          {creatingGroup && (
            <form className="roster-new-group-bar" onSubmit={submitNewGroup}>
              <FolderPlus size={16} aria-hidden="true" />
              <input
                ref={newGroupInputRef}
                type="text"
                className="app-input"
                maxLength={60}
                placeholder={t('roster.groupNamePlaceholder')}
                aria-label={t('roster.groupNamePlaceholder')}
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    e.stopPropagation();
                    setCreatingGroup(false);
                    setNewGroupName('');
                    setPendingAssignKey(null);
                  }
                }}
              />
              <button type="submit" className="roster-btn roster-btn--primary" disabled={!newGroupName.trim()}>
                {t('roster.create')}
              </button>
              <button
                type="button"
                className="roster-btn roster-btn--ghost"
                onClick={() => {
                  setCreatingGroup(false);
                  setNewGroupName('');
                  setPendingAssignKey(null);
                }}
              >
                {t('common.cancel')}
              </button>
            </form>
          )}

          <div className="roster-toolbar">
            <label className="roster-search">
              <Search size={16} aria-hidden="true" />
              <input
                type="search"
                value={query}
                placeholder={t('roster.searchPlaceholder')}
                aria-label={t('roster.searchPlaceholder')}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && (
                <button
                  type="button"
                  className="roster-search-clear"
                  aria-label={t('roster.clearSearch')}
                  onClick={() => setQuery('')}
                >
                  <X size={14} />
                </button>
              )}
            </label>

            <label className="roster-sort">
              <span>{t('roster.sortLabel')}</span>
              <select
                className="app-select"
                value={sortMode}
                onChange={(e) => changeSortMode(e.target.value as RosterSortMode)}
              >
                <option value="name">{t('roster.sort.name')}</option>
                <option value="powerLevel">{t('roster.sort.powerLevel')}</option>
                <option value="recent">{t('roster.sort.recent')}</option>
                <option value="ppSpent">{t('roster.sort.ppSpent')}</option>
              </select>
            </label>

            <div ref={viewSelectionRef} className="roster-view-switcher sliding-selection" role="group" aria-label={t('roster.viewMode')}>
              <button
                type="button"
                aria-pressed={viewMode === 'list'}
                title={t('roster.view.list')}
                onClick={() => changeViewMode('list')}
              >
                <List size={15} aria-hidden="true" />
                <span>{t('roster.view.list')}</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'card'}
                title={t('roster.view.card')}
                onClick={() => changeViewMode('card')}
              >
                <LayoutGrid size={15} aria-hidden="true" />
                <span>{t('roster.view.card')}</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'library'}
                title={t('roster.view.library')}
                onClick={() => changeViewMode('library')}
              >
                <LibraryBig size={15} aria-hidden="true" />
                <span>{t('roster.view.library')}</span>
              </button>
            </div>
          </div>

          <div className="roster-body" ref={bodyRef}>
            {tabs.length === 0 ? (
              <div className="roster-empty-state">
                <p>{t('roster.emptyRoster')}</p>
                <button type="button" className="roster-btn roster-btn--primary" onClick={() => setCreatingCharacter(true)}>
                  <Plus size={16} aria-hidden="true" />
                  <span>{t('tabs.newCharacter')}</span>
                </button>
              </div>
            ) : noResults ? (
              <div className="roster-empty-state">
                <p>{t('roster.noResults')}</p>
              </div>
            ) : viewMode === 'list' ? (
              renderListView()
            ) : viewMode === 'library' ? (
              renderLibraryView()
            ) : (
              renderCardView()
            )}
          </div>
        </div>
      </div>

      {groupMenu && (
        <div
          ref={groupMenuRef}
          className="roster-group-menu" data-actions={!!groupMenu.actions}
          role="menu"
          aria-label={t(groupMenu.actions?'arch.more':'roster.assignGroup')}
          style={{ top: groupMenu.top, left: groupMenu.left, maxHeight:window.innerHeight-groupMenu.top-10 }}
          onClick={(e) => e.stopPropagation()}
        >
          {groupMenu.actions?<>

            <button className="roster-group-menu-item" role="menuitem" onClick={e=>handleDuplicateCharacter(e,groupMenu.actions!)}><Copy size={15}/>{t('personalLibrary.duplicate')}</button>
            <button className="roster-group-menu-item" role="menuitem" onClick={async()=>{
              const character=groupMenu.actions!.tab.character;
              setGroupMenu(null);
              try {
                const {loadArchetypes}=await import('../character-creation/archetypeStore');
                await loadArchetypes();
                const {standard}=await import('../character-creation/personalArchetypes');
                setDraft({character,resources,description:'',included:standard});
              } catch {showToast(t('arch.readError'),'error');}
            }}><BookPlus size={15}/>{t('arch.saveAs')}</button>
            <button className="roster-group-menu-item" role="menuitem" onClick={()=>setGroupMenu({...groupMenu,actions:undefined})}><FolderInput size={15}/>{t('roster.assignGroup')}<ChevronRight size={14}/></button>
            <div className="roster-group-menu-divider" role="separator"/>
            <button className="roster-group-menu-item roster-icon-btn--danger" role="menuitem" onClick={e=>void handleDeleteCharacter(e,groupMenu.actions!)}><Trash2 size={15}/>{t('roster.delete')}</button>
          </>:<>
          <button
            type="button"
            role="menuitemradio"
            aria-checked={groupMenu.currentGroupId === null}
            className="roster-group-menu-item"
            onClick={() => {
              assignCharacterToGroup(groupMenu.entryKey, null);
              setGroupMenu(null);
            }}
          >
            <span>{t('roster.ungrouped')}</span>
            {groupMenu.currentGroupId === null && <Check size={14} aria-hidden="true" />}
          </button>
          {groups.map((group) => (
            <button
              key={group.id}
              type="button"
              role="menuitemradio"
              aria-checked={groupMenu.currentGroupId === group.id}
              className="roster-group-menu-item"
              onClick={() => {
                assignCharacterToGroup(groupMenu.entryKey, group.id);
                setGroupMenu(null);
              }}
            >
              <Folder size={13} aria-hidden="true" />
              <span className="roster-group-menu-label">{group.name}</span>
              {groupMenu.currentGroupId === group.id && <Check size={14} aria-hidden="true" />}
            </button>
          ))}
          <div className="roster-group-menu-divider" role="separator" />
          <button
            type="button"
            role="menuitem"
            className="roster-group-menu-item roster-group-menu-item--create"
            onClick={() => handleOpenNewGroup(groupMenu.entryKey)}
          >
            <FolderPlus size={13} aria-hidden="true" />
            <span>{t('roster.newGroup')}</span>
          </button>
          </>}
        </div>
      )}
      {draft&&<Suspense fallback={null}><ArchetypeEditor source={draft} exit={id=>{
        setDraft(undefined);
        if(id)showToast(t('arch.saved'),'success');
      }}/></Suspense>}
      {ruleTarget && <SheetRulesDialog tabId={ruleTarget} close={()=>setRuleTarget(undefined)}/>}
      {creatingCharacter && (
        <Suspense fallback={null}>
          <CharacterCreationDialog personal={personal} initialStage={personal?'archetypes':'menu'}
            onClose={() => {setCreatingCharacter(false);setPersonal(false);}}
            onCreated={(tabId) => {
              setPersonal(false); setCreatingCharacter(false);
              onSelectCharacter(tabId);
            }}
          />
        </Suspense>
      )}
    </>
  );
}
