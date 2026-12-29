import { useLayoutEffect, useRef } from 'react';
import './slidingSelection.css';

/** Positions the selection behind the active button, including after resizing or translation. */
export function useSlidingSelection<T extends HTMLElement>(selection: unknown) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const container = ref.current;
    if (!container) return;
    const update = () => {
      const active = container.querySelector<HTMLElement>('button[aria-pressed="true"]');
      if (!active) {
        delete container.dataset.selectionReady;
        return;
      }
      const parent = container.getBoundingClientRect();
      const rect = active.getBoundingClientRect();
      container.style.setProperty('--selection-x', `${rect.left - parent.left - container.clientLeft + container.scrollLeft}px`);
      container.style.setProperty('--selection-y', `${rect.top - parent.top - container.clientTop + container.scrollTop}px`);
      container.style.setProperty('--selection-width', `${rect.width}px`);
      container.style.setProperty('--selection-height', `${rect.height}px`);
      container.dataset.selectionReady = 'true';
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(container);
    Array.from(container.children).forEach(child => observer.observe(child));
    return () => observer.disconnect();
  }, [selection]);
  return ref;
}
