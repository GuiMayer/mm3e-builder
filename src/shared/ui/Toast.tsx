/* ================================================
   Toast Notification Component
   Displays toast messages in bottom-right corner
   ================================================ */

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TriangleAlert, ArrowRight, CheckCircle, XCircle, Info, Loader2, X } from 'lucide-react';

export type ToastType = 'info' | 'success' | 'error' | 'loading' | 'warning';

export interface ToastData {
  id: string;
  type: ToastType;
  message: string;
  title?: string;
  action?: { label: string; onClick: () => void };
  duration?: number; // Auto-dismiss duration in ms (0 = no auto-dismiss)
}

interface ToastProps {
  toast: ToastData;
  onDismiss: (id: string) => void;
}

const ICONS: Record<ToastType, React.ReactNode> = {
  warning: <TriangleAlert size={19} />,
  info: <Info size={20} />,
  success: <CheckCircle size={20} />,
  error: <XCircle size={20} />,
  loading: <Loader2 size={20} className="toast-spinner" />,
};

export function Toast({ toast, onDismiss }: ToastProps) {
  const { id, type, message, duration = 3000 } = toast;

  const { t } = useTranslation();
  const [hover, setHover] = useState(false);
  const [focused, setFocused] = useState(false);
  const paused = hover || focused;
  const remaining = useRef(duration);
  const dismiss = useEffectEvent(() => onDismiss(id));

  useEffect(() => {
    remaining.current = duration;
  }, [id, type, duration]);

  useEffect(() => {
    if (type === 'loading' || duration === 0 || paused) return;
    const started = performance.now();
    const timer = setTimeout(dismiss, remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current = Math.max(0, remaining.current - (performance.now() - started));
    };
  }, [id, type, duration, paused]);

  return (
    <div
      className={`toast toast--${type}`}
      role="status"
      aria-live="polite"
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false);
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
        <button className="toast-close" onClick={() => onDismiss(id)} type="button" aria-label={t('common.close')}>
          <X size={16} />
        </button>
      )}

      <style>{`
        .toast {
          display: flex;
          align-items: center;
          gap: var(--s-sm, 0.5rem);
          min-width: 280px;
          max-width: 400px;
          padding: var(--s-md, 0.75rem) var(--s-lg, 1rem);
          background: var(--c-surface-elevated, #2a2a2a);
          border: 1px solid var(--c-border, #333);
          border-radius: var(--r-lg, 12px);
          box-shadow: var(--shadow-xl, 0 8px 24px rgba(var(--c-shadow-rgb, 0, 0, 0), calc(var(--c-shadow-alpha, 0.2) * 2)));
          font-family: var(--f-body, system-ui, sans-serif);
          font-size: 0.9rem;
          color: var(--c-text, #e0e0e0);
          animation: toast-slide-in 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
          margin-bottom: var(--s-sm, 0.5rem);
        }

        @keyframes toast-slide-in {
          from {
            opacity: 0;
            transform: translateX(100%);
          }
          to {
            opacity: 1;
            transform: translateX(0);
          }
        }

        .toast-icon {
          flex-shrink: 0;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .toast--warning {
          align-items: flex-start;
          gap: 12px;
          padding: 16px;
          width: min(360px, calc(100vw - 2rem));
          border-color: color-mix(in srgb, var(--c-warning) 32%, var(--c-border));
          animation: toast-rise .22s ease-out;
        }
        @keyframes toast-rise {
          from { opacity: 0; transform: translateY(10px); }
        }
        .toast--warning .toast-icon {
          color: var(--c-warning);
          background: color-mix(in srgb, var(--c-warning) 12%, transparent);
          width: 33px;
          height: 33px;
          border-radius: 10px;
        }
        .toast--warning .toast-message {
          min-width: 0;
          color: var(--c-text-secondary);
          font-size: .83rem;
          overflow-wrap: anywhere;
        }
        .toast--warning .toast-message strong {
          display: block;
          margin-bottom: 4px;
          color: var(--c-text);
          font-size: .9rem;
        }
        .toast-action {
          display: flex;
          gap: 6px;
          align-items: center;
          margin-top: 8px;
          padding: 0;
          min-height: 28px;
          background: transparent;
          border: none;
          color: color-mix(in srgb, var(--c-primary) 65%, var(--c-text));
          font: inherit;
          font-weight: 600;
          cursor: pointer;
        }
        .toast-action:hover { text-decoration: underline; }
        .toast--warning .toast-close { width: 30px; height: 30px; margin: -5px; }
        @media (prefers-reduced-motion: reduce) { .toast--warning { animation: none; } }
        .toast--info .toast-icon {
          color: var(--c-primary, #3b82f6);
        }

        .toast--success .toast-icon {
          color: var(--c-success, #10b981);
        }

        .toast--error .toast-icon {
          color: var(--c-error, #dc2626);
        }

        .toast--loading .toast-icon {
          color: var(--c-primary, #3b82f6);
        }

        .toast-message {
          flex: 1;
          line-height: 1.4;
        }

        .toast-close {
          flex-shrink: 0;
          background: transparent;
          border: none;
          color: var(--c-text-muted, #999);
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 2px;
          border-radius: var(--r-sm, 6px);
          transition: all var(--t-fast, 0.15s);
        }

        .toast-close:hover {
          background: var(--c-surface, #1e1e1e);
          color: var(--c-text, #e0e0e0);
        }

        .toast-spinner {
          animation: toast-spin 0.6s linear infinite;
        }

        @keyframes toast-spin {
          to {
            transform: rotate(360deg);
          }
        }

        /* Mobile Responsive */
        @media (max-width: 768px) {
          .toast {
            min-width: unset;
            max-width: calc(100vw - 2rem);
            font-size: 0.85rem;
          }
        }
      `}</style>
    </div>
  );
}

interface ToastContainerProps {
  toasts: ToastData[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="toast-container">
      {toasts.map((toast) => (
        <Toast key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}

      <style>{`
        .toast-container {
          position: fixed;
          bottom: var(--s-xl, 1.5rem);
          right: var(--s-xl, 1.5rem);
          z-index: 9998;
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          pointer-events: none;
        }

        .toast-container > * {
          pointer-events: auto;
        }

        /* Mobile Responsive */
        @media (max-width: 768px) {
          .toast-container {
            bottom: var(--s-md, 0.75rem);
            right: var(--s-md, 0.75rem);
            left: var(--s-md, 0.75rem);
            align-items: stretch;
          }
        }
      `}</style>
    </div>
  );
}
