import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useCharactersStore, type CharactersStoreState } from '../../store/charactersStore';
import { getLastDraftSaveError, saveDraftMulti } from '../../services/fileService';
import { useAppDialog } from '../ui/appDialogContext';

/** Debounces draft writes during editing and flushes pending edits before leaving. */
export function useDraftAutoSave() {
  const { t } = useTranslation();
  const dialog = useAppDialog();
  const shownSaveErrorRef = useRef<string | null>(null);
  const hadCharactersRef = useRef(false);

  useEffect(() => {
    let timer: number | undefined;
    let pending = false;

    function clearTimer() {
      window.clearTimeout(timer);
      timer = undefined;
    }

    function setPending(value: boolean) {
      if (pending === value) return;
      pending = value;
      if (pending) window.addEventListener('beforeunload', beforeUnload);
      else window.removeEventListener('beforeunload', beforeUnload);
    }

    function persist(showError = true): boolean {
      clearTimer();
      if (!pending) return true;
      const { tabs, activeCharacterId, acknowledgePersisted } = useCharactersStore.getState();
      if (!saveDraftMulti(tabs, activeCharacterId)) {
        if (showError) {
          const message = t(getLastDraftSaveError() ?? 'draft.saveError.writeFailed');
          if (shownSaveErrorRef.current !== message) {
            shownSaveErrorRef.current = message;
            void dialog.alert({ title: t('draft.saveErrorTitle'), message });
          }
        }
        return false;
      }

      setPending(false);
      shownSaveErrorRef.current = null;
      acknowledgePersisted(tabs.filter(tab => tab.isDirty).map(tab => ({ id: tab.id, revision: tab.revision ?? 1 })));
      return true;
    }

    function scheduleSave(state: CharactersStoreState, previous?: CharactersStoreState) {
      // Preserve the durable draft until startup has finished attempting to load it.
      if (!state.isDraftHydrated) {
        setPending(false);
        clearTimer();
        return;
      }

      const { tabs, activeCharacterId } = state;
      if (previous?.isDraftHydrated && activeCharacterId === previous.activeCharacterId &&
          tabs.length === previous.tabs.length && tabs.every((tab, index) => {
            const old = previous.tabs[index];
            return tab.id === old.id && tab.character === old.character && tab.label === old.label && tab.lastModified === old.lastModified;
          })) return;

      if (tabs.length) hadCharactersRef.current = true;
      else if (!hadCharactersRef.current) return;

      setPending(true);
      clearTimer();
      if (!tabs.length) persist();
      else timer = window.setTimeout(persist, 500);
    }

    function beforeUnload(event: BeforeUnloadEvent) {
      if (persist(false)) return;
      event.preventDefault();
      event.returnValue = 'unsaved';
    }

    function pageHide() {
      persist(false);
    }

    const unsubscribe = useCharactersStore.subscribe(scheduleSave);
    scheduleSave(useCharactersStore.getState());
    window.addEventListener('pagehide', pageHide);

    return () => {
      unsubscribe();
      window.removeEventListener('beforeunload', beforeUnload);
      window.removeEventListener('pagehide', pageHide);
      persist(false);
    };
  }, [dialog, t]);
}
