const running = new WeakMap<Element, Animation>();

/** Animate a user-initiated navigation after React commits the destination pane. */
export function animatePanel(panel: Element | null | undefined, direction: 'forward' | 'back' | 'section' | 'fade' = 'section') {
  if (!panel) return;
  running.get(panel)?.cancel();
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (direction === 'fade') {
    running.set(panel, panel.animate([{ opacity: 0.65 }, { opacity: 1 }], {
      duration: 160, easing: 'ease-out',
    }));
    return;
  }
  const offset = direction === 'section' ? '0, 5px' : direction === 'back' ? '-10px, 0' : '10px, 0';
  const animation = panel.animate([
    { opacity: 0.55, transform: `translate(${offset})` },
    { opacity: 1, transform: 'translate(0, 0)' },
  ], { duration: 180, easing: 'cubic-bezier(.22,.8,.25,1)' });
  running.set(panel, animation);
}
