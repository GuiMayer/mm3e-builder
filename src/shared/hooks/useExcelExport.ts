import { useAppStore } from '../../store/appStore';
import { createNeutralExportSnapshot } from '../../services/pdfSnapshot';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useActiveCharacter } from './useActiveCharacter';
import { useTabSessionStore } from '../../features/sheet-core/tabSessionStore';
import {
  buildExcelGameDataRefs,
  buildExcelLabels,
} from '../../services/excelExportConfig';
import { useResourcesStore } from '../../store/resourcesStore';
import { useAppDialog } from '../ui/appDialogContext';

/**
 * Hook for managing Excel export with localized labels.
 * Encapsulates Excel generation logic and translation handling.
 */
export function useExcelExport() {
  const { t, i18n } = useTranslation();
  const dialog = useAppDialog();
  const { character, characterId, exists } = useActiveCharacter();
  const resources = useResourcesStore((state) => state.resources);
  const [isExcelLoading, setIsExcelLoading] = useState(false);
  const [excelError, setExcelError] = useState<string | null>(null);

  /**
   * Export character as Excel file
   */
  async function exportExcel() {
    if (!exists || !characterId || useTabSessionStore.getState().hiddenTabIds.includes(characterId)) return;
    setIsExcelLoading(true);
    setExcelError(null);

    try {
      const snapshot = createNeutralExportSnapshot(character, resources);
      snapshot.character.validationRules ??= { ...useAppStore.getState().validationRules };
      const labels = buildExcelLabels(t);
      const gameData = buildExcelGameDataRefs();
      const lang = i18n.language;

      const { generateExcel } = await import('../../services/excelGenerator');
      await generateExcel(snapshot.character, labels, gameData, lang, snapshot.resources);
    } catch (err) {
      console.error('Excel export failed:', err);
      const errorMsg = t('errors.exportError');
      setExcelError(errorMsg);
      await dialog.alert({ title: t('errors.exportError'), message: errorMsg });
    } finally {
      setIsExcelLoading(false);
    }
  }

  return {
    exportExcel,
    isExcelLoading,
    excelError,
  };
}
