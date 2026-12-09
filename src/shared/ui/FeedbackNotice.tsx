import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useCharactersStore } from '../../store/charactersStore';
import { FeedbackLink } from './FeedbackLink';

const SEEN_KEY = 'mm3e:feedback-introduction-seen';

export function FeedbackNotice() {
  const { t } = useTranslation();
  const hydrated = useCharactersStore(state => state.isDraftHydrated);
  const loadError = useCharactersStore(state => state.draftLoadError);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!hydrated || loadError) return;

    // Let startup and recovery dialogs take priority. The introduction never
    // enters the modal stack or takes focus away from the sheet.
    function showWhenReady() {
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      observer.disconnect();
      try {
        if (localStorage.getItem(SEEN_KEY)) return;
        localStorage.setItem(SEEN_KEY, '1');
      } catch {
        // Skip the notice if the browser cannot remember that it was shown.
        return;
      }
      setVisible(true);
    }

    const observer = new MutationObserver(showWhenReady);
    const timer = window.setTimeout(() => {
      observer.observe(document.body, { childList: true, subtree: true });
      showWhenReady();
    }, 750);
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [hydrated, loadError]);

  if (!visible) return null;
  function dismiss() { setVisible(false); }

  return <aside className="feedback-notice" aria-label={t('feedback.title')}>
    <div role="status">
      <strong>{t('feedback.title')}</strong>
      <p className="field-description">{t('feedback.introduction')}</p>
    </div>
    <FeedbackLink onClick={dismiss} />
    <button type="button" className="feedback-notice__close" onClick={dismiss} aria-label={t('feedback.dismiss')}>
      <X size={16} aria-hidden="true" />
    </button>
  </aside>;
}
