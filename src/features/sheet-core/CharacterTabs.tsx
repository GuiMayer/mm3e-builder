import { copyCharacterPortrait } from '../../services/portraits/portraitLifecycle';
import { useToast } from '../../shared/hooks/useToast';
import { useTranslation } from 'react-i18next';
import { useCharactersStore } from '../../store/charactersStore';
import { ChevronLeft, ChevronRight, Copy, Plus, X } from 'lucide-react';
import { lazy, Suspense, useState, useRef, useEffect, useId } from 'react';
import { useAppDialog } from '../../shared/ui/appDialogContext';
import { getCharacterGroupKey, useCharacterGroupsStore } from '../character-roster/characterGroupsStore';

const CharacterCreationDialog = lazy(() => import('../character-creation/CharacterCreationDialog').then((module) => ({ default: module.CharacterCreationDialog })));
const TABS_COLLAPSED_STORAGE_KEY = 'mm3e-character-tabs-collapsed';

function loadTabsCollapsedPreference(): boolean {
  try {
    if (typeof localStorage !== 'undefined') return localStorage.getItem(TABS_COLLAPSED_STORAGE_KEY) === 'true';
  } catch { /* ignore */ }
  return false;
}

export function CharacterTabs() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const tabs = useCharactersStore((s) => s.tabs);
  const activeCharacterId = useCharactersStore((s) => s.activeCharacterId);
  const setActiveCharacter = useCharactersStore((s) => s.setActiveCharacter);
  const [creating, setCreating] = useState(false);
  const duplicateCharacter = useCharactersStore((s) => s.duplicateCharacter);
  const removeCharacter = useCharactersStore((s) => s.removeCharacter);
  const reorderTabs = useCharactersStore((s) => s.reorderTabs);
  const dialog = useAppDialog();

  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [collapsed, setCollapsed] = useState<boolean>(loadTabsCollapsedPreference);
  const barId = useId();
  const tabsContainerRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  const [hoverEdge, setHoverEdge] = useState<'left' | 'right' | null>(null);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        if (typeof localStorage !== 'undefined') localStorage.setItem(TABS_COLLAPSED_STORAGE_KEY, String(next));
      } catch { /* ignore */ }
      return next;
    });
  }

  useEffect(() => {
    const container = tabsContainerRef.current;
    if (!container) return;
    const update = () => setEdges({ left: container.scrollLeft > 1, right: container.scrollLeft + container.clientWidth < container.scrollWidth - 1 });
    const wheel = (event: WheelEvent) => {
      if (container.scrollWidth <= container.clientWidth) return;
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if ((delta < 0 && container.scrollLeft <= 0) || (delta > 0 && container.scrollLeft + container.clientWidth >= container.scrollWidth - 1)) return;
      event.preventDefault();
      container.scrollLeft += delta;
    };
    const observer = new ResizeObserver(update);
    observer.observe(container);
    Array.from(container.children).forEach((child) => observer.observe(child));
    container.addEventListener('scroll', update, { passive: true });
    container.addEventListener('wheel', wheel, { passive: false });
    update();
    return () => { observer.disconnect(); container.removeEventListener('scroll', update); container.removeEventListener('wheel', wheel); };
  }, [tabs]);

  const reveal = (button: HTMLElement) => {
    const container = tabsContainerRef.current;
    const tab = button.closest('.character-tab');
    if (!container || !tab) return;
    const { left, right } = container.getBoundingClientRect();
    const rect = tab.getBoundingClientRect();
    if (rect.left < left) container.scrollLeft += rect.left - left - 4;
    else if (rect.right > right) container.scrollLeft += rect.right - right + 4;
  };

  // Handle tab click
  const handleTabClick = (characterId: string) => {
    setActiveCharacter(characterId);
  };

  // Handle new character
  const handleNewCharacter = () => {
    setCreating(true);
  };

  const handleDuplicateCharacter = () => {
    if (!activeCharacterId) return;
    const sourceTab = useCharactersStore.getState().getCharacterById(activeCharacterId);
    const copyId = duplicateCharacter(activeCharacterId);
    const copyTab = useCharactersStore.getState().getCharacterById(copyId);
    if (sourceTab && copyTab) {
      useCharacterGroupsStore.getState().copyGroupAssignment(
        getCharacterGroupKey(sourceTab),
        getCharacterGroupKey(copyTab),
      );
      void copyCharacterPortrait(sourceTab.character, copyTab.character).catch(() => showToast(t('portrait.copyError'), 'error'));
    }
  };

  // Handle close tab
  const handleCloseTab = async (e: React.MouseEvent, characterId: string) => {
    e.stopPropagation();

    if (!await dialog.confirm({ title: t('tabs.closeTitle'), message: t('tabs.closeConfirm'), confirmLabel: t('tabs.closeAction'), danger: true })) return;

    const next = useCharactersStore.getState().tabs.findIndex(tab => tab.id === characterId);
    removeCharacter(characterId);
    requestAnimationFrame(() => {
      const remaining = tabsContainerRef.current?.querySelectorAll<HTMLButtonElement>('.character-tab-label');
      (remaining?.[next] ?? remaining?.[next - 1] ?? document.querySelector<HTMLButtonElement>('.character-tabs-action--new'))?.focus();
    });
  };

  // Drag and drop handlers
  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedIndex(index);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === index) return;
    setDragOverIndex(index);
  };

  const handleDragEnd = () => {
    if (draggedIndex !== null && dragOverIndex !== null && draggedIndex !== dragOverIndex) {
      // Create new order by moving the dragged tab to the drop position
      const newOrder = [...tabs];
      const [removed] = newOrder.splice(draggedIndex, 1);
      newOrder.splice(dragOverIndex, 0, removed);
      reorderTabs(newOrder.map((tab) => tab.id));
    }
    setDraggedIndex(null);
    setDragOverIndex(null);
  };

  const handleDragLeave = () => {
    setDragOverIndex(null);
  };

  // Auto-scroll tabs container when active tab changes
  useEffect(() => {
    if (!tabsContainerRef.current || !activeCharacterId) return;

    const activeTabElement = tabsContainerRef.current.querySelector(
      `[data-character-id="${activeCharacterId}"]`,
    ) as HTMLElement;

    if (activeTabElement) {
      const container = tabsContainerRef.current;
      const distance = activeTabElement.getBoundingClientRect().left - container.getBoundingClientRect().left;
      container.scrollBy({
        left: distance + (activeTabElement.clientWidth - container.clientWidth) / 2,
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
      });
    }
  }, [activeCharacterId]);

  // Get tab label
  const getTabLabel = (tab: typeof tabs[0]) => {
    return tab.label || tab.character.header.name || t('tabs.unnamed');
  };

  return (
    <div className="character-tabs-shell" data-collapsed={collapsed}>
      <button
        type="button"
        className="character-tabs-collapse-toggle"
        aria-expanded={!collapsed}
        aria-controls={barId}
        aria-label={t(collapsed ? 'tabs.showBar' : 'tabs.hideBar')}
        title={t(collapsed ? 'tabs.showBar' : 'tabs.hideBar')}
        onClick={toggleCollapsed}
      >
        <svg className="character-tabs-collapse-triangle" viewBox="0 0 10 6" width="10" height="6" aria-hidden="true" focusable="false">
          <path d="M5 0.5 9.5 5.5H0.5Z" fill="currentColor" />
        </svg>
      </button>

      <div id={barId} className="character-tabs-collapse" inert={collapsed}>
        <div className="character-tabs">
          <div className="character-tabs-inner">
            <div className="character-tabs-viewport" onPointerMove={(event) => {
              if (event.pointerType !== 'mouse') return;
              const rect = event.currentTarget.getBoundingClientRect();
              setHoverEdge(event.clientX - rect.left < 64 ? 'left' : rect.right - event.clientX < 64 ? 'right' : null);
            }} onPointerLeave={() => setHoverEdge(null)}>
              <div className="character-tabs-container" ref={tabsContainerRef}>
                {tabs.map((tab, index) => {
                  const isActive = tab.id === activeCharacterId;
                  const isDragging = draggedIndex === index;
                  const isDragOver = dragOverIndex === index;

                  return (
                    <div
                      key={tab.id}
                      data-character-id={tab.id}
                      className={`character-tab ${isActive ? 'character-tab--active' : ''} ${
                        isDragging ? 'character-tab--dragging' : ''
                      } ${isDragOver ? 'character-tab--drag-over' : ''}`}
                      onFocus={event => reveal(event.target)}
                      draggable
                      onDragStart={(e) => handleDragStart(e, index)}
                      onDragOver={(e) => handleDragOver(e, index)}
                      onDragEnd={handleDragEnd}
                      onDragLeave={handleDragLeave}
                      title={getTabLabel(tab)}
                    >
                      <button type="button" className="character-tab-label"
                        aria-current={isActive ? 'true' : undefined}
                        aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight"
                        title={getTabLabel(tab) + ' · ' + t('tabs.moveHint')}
                        onClick={() => handleTabClick(tab.id)}
                        onKeyDown={event => {
                          if (!event.altKey || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
                          event.preventDefault();
                          const target = index + (event.key === 'ArrowLeft' ? -1 : 1);
                          if (!tabs[target]) return;
                          const ids = tabs.map(item => item.id);
                          ids.splice(index, 1);
                          ids.splice(target, 0, tab.id);
                          reorderTabs(ids);
                          const button = event.currentTarget;
                          requestAnimationFrame(() => { button.focus(); reveal(button); });
                        }}>
                        {getTabLabel(tab)}
                        {tab.isDirty && <span className="character-tab-dirty">•</span>}
                      </button>
                      <button
                        type="button"
                        className="character-tab-close"
                        onClick={(e) => handleCloseTab(e, tab.id)}
                        title={t('tabs.closeCharacter')}
                        aria-label={t('tabs.closeCharacter') + ' · ' + getTabLabel(tab)}
                      >
                        <X size={14} />
                      </button>
                    </div>
                  );
                })}
              </div>
              {(['left', 'right'] as const).map((direction) => edges[direction] && (
                <button
                  key={direction}
                  type="button"
                  className={`character-tabs-scroll character-tabs-scroll--${direction} ${hoverEdge === direction ? 'character-tabs-scroll--visible' : ''}`}
                  aria-label={t(direction === 'left' ? 'tabs.scrollLeft' : 'tabs.scrollRight')}
                  onClick={() => tabsContainerRef.current?.scrollBy({ left: (direction === 'left' ? -1 : 1) * (tabsContainerRef.current?.clientWidth ?? 200) * 0.7, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })}
                >
                  {direction === 'left' ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
                </button>
              ))}
            </div>

            <button
              className="character-tabs-action character-tabs-action--duplicate"
              onClick={handleDuplicateCharacter}
              disabled={!activeCharacterId}
              title={t('tabs.duplicateCharacter')}
              aria-label={t('tabs.duplicateCharacter')}
            >
              <Copy size={15} />
            </button>

            <button
              className="character-tabs-action character-tabs-action--new"
              onClick={handleNewCharacter}
              title={t('tabs.newCharacter')}
              aria-label={t('tabs.newCharacter')}
            >
              <Plus size={16} />
            </button>
          </div>
        </div>
      </div>

      {creating && <Suspense fallback={<p role="status">{t('common.loading')}</p>}><CharacterCreationDialog onClose={() => setCreating(false)} onCreated={() => setCreating(false)} /></Suspense>}
      <style>{`
        .character-tabs-shell {
          position: sticky;
          top: var(--menubar-height, 57px);
          z-index: 120;
        }

        .character-tabs-collapse-toggle {
          position: absolute;
          left: var(--s-sm);
          top: 6px;
          z-index: 2;
          width: 30px;
          height: 30px;
          display: grid;
          place-items: center;
          padding: 0;
          border: 1px solid var(--c-border);
          border-radius: var(--r-sm);
          background: var(--c-surface-elevated);
          color: var(--c-text-secondary);
          cursor: pointer;
          transition: color 160ms ease, border-color 160ms ease, background 160ms ease, box-shadow 220ms ease;
        }

        .character-tabs-collapse-toggle:hover,
        .character-tabs-collapse-toggle:focus-visible {
          border-color: var(--c-primary);
          color: var(--c-text);
        }

        .character-tabs-collapse-toggle:focus-visible {
          outline: 2px solid var(--c-primary);
          outline-offset: 2px;
        }

        .character-tabs-shell[data-collapsed="true"] .character-tabs-collapse-toggle {
          box-shadow: var(--shadow-md);
        }

        .character-tabs-collapse-triangle {
          display: block;
          transition: transform 240ms cubic-bezier(.22, .8, .25, 1);
        }

        .character-tabs-shell[data-collapsed="true"] .character-tabs-collapse-triangle {
          transform: rotate(180deg);
        }

        .character-tabs-collapse {
          display: grid;
          grid-template-rows: 1fr;
          opacity: 1;
          transition: grid-template-rows 240ms cubic-bezier(.22, .8, .25, 1), opacity 180ms ease;
        }

        .character-tabs-shell[data-collapsed="true"] .character-tabs-collapse {
          grid-template-rows: 0fr;
          opacity: 0;
        }

        .character-tabs {
          min-height: 0;
          background: var(--c-surface);
          border-bottom: 1px solid var(--c-border);
          overflow: hidden;
          transition: border-color 200ms ease;
        }

        .character-tabs-shell[data-collapsed="true"] .character-tabs {
          border-bottom-color: transparent;
        }

        .character-tabs-inner {
          display: flex;
          align-items: center;
          gap: var(--s-sm);
          padding: var(--s-xs) var(--s-sm);
          padding-left: calc(var(--s-sm) + 30px + var(--s-sm));
        }

        .character-tabs-viewport { position: relative; flex: 1; min-width: 0; }
        .character-tabs-container {
          display: flex;
          gap: var(--s-xs);
          overflow-x: auto;
          overflow-y: hidden;
          flex: 1;
          scroll-behavior: smooth;
          -webkit-overflow-scrolling: touch;
          scrollbar-width: none;
        }

        .character-tabs-container::-webkit-scrollbar {
          display: none;
        }
        .character-tabs-scroll { position: absolute; top: 50%; transform: translateY(-50%); display: flex; align-items: center; justify-content: center; width: 32px; height: 32px; border: 1px solid var(--c-border); border-radius: var(--r-sm); background: var(--c-surface-elevated); color: var(--c-text); cursor: pointer; opacity: 0; pointer-events: none; transition: opacity var(--t-fast); }
        .character-tabs-scroll--left { left: 0; }
        .character-tabs-scroll--right { right: 0; }
        .character-tabs-scroll--visible, .character-tabs-scroll:focus-visible { opacity: 1; pointer-events: auto; }

        @media (prefers-reduced-motion: reduce) {
          .character-tabs-container { scroll-behavior: auto; }
          .character-tabs-scroll,
          .character-tabs-collapse,
          .character-tabs-collapse-toggle,
          .character-tabs-collapse-triangle,
          .character-tabs { transition: none; }
        }

        .character-tab {
          display: flex;
          align-items: center;
          gap: var(--s-xs);
          padding: var(--s-xs) var(--s-sm);
          background: var(--c-surface-elevated);
          border: 1px solid var(--c-border);
          border-radius: var(--r-sm);
          cursor: pointer;
          transition: all var(--t-fast);
          white-space: nowrap;
          min-width: 120px;
          max-width: 200px;
          user-select: none;
        }

        .character-tab:hover {
          background: var(--c-surface-glass);
          border-color: var(--c-border-active);
        }

        .character-tab--active {
          background: var(--c-primary-muted);
          border-color: var(--c-primary);
        }

        .character-tab--dragging {
          opacity: 0.5;
        }

        .character-tab--drag-over {
          border-color: var(--c-primary);
          border-style: dashed;
        }

        .character-tab-label {
          cursor: pointer;
          background: transparent;
          font: inherit;
          border: none;
          padding: 0;
          min-height: 24px;
          min-width: 0;
          flex: 1;
          overflow: hidden;
          text-overflow: ellipsis;
          font-size: 13px;
          color: var(--c-text);
          display: flex;
          align-items: center;
          gap: var(--s-xs);
        }

        .character-tab-dirty {
          color: var(--c-warning);
          font-size: 20px;
          line-height: 1;
        }

        .character-tab-close {
          min-width: 24px;
          min-height: 24px;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 2px;
          background: transparent;
          border: none;
          border-radius: var(--r-sm);
          color: var(--c-text-muted);
          cursor: pointer;
          transition: all var(--t-fast);
          opacity: 0;
        }

        .character-tab:focus-within .character-tab-close,
        .character-tab:hover .character-tab-close {
          opacity: 1;
        }

        .character-tab-close:hover {
          background: var(--c-error);
          color: var(--c-danger-text, var(--c-text-inverse));
        }

        .character-tabs-action {
          display: flex;
          align-items: center;
          justify-content: center;
          padding: var(--s-xs);
          background: var(--c-primary);
          border: none;
          border-radius: var(--r-sm);
          color: var(--c-action-text, var(--c-text-inverse));
          cursor: pointer;
          transition: all var(--t-fast);
          flex-shrink: 0;
        }

        .character-tabs-action--new {
          background: var(--c-primary);
          color: var(--c-action-text, var(--c-text-inverse));
        }

        .character-tabs-action--new:hover {
          background: var(--c-primary-hover);
          transform: scale(1.05);
        }

        .character-tabs-action--duplicate {
          background: var(--c-surface-elevated);
          border: 1px solid var(--c-border);
          color: var(--c-text-secondary);
        }

        .character-tabs-action--duplicate:hover:not(:disabled) {
          border-color: var(--c-primary);
          color: var(--c-primary);
        }

        .character-tabs-action:active:not(:disabled) {
          transform: scale(0.95);
        }

        .character-tabs-action:disabled { cursor: not-allowed; opacity: .45; }

        /* Mobile optimizations */
        @media (max-width: 768px) {
          .character-tabs-collapse-toggle {
            left: var(--s-xs);
            top: 5px;
            width: 28px;
            height: 28px;
          }

          .character-tabs-inner {
            padding: var(--s-xs);
            padding-left: calc(var(--s-xs) + 28px + var(--s-xs));
          }

          .character-tab {
            min-width: 100px;
            max-width: 150px;
            padding: var(--s-xs);
          }

          .character-tab-close { opacity: 1; }
          .character-tab-label { font-size: 12px; }
        }
      `}</style>
    </div>
  );
}
