import { copyCharacterPortrait } from '../../services/portraits/portraitLifecycle';
import { useToast } from '../../shared/hooks/useToast';
import { useTranslation } from 'react-i18next';
import { useCharactersStore } from '../../store/charactersStore';
import { ChevronLeft, ChevronRight, Copy, Plus, X } from 'lucide-react';
import { lazy, Suspense, useState, useRef, useEffect } from 'react';
import { useAppDialog } from '../../shared/ui/appDialogContext';

const CharacterCreationDialog = lazy(()=>import('../character-creation/CharacterCreationDialog').then(module=>({default:module.CharacterCreationDialog})));

export function CharacterTabs() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const tabs = useCharactersStore((s) => s.tabs);
  const activeCharacterId = useCharactersStore((s) => s.activeCharacterId);
  const setActiveCharacter = useCharactersStore((s) => s.setActiveCharacter);
  const [creating,setCreating] = useState(false);
  const duplicateCharacter = useCharactersStore((s) => s.duplicateCharacter);
  const removeCharacter = useCharactersStore((s) => s.removeCharacter);
  const reorderTabs = useCharactersStore((s) => s.reorderTabs);
  const dialog = useAppDialog();

  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const tabsContainerRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  const [hoverEdge, setHoverEdge] = useState<'left' | 'right' | null>(null);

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
    Array.from(container.children).forEach(child => observer.observe(child));
    container.addEventListener('scroll', update, { passive: true });
    container.addEventListener('wheel', wheel, { passive: false });
    update();
    return () => { observer.disconnect(); container.removeEventListener('scroll', update); container.removeEventListener('wheel', wheel); };
  }, [tabs]);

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
    const source = useCharactersStore.getState().getCharacterById(activeCharacterId)?.character;
    const copyId = duplicateCharacter(activeCharacterId);
    const copy = useCharactersStore.getState().getCharacterById(copyId)?.character;
    if (source && copy) void copyCharacterPortrait(source, copy).catch(() => showToast(t('portrait.copyError'), 'error'));
  };

  // Handle close tab
  const handleCloseTab = async (e: React.MouseEvent, characterId: string) => {
    e.stopPropagation();
    
    if (!await dialog.confirm({ title: t('tabs.closeTitle'), message: t('tabs.closeConfirm'), confirmLabel: t('tabs.closeAction'), danger: true })) return;
    
    removeCharacter(characterId);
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
      reorderTabs(newOrder.map((t) => t.id));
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
      `[data-character-id="${activeCharacterId}"]`
    ) as HTMLElement;

    if (activeTabElement) {
      activeTabElement.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [activeCharacterId]);

  // Get tab label
  const getTabLabel = (tab: typeof tabs[0]) => {
    return tab.label || tab.character.header.name || t('tabs.unnamed');
  };

  return (
    <div className="character-tabs">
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
              onClick={() => handleTabClick(tab.id)}
              draggable
              onDragStart={(e) => handleDragStart(e, index)}
              onDragOver={(e) => handleDragOver(e, index)}
              onDragEnd={handleDragEnd}
              onDragLeave={handleDragLeave}
              title={getTabLabel(tab)}
            >
              <span className="character-tab-label">
                {getTabLabel(tab)}
                {tab.isDirty && <span className="character-tab-dirty">•</span>}
              </span>
              <button
                type="button"
                className="character-tab-close"
                onClick={(e) => handleCloseTab(e, tab.id)}
                title={t('tabs.closeCharacter')}
                aria-label={t('tabs.closeCharacter')}
              >
                <X size={14} />
              </button>
            </div>
          );
        })}
      </div>
      {(['left', 'right'] as const).map(direction => edges[direction] && <button key={direction} type="button"
        className={`character-tabs-scroll character-tabs-scroll--${direction} ${hoverEdge === direction ? 'character-tabs-scroll--visible' : ''}`}
        aria-label={t(direction === 'left' ? 'tabs.scrollLeft' : 'tabs.scrollRight')}
        onClick={() => tabsContainerRef.current?.scrollBy({ left: (direction === 'left' ? -1 : 1) * (tabsContainerRef.current?.clientWidth ?? 200) * 0.7, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' })}>
        {direction === 'left' ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
      </button>)}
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

      {creating && <Suspense fallback={<p role="status">{t('common.loading')}</p>}><CharacterCreationDialog onClose={()=>setCreating(false)} onCreated={()=>setCreating(false)}/></Suspense>}
      <style>{`
        .character-tabs {
          display: flex;
          align-items: center;
          gap: var(--s-sm);
          background: var(--c-surface);
          border-bottom: 1px solid var(--c-border);
          padding: var(--s-xs) var(--s-sm);
          overflow: hidden;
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
        @media (prefers-reduced-motion: reduce) { .character-tabs-container { scroll-behavior: auto; } .character-tabs-scroll { transition: none; } }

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
          .character-tabs {
            padding: var(--s-xs);
          }

          .character-tab {
            min-width: 100px;
            max-width: 150px;
            padding: var(--s-xs);
          }

          .character-tab-close {
            opacity: 1;
          }

          .character-tab-label {
            font-size: 12px;
          }
        }
      `}</style>
    </div>
  );
}
