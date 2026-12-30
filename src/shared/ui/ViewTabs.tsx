import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Package, Archive, Check, ChevronDown, FileText, Grid2X2, Library } from 'lucide-react';
import type { AppView } from '../../app/App';

interface ViewTabsProps {
  activeView: AppView;
  onViewChange: (view: AppView) => void;
}

const COMPACT_DESKTOP_QUERY = '(min-width: 769px) and (max-width: 1439px)';

const VIEWS = [
  { id: 'sheet', labelKey: 'nav.sheet', compactKey: 'nav.sheetCompact', icon: FileText },
  { id: 'resources', labelKey: 'nav.resources', icon: Archive },
  { id: 'power-library', labelKey: 'nav.powerLibrary', compactKey: 'nav.powerLibraryCompact', icon: Grid2X2 },
  { id:'packs', labelKey:'pack.title', icon: Package },
  { id: 'references', labelKey: 'nav.references', compactKey: 'nav.referencesCompact', icon: Library },
] as const;

/**
 * View navigation tabs component.
 * Renders inline tabs on wide desktop and a bottom bar on mobile, and a smoothly animated
 * cascade dropdown on compact desktop viewports (769px–1439px) so the menu bar
 * stays on a single row.
 */
export function ViewTabs({ activeView, onViewChange }: ViewTabsProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const menuId = useId();

  const activeItem = VIEWS.find((view) => view.id === activeView) ?? VIEWS[0];
  const ActiveIcon = activeItem.icon;
  const activeLabel = t(activeItem.labelKey);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && containerRef.current?.contains(event.target)) return;
      setOpen(false);
    };

    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(COMPACT_DESKTOP_QUERY);
    const handleChange = () => {
      if (!media.matches) setOpen(false);
    };
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, []);

  function focusItem(index: number) {
    const count = VIEWS.length;
    const wrapped = ((index % count) + count) % count;
    itemRefs.current[wrapped]?.focus();
  }

  function handleTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const targetIndex =
        event.key === 'ArrowUp'
          ? VIEWS.length - 1
          : Math.max(
              0,
              VIEWS.findIndex((view) => view.id === activeView),
            );
      setOpen(true);
      requestAnimationFrame(() => focusItem(targetIndex));
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      setOpen(false);
    }
  }

  function handleItemKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      focusItem(index + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      focusItem(index - 1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      focusItem(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      focusItem(VIEWS.length - 1);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    }
  }

  function handleSelect(view: AppView) {
    onViewChange(view);
    setOpen(false);
  }

  return (
    <nav
      aria-label={t('nav.sections')}
      ref={containerRef}
      className="menubar-tabs"
      data-open={open ? 'true' : 'false'}
      onBlur={(event) => {
        if (event.relatedTarget instanceof Node && containerRef.current?.contains(event.relatedTarget)) return;
        setOpen(false);
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        className="menubar-tabs-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={handleTriggerKeyDown}
      >
        <ActiveIcon size={14} className="menubar-tabs-trigger-icon" aria-hidden="true" />
        <span className="menubar-tabs-trigger-label">{activeLabel}</span>
        <ChevronDown size={14} className="menubar-tabs-chevron" aria-hidden="true" />
      </button>
      <div id={menuId} className="menubar-tabs-dropdown" data-open={open ? 'true' : 'false'}>
        <div className="menubar-tabs-list">
          {VIEWS.map((view, index) => {
            const Icon = view.icon;
            const isActive = activeView === view.id;
            const compactKey = 'compactKey' in view ? view.compactKey : undefined;
            return (
              <button
                key={view.id}
                ref={(el) => {
                  itemRefs.current[index] = el;
                }}
                type="button"
                className={`menubar-tab ${isActive ? 'menubar-tab--active' : ''}`}
                style={{ '--tab-index': index } as CSSProperties}
                aria-current={isActive ? 'page' : undefined}
                aria-label={compactKey ? t(view.labelKey) : undefined}
                onClick={() => handleSelect(view.id)}
                onKeyDown={(event) => handleItemKeyDown(event, index)}
              >
                <Icon
                  size={13}
                  className={view.id === 'sheet' ? 'menubar-tab-icon--dropdown' : undefined}
                  aria-hidden="true"
                />
                {compactKey ? (
                  <>
                    <span className="menubar-tab-label--full">{t(view.labelKey)}</span>
                    <span className="menubar-tab-label--compact">{t(compactKey)}</span>
                  </>
                ) : (
                  <span>{t(view.labelKey)}</span>
                )}
                <Check size={14} className="menubar-tab-check" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
