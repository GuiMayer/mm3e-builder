import { useSyncExternalStore } from 'react';

const query = '(min-width: 1100px)';
function subscribe(notify: () => void) {
  const media = window.matchMedia(query);
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
}

const compactQuery = '(max-width: 768px), (max-width: 1099px) and (max-height: 540px)';
function subscribeCompact(notify: () => void) {
  const media = window.matchMedia(compactQuery);
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
}
export function useCompactBuilder() {
  return useSyncExternalStore(subscribeCompact, () => window.matchMedia(compactQuery).matches, () => false);
}

export function useStructuredBuilder() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => false);
}
