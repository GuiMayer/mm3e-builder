import { useSheetStores } from '../../store/sheetScope';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useTraitValues } from '../../shared/hooks/useTraitValues';
import { powerBranches, isPermanentComponent, powerAllocationSummary, type PowerSource } from '../../shared/lib/powerUsage';
import type { IPowerUsage } from '../../entities/types';
import { NumberInput } from '../../shared/ui/NumberInput';
import { POWER_DEFS } from '../../entities/gameDataLoaders';
import './traitModifiers.css';

export function PowerUsageControls({ source, enabledLabel, showAllocation, toggleOnly }: {
  source: PowerSource; enabledLabel?: string; showAllocation?: boolean; toggleOnly?: boolean;
}) {
  const scope = useSheetStores();
  const { t, i18n } = useTranslation();
  const { original, characterId } = useTraitValues();
  const usage = original.powerUsage?.[source.key] ?? {};
  const branches = powerBranches(source.power);
  const branch = branches.find(item => item.id === (usage.branchId ?? 'base')) ?? branches[0];
  const controllable = branch.dynamic ? branches.filter(item => item.dynamic).flatMap(item => item.components) : branch.components;
  const permanent = !source.power.activation && controllable.length > 0 && controllable.every(isPermanentComponent);
  const [expanded, setExpanded] = useState(false);
  function update(patch: Partial<IPowerUsage>) {
    if (!characterId) return;
    const current = scope.characters.getState().getCharacterById(characterId)?.character;
    if (current) scope.characters.getState().updateCharacter(characterId, { powerUsage: { ...current.powerUsage, [source.key]: { ...current.powerUsage?.[source.key], ...patch } } });
  }
  const defaultAllocations = Object.fromEntries(branch.components.map(component => [component.id, component.ranks]));
  const pool = branch.dynamic ? powerAllocationSummary(source, usage) : undefined;
  const enabled = enabledLabel ?? t('traits.applyEnhancements');
  if (scope.draft) return null;
  if (toggleOnly) {
    if (permanent) return null;
    const active = usage.enabled !== false;
    return <button type="button" className="power-enhancements-button"
      aria-label={`${t('traits.sizeForm')} · ${source.name}`} aria-pressed={active}
      onClick={() => update({ enabled: !active })}>
      {t(active ? 'traits.formOn' : 'traits.formOff')}
    </button>;
  }
  return <div className="trait-usage__row"><label><input className="app-checkbox" type="checkbox" aria-label={`${enabled} · ${source.name}`} checked={permanent || usage.enabled !== false} disabled={permanent} onChange={event => update({ enabled: event.target.checked })} /> {permanent ? t('traits.permanent') : enabled}</label>
    {source.resource && !source.personal && <label><input className="app-checkbox" type="checkbox" aria-label={`${t('traits.recipient')} · ${source.name}`} checked={usage.recipient === 'character'} onChange={event => update({ recipient: event.target.checked ? 'character' : 'resource' })} /> {t('traits.recipient')}</label>}
    {branches.length > 1 && <select aria-label={`${t('traits.branch')} · ${source.name}`}  value={usage.branchId ?? 'base'} onChange={event => update({ branchId: event.target.value, allocations: undefined })}>{usage.branchId && !branches.some(item => item.id === usage.branchId) && <option value={usage.branchId} disabled>{t('traits.status.invalid')}</option>}{branches.map(item => <option key={item.id} value={item.id}>{item.id === 'base' ? t('builder.baseEffect') : item.name || t('builder.alternateEffects')} {item.dynamic ? `· ${t('builder.dynamic')}` : ''}</option>)}</select>}
    {branch.dynamic && !showAllocation && <button type="button" className="trait-control__add" onClick={() => setExpanded(value => !value)}>{t('traits.allocate')}</button>}
    {pool && <small className={pool.cost > pool.budget ? 'trait-warning' : ''}>{t('traits.allocationPool', pool)}</small>}
    {branch.dynamic && (showAllocation || expanded || usage.allocations) && <div className="trait-usage__allocation">{branches.filter(item => item.dynamic).flatMap(item => item.components.map(component => { const effect = POWER_DEFS.find(def => def.id === component.effectId); return <label key={component.id}>{item.name} · {effect?.i18n?.[i18n.language]?.name ?? effect?.name ?? component.effectId}<NumberInput variant="small" value={(usage.allocations ?? defaultAllocations)[component.id] ?? 0} min={0} max={component.ranks} onChange={ranks => update({ allocations: { ...(usage.allocations ?? defaultAllocations), [component.id]: ranks } })} /></label>; }))}</div>}
  </div>;
}
