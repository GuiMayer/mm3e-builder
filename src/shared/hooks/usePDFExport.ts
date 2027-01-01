import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useActiveCharacter } from './useActiveCharacter';
import { useTabSessionStore } from '../../features/sheet-core/tabSessionStore';
import { useAppStore } from '../../store/appStore';
import type { PDFOverflowReport } from '../../services/pdf-legacy';
import { POWER_DEFS, MODIFIER_DEFS, SKILL_DEFS, ADVANTAGE_DEFS } from '../../entities/gameDataLoaders';
import type { ISkillDef, IAdvantageDef } from '../../entities/types';
import { downloadBlob, sanitizeFileName } from '../../services/downloadHelper';
import { useToast } from './useToast';
import type { PDFCustomizationOptions } from '../../services/pdf/types';
import { loadPDFCustomizationOptions, savePDFCustomizationOptions } from './usePDFCustomizationStorage';
import { createNeutralPDFSnapshot } from '../../services/pdfSnapshot';
import { useResourcesStore } from '../../store/resourcesStore';

/**
 * Hook for managing PDF export with preview modal and toast notifications.
 * Encapsulates PDF generation logic, overflow checking, and modal state.
 */
export function usePDFExport() {
  const { t, i18n } = useTranslation();
  const { character, characterId, exists } = useActiveCharacter();
  const resources = useResourcesStore((state) => state.resources);
  const { showToast, updateToast, dismissToast } = useToast();
  
  const [pdfOverflow, setPdfOverflow] = useState<PDFOverflowReport[]>([]);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isGeneratingPreview, setIsGeneratingPreview] = useState(false);
  const [pdfPreviewHtml, setPdfPreviewHtml] = useState<string | null>(null);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const previewBlobRef = useRef<Blob | null>(null);
  const snapshotRef = useRef<ReturnType<typeof createNeutralPDFSnapshot> | null>(null);
  const generationRef = useRef(0);
  useEffect(() => () => { generationRef.current++; if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current); }, []);
  const [pdfCharacterName, setPdfCharacterName] = useState<string>('');
  const currentToastIdRef = useRef<string | null>(null);
  const [customizationOptions, setCustomizationOptions] = useState<PDFCustomizationOptions>(() => loadPDFCustomizationOptions());

  /**
   * Open preview modal and start generating HTML
   * For legacy mode, directly exports without preview
   */
  async function exportPDF() {
    if (!exists || !characterId || useTabSessionStore.getState().hiddenTabIds.includes(characterId)) return;
    const snapshot = createNeutralPDFSnapshot(character, resources);
    // Older sheets inherit the application rules until they have their own.
    snapshot.character.validationRules ??= { ...useAppStore.getState().validationRules };
    snapshotRef.current = snapshot;
    const useLegacy = useAppStore.getState().useLegacyPdfExporter;
    // Legacy mode: check overflow and export directly
    if (useLegacy) {
      const { getLegacyPDFOverflow } = await import('../../services/pdf-legacy');
      const overflowReport = getLegacyPDFOverflow(snapshot.character, snapshot.resources);
      if (snapshotRef.current !== snapshot) return;
      
      if (overflowReport.length > 0) {
        setPdfOverflow(overflowReport);
        return;
      }
      
      await executeLegacyPDFExport();
      return;
    }
    
    // New mode: open modal immediately and generate preview
    setIsPreviewOpen(true);
    setIsGeneratingPreview(true);
    setPdfPreviewHtml(null);
    setPdfCharacterName(snapshot.character.header.name || 'character');
    
    // Show toast notification
    const toastId = showToast(t('pdf.toast.generating'), 'loading');
    currentToastIdRef.current = toastId;
    
    // Generate HTML in background
    await generatePreviewHtml();
  }

  /**
   * Generate HTML for preview with specific customization options
   */
  async function generatePreviewHtml(options?: PDFCustomizationOptions) {
    if (!snapshotRef.current) return;
    const { character, resources } = snapshotRef.current;
    const customOptions = options || customizationOptions;
    const generation = ++generationRef.current;
    setPdfPreviewUrl(null);
    setPdfPreviewHtml(null);
    previewBlobRef.current = null;
    
    try {
      const { generateCharacterPDF } = await import('../../services/pdf');
      
      // Convert arrays to Records
      const skillDefsRecord: Record<string, ISkillDef> = {};
      SKILL_DEFS.forEach(skill => {
        skillDefsRecord[skill.id] = skill;
      });
      
      const advantageDefsRecord: Record<string, IAdvantageDef> = {};
      ADVANTAGE_DEFS.forEach(adv => {
        advantageDefsRecord[adv.id] = adv;
      });
      
      const result = await generateCharacterPDF({
        character,
        powerDefs: POWER_DEFS,
        modifierDefs: MODIFIER_DEFS,
        skillDefs: skillDefsRecord,
        advantageDefs: advantageDefsRecord,
        customization: customOptions,
        resources,
        language: i18n.language,
      });
      
      if (generation !== generationRef.current) return;
      if (result.portraitUnavailable) showToast(t('portrait.pdfMissing'), 'info', 7000);
      if (!result.success) {
        throw new Error(result.error || 'PDF generation failed');
      }
      
      if (generation !== generationRef.current) return;
      const { convertHtmlToPdf } = await import('../../services/pdf/htmlToPdfConverter');
      const blob = await convertHtmlToPdf(result.html, { filename: `${sanitizeFileName(character.header.name || 'character')}_sheet.pdf` });
      if (generation !== generationRef.current) return;
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
      const url = URL.createObjectURL(blob);
      previewUrlRef.current = url;
      previewBlobRef.current = blob;
      setPdfPreviewHtml(result.html);
      setPdfPreviewUrl(url);
      // Update toast to success
      if (currentToastIdRef.current) {
        updateToast(currentToastIdRef.current, t('pdf.toast.ready'), 'success');
        currentToastIdRef.current = null;
      }
    } catch (e) {
      if (generation !== generationRef.current) return;
      console.error('[usePDFExport] Error generating preview:', e);
      
      // Update toast to error
      if (currentToastIdRef.current) {
        updateToast(currentToastIdRef.current, t('pdf.toast.error'), 'error');
        currentToastIdRef.current = null;
      }
      
      // Close modal on error
      snapshotRef.current = null;
      setIsPreviewOpen(false);
      setPdfPreviewHtml(null);
    } finally {
      if (generation === generationRef.current) setIsGeneratingPreview(false);
    }
  }

  /**
   * Execute legacy PDF export (called after overflow confirmation or when no overflow)
   */
  async function executeLegacyPDFExport() {
    if (!snapshotRef.current) return;
    const { character, resources } = snapshotRef.current;
    clearOverflow();
    const toastId = showToast(t('pdf.generating'), 'loading');
    
    try {
      const { fillAndDownloadPDF } = await import('../../services/pdf-legacy');
      await fillAndDownloadPDF(character, resources);
      
      updateToast(toastId, t('pdf.toast.downloaded'), 'success');
    } catch (e) {
      updateToast(toastId, t('pdf.toast.error'), 'error');
      console.error('Error exporting PDF:', e);
    }
  }

  /**
   * Confirm and export PDF despite overflow warnings (legacy mode only)
   */
  async function confirmAndExportPDF() {
      await executeLegacyPDFExport();
  }

  /**
   * Clear overflow modal
   */
  function clearOverflow() {
    snapshotRef.current = null;
    setPdfOverflow([]);
  }

  /**
   * Generate and open PDF in browser (new behavior for preview modal)
   */
  async function generateAndOpenPdf() {
    if (!previewBlobRef.current || isGeneratingPreview) return;

    // Open the tab while this click is still synchronous, so browsers do not
    // mistake the generated PDF for an unsolicited popup after async rendering.
    const pdfWindow = window.open('', '_blank');
    if (!pdfWindow) {
      const toastId = showToast(t('pdf.toast.error'), 'error');
      updateToast(toastId, t('pdf.toast.error'), 'error');
      return;
    }

    const toastId = showToast(t('pdf.toast.converting'), 'loading');

    try {
      const pdfBlob = previewBlobRef.current!;
      const pdfUrl = URL.createObjectURL(pdfBlob);
      pdfWindow.location.replace(pdfUrl);

      // Keep the blob available long enough for a freshly opened tab to load it.
      setTimeout(() => URL.revokeObjectURL(pdfUrl), 60_000);

      updateToast(toastId, t('pdf.toast.downloaded'), 'success');
    } catch (error) {
      console.error('Error generating PDF:', error);
      pdfWindow.close();
      updateToast(toastId, t('pdf.toast.error'), 'error');
      throw error;
    }
  }

  /**
   * Download HTML from preview
   */
  async function downloadHtmlFromPreview() {
    if (!pdfPreviewHtml) return;
    
    const sanitizedName = sanitizeFileName(pdfCharacterName);
    const filename = `${sanitizedName}_sheet.html`;
    const { createPaginatedHTML } = await import('../../services/pdf/htmlToPdfConverter');
    const html = await createPaginatedHTML(pdfPreviewHtml);
    await downloadBlob(new Blob([html], { type: 'text/html' }), filename);
  }

  /**
   * Close preview dialog
   */
  function closePreview() {
    snapshotRef.current = null;
    generationRef.current++;
    if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    previewUrlRef.current = null;
    previewBlobRef.current = null;
    setPdfPreviewUrl(null);
    setIsPreviewOpen(false);
    setPdfPreviewHtml(null);
    setPdfCharacterName('');
    setIsGeneratingPreview(false);
    
    // Dismiss any active toast
    if (currentToastIdRef.current) {
      dismissToast(currentToastIdRef.current);
      currentToastIdRef.current = null;
    }
  }

  /**
   * Handle customization changes and regenerate preview
   */
  async function handleCustomizationChange(newOptions: PDFCustomizationOptions) {
    setCustomizationOptions(newOptions);
    savePDFCustomizationOptions(newOptions);
    
    // Regenerate preview with new options immediately
    if (isPreviewOpen) {
      setIsGeneratingPreview(true);
      await generatePreviewHtml(newOptions);
    }
  }

  return {
    exportPDF,
    confirmAndExportPDF,
    clearOverflow,
    pdfOverflow,
    isPreviewOpen,
    isGeneratingPreview,
    pdfPreviewHtml,
    pdfPreviewUrl,
    pdfCharacterName,
    customizationOptions,
    handleCustomizationChange,
    generateAndOpenPdf,
    downloadHtmlFromPreview,
    closePreview,
  };
}
