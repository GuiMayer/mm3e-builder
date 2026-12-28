import { useRef, useState, useCallback } from 'react';
import { useDialogFocus } from '../../../shared/hooks/useDialogFocus';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';

type DrawerHeight = 'closed' | 'peek' | 'full';

interface Props {
  isOpen: boolean;
  title?: string;
  height: DrawerHeight;
  onHeightChange: (h: DrawerHeight) => void;
  onClose: () => void;
  children: React.ReactNode;
}

const HEIGHT_MAP: Record<DrawerHeight, string> = {
  closed: '0',
  peek: '35dvh',
  full: '85dvh',
};

const HEIGHT_PX: Record<DrawerHeight, number> = {
  closed: 0,
  peek: 0.35,
  full: 0.85,
};

function getHeightPixels(height: DrawerHeight): number {
  return window.innerHeight * HEIGHT_PX[height];
}

export function MobileModifierDrawer({ isOpen, height, onHeightChange, onClose, children, title }: Props) {
  const drawerRef = useRef<HTMLDivElement>(null);
  const { t } = useTranslation();
  useDialogFocus(drawerRef, isOpen, onClose);
  const [isDragging, setIsDragging] = useState(false);
  const [startY, setStartY] = useState(0);
  const [startHeight, setStartHeight] = useState(0);
  const [currentHeight, setCurrentHeight] = useState(0);
  const [dragVelocity, setDragVelocity] = useState(0);
  const lastMoveTime = useRef(0);
  const lastMoveY = useRef(0);

  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    const initialHeight = getHeightPixels(height);
    setIsDragging(true);
    setStartY(e.touches[0].clientY);
    setStartHeight(initialHeight);
    setCurrentHeight(initialHeight);
    lastMoveTime.current = Date.now();
    lastMoveY.current = e.touches[0].clientY;
    setDragVelocity(0);
    
    // Haptic feedback if available
    if ('vibrate' in navigator) {
      navigator.vibrate(10);
    }
  }, [height]);

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    if (!isDragging) return;

    const currentY = e.touches[0].clientY;
    const deltaY = startY - currentY;
    const vh = window.innerHeight;
    const newHeight = Math.max(0, Math.min(vh * 0.85, startHeight + deltaY));

    // Calculate velocity for momentum-based snapping
    const now = Date.now();
    const timeDelta = now - lastMoveTime.current;
    if (timeDelta > 0) {
      const yDelta = lastMoveY.current - currentY;
      setDragVelocity(yDelta / timeDelta);
    }
    lastMoveTime.current = now;
    lastMoveY.current = currentY;

    setCurrentHeight(newHeight);
  }, [isDragging, startY, startHeight]);

  const handleTouchEnd = useCallback(() => {
    if (!isDragging) return;
    setIsDragging(false);

    const vh = window.innerHeight;
    const heightPercent = currentHeight / vh;

    // Use velocity for smarter snapping
    const velocityThreshold = 0.5; // pixels per ms
    const swipeDown = dragVelocity < -velocityThreshold;
    const swipeUp = dragVelocity > velocityThreshold;

    // Snap to nearest state with velocity consideration
    if (swipeDown && heightPercent < 0.7) {
      // Fast swipe down - close or go to peek
      if (heightPercent < 0.5) {
        onHeightChange('closed');
        onClose();
      } else {
        onHeightChange('peek');
      }
    } else if (swipeUp && heightPercent > 0.2) {
      // Fast swipe up - go to peek or full
      if (heightPercent < 0.6) {
        onHeightChange('peek');
      } else {
        onHeightChange('full');
      }
    } else {
      // Normal snap based on position
      if (heightPercent < 0.15) {
        onHeightChange('closed');
        onClose();
      } else if (heightPercent < 0.55) {
        onHeightChange('peek');
      } else {
        onHeightChange('full');
      }
    }

    // Haptic feedback on snap
    if ('vibrate' in navigator) {
      navigator.vibrate(15);
    }
  }, [isDragging, currentHeight, dragVelocity, onHeightChange, onClose]);

  // Close on backdrop click
  const handleBackdropClick = useCallback(() => {
    onHeightChange('closed');
    onClose();
  }, [onHeightChange, onClose]);

  if (!isOpen && height === 'closed') return null;

  return (
    <>
      {/* Backdrop */}
      {isOpen && height !== 'closed' && (
        <div className="mobile-drawer-backdrop" onClick={handleBackdropClick} />
      )}

      {/* Drawer */}
      <div
        ref={drawerRef}
        className={`mobile-drawer ${isDragging ? 'mobile-drawer--dragging' : ''}`}
        style={{
          height: isDragging ? `${currentHeight}px` : HEIGHT_MAP[height],
          transform: height === 'closed' ? 'translateY(100%)' : 'translateY(0)',
        }}
        data-state={height}
        role="dialog"
        aria-label={title ?? t('builder.modifierPalette')}
        aria-hidden={!isOpen}
        aria-modal={isOpen}
      >
        {/* Drag handle */}
        <div className="mobile-drawer-handle-area">
          <button
            className="mobile-drawer-resize"
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={() => setIsDragging(false)}
            aria-label={t(title ? 'builder.resizePanel' : 'builder.resizePalette')}
            onClick={() => onHeightChange(height === 'full' ? 'peek' : 'full')}
            onKeyDown={(event) => {
              if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
                event.preventDefault();
                onHeightChange(event.key === 'ArrowUp' ? 'full' : 'peek');
              }
            }}
          >
            <span className="mobile-drawer-handle" />
            <span className="mobile-drawer-state-indicator" aria-live="polite" aria-atomic="true">
              {title ?? (height === 'peek' ? t('builder.palettePreview') : height === 'full' ? t('builder.paletteExpanded') : '')}
            </span>
          </button>
          <button
            className="mobile-drawer-close"
            onClick={handleBackdropClick}
            aria-label={t('builder.close')}
            tabIndex={0}
          >
            <X size={18} />
          </button>
        </div>

        {/* Content */}
        <div className="mobile-drawer-content">
          {children}
        </div>
      </div>

      <style>{`
        .mobile-drawer-backdrop {
          position: fixed;
          inset: 0;
          background: rgba(var(--c-overlay-rgb, 0, 0, 0), calc(var(--c-overlay-alpha, 0.6) * 0.833333));
          backdrop-filter: blur(4px);
          z-index: 999;
          animation: fadeIn 0.2s ease;
        }

        .mobile-drawer {
          position: fixed;
          bottom: 0;
          left: 0;
          right: 0;
          background: var(--c-surface);
          border-top-left-radius: var(--r-lg);
          border-top-right-radius: var(--r-lg);
          box-shadow: 0 -4px 20px rgba(var(--c-shadow-rgb, 0, 0, 0), calc(var(--c-shadow-alpha, 0.2) * 1.5));
          z-index: 1000;
          display: flex;
          flex-direction: column;
          overflow: hidden;
          transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1),
                      height 0.3s cubic-bezier(0.4, 0, 0.2, 1);
          will-change: transform, height;
        }

        .mobile-drawer--dragging {
          transition: none;
        }

        .mobile-drawer-handle-area {
          flex-shrink: 0;
          padding: var(--s-sm) var(--s-md);
          display: flex;
          align-items: center;
          justify-content: center;
          position: relative;
          cursor: grab;
          touch-action: none;
          min-height: 48px;
        }

        .mobile-drawer-resize { flex: 1; min-height: 44px; border: 0; background: transparent; display: flex; align-items: center; justify-content: center; color: inherit; cursor: grab; touch-action: none; margin-right: 44px; }
        .mobile-drawer-resize:focus-visible { outline: 2px solid var(--c-primary); outline-offset: 2px; }
        .mobile-drawer-resize:active {
          cursor: grabbing;
        }

        .mobile-drawer-handle {
          width: 40px;
          height: 4px;
          background: var(--c-border);
          border-radius: var(--r-full);
          opacity: 0.6;
          transition: all 0.2s ease;
        }

        .mobile-drawer--dragging .mobile-drawer-handle {
          width: 50px;
          height: 5px;
          opacity: 1;
          background: var(--c-primary);
        }

        .mobile-drawer-state-indicator {
          position: absolute;
          left: var(--s-md);
          top: 50%;
          transform: translateY(-50%);
          font-size: 0.7rem;
          color: var(--c-text-muted);
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          opacity: 0.7;
        }

        .mobile-drawer-close {
          position: absolute;
          right: var(--s-md);
          top: 50%;
          transform: translateY(-50%);
          background: transparent;
          border: none;
          color: var(--c-text-muted);
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: var(--s-xs);
          border-radius: var(--r-sm);
          transition: all var(--t-fast);
          min-width: 44px;
          min-height: 44px;
        }

        .mobile-drawer-close:hover {
          background: var(--c-surface-elevated);
          color: var(--c-text);
        }

        .mobile-drawer-close:focus-visible {
          outline: 2px solid var(--c-primary);
          outline-offset: 2px;
        }

        .mobile-drawer-content {
          flex: 1;
          min-height: 0;
          overflow: hidden;
          display: flex;
          flex-direction: column;
        }

        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }

        @media (prefers-reduced-motion: reduce) {
          .mobile-drawer {
            transition: none;
          }
          .mobile-drawer-backdrop {
            animation: none;
          }
        }

        /* Hide on desktop - only show on mobile */
        @media (min-width: 1100px), (min-width: 769px) and (min-height: 541px) {
          .mobile-drawer-backdrop,
          .mobile-drawer {
            display: none !important;
          }
        }
      `}</style>
    </>
  );
}
