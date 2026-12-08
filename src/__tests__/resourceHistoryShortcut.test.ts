import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useResourceHistory } from '../shared/hooks/useResourceHistory';

const mocks = vi.hoisted(() => ({
  undo: vi.fn(),
  redo: vi.fn(),
  useEffect: vi.fn<(effect: () => (() => void) | undefined) => void>(),
}));

vi.mock('react', () => ({ useCallback: (fn: unknown) => fn, useEffect: mocks.useEffect }));
vi.mock('../store/charactersStore', () => ({ useCharactersStore: vi.fn() }));
vi.mock('../store/resourcesStore', () => ({
  useResourcesStore: (select: (state: unknown) => unknown) => select({ past: [[]], future: [[]], undo: mocks.undo, redo: mocks.redo }),
}));

function shortcut(key: string) {
  return Object.assign(new Event('keydown', { cancelable: true }), { key, ctrlKey: true });
}

describe('Resource history shortcuts', () => {
  let documentEvents: EventTarget;
  let cleanup: (() => void) | undefined;

  beforeEach(() => {
    vi.clearAllMocks();
    documentEvents = new EventTarget();
    vi.stubGlobal('document', documentEvents);
    vi.stubGlobal('Element', class Element {});
    mocks.useEffect.mockImplementation(effect => { cleanup = effect(); });
  });

  afterEach(() => { cleanup?.(); vi.unstubAllGlobals(); });

  it('leaves undo and redo available to the active view when the library is disabled', () => {
    useResourceHistory(false);
    expect(documentEvents.dispatchEvent(shortcut('z'))).toBe(true);
    expect(documentEvents.dispatchEvent(shortcut('y'))).toBe(true);
    expect(mocks.undo).not.toHaveBeenCalled();
    expect(mocks.redo).not.toHaveBeenCalled();
  });

  it('handles undo and redo while the library is active and releases them on exit', () => {
    useResourceHistory(true);
    expect(documentEvents.dispatchEvent(shortcut('z'))).toBe(false);
    expect(documentEvents.dispatchEvent(shortcut('y'))).toBe(false);
    expect(mocks.undo).toHaveBeenCalledTimes(1);
    expect(mocks.redo).toHaveBeenCalledTimes(1);
    cleanup?.();
    expect(documentEvents.dispatchEvent(shortcut('z'))).toBe(true);
  });
});
