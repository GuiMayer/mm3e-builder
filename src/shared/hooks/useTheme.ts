import { useLayoutEffect, useRef } from 'react';
import { useAppStore } from '../../store/appStore';
import { useCustomThemeStore } from '../../features/themes/customThemeStore';
import { applyTheme } from '../../features/themes/applyTheme';
import type { CustomTheme } from '../../features/themes/themeModel';

const THEME_TRANSITION_MS = 240;

type ViewTransitionDocument = Document & {
  startViewTransition?: (updateCallback: () => void) => unknown;
};

/**
 * Applies a theme immediately on initial mount / live color edits, or with a
 * smooth paint-only transition (~220ms) on explicit theme switches.
 */
export function applyThemeWithTransition(
  root: HTMLElement,
  theme: string,
  palette: CustomTheme | null,
  animate: boolean,
  onTimer?: (timerId: number | undefined) => void,
): void {
  if (!animate) {
    applyTheme(root, theme, palette);
    return;
  }

  const prefersReducedMotion =
    typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReducedMotion) {
    applyTheme(root, theme, palette);
    return;
  }

  const doc = typeof document !== 'undefined' ? (document as ViewTransitionDocument) : undefined;
  if (doc && typeof doc.startViewTransition === 'function') {
    try {
      doc.startViewTransition(() => {
        applyTheme(root, theme, palette);
      });
      return;
    } catch {
      // Fall back to direct theme application if the browser rejects the transition.
    }
  }

  root.dataset.themeTransitioning = 'true';
  applyTheme(root, theme, palette);
  if (typeof window !== 'undefined' && typeof window.setTimeout === 'function') {
    const timer = window.setTimeout(() => {
      delete root.dataset.themeTransitioning;
      onTimer?.(undefined);
    }, THEME_TRANSITION_MS);
    onTimer?.(timer);
  }
}

/**
 * Hook that syncs the active theme to the DOM and provides theme controls.
 */
export function useTheme() {
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);
  const palette = useCustomThemeStore((s) => s.palette);
  const prevThemeRef = useRef<string | null>(null);
  const timerRef = useRef<number | undefined>(undefined);

  useLayoutEffect(() => {
    const isThemeSwitch = prevThemeRef.current !== null && prevThemeRef.current !== theme;
    prevThemeRef.current = theme;
    if (timerRef.current !== undefined) {
      window.clearTimeout(timerRef.current);
      timerRef.current = undefined;
    }
    applyThemeWithTransition(document.documentElement, theme, palette, isThemeSwitch, (next) => {
      timerRef.current = next;
    });
  }, [theme, palette]);

  useLayoutEffect(() => () => {
    if (timerRef.current !== undefined) {
      window.clearTimeout(timerRef.current);
      timerRef.current = undefined;
    }
    delete document.documentElement.dataset.themeTransitioning;
  }, []);

  return { theme, setTheme };
}
