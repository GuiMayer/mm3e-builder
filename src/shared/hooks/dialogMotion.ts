// Animation never owns app state. React can commit the next dialog immediately.
type Point = { x: number; y: number };
let trigger: { point: Point; time: number } | undefined;
if (typeof document !== 'undefined') {
  document.addEventListener(
    'click',
    (event) => {
      if (!(event.target instanceof Element)) return;
      const rect = event.target.closest('button,a,[role="button"],input')?.getBoundingClientRect();
      trigger =
        rect && rect.width
          ? { point: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }, time: performance.now() }
          : undefined;
    },
    true,
  );
}

const stack: HTMLElement[] = [];
let pendingClose = 0;
const exits = new Set<() => void>();
export function isActiveDialog(panel: HTMLElement) {
  return stack.at(-1) === panel;
}

function backdrop(panel: HTMLElement) {
  const parent = panel.parentElement;
  if (parent?.matches('.modal-overlay,.cfg-overlay,.power-library-overlay')) return parent;
  const sibling = panel.previousElementSibling;
  return sibling instanceof HTMLElement &&
    sibling.matches('.mobile-drawer-backdrop,.pdf-overflow-backdrop,.pdf-preview-backdrop')
    ? sibling
    : null;
}

// Production CSS can shorten 200ms to .2s. Web Animations expects milliseconds.
export function dialogDurationMs(value: string, fallback: number) {
  const match = /^(\d*\.?\d+)(ms|s)$/i.exec(value.trim());
  if (!match) return fallback;
  const duration = Number(match[1]) * (match[2].toLowerCase() === 's' ? 1000 : 1);
  return Number.isFinite(duration) ? duration : fallback;
}

function motion(panel: HTMLElement, point?: Point) {
  const rect = panel.getBoundingClientRect();
  const css = getComputedStyle(panel);
  const variable = (key: string) => css.getPropertyValue('--dialog-' + key).trim();
  const glass = variable('directional') === '1';
  const full =
    panel.matches('.builder-overlay,.pdf-preview-modal') ||
    (rect.width >= innerWidth * 0.98 && rect.height >= innerHeight * 0.97);
  const drawer = panel.matches('.mobile-drawer');
  const clamp = (n: number) => Math.max(-24, Math.min(24, n));
  const x = glass && point ? clamp((point.x - rect.left - rect.width / 2) * 0.04) : 0;
  const y = glass ? (point ? clamp((point.y - rect.top - rect.height / 2) * 0.04) : 0) : 8;
  const translate = drawer
    ? panel.hasAttribute('data-state')
      ? '0 100%'
      : '-100% 0'
    : full
      ? '0 0'
      : x + 'px ' + y + 'px';
  const scale = drawer ? '1' : variable(full ? 'full-scale' : 'scale');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  return {
    start: { opacity: drawer ? 1 : 0, scale, translate },
    end: { opacity: 1, scale: '1', translate: '0 0' },
    enter: reduced ? 0 : dialogDurationMs(variable('enter'), 200),
    exit: reduced ? 0 : dialogDurationMs(variable('exit'), 140),
    easing: variable('curve') || 'ease-out',
  };
}

// Preserve only a non-interactive frame during exit, including scrolled lists.
// The original component, handlers and promises are released on normal unmount.
function snapshot(panel: HTMLElement, layer: HTMLElement | null) {
  const frame = document.createElement('div');
  frame.inert = true;
  frame.setAttribute('aria-hidden', 'true');
  frame.dataset.dialogExit = '';
  const rect = panel.getBoundingClientRect();
  const copy = panel.cloneNode(true) as HTMLElement;
  const wrapper = layer?.parentElement;
  if (
    wrapper?.matches(
      '.theme-editor,.cfg-quick,.sheet-audit,.reference-info,.resource-editor-dialog,.portrait-dialog,.tx',
    ) &&
    layer?.contains(panel)
  ) {
    frame.className = wrapper.className;
  }
  const shade = layer?.cloneNode(false) as HTMLElement | undefined;
  if (shade) frame.append(shade);
  if (shade && layer?.contains(panel)) shade.append(copy);
  else frame.append(copy);
  // Some dialogs still declare their CSS next to the panel.
  const style = panel.nextElementSibling;
  if (style?.tagName === 'STYLE') frame.append(style.cloneNode(true));
  const scroll: [HTMLElement, number, number][] = [];
  const originals = panel.querySelectorAll<HTMLElement>('*');
  copy.querySelectorAll<HTMLElement>('*').forEach((item, i) => {
    const source = originals[i];
    if (source.scrollTop || source.scrollLeft) scroll.push([item, source.scrollTop, source.scrollLeft]);
  });
  scroll.push([copy, panel.scrollTop, panel.scrollLeft]);
  copy.querySelectorAll('canvas').forEach((canvas, i) => {
    const source = panel.querySelectorAll('canvas')[i];
    if (source?.width && source.height) canvas.getContext('2d')?.drawImage(source, 0, 0);
  });
  frame.querySelectorAll('iframe,object,embed,script').forEach((el) => el.remove());
  frame.querySelectorAll('[id],[role],[aria-modal],[data-mm-modal]').forEach((el) => {
    for (const key of ['id', 'role', 'aria-modal', 'data-mm-modal']) el.removeAttribute(key);
  });
  frame.querySelectorAll('[autofocus],[name]').forEach((el) => {
    el.removeAttribute('autofocus');
    el.removeAttribute('name');
  });
  const css = getComputedStyle(panel);
  const start = { opacity: css.opacity, translate: '0 0', scale: '1' };
  Object.assign(copy.style, {
    position: 'fixed',
    inset: 'auto',
    left: rect.left + 'px',
    top: rect.top + 'px',
    width: rect.width + 'px',
    height: rect.height + 'px',
    margin: '0',
    transform: 'none',
  });
  return { frame, copy, shade, scroll, start };
}

export function mountDialog(panel: HTMLElement) {
  const point = trigger && performance.now() - trigger.time < 1200 ? trigger.point : undefined;
  const layer = backdrop(panel);
  const spec = motion(panel, point);
  const parent = stack.at(-1);
  stack.push(panel);
  const entering = spec.enter
    ? panel.animate([spec.start, spec.end], { duration: spec.enter, easing: spec.easing })
    : null;
  if (layer && spec.enter && !exits.size && !pendingClose) {
    // Keep the backdrop filter on its own layer, especially on Firefox.
    const color = getComputedStyle(layer).backgroundColor;
    layer.animate([{ backgroundColor: 'transparent' }, { backgroundColor: color }], { duration: spec.enter });
  }
  return (release: (restoreFocus: boolean) => void) => {
    const top = isActiveDialog(panel);
    stack.splice(stack.lastIndexOf(panel), 1);
    const next = motion(panel, point);
    const visual =
      top && next.exit && panel.isConnected && panel.getClientRects().length ? snapshot(panel, layer) : null;
    pendingClose++;
    entering?.cancel();
    // Wait for React to commit replacements, including Strict Mode remounts.
    queueMicrotask(() => {
      pendingClose--;
      if (panel.isConnected || !visual) {
        release(top && !panel.isConnected && stack.at(-1) === parent);
        return;
      }
      const { frame, copy, shade, scroll, start } = visual;
      const active = stack.at(-1);
      const replacing = !!active && active !== parent;
      // Block click-through until a simple close finishes. A replacement owns input immediately.
      const guard = (event: Event) => {
        if (stack.at(-1) !== active || replacing) return;
        event.preventDefault();
        event.stopImmediatePropagation();
      };
      const blocked = ['pointerdown', 'click', 'keydown', 'wheel', 'touchstart'];
      for (const type of blocked) document.addEventListener(type, guard, { capture: true, passive: false });
      if (replacing && shade) {
        shade.dataset.replaced = '';
        shade.style.background = 'transparent';
        shade.style.backdropFilter = 'none';
      }
      document.body.append(frame);
      scroll.forEach(([el, y, x]) => {
        el.scrollTop = y;
        el.scrollLeft = x;
      });
      const outgoing = copy.animate([start, next.start], {
        duration: next.exit,
        easing: 'ease-in',
        fill: 'forwards',
      });
      if (shade && !replacing) {
        if (shade.contains(copy)) {
          shade.animate(
            [{ backgroundColor: getComputedStyle(shade).backgroundColor }, { backgroundColor: 'transparent' }],
            { duration: next.exit, fill: 'forwards' },
          );
        } else shade.animate([{ opacity: 1 }, { opacity: 0 }], { duration: next.exit, fill: 'forwards' });
      }
      const finish = () => {
        if (!exits.delete(finish)) return;
        for (const type of blocked) document.removeEventListener(type, guard, true);
        frame.remove();
        release(!replacing && stack.at(-1) === active);
      };
      exits.add(finish);
      outgoing.finished.then(finish, finish);
      window.setTimeout(finish, next.exit + 80);
    });
  };
}
