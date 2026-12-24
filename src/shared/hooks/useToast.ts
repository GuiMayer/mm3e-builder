/* ================================================
   useToast Hook
   Global toast notification manager (smart queue)
   ================================================ */

import { useCallback, useSyncExternalStore } from 'react';
import {
  clearAllToasts as clearStoreToasts,
  dismissToastById,
  enqueueToast,
  getToastSnapshot,
  subscribeToasts,
  updateToastById,
  type ToastOptions,
  type ToastType,
} from '../lib/toastStore';

/**
 * Hook for managing global toast notifications.
 * Subscribes safely via useSyncExternalStore (no listener leaks).
 */
export function useToast() {
  const snapshot = useSyncExternalStore(
    subscribeToasts,
    getToastSnapshot,
    getToastSnapshot,
  );

  const showToast = useCallback(
    (
      message: string,
      type: ToastType = 'info',
      duration?: number,
      options?: ToastOptions,
    ): string => enqueueToast(message, type, duration, options),
    [],
  );

  const updateToast = useCallback(
    (
      id: string,
      message: string,
      type: ToastType,
      duration?: number,
      options?: ToastOptions,
    ) => {
      updateToastById(id, message, type, duration, options);
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    dismissToastById(id);
  }, []);

  const clearAllToasts = useCallback(() => {
    clearStoreToasts();
  }, []);

  return {
    toasts: snapshot.visible,
    queuedCount: snapshot.queuedCount,
    showToast,
    updateToast,
    dismissToast,
    clearAllToasts,
  };
}
