/* ================================================
   Toast Notification Component
   Displays unified, animated toast notifications
   ================================================ */

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { TriangleAlert, ArrowRight, CheckCircle, XCircle, Info, Loader2, X } from 'lucide-react';
import { D20Icon } from '../../features/dice-roller/D20Icon';
import {
  DEFAULT_MAX_VISIBLE,
  DEFAULT_MAX_VISIBLE_DICE,
  MOBILE_MAX_VISIBLE,
  MOBILE_MAX_VISIBLE_DICE,
  markToastOpen,
  setMaxVisibleToasts,
  type ManagedToast,
  type ToastData,
  type ToastStatus,
  type ToastType,
} from '../lib/toastStore';
import { useToast } from '../hooks/useToast';
import './toast.css';

export type { ToastType, ToastData, ToastStatus, ManagedToast };

interface ToastProps {
  toast: ToastData & Partial<Pick<ManagedToast, 'status' | 'updatedAt'>>;
  onDismiss: (id: string) => void;
  stackPaused?: boolean;
}

const ICONS: Record<ToastType, React.ReactNode> = {
  warning: <TriangleAlert size={19} />,
  dice: <D20Icon size={19} />,
  info: <Info size={20} />,
  success: <CheckCircle size={20} />,
  error: <XCircle size={20} />,
  loading: <Loader2 size={20} className="toast-spinner" />,
};

export function Toast({ toast, onDismiss, stackPaused = false }: ToastProps) {
  const { id, type, message, duration = 3000 } = toast;
  const status: ToastStatus = toast.status ?? 'open';
  const updatedAt = toast.updatedAt ?? 0;

  const { t } = useTranslation();
  const [hover, setHover] = useState(false);
  const [focused, setFocused] = useState(false);
  const paused = stackPaused || hover || focused;
  const remaining = useRef(duration);
  const dismiss = useEffectEvent(() => onDismiss(id));

  // Promote 'entering' -> 'open' after the initial frame so CSS transitions always play smoothly.
  useEffect(() => {
    if (status !== 'entering') return;
    let frame1 = 0;
    let frame2 = 0;
    frame1 = requestAnimationFrame(() => {
      frame2 = requestAnimationFrame(() => {
        markToastOpen(id);
      });
    });
    return () => {
      cancelAnimationFrame(frame1);
      cancelAnimationFrame(frame2);
    };
  }, [id, status]);

  useEffect(() => {
    remaining.current = duration;
  }, [id, type, duration, updatedAt]);

  useEffect(() => {
    if (type === 'loading' || duration === 0 || paused || status === 'exiting') return;
    const started = performance.now();
    const timer = setTimeout(dismiss, remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current = Math.max(0, remaining.current - (performance.now() - started));
    };
  }, [id, type, duration, paused, status, updatedAt]);

  return (
    <div
      className="toast-slot"
      data-state={status}
      aria-hidden={status === 'exiting' || undefined}
    >
      <div className="toast-clip">
        <div
          className={`toast toast--${type}`}
          data-state={status}
          role={type === 'error' ? 'alert' : 'status'}
          aria-live={type === 'error' ? 'assertive' : 'polite'}
          onMouseEnter={() => setHover(true)}
          onMouseLeave={() => setHover(false)}
          onFocus={() => setFocused(true)}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && type !== 'loading') {
              onDismiss(id);
            }
          }}
        >
          <div className="toast-icon">{ICONS[type]}</div>
          <div className="toast-message">
            {toast.title && <strong>{toast.title}</strong>}
            {message}
            {toast.action && (
              <button type="button" className="toast-action" onClick={toast.action.onClick}>
                {toast.action.label} <ArrowRight size={14} />
              </button>
            )}
          </div>
          {type !== 'loading' && (
            <button
              className="toast-close"
              onClick={() => onDismiss(id)}
              type="button"
              aria-label={t('common.close')}
            >
              <X size={16} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface ToastContainerProps {
  toasts: readonly (ToastData & Partial<Pick<ManagedToast, 'status' | 'updatedAt'>>)[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  const [stackHover, setStackHover] = useState(false);
  const [stackFocus, setStackFocus] = useState(false);

  if (toasts.length === 0) return null;

  const stackPaused = stackHover || stackFocus;

  return (
    <div
      className="toast-container"
      onMouseEnter={() => setStackHover(true)}
      onMouseLeave={() => setStackHover(false)}
      onFocus={() => setStackFocus(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setStackFocus(false);
      }}
    >
      {toasts.map((toast) => (
        <Toast
          key={toast.id}
          toast={toast}
          onDismiss={onDismiss}
          stackPaused={stackPaused}
        />
      ))}
    </div>
  );
}

/** Single app-wide portal rendering the unified smart-queue toast stack. */
export function ToastViewport() {
  const { toasts, dismissToast } = useToast();

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(max-width: 768px)');
    const sync = () =>
      setMaxVisibleToasts(
        query.matches ? MOBILE_MAX_VISIBLE : DEFAULT_MAX_VISIBLE,
        query.matches ? MOBILE_MAX_VISIBLE_DICE : DEFAULT_MAX_VISIBLE_DICE,
      );
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <ToastContainer toasts={toasts} onDismiss={dismissToast} />,
    document.body,
  );
}
