import { useId, useRef, type ReactNode } from 'react';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import './modal.css';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  compact?: boolean;
  dismissible?: boolean;
  children: ReactNode;
}

export function Modal(props: ModalProps) {
  return props.isOpen ? <OpenModal {...props} /> : null;
}

function OpenModal({ isOpen, onClose, title, compact, dismissible = true, children }: ModalProps) {
  const { t } = useTranslation();
  const titleId = useId();
  const contentRef = useRef<HTMLDivElement>(null);
  const close = () => { if (dismissible) onClose(); };
  useDialogFocus(contentRef, isOpen, close);

  return (
    <div className="modal-overlay" onClick={close}>
      <div ref={contentRef} data-mm-modal role="dialog" aria-modal="true" aria-labelledby={title ? titleId : undefined} aria-label={title ? undefined : t('builder.title')} tabIndex={-1} className={`modal-content ${compact ? 'modal-content--compact' : ''}`} onClick={(e) => e.stopPropagation()}>
        {title && (
          <div className="modal-header">
            <h2 id={titleId} className="modal-title">{title}</h2>
            {dismissible && <button className="modal-close" onClick={onClose} aria-label={t('builder.close')}>
              <X size={20} />
            </button>}
          </div>
        )}
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
