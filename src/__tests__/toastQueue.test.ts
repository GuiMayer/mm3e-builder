import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MAX_QUEUED,
  clearAllToasts,
  configureToastStoreForTests,
  dismissToastById,
  enqueueToast,
  getToastSnapshot,
  markToastOpen,
  resetToastStore,
  setMaxVisibleToasts,
  subscribeToasts,
  updateToastById,
} from '../shared/lib/toastStore';
import { Toast } from '../shared/ui/Toast';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe('toastStore smart queue', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetToastStore();
    configureToastStoreForTests({ exitDurationMs: 200 });
  });

  afterEach(() => {
    resetToastStore();
    vi.useRealTimers();
  });

  it('transitions entering -> open -> exiting -> removed smoothly', () => {
    const id = enqueueToast('Saved', 'success');
    expect(getToastSnapshot().visible).toMatchObject([{ id, status: 'entering', message: 'Saved' }]);

    markToastOpen(id);
    expect(getToastSnapshot().visible[0].status).toBe('open');

    dismissToastById(id);
    expect(getToastSnapshot().visible[0].status).toBe('exiting');

    vi.advanceTimersByTime(199);
    expect(getToastSnapshot().visible).toHaveLength(1);

    vi.advanceTimersByTime(1);
    expect(getToastSnapshot().visible).toHaveLength(0);
  });

  it('enforces maxVisible (3 desktop / 2 mobile) and promotes queued items after exit', () => {
    const a = enqueueToast('First', 'info');
    enqueueToast('Second', 'info');
    enqueueToast('Third', 'info');
    enqueueToast('Fourth', 'info');

    expect(getToastSnapshot().visible).toHaveLength(3);
    expect(getToastSnapshot().queuedCount).toBe(1);

    dismissToastById(a);
    expect(getToastSnapshot().visible).toHaveLength(3);
    expect(getToastSnapshot().queuedCount).toBe(1);

    vi.advanceTimersByTime(200);
    expect(getToastSnapshot().visible.map((t) => t.message)).toEqual(['Second', 'Third', 'Fourth']);
    expect(getToastSnapshot().queuedCount).toBe(0);

    // Mobile cap drops to 2; already visible items stay gracefully until dismissed,
    // and new items wait in queue until active visible count < 2.
    setMaxVisibleToasts(2);
    enqueueToast('Fifth', 'info');
    expect(getToastSnapshot().queuedCount).toBe(1);
  });

  it('orders queue by priority and preempts oldest low-priority non-loading toast for errors', () => {
    const onDismissed = vi.fn();
    enqueueToast('Info 1', 'info', 3000, { onDismissed });
    enqueueToast('Loading job', 'loading');
    enqueueToast('Success 1', 'success');

    // Full stack (3): incoming warning waits in queue without preempting.
    enqueueToast('Warn 1', 'warning');
    expect(getToastSnapshot().queuedCount).toBe(1);
    expect(getToastSnapshot().visible.every((t) => t.status !== 'exiting')).toBe(true);

    // Urgent error preempts oldest lowest-priority non-loading toast ('Info 1').
    enqueueToast('Critical error', 'error');
    const info = getToastSnapshot().visible.find((t) => t.message === 'Info 1');
    const loading = getToastSnapshot().visible.find((t) => t.message === 'Loading job');
    expect(info?.status).toBe('exiting');
    expect(loading?.status).toBe('entering');
    expect(onDismissed).toHaveBeenCalledTimes(1);

    // After exit completes, 'Critical error' (priority 2) is promoted before 'Warn 1' (priority 1).
    vi.advanceTimersByTime(200);
    expect(getToastSnapshot().visible.map((t) => t.message)).toEqual([
      'Loading job',
      'Success 1',
      'Critical error',
    ]);
    expect(getToastSnapshot().queuedCount).toBe(1);
  });

  it('deduplicates by dedupeKey and cancels exiting state on re-trigger', () => {
    const id = enqueueToast('Initial warning', 'warning', 5000, {
      dedupeKey: 'sheet-audit',
      title: 'Warnings',
    });
    markToastOpen(id);
    dismissToastById('sheet-audit');
    expect(getToastSnapshot().visible[0].status).toBe('exiting');

    const sameId = enqueueToast('Updated warning', 'warning', 5000, {
      dedupeKey: 'sheet-audit',
      title: 'Warnings',
    });
    expect(sameId).toBe(id);
    expect(getToastSnapshot().visible).toHaveLength(1);
    expect(getToastSnapshot().visible[0]).toMatchObject({
      status: 'open',
      message: 'Updated warning',
    });

    // Previous exit timer was cancelled.
    vi.advanceTimersByTime(250);
    expect(getToastSnapshot().visible).toHaveLength(1);
  });

  it('updates loading toasts in place whether visible or queued', () => {
    enqueueToast('A', 'info');
    enqueueToast('B', 'info');
    const visibleLoading = enqueueToast('Exporting...', 'loading');
    const queuedLoading = enqueueToast('Queued export...', 'loading');

    updateToastById(visibleLoading, 'Export ready!', 'success');
    updateToastById(queuedLoading, 'Export failed!', 'error');

    expect(getToastSnapshot().visible.find((t) => t.id === visibleLoading)).toMatchObject({
      type: 'success',
      message: 'Export ready!',
      duration: 3000,
    });
    expect(getToastSnapshot().queuedCount).toBe(1);
  });

  it('bounds the queue to MAX_QUEUED by dropping oldest low-priority non-loading items', () => {
    enqueueToast('L1', 'loading');
    enqueueToast('L2', 'loading');
    enqueueToast('L3', 'loading');

    const evicted = vi.fn();
    enqueueToast('Info oldest', 'info', 3000, { onDismissed: evicted });
    for (let i = 0; i < MAX_QUEUED; i += 1) {
      enqueueToast(`Error ${i}`, 'error');
    }

    expect(getToastSnapshot().queuedCount).toBe(MAX_QUEUED);
    expect(evicted).toHaveBeenCalledTimes(1);
  });

  it('cleans up subscribers on unsubscribe and clears queue cleanly', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeToasts(listener);
    enqueueToast('One', 'info');
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    enqueueToast('Two', 'info');
    expect(listener).toHaveBeenCalledTimes(1);

    clearAllToasts(true);
    expect(getToastSnapshot().visible).toHaveLength(0);
    expect(getToastSnapshot().queuedCount).toBe(0);
  });

  it('renders accessible ARIA roles and data-state attributes', () => {
    const errorHtml = renderToStaticMarkup(
      createElement(Toast, {
        toast: { id: 'e1', type: 'error', message: 'Boom', status: 'open' },
        onDismiss: () => {},
      }),
    );
    expect(errorHtml).toContain('role="alert"');
    expect(errorHtml).toContain('aria-live="assertive"');
    expect(errorHtml).toContain('data-state="open"');

    const exitingHtml = renderToStaticMarkup(
      createElement(Toast, {
        toast: { id: 'w1', type: 'warning', message: 'Careful', status: 'exiting' },
        onDismiss: () => {},
      }),
    );
    expect(exitingHtml).toContain('role="status"');
    expect(exitingHtml).toContain('aria-live="polite"');
    expect(exitingHtml).toContain('data-state="exiting"');
    expect(exitingHtml).toContain('aria-hidden="true"');
  });

  it('stacks distinct audit warning categories separately while deduplicating within the same category', () => {
    enqueueToast('PP over', 'warning', 5000, { dedupeKey: 'sheet-audit:pp', title: 'PP' });
    enqueueToast('Absent AWE', 'warning', 5000, { dedupeKey: 'sheet-audit:absent', title: 'Absent' });
    const limitId = enqueueToast('Dodge + Toughness', 'warning', 5000, {
      dedupeKey: 'sheet-audit:limit',
      title: 'PL',
    });
    enqueueToast('EP over', 'warning', 5000, { dedupeKey: 'sheet-audit:ep', title: 'EP' });

    expect(getToastSnapshot().visible).toHaveLength(3);
    expect(getToastSnapshot().queuedCount).toBe(1);

    const updatedLimitId = enqueueToast('3 new PL warnings', 'warning', 5000, {
      dedupeKey: 'sheet-audit:limit',
      title: 'PL',
    });
    expect(updatedLimitId).toBe(limitId);
    expect(getToastSnapshot().visible).toHaveLength(3);
    expect(getToastSnapshot().queuedCount).toBe(1);
  });

  it('shows dice rolls immediately (5 desktop / 2 mobile) by evicting the oldest roll without affecting other toasts', () => {
    for (let i = 1; i <= 5; i += 1) {
      enqueueToast(`d20 (10) + 5 = 15 #${i}`, 'dice', undefined, {
        title: 'Acrobatics',
        dedupeKey: `dice-roll-${i}`,
      });
    }
    expect(getToastSnapshot().visible).toHaveLength(5);
    expect(getToastSnapshot().visible.every((t) => t.duration === 5000)).toBe(true);
    expect(getToastSnapshot().queuedCount).toBe(0);

    // 6th roll immediately shows and starts exiting roll #1 (no queueing).
    enqueueToast('d20 (10) + 5 = 15 #6', 'dice', 5000, {
      title: 'Acrobatics',
      dedupeKey: 'dice-roll-6',
    });
    expect(getToastSnapshot().visible.find((t) => t.dedupeKey === 'dice-roll-1')?.status).toBe('exiting');
    expect(getToastSnapshot().visible.find((t) => t.dedupeKey === 'dice-roll-6')?.status).toBe('entering');
    expect(getToastSnapshot().queuedCount).toBe(0);

    vi.advanceTimersByTime(200);
    expect(getToastSnapshot().visible.map((t) => t.dedupeKey)).toEqual([
      'dice-roll-2',
      'dice-roll-3',
      'dice-roll-4',
      'dice-roll-5',
      'dice-roll-6',
    ]);

    // Non-dice pool remains independent with its own maxVisible (3 desktop).
    enqueueToast('Warn 1', 'warning');
    enqueueToast('Warn 2', 'warning');
    enqueueToast('Warn 3', 'warning');
    enqueueToast('Warn 4', 'warning');
    expect(getToastSnapshot().queuedCount).toBe(1);
    expect(getToastSnapshot().visible.filter((t) => t.type === 'dice')).toHaveLength(5);
    expect(getToastSnapshot().visible.filter((t) => t.type === 'warning')).toHaveLength(3);

    // Mobile cap (2 dice / 2 standard): 3rd roll immediately exits oldest dice toast.
    resetToastStore();
    configureToastStoreForTests({ exitDurationMs: 200 });
    setMaxVisibleToasts(2, 2);
    enqueueToast('Roll A', 'dice', 5000, { dedupeKey: 'dice-roll-a' });
    enqueueToast('Roll B', 'dice', 5000, { dedupeKey: 'dice-roll-b' });
    enqueueToast('Roll C', 'dice', 5000, { dedupeKey: 'dice-roll-c' });
    expect(getToastSnapshot().visible.find((t) => t.dedupeKey === 'dice-roll-a')?.status).toBe('exiting');
    expect(getToastSnapshot().visible.find((t) => t.dedupeKey === 'dice-roll-c')?.status).toBe('entering');
    expect(getToastSnapshot().queuedCount).toBe(0);

    const html = renderToStaticMarkup(
      createElement(Toast, {
        toast: { id: 'd1', type: 'dice', title: 'Acrobatics', message: 'd20 (10) + 5 = 15', status: 'open' },
        onDismiss: () => {},
      }),
    );
    expect(html).toContain('toast--dice');
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('<svg');
  });
});
