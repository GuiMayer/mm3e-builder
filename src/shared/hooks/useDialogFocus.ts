import { isActiveDialog, mountDialog } from './dialogMotion';
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

const returnTargets = new WeakMap<HTMLElement, HTMLElement | null>();
let scrollLocks = 0;
let originalOverflow = '';

/** Shared focus and scroll management for stacked dialogs. */
export function useDialogFocus(
  contentRef: RefObject<HTMLElement | null>,
  isOpen: boolean,
  onClose: () => void,
  escapeEnabled = true,
  popup?: RefObject<HTMLElement | null>,
) {
  const onCloseRef = useRef(onClose);
  const escapeEnabledRef = useRef(escapeEnabled);
  useEffect(() => {
    onCloseRef.current = onClose;
    escapeEnabledRef.current = escapeEnabled;
  }, [onClose, escapeEnabled]);
  useLayoutEffect(() => {
    if (!isOpen) return;
    const mountedContent = contentRef.current;
    if (!mountedContent) return;
    const content = mountedContent;
    const unmount = mountDialog(content);
    const current = document.activeElement;
    const previousFocus = content.contains(current)
      ? returnTargets.get(content)
      : current instanceof HTMLElement
        ? current
        : null;
    returnTargets.set(content, previousFocus ?? null);
    if (scrollLocks++ === 0) originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const boundary = () => popup?.current ?? content;
    const focusable = () =>
      Array.from(
        boundary().querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]',
        ),
      ).filter((element) => element.getClientRects().length > 0);
    const isTopmost = () => isActiveDialog(content);
    (focusable()[0] ?? content).focus();
    function handleKey(e: KeyboardEvent) {
      if (!isTopmost() || e.defaultPrevented) return;
      if (e.key === 'Escape' && escapeEnabledRef.current) {
        e.preventDefault();
        e.stopPropagation();
        if (!e.repeat) onCloseRef.current();
      } else if (e.key === 'Tab') {
        const targets = focusable();
        const first = targets[0] ?? content;
        const last = targets.at(-1) ?? content;
        if (
          !boundary().contains(document.activeElement) ||
          (e.shiftKey ? document.activeElement === first : document.activeElement === last)
        ) {
          e.preventDefault();
          (e.shiftKey ? last : first).focus();
        }
      }
    }
    function containFocus(e: FocusEvent) {
      if (isTopmost() && !boundary().contains(e.target as Node)) (focusable()[0] ?? content).focus();
    }
    document.addEventListener('keydown', handleKey);
    document.addEventListener('focusin', containFocus);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('focusin', containFocus);
      unmount((restore) => {
        if (--scrollLocks === 0) document.body.style.overflow = originalOverflow;
        if (!restore) return;
        if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
        else if (document.activeElement === document.body) {
          document.querySelector<HTMLElement>('.menubar-tab[aria-current="page"]')?.focus({ preventScroll: true });
        }
      });
    };
  }, [isOpen, contentRef, popup]);
}
