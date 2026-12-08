import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDefaultCharacter } from '../entities/characterDefaults';
import type { CharacterTab } from '../store/charactersStore';
import { useDraftAutoSave } from '../shared/hooks/useDraftAutoSave';

type DraftState = {
  tabs: CharacterTab[];
  activeCharacterId: string | null;
  isDraftHydrated: boolean;
  acknowledgePersisted: typeof mock.acknowledge;
};

const mock = vi.hoisted(() => ({
  save: vi.fn(), alert: vi.fn(), acknowledge: vi.fn(), error: vi.fn(),
  effects: [] as (() => (() => void) | undefined)[], refs: [] as { current: unknown }[], cursor: 0,
  tabs: [] as CharacterTab[], activeId: null as string | null, hydrated: false,
  listeners: new Set<(state: DraftState, previous: DraftState) => void>(),
}));
vi.mock('react', () => ({
  useRef: (initial: unknown) => mock.refs[mock.cursor++] ?? (mock.refs[mock.cursor - 1] = { current: initial }),
  useEffect: (effect: () => (() => void) | undefined) => mock.effects.push(effect),
}));
vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
vi.mock('../shared/ui/appDialogContext', () => ({ useAppDialog: () => ({ alert: mock.alert }) }));
vi.mock('../store/charactersStore', () => ({ useCharactersStore: {
  getState: getState,
  subscribe: (listener: (state: DraftState, previous: DraftState) => void) => {
    mock.listeners.add(listener);
    return () => mock.listeners.delete(listener);
  },
} }));
vi.mock('../services/fileService', () => ({ saveDraftMulti: mock.save, getLastDraftSaveError: mock.error }));
let cleanup: (() => void) | undefined;
let windowEvents: EventTarget;
function getState(): DraftState {
  return { tabs: mock.tabs, activeCharacterId: mock.activeId, isDraftHydrated: mock.hydrated, acknowledgePersisted: mock.acknowledge };
}
function mount() {
  useDraftAutoSave();
  cleanup = mock.effects[0]();
}
function changeDraft(apply: () => void) {
  const previous = getState();
  apply();
  for (const listener of mock.listeners) listener(getState(), previous);
}
function updateNotes(notes: string) {
  const [current] = mock.tabs;
  changeDraft(() => {
    mock.tabs = [{ ...current, character: { ...current.character, notes }, revision: (current.revision ?? 0) + 1 }];
  });
}
const tab = (): CharacterTab => ({ id: 'hero', character: createDefaultCharacter(), isDirty: true, label: 'Hero', lastModified: 1, revision: 3 });
beforeEach(() => {
  vi.useFakeTimers();
  windowEvents = new EventTarget();
  vi.stubGlobal('window', Object.assign(windowEvents, { setTimeout, clearTimeout }));
  mock.save.mockReset().mockReturnValue(true); mock.alert.mockReset(); mock.acknowledge.mockReset(); mock.error.mockReset();
  mock.refs = []; mock.cursor = 0; mock.effects = []; mock.listeners.clear();
  mock.tabs = []; mock.activeId = null; mock.hydrated = true; cleanup = undefined;
});
afterEach(() => { cleanup?.(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('draft autosave lifecycle', () => {
  it('does not write an empty draft at fresh or unrecoverable startup', () => {
    mount(); vi.advanceTimersByTime(2000);
    expect(mock.save).not.toHaveBeenCalled();
  });
  it('waits for hydration before persisting any character', () => {
    mock.tabs = [tab()]; mock.activeId = 'hero'; mock.hydrated = false;
    mount(); vi.advanceTimersByTime(2000);
    expect(mock.save).not.toHaveBeenCalled();
    changeDraft(() => { mock.hydrated = true; });
    vi.advanceTimersByTime(500);
    expect(mock.save).toHaveBeenCalledWith(mock.tabs, 'hero');
  });
  it('saves closing the last character immediately and cancels its stale pending save', () => {
    mock.tabs = [tab()]; mock.activeId = 'hero'; mount();
    vi.advanceTimersByTime(100);
    changeDraft(() => { mock.tabs = []; mock.activeId = null; });
    expect(mock.save.mock.calls).toEqual([[[], null]]);
    vi.advanceTimersByTime(2000);
    expect(mock.save).toHaveBeenCalledTimes(1);
  });
  it('persists an empty draft after a previously saved character is closed', () => {
    mock.tabs = [tab()]; mock.activeId = 'hero'; mount(); vi.advanceTimersByTime(500);
    expect(mock.acknowledge).toHaveBeenCalledWith([{ id: 'hero', revision: 3 }]);
    changeDraft(() => { mock.tabs = []; mock.activeId = null; });
    expect(mock.save).toHaveBeenLastCalledWith([], null);
  });
  it('does not schedule a new write when the saved revision is marked clean', () => {
    mock.tabs = [tab()]; mock.activeId = 'hero';
    mock.acknowledge.mockImplementation(() => changeDraft(() => {
      mock.tabs = [{ ...mock.tabs[0], isDirty: false, persistedRevision: 3 }];
    }));
    mount(); vi.advanceTimersByTime(2000);
    expect(mock.save).toHaveBeenCalledTimes(1);
  });
  it('keeps local edits dirty on conflict and shows the actionable error once', () => {
    mock.tabs = [tab()]; mock.activeId = 'hero';
    mock.save.mockReturnValue(false); mock.error.mockReturnValue('draft.saveError.storageConflict');
    mount(); vi.advanceTimersByTime(500);
    updateNotes('Another edit'); vi.advanceTimersByTime(500);
    expect(mock.acknowledge).not.toHaveBeenCalled();
    expect(mock.alert).toHaveBeenCalledTimes(1);
    expect(mock.alert).toHaveBeenCalledWith({ title: 'draft.saveErrorTitle', message: 'draft.saveError.storageConflict' });
    expect(mock.tabs[0].isDirty).toBe(true);
  });

  it.each(['beforeunload', 'pagehide', 'unmount'])('flushes the latest edit after 200 ms on %s', (event) => {
    mock.tabs = [tab()]; mock.activeId = 'hero'; mount(); vi.advanceTimersByTime(500);
    updateNotes('Last edit');
    vi.advanceTimersByTime(200);
    expect(mock.save).toHaveBeenCalledTimes(1);

    if (event === 'unmount') cleanup?.();
    else windowEvents.dispatchEvent(new Event(event));

    expect(mock.save).toHaveBeenLastCalledWith(mock.tabs, 'hero');
    expect(mock.acknowledge).toHaveBeenLastCalledWith([{ id: 'hero', revision: 4 }]);
    vi.advanceTimersByTime(2000);
    expect(mock.save).toHaveBeenCalledTimes(2);
  });

  it('warns before leaving when the pending write fails and retries if the page is hidden', () => {
    mock.tabs = [tab()]; mock.activeId = 'hero'; mount();
    mock.save.mockReturnValueOnce(false);
    const event = new Event('beforeunload', { cancelable: true });
    Object.defineProperty(event, 'returnValue', { value: '', writable: true });
    expect(windowEvents.dispatchEvent(event)).toBe(false);
    expect(mock.acknowledge).not.toHaveBeenCalled();
    windowEvents.dispatchEvent(new Event('pagehide'));
    expect(mock.acknowledge).toHaveBeenCalledWith([{ id: 'hero', revision: 3 }]);
  });
});
