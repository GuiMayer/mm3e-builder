import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  capturePendingDraftUpdateSnapshot,
  DRAFT_UPDATE_NOTICE_KEY,
  type DraftStorageSnapshot,
} from '../../services/storage/draftUpdateBackup';
import { getBackupNoticeMarker } from '../../services/storage/storageSchemaVersion';
import { buildRawBackupArchive } from '../../services/storage/rawBackupArchive';
import { downloadBlob } from '../../services/downloadHelper';
import { useAutoLoadDraftMulti } from '../hooks/useAutoLoadDraftMulti';
import { useAppDialog } from './appDialogContext';
import {
  prepareCampaignMigration,
  applyCampaignMigration,
  type CampaignMigrationBase,
} from '../../services/storage/campaignMigration';
import { CampaignMigrationDialog } from './CampaignMigrationDialog';

const APP_VERSION = __APP_VERSION__;

function prepareStartupState(): {
  campaignMigration: ReturnType<typeof prepareCampaignMigration>;
  pendingSnapshot: DraftStorageSnapshot | null;
  noticeMarker: string;
} {
  const campaignMigration = prepareCampaignMigration();
  const pendingSnapshot = capturePendingDraftUpdateSnapshot(APP_VERSION, localStorage, {
    hasPendingMigration: campaignMigration !== null,
  });
  return {
    campaignMigration,
    pendingSnapshot,
    noticeMarker: getBackupNoticeMarker(),
  };
}

/** Gates startup migration until the pre-update raw backup choice is resolved. */
export function DraftStartupController() {
  const { t } = useTranslation();
  const dialog = useAppDialog();
  const [{ campaignMigration, pendingSnapshot, noticeMarker }] = useState(prepareStartupState);
  const [backupResolved, setBackupResolved] = useState(pendingSnapshot === null);
  const [migrationAllowed, setMigrationAllowed] = useState(
    pendingSnapshot === null && campaignMigration === null,
  );
  const [campaignError, setCampaignError] = useState('');
  const promptStartedRef = useRef(false);
  useAutoLoadDraftMulti(migrationAllowed);

  useEffect(() => {
    if (!pendingSnapshot) {
      try {
        localStorage.setItem(DRAFT_UPDATE_NOTICE_KEY, noticeMarker);
      } catch {
        // Storage failures are handled by the persistence layer.
      }
      return;
    }
    if (promptStartedRef.current) return;
    promptStartedRef.current = true;

    void (async () => {
      let resolved = false;
      while (!resolved) {
        const shouldExport = await dialog.confirm({
          title: t('draft.updateTitle'),
          message: t('draft.updateMessage'),
          confirmLabel: t('draft.export'),
          cancelLabel: t('draft.continue'),
        });
        if (!shouldExport) {
          resolved = true;
          continue;
        }
        try {
          const archive = await buildRawBackupArchive(pendingSnapshot, {
            filePrefix: `mm3e-pre-update-${APP_VERSION}-${new Date().toISOString().slice(0, 10)}`,
          });
          const exported = await downloadBlob(archive.blob, archive.fileName);
          if (exported && archive.format === 'jsonl') {
            await dialog.alert({
              title: t('draft.export'),
              message: t('draft.exportFallbackNotice'),
            });
          } else if (exported && archive.warnings.length > 0) {
            await dialog.alert({
              title: t('draft.export'),
              message: t('draft.exportPartialPortraitsNotice'),
            });
          }
          resolved = exported;
        } catch {
          await dialog.alert({ title: t('draft.export'), message: t('draft.exportError') });
        }
      }

      try {
        localStorage.setItem(DRAFT_UPDATE_NOTICE_KEY, noticeMarker);
      } catch {
        // The notice may repeat, but migration and persistence can still run.
      }
      setBackupResolved(true);
      if (!campaignMigration) setMigrationAllowed(true);
    })();
  }, [dialog, pendingSnapshot, noticeMarker, campaignMigration, t]);

  function applyCampaign(bases: Record<string, CampaignMigrationBase>) {
    if (!campaignMigration) return;
    const result = applyCampaignMigration(campaignMigration, bases);
    if (!result.success) {
      setCampaignError(result.error);
      return;
    }
    setCampaignError('');
    setMigrationAllowed(true);
  }

  async function exportCampaignBackup() {
    if (!campaignMigration) return;
    try {
      const archive = await buildRawBackupArchive(campaignMigration.snapshot, {
        filePrefix: 'mm3e-before-campaign-migration',
      });
      const exported = await downloadBlob(archive.blob, archive.fileName);
      if (exported && archive.format === 'jsonl') {
        await dialog.alert({
          title: t('draft.export'),
          message: t('draft.exportFallbackNotice'),
        });
      }
    } catch {
      setCampaignError('draft.exportError');
    }
  }

  return backupResolved && campaignMigration && !migrationAllowed ? (
    <CampaignMigrationDialog
      pending={campaignMigration}
      onApply={applyCampaign}
      onBackup={() => void exportCampaignBackup()}
      error={campaignError}
    />
  ) : null;
}
