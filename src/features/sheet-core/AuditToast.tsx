import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { dismissToastById, enqueueToast } from '../../shared/lib/toastStore';
import { useCharactersStore } from '../../store/charactersStore';
import { useValidationRules } from '../../shared/hooks/useValidationRules';
import {
  AUDIT_WARNING_CATEGORIES,
  type AuditWarning,
  type AuditWarningCategory,
  groupAuditWarningsByCategory,
  nextWarningState,
  warningCopy,
} from './auditWarnings';

const categoryToastKey = (kind: AuditWarningCategory) => `sheet-audit:${kind}`;

export function AuditToast({
  alerts,
  onReview,
  suppressed = false,
}: {
  alerts: AuditWarning[];
  onReview: () => void;
  suppressed?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const active = useCharactersStore((s) => s.activeCharacterId);
  const load = useCharactersStore((s) => s.sheetLoadVersion);
  const rules = useValidationRules();
  const scope = JSON.stringify([active, load, rules]);
  const ids = alerts.map((item) => item.id);
  const [state, setState] = useState(() => nextWarningState(undefined, scope, ids));
  const reviewRef = useRef(onReview);
  const syncedRef = useRef<Map<AuditWarningCategory, string>>(new Map());

  useEffect(() => {
    reviewRef.current = onReview;
  }, [onReview]);

  const scopeOrAlertsChanged =
    scope !== state.scope ||
    ids.length !== state.known.length ||
    ids.some((id, i) => id !== state.known[i]);

  if (scopeOrAlertsChanged) {
    setState(nextWarningState(state, scope, ids));
  } else if (suppressed && state.visible.length > 0) {
    setState({ ...state, visible: [] });
  }

  const visible =
    !scopeOrAlertsChanged && !suppressed
      ? alerts.filter((item) => state.visible.includes(item.id))
      : [];
  const actionLabel = t('audit.title');
  const language = i18n.language;

  useEffect(() => {
    const synced = syncedRef.current;
    const grouped = groupAuditWarningsByCategory(visible);
    for (const kind of AUDIT_WARNING_CATEGORIES) {
      const items = grouped.get(kind) ?? [];
      const key = categoryToastKey(kind);
      if (items.length === 0) {
        if (synced.has(kind)) {
          synced.delete(kind);
          dismissToastById(key);
        }
        continue;
      }
      const copy = warningCopy(items, t, language);
      const signature = JSON.stringify([copy.title, copy.message, actionLabel]);
      if (synced.get(kind) === signature) continue;
      synced.set(kind, signature);
      const dismissedIds = new Set(items.map((item) => item.id));
      enqueueToast(copy.message, 'warning', 5000, {
        title: copy.title,
        dedupeKey: key,
        action: { label: actionLabel, onClick: () => reviewRef.current() },
        onDismissed: () => {
          synced.delete(kind);
          setState((prev) => {
            const next = prev.visible.filter((id) => !dismissedIds.has(id));
            return next.length === prev.visible.length ? prev : { ...prev, visible: next };
          });
        },
      });
    }
  });

  useEffect(() => {
    const synced = syncedRef.current;
    return () => {
      for (const kind of synced.keys()) {
        dismissToastById(categoryToastKey(kind));
      }
      synced.clear();
    };
  }, []);

  return null;
}
