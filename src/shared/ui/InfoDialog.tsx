import type { ComponentProps } from 'react';
import { createPortal } from 'react-dom';
import { Modal } from './Modal';
import './referenceInfo.css';

/** Read-only reference dialogs share a wider reading layout and existing focus management. */
export function InfoDialog(props: Omit<ComponentProps<typeof Modal>, 'compact'>) {
  if (!props.isOpen) return null;
  const dialog = <div className="reference-info"><Modal {...props} compact /></div>;
  return typeof document !== 'undefined' ? createPortal(dialog, document.body) : dialog;
}
