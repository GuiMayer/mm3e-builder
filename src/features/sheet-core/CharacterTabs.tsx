import { useTranslation } from 'react-i18next';
import { useCharactersStore } from '../../store/charactersStore';
import { ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import { useState, useRef, useEffect, useId } from 'react';
import { useTabSessionStore } from './tabSessionStore';
import './characterTabs.css';

const TABS_COLLAPSED_STORAGE_KEY = 'mm3e-character-tabs-collapsed';

function loadTabsCollapsedPreference(): boolean {
  try {
    if (typeof localStorage !== 'undefined') return localStorage.getItem(TABS_COLLAPSED_STORAGE_KEY) === 'true';
  } catch { /* ignore */ }
  return false;
}

export function CharacterTabs() {
  const { t } = useTranslation();
  const tabs = useCharactersStore((s) => s.tabs);
  const activeCharacterId = useCharactersStore((s) => s.activeCharacterId);
  const setActiveCharacter = useCharactersStore((s) => s.setActiveCharacter);
  const reorderTabs = useCharactersStore((s) => s.reorderTabs);
  const isDraftHydrated = useCharactersStore((s) => s.isDraftHydrated);
  const hiddenTabIds = useTabSessionStore((s) => s.hiddenTabIds);
  const hideTab = useTabSessionStore((s) => s.hideTab);
  const visibleTabs = tabs.filter((tab) => !hiddenTabIds.includes(tab.id));
  const [collapsed, setCollapsed] = useState<boolean>(loadTabsCollapsedPreference);
  const [prevVisibleCount, setPrevVisibleCount] = useState<number | null>(null);
  const currentVisibleCount = isDraftHydrated ? visibleTabs.length : null;
  if (currentVisibleCount !== prevVisibleCount) {
    setPrevVisibleCount(currentVisibleCount);
    if (currentVisibleCount === 0) {
      setCollapsed(true);
    } else if (prevVisibleCount === 0 && currentVisibleCount !== null && currentVisibleCount > 0) {
      setCollapsed(false);
    }
  }
  const prevVisibleCountRef = useRef<number | null>(null);

  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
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
    if (!isDraftHydrated) return;
    const count = visibleTabs.length;
    const prev = prevVisibleCountRef.current;
    prevVisibleCountRef.current = count;
    if (prev === 0 && count > 0) {
      try {
        if (typeof localStorage !== 'undefined') localStorage.setItem(TABS_COLLAPSED_STORAGE_KEY, 'false');
      } catch { /* ignore */ }
    }
  }, [isDraftHydrated, visibleTabs.length]);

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
  }, [tabs, hiddenTabIds, isDraftHydrated]);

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

  const handleCloseTab = (e: React.MouseEvent, characterId: string) => {
    e.stopPropagation();
    const fromKeyboard = e.detail === 0;
    const closedVisibleIndex = visibleTabs.findIndex((tab) => tab.id === characterId);
    const remaining = visibleTabs.filter((tab) => tab.id !== characterId);
    hideTab(characterId);
    if (remaining.length > 0) {
      if (activeCharacterId === characterId) {
        const nextIndex = Math.min(Math.max(closedVisibleIndex, 0), remaining.length - 1);
        setActiveCharacter(remaining[nextIndex].id);
      }
      requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('.character-tabs-selector')?.focus());
    } else if (fromKeyboard) {
      requestAnimationFrame(() =>
        (document.querySelector<HTMLElement>('.sheet-start-primary-action')
          ?? document.querySelector<HTMLElement>('.menubar-character-badge'))?.focus(),
      );
    }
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
      const from = newOrder.findIndex(tab => tab.id === visibleTabs[draggedIndex].id);
      const to = newOrder.findIndex(tab => tab.id === visibleTabs[dragOverIndex].id);
      const [removed] = newOrder.splice(from, 1);
      newOrder.splice(to, 0, removed);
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

  if (!isDraftHydrated) return null;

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
                {visibleTabs.map((tab, index) => {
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
                          if (!visibleTabs[target]) return;
                          const ids = tabs.map(item => item.id);
                          const from = ids.indexOf(tab.id), to = ids.indexOf(visibleTabs[target].id);
                          ids.splice(from, 1);
                          ids.splice(to, 0, tab.id);
                          reorderTabs(ids);
                          const button = event.currentTarget;
                          requestAnimationFrame(() => { button.focus(); reveal(button); });
                        }}>
                        <span className="character-tab-name">{getTabLabel(tab)}</span>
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
                <button type="button" className="character-tabs-action character-tabs-selector" aria-label={t('roster.title')} title={t('roster.title')} onClick={() => document.querySelector<HTMLButtonElement>('.menubar-character-badge')?.click()}><Plus size={16}/></button>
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

          </div>
        </div>
      </div>

    </div>
  );
}
