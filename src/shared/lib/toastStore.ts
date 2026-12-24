export type ToastType = 'info' | 'success' | 'error' | 'loading' | 'warning' | 'dice';
export type ToastStatus = 'entering' | 'open' | 'exiting';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastData {
  id: string;
  type: ToastType;
  message: string;
  title?: string;
  action?: ToastAction;
  duration?: number; // Auto-dismiss duration in ms (0 = no auto-dismiss)
}

export interface ToastOptions {
  title?: string;
  action?: ToastAction;
  dedupeKey?: string;
  priority?: number;
  onDismissed?: () => void;
}

export interface ManagedToast extends ToastData {
  status: ToastStatus;
  priority: number;
  dedupeKey?: string;
  createdAt: number;
  updatedAt: number;
  onDismissed?: () => void;
}

export interface ToastSnapshot {
  visible: readonly ManagedToast[];
  queuedCount: number;
  maxVisible: number;
}

export const DEFAULT_MAX_VISIBLE = 3;
export const MOBILE_MAX_VISIBLE = 2;
export const DEFAULT_MAX_VISIBLE_DICE = 5;
export const MOBILE_MAX_VISIBLE_DICE = 2;
export const MAX_QUEUED = 10;
export const EXIT_DURATION_MS = 230;
export const REDUCED_EXIT_DURATION_MS = 130;

const DEFAULT_PRIORITIES: Record<ToastType, number> = {
  loading: 3,
  error: 2,
  warning: 1,
  dice: 1,
  success: 0,
  info: 0,
};

function resolveDefaultDuration(type: ToastType, duration?: number): number {
  if (duration !== undefined) return duration;
  if (type === 'loading') return 0;
  if (type === 'error' || type === 'warning' || type === 'dice') return 5000;
  return 3000;
}

function resolveExitDuration(): number {
  if (exitDurationOverride !== null) return exitDurationOverride;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return REDUCED_EXIT_DURATION_MS;
    }
  }
  return EXIT_DURATION_MS;
}

let idCounter = 0;
let maxVisible = DEFAULT_MAX_VISIBLE;
let maxVisibleDice = DEFAULT_MAX_VISIBLE_DICE;
let exitDurationOverride: number | null = null;
let visible: ManagedToast[] = [];
let queued: ManagedToast[] = [];
const exitTimers = new Map<string, ReturnType<typeof setTimeout>>();
const listeners = new Set<() => void>();

let snapshot: ToastSnapshot = {
  visible: [],
  queuedCount: 0,
  maxVisible,
};

function emit(): void {
  snapshot = {
    visible: [...visible],
    queuedCount: queued.length,
    maxVisible,
  };
  listeners.forEach((listener) => listener());
}

function clearExitTimer(id: string): void {
  const timer = exitTimers.get(id);
  if (timer !== undefined) {
    clearTimeout(timer);
    exitTimers.delete(id);
  }
}

function sortQueued(): void {
  queued.sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    return a.createdAt - b.createdAt;
  });
}

function getActiveNonDiceVisibleCount(): number {
  let count = 0;
  for (const item of visible) {
    if (item.type !== 'dice' && item.status !== 'exiting') count += 1;
  }
  return count;
}

function getActiveDiceVisible(): ManagedToast[] {
  return visible.filter((item) => item.type === 'dice' && item.status !== 'exiting');
}

function promoteQueued(): void {
  while (queued.length > 0 && getActiveNonDiceVisibleCount() < maxVisible) {
    const next = queued.shift()!;
    visible.push({ ...next, status: 'entering', updatedAt: Date.now() });
  }
}

function beginExit(id: string): boolean {
  const index = visible.findIndex((item) => item.id === id);
  if (index === -1) return false;
  const current = visible[index];
  if (current.status === 'exiting') return false;

  const callback = current.onDismissed;
  visible[index] = {
    ...current,
    status: 'exiting',
    onDismissed: undefined,
    updatedAt: Date.now(),
  };
  clearExitTimer(id);
  const timer = setTimeout(() => {
    finalizeToastExit(id);
  }, resolveExitDuration());
  exitTimers.set(id, timer);
  callback?.();
  return true;
}

function finalizeToastExit(id: string): void {
  clearExitTimer(id);
  const nextVisible = visible.filter((item) => item.id !== id);
  if (nextVisible.length === visible.length) return;
  visible = nextVisible;
  promoteQueued();
  emit();
}

function evictQueuedOverflow(): void {
  while (queued.length > MAX_QUEUED) {
    let victimIndex = -1;
    for (let i = queued.length - 1; i >= 0; i -= 1) {
      if (queued[i].type === 'loading') continue;
      if (
        victimIndex === -1 ||
        queued[i].priority < queued[victimIndex].priority ||
        (queued[i].priority === queued[victimIndex].priority &&
          queued[i].createdAt < queued[victimIndex].createdAt)
      ) {
        victimIndex = i;
      }
    }
    if (victimIndex === -1) break;
    const [removed] = queued.splice(victimIndex, 1);
    removed.onDismissed?.();
  }
}

function findMatchingToast(
  message: string,
  type: ToastType,
  options?: ToastOptions,
): { list: 'visible' | 'queued'; index: number } | null {
  if (options?.dedupeKey) {
    const vIdx = visible.findIndex((item) => item.dedupeKey === options.dedupeKey);
    if (vIdx !== -1) return { list: 'visible', index: vIdx };
    const qIdx = queued.findIndex((item) => item.dedupeKey === options.dedupeKey);
    if (qIdx !== -1) return { list: 'queued', index: qIdx };
    return null;
  }
  if (type === 'loading') return null;

  const matches = (item: ManagedToast) =>
    item.status !== 'exiting' &&
    item.type === type &&
    item.message === message &&
    item.title === options?.title;

  const vIdx = visible.findIndex(matches);
  if (vIdx !== -1) return { list: 'visible', index: vIdx };
  const qIdx = queued.findIndex(matches);
  if (qIdx !== -1) return { list: 'queued', index: qIdx };
  return null;
}

export function subscribeToasts(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getToastSnapshot(): ToastSnapshot {
  return snapshot;
}

export function enqueueToast(
  message: string,
  type: ToastType = 'info',
  duration?: number,
  options?: ToastOptions,
): string {
  const now = Date.now();
  const autoDismiss = resolveDefaultDuration(type, duration);
  const priority = options?.priority ?? DEFAULT_PRIORITIES[type];

  const existing = findMatchingToast(message, type, options);
  if (existing) {
    const targetList = existing.list === 'visible' ? visible : queued;
    const current = targetList[existing.index];
    clearExitTimer(current.id);
    const updated: ManagedToast = {
      ...current,
      type,
      message,
      duration: autoDismiss,
      priority,
      title: options?.title ?? current.title,
      action: options?.action ?? current.action,
      dedupeKey: options?.dedupeKey ?? current.dedupeKey,
      onDismissed: options && 'onDismissed' in options ? options.onDismissed : current.onDismissed,
      status: current.status === 'exiting' ? 'open' : current.status,
      updatedAt: now,
    };
    targetList[existing.index] = updated;
    if (existing.list === 'queued') sortQueued();
    emit();
    return updated.id;
  }

  const newToast: ManagedToast = {
    id: `toast-${++idCounter}`,
    type,
    message,
    title: options?.title,
    action: options?.action,
    dedupeKey: options?.dedupeKey,
    duration: autoDismiss,
    priority,
    status: 'entering',
    createdAt: now,
    updatedAt: now,
    onDismissed: options?.onDismissed,
  };

  // Dice rolls are user-triggered and immediate: evict the oldest active roll instead of queueing.
  if (type === 'dice') {
    const activeDice = getActiveDiceVisible();
    while (activeDice.length >= maxVisibleDice) {
      const oldest = activeDice.shift()!;
      beginExit(oldest.id);
    }
    visible.push(newToast);
    emit();
    return newToast.id;
  }

  if (getActiveNonDiceVisibleCount() < maxVisible) {
    visible.push(newToast);
    emit();
    return newToast.id;
  }

  queued.push(newToast);
  sortQueued();

  // Preempt the oldest lower-priority non-loading toast for urgent feedback (error/loading).
  if (newToast.priority >= DEFAULT_PRIORITIES.error) {
    let victim: ManagedToast | undefined;
    for (const candidate of visible) {
      if (candidate.status === 'exiting' || candidate.type === 'loading' || candidate.type === 'dice') continue;
      if (candidate.priority >= newToast.priority) continue;
      if (
        !victim ||
        candidate.priority < victim.priority ||
        (candidate.priority === victim.priority && candidate.createdAt < victim.createdAt)
      ) {
        victim = candidate;
      }
    }
    if (victim) {
      beginExit(victim.id);
    }
  }

  evictQueuedOverflow();
  emit();
  return newToast.id;
}

export function updateToastById(
  id: string,
  message: string,
  type: ToastType,
  duration?: number,
  options?: ToastOptions,
): void {
  const match = (item: ManagedToast) => item.id === id || (Boolean(item.dedupeKey) && item.dedupeKey === id);
  const autoDismiss = resolveDefaultDuration(type, duration);
  const now = Date.now();

  const vIdx = visible.findIndex(match);
  if (vIdx !== -1) {
    const current = visible[vIdx];
    clearExitTimer(current.id);
    visible[vIdx] = {
      ...current,
      type,
      message,
      duration: autoDismiss,
      priority: options?.priority ?? DEFAULT_PRIORITIES[type],
      title: options && 'title' in options ? options.title : current.title,
      action: options && 'action' in options ? options.action : current.action,
      onDismissed: options && 'onDismissed' in options ? options.onDismissed : current.onDismissed,
      status: current.status === 'exiting' ? 'open' : current.status,
      updatedAt: now,
    };
    emit();
    return;
  }

  const qIdx = queued.findIndex(match);
  if (qIdx !== -1) {
    const current = queued[qIdx];
    queued[qIdx] = {
      ...current,
      type,
      message,
      duration: autoDismiss,
      priority: options?.priority ?? DEFAULT_PRIORITIES[type],
      title: options && 'title' in options ? options.title : current.title,
      action: options && 'action' in options ? options.action : current.action,
      onDismissed: options && 'onDismissed' in options ? options.onDismissed : current.onDismissed,
      updatedAt: now,
    };
    sortQueued();
    emit();
  }
}

export function markToastOpen(id: string): void {
  const index = visible.findIndex((item) => item.id === id);
  if (index === -1 || visible[index].status !== 'entering') return;
  visible[index] = { ...visible[index], status: 'open' };
  emit();
}

export function dismissToastById(idOrKey: string): void {
  const match = (item: ManagedToast) =>
    item.id === idOrKey || (Boolean(item.dedupeKey) && item.dedupeKey === idOrKey);

  const qIdx = queued.findIndex(match);
  if (qIdx !== -1) {
    const [removed] = queued.splice(qIdx, 1);
    removed.onDismissed?.();
    emit();
    return;
  }

  const target = visible.find(match);
  if (target && beginExit(target.id)) {
    emit();
  }
}

export function setMaxVisibleToasts(limit: number, diceLimit?: number): void {
  const nextLimit = Math.max(1, Math.floor(limit));
  const nextDiceLimit = diceLimit !== undefined ? Math.max(1, Math.floor(diceLimit)) : maxVisibleDice;
  if (nextLimit === maxVisible && nextDiceLimit === maxVisibleDice) return;
  maxVisible = nextLimit;
  maxVisibleDice = nextDiceLimit;
  promoteQueued();
  emit();
}

export function clearAllToasts(immediate = false): void {
  const hadQueued = queued.length > 0;
  const queuedCallbacks = queued.map((item) => item.onDismissed);
  queued = [];

  if (immediate) {
    const hadVisible = visible.length > 0;
    for (const timer of exitTimers.values()) clearTimeout(timer);
    exitTimers.clear();
    visible = [];
    for (const cb of queuedCallbacks) cb?.();
    if (hadQueued || hadVisible) emit();
    return;
  }

  let changed = hadQueued;
  for (const item of [...visible]) {
    if (beginExit(item.id)) changed = true;
  }
  for (const cb of queuedCallbacks) cb?.();
  if (changed) emit();
}

export function configureToastStoreForTests(options: { exitDurationMs?: number | null }): void {
  exitDurationOverride = options.exitDurationMs ?? null;
}

export function resetToastStore(): void {
  for (const timer of exitTimers.values()) clearTimeout(timer);
  exitTimers.clear();
  visible = [];
  queued = [];
  maxVisible = DEFAULT_MAX_VISIBLE;
  maxVisibleDice = DEFAULT_MAX_VISIBLE_DICE;
  exitDurationOverride = null;
  idCounter = 0;
  listeners.clear();
  snapshot = { visible: [], queuedCount: 0, maxVisible };
}
