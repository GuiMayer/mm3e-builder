import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppDialog } from '../../shared/ui/appDialogContext';

/** Compare only on dismissal so reverting an edit closes without prompting. */
export function useResourceDismiss(draft: object, onClose: () => void) {
  const { t } = useTranslation();
  const dialog = useAppDialog();
  const [initial] = useState(draft);

  return async () => {
    if (initial !== draft && JSON.stringify(initial) !== JSON.stringify(draft)) {
      const discard = await dialog.confirm({
        title: t('builder.discardTitle'),
        message: t('resources.discardBody'),
        cancelLabel: t('builder.keepEditing'),
        confirmLabel: t('builder.discard'),
        danger: true,
      });
      if (!discard) return;
    }
    onClose();
  };
}
