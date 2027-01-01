import { useDialogFocus } from '../../shared/hooks/useDialogFocus';
/* ================================================
   PDF Preview Dialog
   Shows the generated PDF with instant modal open and loading state
   ================================================ */

import { useRef, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Settings, FileText, FolderOpen, Info } from 'lucide-react';
import { PDFDocumentPreview } from './PDFDocumentPreview';
import { PDFCustomizationPanel } from './PDFCustomizationPanel';
import type { PDFCustomizationOptions } from '../../services/pdf/types';
import { useAppDialog } from '../../shared/ui/appDialogContext';

interface PDFPreviewDialogProps {
  isOpen: boolean;
  isGenerating: boolean;
  pdfUrl: string | null;
  characterName: string;
  customizationOptions: PDFCustomizationOptions;
  onCustomizationChange: (options: PDFCustomizationOptions) => void;
  onClose: () => void;
  onGeneratePdf: () => Promise<void>;
  onDownloadHtml: () => Promise<void>;
}

export function PDFPreviewDialog(props: PDFPreviewDialogProps) {
  return props.isOpen ? <OpenPDFPreviewDialog {...props} /> : null;
}

function OpenPDFPreviewDialog({
  isOpen,
  isGenerating,
  pdfUrl,
  characterName,
  customizationOptions,
  onCustomizationChange,
  onClose,
  onGeneratePdf,
  onDownloadHtml,
}: PDFPreviewDialogProps) {
  const { t } = useTranslation();
  const dialog = useAppDialog();
  const [isConverting, setIsConverting] = useState(false);
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

  // Determine if actions should be disabled
  const isActionsDisabled = isGenerating || isConverting;

  // Handle PDF generation with loading state
  const handleGeneratePdf = useCallback(async () => {
    setIsConverting(true);
    try {
      await onGeneratePdf();
    } catch (error) {
      console.error('Error generating PDF:', error);
      await dialog.alert({ title: t('pdf.preview.title'), message: t('pdf.preview.error') });
    } finally {
      setIsConverting(false);
    }
  }, [dialog, onGeneratePdf, t]);

  // Handle HTML download
  const handleDownloadHtml = useCallback(async () => {
    setIsConverting(true);
    try { await onDownloadHtml(); }
    catch { await dialog.alert({ title: t('pdf.preview.title'), message: t('pdf.preview.error') }); }
    finally { setIsConverting(false); }
  }, [dialog, onDownloadHtml, t]);

  // Close handler (prevent closing while converting)
  const handleClose = useCallback(() => {
    if (isActionsDisabled) return;
    onClose();
  }, [isActionsDisabled, onClose]);

  // Toggle mobile drawer
  const toggleMobileDrawer = useCallback(() => {
    setIsMobileDrawerOpen(prev => !prev);
  }, []);

  // Close mobile drawer
  const closeMobileDrawer = useCallback(() => {
    setIsMobileDrawerOpen(false);
  }, []);

  const panel = useRef<HTMLDivElement>(null);
  useDialogFocus(panel, isOpen, isMobileDrawerOpen ? closeMobileDrawer : handleClose);


  return (
    <>
      {/* Backdrop */}
      <div
        className="pdf-preview-backdrop"
        onClick={handleClose}
        role="presentation"
        aria-hidden="true"
      />

      {/* Modal Container */}
      <div
        className="pdf-preview-modal"
        ref={panel} tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pdf-preview-title"
      >
        {/* Header */}
        <div className="pdf-preview-header">
          <div>
            <h2 id="pdf-preview-title" className="pdf-preview-title">
              {t('pdf.preview.title')}
            </h2>
            <div className="pdf-preview-meta">
              <p className="pdf-preview-subtitle" title={characterName}>{characterName}</p>
              <button type="button" className="pdf-neutral-info" aria-haspopup="dialog"
                onClick={() => void dialog.alert({ title: t('pdf.neutral'), message: t('pdf.neutralInfo') })}>
                {t('pdf.neutral')} <Info size={14} aria-hidden />
              </button>
            </div>
          </div>
          <div className="pdf-preview-header-actions">
            {/* Mobile Customize Button */}
            <button
              className="pdf-preview-customize-btn"
              onClick={toggleMobileDrawer}
              aria-label={t('pdf.customization.title')}
              aria-expanded={isMobileDrawerOpen}
            >
              <span className="customize-icon"><Settings size={16} aria-hidden="true" /></span>
              <span className="customize-label">{t('pdf.customization.title')}</span>
            </button>
            <button
              className="pdf-preview-close-btn"
              onClick={handleClose}
              disabled={isActionsDisabled}
              aria-label={t('pdf.preview.close')}
            >
              ✕
            </button>
          </div>
        </div>

        {/* Mobile Drawer Backdrop */}
        <div
          className={`pdf-preview-drawer-backdrop ${isMobileDrawerOpen ? 'mobile-open' : ''}`}
          onClick={closeMobileDrawer}
          role="presentation"
          aria-hidden="true"
        />

        {/* Customization Panel (Desktop Sidebar / Mobile Drawer) */}
        <div className={`pdf-preview-sidebar ${isMobileDrawerOpen ? 'mobile-open' : ''}`}>
          {/* Mobile Drawer Handle */}
          <div className="pdf-preview-drawer-handle">
            <span className="drawer-handle-bar" />
          </div>
          <PDFCustomizationPanel
            options={customizationOptions}
            onChange={onCustomizationChange}
          />
        </div>

        {/* Main Content Area */}
        <div className="pdf-preview-content">
          {/* Control Bar */}
          <div className="pdf-preview-controls">
            <button
              className="pdf-preview-btn pdf-preview-btn--primary"
              onClick={handleGeneratePdf}
              disabled={isActionsDisabled || !pdfUrl}
            >
              {isConverting ? (
                <>
                  <span className="pdf-preview-spinner" />
                  {t('pdf.preview.converting')}
                </>
              ) : (
                <>
                  <span className="pdf-preview-icon"><FileText size={24} aria-hidden="true" /></span>
                  {t('pdf.preview.generatePDF')}
                </>
              )}
            </button>
            <button
              className="pdf-preview-btn pdf-preview-btn--secondary"
              onClick={handleDownloadHtml}
              disabled={isActionsDisabled || !pdfUrl}
            >
              <span className="pdf-preview-icon"><FolderOpen size={24} aria-hidden="true" /></span>
              {t('pdf.preview.downloadHTML')}
            </button>
          </div>

          {/* Preview Body */}
          <div className="pdf-preview-body">
            {isGenerating ? (
              <div className="pdf-preview-loading">
                <span className="pdf-preview-spinner" />
                <p>{t('pdf.preview.generatingMessage')}</p>
              </div>
            ) : null}
            {pdfUrl && <PDFDocumentPreview key={pdfUrl} url={pdfUrl} />}
          </div>
        </div>
      </div>

      <style>{`
        .pdf-preview-backdrop {
          position: fixed;
          inset: 0;
          background: rgba(0, 0, 0, 0.7);
          backdrop-filter: blur(4px);
          z-index: 1000;
        }

        .pdf-preview-modal {
          position: fixed;
          inset: 2rem;
          z-index: 1001;
          background: var(--c-surface-elevated, #1e1e1e);
          border: 1px solid var(--c-border, #333);
          border-radius: var(--r-lg, 12px);
          box-shadow: var(--shadow-xl, 0 20px 60px rgba(0,0,0,0.5));
          display: grid;
          grid-template-columns: minmax(0, 1fr);
          grid-template-rows: auto minmax(0, 1fr);
          font-family: var(--f-body, system-ui, sans-serif);
          min-width: 0;
          min-height: 0;
        }

        @media (min-width: 1024px) {
          .pdf-preview-modal {
            grid-template-columns: 320px minmax(0, 1fr);
            grid-template-rows: auto minmax(0, 1fr);
          }
        }

        .pdf-preview-header {
          grid-column: 1 / -1;
          min-width: 0;
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: var(--s-lg, 1rem) var(--s-xl, 1.5rem);
          border-bottom: 1px solid var(--c-border, #333);
          flex-shrink: 0;
        }

        .pdf-preview-sidebar {
          grid-column: 1;
          grid-row: 2;
          border-right: 1px solid var(--c-border, #333);
          overflow: hidden;
          min-width: 0;
          min-height: 0;
          display: flex;
          flex-direction: column;
        }

        /* Mobile Drawer Backdrop */
        .pdf-preview-drawer-backdrop {
          display: none;
        }

        @media (max-width: 1023px) {
          .pdf-preview-sidebar {
            position: fixed;
            bottom: 0;
            left: 0;
            right: 0;
            max-height: 80vh;
            z-index: 1002;
            border-right: none;
            border-top: 1px solid var(--c-border, #333);
            border-radius: var(--r-lg, 12px) var(--r-lg, 12px) 0 0;
            background: var(--c-surface-elevated, #1e1e1e);
            box-shadow: 0 -8px 32px rgba(0, 0, 0, 0.6);
            transform: translateY(100%);
            transition: transform var(--dialog-exit) ease-in;
            overflow-y: auto;
            display: flex;
          }

          .pdf-preview-sidebar.mobile-open {
            transition: transform var(--dialog-enter) var(--dialog-curve);
            transform: translateY(0);
          }

          .pdf-preview-drawer-backdrop {
            display: block;
            position: fixed;
            inset: 0;
            background: rgba(0, 0, 0, 0.5);
            backdrop-filter: blur(2px);
            z-index: 1001;
            visibility: hidden;
            opacity: 0;
            transition: opacity var(--dialog-exit), visibility 0s var(--dialog-exit);
          }
          .pdf-preview-drawer-backdrop.mobile-open {
            visibility: visible;
            opacity: 1;
            transition: opacity var(--dialog-enter);
          }
        }

        /* Drawer Handle */
        .pdf-preview-drawer-handle {
          display: none;
        }

        @media (max-width: 1023px) {
          .pdf-preview-drawer-handle {
            display: flex;
            justify-content: center;
            padding: 0.75rem 0 0.5rem 0;
            cursor: pointer;
            flex-shrink: 0;
          }

          .drawer-handle-bar {
            width: 40px;
            height: 4px;
            background: var(--c-border, #555);
            border-radius: 2px;
          }
        }

        .pdf-preview-content {
          grid-column: 1 / -1;
          grid-row: 2;
          display: flex;
          flex-direction: column;
          overflow: hidden;
          min-width: 0;
          min-height: 0;
        }

        @media (min-width: 1024px) {
          .pdf-preview-content {
            grid-column: 2;
          }
        }

        .pdf-preview-title {
          font-family: var(--f-heading, system-ui, sans-serif);
          font-size: 1.25rem;
          font-weight: 700;
          color: var(--c-text, #e0e0e0);
          margin: 0 0 0.25rem 0;
        }

        .pdf-preview-subtitle {
          font-size: 0.9rem;
          color: var(--c-text-secondary, #999);
          margin: 0;
          overflow: hidden;
          min-width: 0;
          min-height: 0;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .pdf-preview-meta { display:flex; align-items:center; gap:8px; min-width:0; }
        .pdf-neutral-info {
          display:inline-flex; align-items:center; gap:5px; flex:none; cursor:pointer;
          padding:4px 8px; min-height:28px; border-radius:var(--r-full); border:1px solid var(--c-border);
          background:var(--c-primary-muted); color:var(--c-primary); font:600 .75rem var(--f-body);
        }
        .pdf-neutral-info:hover { border-color:currentColor; }
        @media(max-width:519px) { .pdf-preview-meta { flex-wrap:wrap; gap:4px; } }
        .pdf-preview-header-actions {
          display: flex;
          align-items: center;
          gap: 0.5rem;
          flex-shrink: 0;
        }

        .pdf-preview-header > div:first-child {
          min-width: 0;
          padding-right: 0.5rem;
        }

        .pdf-preview-customize-btn {
          display: none; /* Hidden on desktop */
          align-items: center;
          gap: 0.5rem;
          background: var(--c-primary, #3b82f6);
          border: 1px solid var(--c-primary, #3b82f6);
          color: #fff;
          font-size: 0.9rem;
          font-weight: 600;
          padding: 0.5rem 1rem;
          border-radius: var(--r-md, 8px);
          cursor: pointer;
          transition: all var(--t-fast, 0.15s);
          flex-shrink: 0;
        }

        .pdf-preview-customize-btn:hover {
          background: var(--c-primary-hover, #2563eb);
          border-color: var(--c-primary-hover, #2563eb);
        }

        .pdf-preview-customize-btn:active {
          transform: scale(0.98);
        }

        .customize-icon {
          font-size: 1.1rem;
          line-height: 1;
        }

        .customize-label {
          font-family: var(--f-body, system-ui, sans-serif);
        }

        /* Show customize button on mobile */
        @media (max-width: 1023px) {
          .pdf-preview-customize-btn {
            display: flex;
          }
        }

        .pdf-preview-close-btn {
          background: transparent;
          border: 1px solid var(--c-border, #333);
          color: var(--c-text-secondary, #999);
          font-size: 1.5rem;
          width: 36px;
          height: 36px;
          border-radius: var(--r-md, 8px);
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          transition: all var(--t-fast, 0.15s);
          flex-shrink: 0;
        }

        .pdf-preview-close-btn:hover:not(:disabled) {
          background: var(--c-surface, #282828);
          color: var(--c-text, #e0e0e0);
          border-color: var(--c-text-secondary, #999);
        }

        .pdf-preview-close-btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .pdf-preview-controls {
          display: flex;
          gap: var(--s-sm, 0.5rem);
          padding: var(--s-md, 0.75rem) var(--s-xl, 1.5rem);
          border-bottom: 1px solid var(--c-border, #333);
          background: var(--c-surface, #252525);
          flex-shrink: 0;
        }

        .pdf-preview-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: var(--s-xs, 0.375rem);
          padding: var(--s-sm, 0.5rem) var(--s-lg, 1rem);
          border-radius: var(--r-md, 8px);
          font-family: var(--f-body, system-ui, sans-serif);
          font-size: 0.9rem;
          font-weight: 600;
          cursor: pointer;
          transition: all var(--t-fast, 0.15s);
          border: 1px solid transparent;
        }

        .pdf-preview-btn--primary {
          background: var(--c-error, #dc2626);
          color: #fff;
          border-color: var(--c-error, #dc2626);
        }

        .pdf-preview-btn--primary:hover:not(:disabled) {
          filter: brightness(1.15);
        }

        .pdf-preview-btn--secondary {
          background: transparent;
          color: var(--c-text-secondary, #999);
          border-color: var(--c-border, #333);
        }

        .pdf-preview-btn--secondary:hover:not(:disabled) {
          background: var(--c-surface-elevated, #2a2a2a);
          color: var(--c-text, #e0e0e0);
        }

        .pdf-preview-btn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .pdf-preview-icon {
          font-size: 1.1rem;
          line-height: 1;
        }

        .pdf-preview-spinner {
          display: inline-block;
          width: 14px;
          height: 14px;
          border: 2px solid rgba(255, 255, 255, 0.3);
          border-top-color: #fff;
          border-radius: 50%;
          animation: pdf-preview-spin 0.6s linear infinite;
        }

        @keyframes pdf-preview-spin {
          to { transform: rotate(360deg); }
        }

        .pdf-preview-body {
          flex: 1;
          position: relative;
          overflow: hidden;
          min-width: 0;
          min-height: 0;
          background: var(--c-bg, #1a1a1a);
          padding: var(--s-md, 0.75rem);
        }

        .pdf-preview-loading {
          position: absolute;
          inset: 0;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: var(--s-md, 0.75rem);
          color: var(--c-text-secondary, #999);
          z-index: 1;
        }

        .pdf-preview-loading .pdf-preview-spinner {
          width: 32px;
          height: 32px;
          border-width: 3px;
          border-color: var(--c-border, #333);
          border-top-color: var(--c-primary, #3b82f6);
        }

        /* Mobile Responsive */
        @media (max-width: 768px), (max-width: 1023px) and (max-height: 500px) {
          .pdf-preview-modal {
            inset: 0;
            border-radius: 0;
          }

          .pdf-preview-header {
            padding: var(--s-md, 0.75rem);
          }

          .pdf-preview-title {
            font-size: 1rem;
          }

          .pdf-preview-subtitle {
            font-size: 0.8rem;
          }

          .pdf-preview-options {
            padding: var(--s-sm, 0.5rem);
          }

          .pdf-preview-controls {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            padding: 8px 10px;
          }

          .pdf-preview-btn {
            min-width: 0;
            min-height: 44px;
            padding: 6px;
            font-size: .82rem;
            overflow-wrap: anywhere;
          }

          .pdf-preview-btn svg { width: 18px; height: 18px; }
          .pdf-preview-close-btn, .pdf-preview-customize-btn {
            min-width: 44px;
            min-height: 44px;
          }

          .pdf-preview-customize-btn {
            justify-content: center;
            color: var(--c-action-text, var(--c-text-inverse));
          }

          .pdf-preview-body { padding: 6px 10px; }
        }

        @media (max-width: 519px) {
          .pdf-preview-customize-btn { padding: 0; }
          .pdf-preview-customize-btn .customize-label { display: none; }
          .pdf-preview-header { padding: 10px 12px; }
          .pdf-preview-title { overflow-wrap: anywhere; }
        }

        @media (max-height: 500px) and (max-width: 1023px) {
          .pdf-preview-header { padding: 4px 12px; }
          .pdf-preview-controls { padding-block: 4px; }
        }
      `}</style>
    </>
  );
}
