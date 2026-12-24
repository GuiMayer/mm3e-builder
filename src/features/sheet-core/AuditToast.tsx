import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { ToastContainer } from '../../shared/ui/Toast';
import { useCharactersStore } from '../../store/charactersStore';
import { useAppStore } from '../../store/appStore';
import { type AuditWarning, nextWarningState, warningCopy } from './auditWarnings';

export function AuditToast({ alerts, onReview }: { alerts: AuditWarning[]; onReview: () => void }) {
  const { t, i18n } = useTranslation();
  const active = useCharactersStore((s) => s.activeCharacterId);
  const load = useCharactersStore((s) => s.sheetLoadVersion);
  const rules = useAppStore((s) => s.validationRules);
  const scope = JSON.stringify([active, load, rules]);
  const ids = alerts.map((item) => item.id);
  const [state, setState] = useState(() => nextWarningState(undefined, scope, ids));

  // Update before paint so an old warning never flashes on another character.
  if (scope !== state.scope || ids.length !== state.known.length || ids.some((id, i) => id !== state.known[i])) {
    setState(nextWarningState(state, scope, ids));
    return null;
  }

  if (!state.visible.length) return null;
  const visible = alerts.filter((item) => state.visible.includes(item.id));
  const toast = {
    id: 'sheet-warning-' + state.sequence,
    type: 'warning' as const,
    ...warningCopy(visible, t, i18n.language),
    duration: 5000,
    action: { label: t('audit.title'), onClick: onReview },
  };

  return createPortal(
    <ToastContainer toasts={[toast]} onDismiss={() => setState((prev) => ({ ...prev, visible: [] }))} />,
    document.body,
  );
}
