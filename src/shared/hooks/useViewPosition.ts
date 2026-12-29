import { useContext, useLayoutEffect } from 'react';
import { resolveScroll, ViewContext, type LibrarySection, type Position } from './viewSession';

const landmarks = '[data-audit], [data-landmark]';
const lists = ['power-library-results', 'power-library-profiles', 'power-library-preview', 'reference-nav', 'resource-list'];
const keyOf = (el: HTMLElement) => el.dataset.audit ?? el.dataset.landmark!;
const stickyBottom = () => Math.max(0, ...Array.from(document.querySelectorAll('.menubar, .character-tabs-shell'),
  el => el.getBoundingClientRect().bottom));

// Entry animations translate both the panel and the sheet. Use layout coordinates
// so repeated navigation never adds their temporary visual offsets.
function layoutTop(element: HTMLElement) {
  let top = 0;
  for (let node: HTMLElement | null = element; node; node = node.offsetParent as HTMLElement | null) {
    top += node.offsetTop + (node.offsetParent?.clientTop ?? 0);
  }
  return top;
}

// Native Tab navigation considers elements behind sticky headers visible.
export function revealKeyboardFocus(element: HTMLElement) {
  if (!element.matches(':focus-visible') || element.tabIndex < 0 || element.closest('[role="dialog"]')) return;
  const edge = stickyBottom();
  const rect = element.getBoundingClientRect();
  if (rect.top < edge && rect.bottom > 0) {
    element.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
  }
}

function capture(main: HTMLElement, edge: number): Position {
  const position: Position = { y: window.scrollY, anchors: [], lists: {} };
  if (position.y > 0) {
    for (const el of main.querySelectorAll<HTMLElement>(landmarks)) {
      const rect = el.getBoundingClientRect();
      if (rect.bottom <= edge || rect.top >= window.innerHeight) continue;
      const parent = el.parentElement?.closest<HTMLElement>(landmarks);
      const item = { id: keyOf(el), offset: layoutTop(el) - window.scrollY - edge };
      if (!position.anchors.length) position.anchors.push(item);
      else if (parent && keyOf(parent) === position.anchors[0].id) position.anchors.unshift(item);
      else break;
    }
  }
  for (const name of lists) {
    const el = main.querySelector('.' + name);
    if (el) position.lists[name] = el.scrollTop;
  }
  return position;
}

export function useViewPosition(page: LibrarySection | 'page' = 'page', explicit = false) {
  const memory = useContext(ViewContext);
  useLayoutEffect(() => {
    const main = document.querySelector<HTMLElement>('main.app-main');
    if (!main || !memory || explicit) return;
    const saved = memory.positions.get(page);
    const outgoingEdge = stickyBottom();
    let captured = false;
    const saveBeforeNavigation = () => {
      memory.positions.set(page, capture(main, stickyBottom()));
      captured = true;
    };
    window.addEventListener('mm3e:save-view-position', saveBeforeNavigation);
    const keyboard = document.activeElement?.matches(':focus-visible') && document.activeElement !== document.body;
    let stopped = false;
    const restore = () => {
      if (stopped || document.querySelector('[aria-modal="true"]')) return;
      const tops = new Map<string, number>();
      const edge = stickyBottom();
      let target: HTMLElement | undefined;
      if (saved) {
        for (const el of main.querySelectorAll<HTMLElement>(landmarks)) {
          const id = keyOf(el);
          if (!saved.anchors.some(a => a.id === id)) continue;
          tops.set(id, layoutTop(el) - edge);
          if (!target || saved.anchors[0].id === id) target = el;
        }
        for (const [name, top] of Object.entries(saved.lists)) {
          const el = main.querySelector('.' + name);
          if (el) el.scrollTop = top;
        }
      }
      const top = saved ? resolveScroll(saved, tops, document.documentElement.scrollHeight - window.innerHeight) : 0;
      window.scrollTo({ top, behavior: 'instant' });
      if (keyboard && saved && target && !document.activeElement?.closest('.character-tabs')) {
        const heading = target.querySelector<HTMLElement>('h2,h3') ?? target;
        if (heading.getBoundingClientRect().bottom <= edge) return;
        if (!heading.hasAttribute('tabindex')) heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
    };
    const stop = () => { stopped = true; };
    const events = ['wheel', 'pointerdown', 'keydown', 'touchstart'];
    events.forEach(name => window.addEventListener(name, stop, true));
    restore();
    // Masonry references and lazy previews may change height after first layout.
    const observer = new ResizeObserver(restore);
    if (saved) observer.observe(main);
    const preview = main.querySelector('.power-library-preview');
    const mutation = preview && new MutationObserver(restore);
    if (saved && preview) mutation?.observe(preview, { childList: true });
    const cleanup = () => {
      stop();
      observer.disconnect();
      mutation?.disconnect();
      events.forEach(name => window.removeEventListener(name, stop, true));
    };
    const timer = window.setTimeout(cleanup, 1200);
    return () => {
      clearTimeout(timer);
      cleanup();
      window.removeEventListener('mm3e:save-view-position', saveBeforeNavigation);
      if (!captured) memory.positions.set(page, capture(main, outgoingEdge));
    };
  }, [memory, page, explicit]);
}
