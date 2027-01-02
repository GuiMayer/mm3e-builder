import type { TFunction } from 'i18next';
import type { ICharacter } from '../../entities/types';
import type { useCalculatedPP } from '../../shared/hooks/useCalculatedPP';
import type { LimitCheck, useSheetAudit } from '../../shared/hooks/usePLValidation';
import type { alternateWarnings, AlternateWarningItem } from './auditCosts';
import type { PriceDetail } from './PowerPrice';

export const AUDIT_WARNING_CATEGORIES = ['pp', 'ep', 'limit', 'absent', 'alternate'] as const;
export type AuditWarningCategory = (typeof AUDIT_WARNING_CATEGORIES)[number];

export type AuditWarning = {
  id: string;
  label: string;
  text: string;
} & (
  | { kind: 'absent'; target: string; affected: string }
  | { kind: 'limit'; check: LimitCheck }
  | { kind: 'pp' | 'ep' }
  | { kind: 'alternate'; detail: PriceDetail }
);

export function groupAuditWarningsByCategory(items: AuditWarning[]): Map<AuditWarningCategory, AuditWarning[]> {
  const grouped = new Map<AuditWarningCategory, AuditWarning[]>();
  for (const item of items) {
    const bucket = grouped.get(item.kind);
    if (bucket) bucket.push(item);
    else grouped.set(item.kind, [item]);
  }
  return grouped;
}

export function checkLabel(check: LimitCheck, t: TFunction) {
  if (check.rule === 'validation.deflectToughness') return [check.label, t(check.rule)].filter(Boolean).join(' · ');
  if (check.warningId === '__grab__') return t('grab.name');
  return check.target === 'offense-__unarmed__' ? t('offense.unarmed') : check.label || t(check.rule);
}

export function auditWarnings(
  audit: ReturnType<typeof useSheetAudit>,
  pp: ReturnType<typeof useCalculatedPP>,
  alternates: ReturnType<typeof alternateWarnings> | AlternateWarningItem[],
  character: ICharacter,
  t: TFunction,
): AuditWarning[] {
  const warnings: AuditWarning[] = [];
  if (pp.isOverBudget)
    warnings.push({
      id: 'pp',
      kind: 'pp',
      label: t('summary.totalSpent'),
      text: pp.totalSpent + ' / ' + pp.totalAvailable + ' PP',
    });
  for (const notice of audit.notices) {
    if (notice.rule !== 'validation.absentAbility') continue;
    const ability = String(notice.params?.ability ?? '').toLowerCase();
    warnings.push({
      id: JSON.stringify([notice.formula, ability, notice.sourceId]),
      kind: 'absent',
      label: t(notice.rule),
      text: t(notice.formula, notice.params),
      affected: notice.formula.startsWith('validation.absentDefense.')
        ? t(`defenses.${notice.formula.split('.').at(-1)}`)
        : String(notice.params?.skill ?? notice.params?.power ?? ''),
      target: 'ability-' + (ability || (notice.formula === 'validation.closeAttackUsesAbsentFighting' ? 'fgt' : 'str')),
    });
  }
  for (const check of audit.checks) {
    if (!check.violation) continue;
    warnings.push({
      id: JSON.stringify([check.rule, check.warningId ?? check.target]),
      kind: 'limit',
      check,
      label: checkLabel(check, t),
      text: check.violation.actual + ' / ' + check.limit,
    });
  }
  if (pp.isOverEquipmentLimit)
    warnings.push({
      id: 'ep',
      kind: 'ep',
      label: t('resources.characterTitle'),
      text: pp.totalEPUsed + ' / ' + pp.equipmentEPLimit + ' EP',
    });
  for (const a of alternates) {
    if ('detail' in a) {
      const ae = a.detail.power.alternateEffects[a.aeIndex];
      const unit = a.detail.unit ?? 'PP';
      warnings.push({
        id: a.id,
        kind: 'alternate',
        detail: a.detail,
        label: a.labelName + ' · ' + (ae?.name || t('audit.alternate')),
        text: a.actual + ' / ' + a.limit + ' ' + unit,
      });
      continue;
    }
    const power = character.powers[a.index];
    const ae = power.alternateEffects[a.i];
    warnings.push({
      id: JSON.stringify(['alternate', power.id, ae.id]),
      kind: 'alternate',
      detail: { power, price: pp.powerPricing[a.index] },
      label: power.name + ' · ' + (ae.name || t('audit.alternate')),
      text: a.actual + ' / ' + a.limit + ' PP',
    });
  }
  // A component may have several partial-rank profiles with the same rule.
  const occurrences = new Map<string, number>();
  for (const item of warnings) {
    const occurrence = occurrences.get(item.id) ?? 0;
    occurrences.set(item.id, occurrence + 1);
    item.id += ':' + occurrence;
  }
  return warnings;
}

export interface WarningState {
  scope: string;
  known: string[];
  visible: string[];
  sequence: number;
}

/** Compare identities, not displayed values. A different sheet or import is a quiet baseline. */
export function nextWarningState(previous: WarningState | undefined, scope: string, ids: string[]): WarningState {
  const base = { scope, known: ids, visible: [], sequence: previous?.sequence ?? 0 };
  if (!previous || scope !== previous.scope) return base;
  const active = new Set(ids);
  const kept = previous.visible.filter((id) => active.has(id));
  const known = new Set(previous.known);
  const added = ids.filter((id) => !known.has(id));
  if (added.length) return { ...base, visible: [...kept, ...added], sequence: previous.sequence + 1 };
  return { ...base, visible: kept };
}

export function warningCopy(items: AuditWarning[], t: TFunction, language = 'en') {
  const first = items[0];
  if (items.length > 1) {
    const labels = [...new Set(items.map((item) => item.label))];
    const sameAbility =
      first.kind === 'absent' && items.every((item) => item.kind === 'absent' && item.target === first.target);
    const message = sameAbility
      ? t('audit.affected', {
          ability: t(`abilities.${first.target.slice('ability-'.length)}`),
          traits:
            new Intl.ListFormat(language).format(
              items.slice(0, 3).map((item) => (item.kind === 'absent' ? item.affected : '')),
            ) + (items.length > 3 ? ' …' : ''),
        })
      : labels.slice(0, 3).join(' · ') + (labels.length > 3 ? ' …' : '');
    return { title: t('audit.newWarnings', { count: items.length }), message };
  }
  const title =
    first.kind === 'limit'
      ? t('audit.overPL')
      : first.kind === 'pp'
        ? t('audit.overPP')
        : first.kind === 'ep'
          ? t('audit.overEP')
          : first.kind === 'alternate'
            ? t('audit.overAE')
            : first.label;
  return { title, message: first.kind === 'absent' ? first.text : first.label + ' · ' + first.text };
}
