import { animatePanel } from '../../shared/ui/panelMotion';
import { useSyncExternalStore } from 'react';

const query = '(max-width: 860px)';
function subscribe(listener: () => void) {
  const media = window.matchMedia(query);
  media.addEventListener('change', listener);
  return () => media.removeEventListener('change', listener);
}

export function useCompactLibrary() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}

export function focusLibraryPane(element: HTMLElement, back: boolean) {
  const dialog = element.closest('.power-library-dialog');
  const origin = dialog?.querySelector<HTMLElement>('.power-library-result[aria-pressed=true]');
  requestAnimationFrame(() => {
    const compact = window.matchMedia(query).matches;
    if (compact && dialog?.closest('.power-library-embedded')) {
      const pane = dialog.querySelector(back ? '.power-library-results' : '.power-library-preview');
      if (!back && pane) pane.scrollTop = 0;
      animatePanel(pane, back ? 'back' : 'forward');
    }
    const target = back ? origin : dialog?.querySelector<HTMLElement>('.power-library-back');
    if (target?.offsetWidth) target.focus({preventScroll:true});
  });
}
