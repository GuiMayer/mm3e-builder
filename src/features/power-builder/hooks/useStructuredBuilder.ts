import { useSyncExternalStore } from 'react';

const query = '(min-width: 1100px)';
function subscribe(notify: () => void) {
  const media = window.matchMedia(query);
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
}

export function useStructuredBuilder() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}
