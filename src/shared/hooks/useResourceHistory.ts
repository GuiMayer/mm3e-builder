import { useCallback, useEffect } from 'react';
import { useResourcesStore } from '../../store/resourcesStore';
import { getHistoryShortcut } from './useCharacterHistory';

export function useResourceHistory(enabled: boolean) {
  const past = useResourcesStore((state) => state.past);
  const future = useResourcesStore((state) => state.future);
  const undoStore = useResourcesStore((state) => state.undo);
  const redoStore = useResourcesStore((state) => state.redo);
  const canUndo = enabled && past.length > 0;
  const canRedo = enabled && future.length > 0;
  const undo = useCallback(() => { if (enabled) undoStore(); }, [enabled, undoStore]);
  const redo = useCallback(() => { if (enabled) redoStore(); }, [enabled, redoStore]);
  useEffect(() => {
    if (!canUndo && !canRedo) return;
    const onKey = (event: KeyboardEvent) => {
      const shortcut = getHistoryShortcut(event);
      if (shortcut === 'undo' && canUndo) {
        event.preventDefault();
        undo();
      }
      if (shortcut === 'redo' && canRedo) {
        event.preventDefault();
        redo();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [canUndo, canRedo, redo, undo]);
  return { canUndo, canRedo, undo, redo };
}
