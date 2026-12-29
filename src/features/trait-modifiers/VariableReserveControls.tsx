import { useSheetResources, useSheetStores } from '../../store/sheetScope';
import { lazy, Suspense, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ICharacter, ICharacterPower, IPowerUsage, IVariableReserve } from '../../entities/types';
import { useActiveCharacter } from '../../shared/hooks/useActiveCharacter';
import {
  applyVariableConfiguration, containsVariable, getPowerSources, getVariableConfigurationPrice, powerBranches,
  resolveVariableReserves, withVariableReserve, type PowerSource,
} from '../../shared/lib/powerUsage';
import { Button } from '../../shared/ui/Button';
import { Modal } from '../../shared/ui/Modal';
import { createPowerDraft } from '../power-builder/powerBuilderModel';
import { ResourcePowerSummary } from '../resources/ResourcePowerSummary';
import { PowerUsageControls } from './PowerUsageControls';
import './variableReserve.css';

const PowerBuilderOverlay = lazy(() =>
  import('../power-builder/PowerBuilderOverlay').then(module => ({ default: module.PowerBuilderOverlay })),
);

type Reserve = ReturnType<typeof resolveVariableReserves>[number];

export function VariableReserveControls({ sourceKey }: { sourceKey: string }) {
  const { character, characterId } = useActiveCharacter();
  const resources = useSheetResources(state => state.resources);
  const source = useMemo(() => getPowerSources(character, resources).find(item => item.key === sourceKey), [character, resources, sourceKey]);
  if (!source || !characterId) return null;
  const usage = character.powerUsage?.[sourceKey] ?? {};
  const reserves = resolveVariableReserves(source, usage);
  return <div className="variable-reserves">
    {reserves.map((reserve, index) => (
      <VariableReserveCard key={`${characterId}:${reserve.component.id}`} {...{ character, characterId, source, reserve, usage }}
        ordinal={reserves.length > 1 ? index + 1 : undefined} />
    ))}
  </div>;
}

function VariableReserveCard({ character, characterId, source, reserve, usage, ordinal }: {
  character: ICharacter;
  characterId: string;
  source: PowerSource;
  reserve: Reserve;
  usage: IPowerUsage;
  ordinal?: number;
}) {
  const stores = useSheetStores();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [editor, setEditor] = useState<ICharacterPower | null>(null);
  const [selectedBranches, setSelectedBranches] = useState<Record<string, string>>({});
  const componentId = reserve.component.id;
  const rawName = reserve.component.fieldValues?.variable_name;
  const rawScope = reserve.component.fieldValues?.variable_scope;
  const scope = typeof rawScope === 'string' ? rawScope.trim() : undefined;
  const name = typeof rawName === 'string' && rawName.trim() ? rawName.trim()
    : t(ordinal ? 'variableReserve.numbered' : 'variableReserve.unnamed', { rank: reserve.component.ranks, ordinal });
  const slow = reserve.component.modifiers.some(modifier => modifier.modifierId === 'slow');
  const action = slow ? t('variableReserve.slow') : t(`rulesInfo.action.${reserve.action}`);
  const allocation = t('traits.allocationPool', { cost: reserve.spent, budget: reserve.budget });

  function update(change: (current: IVariableReserve, latestSource: PowerSource, latestUsage: IPowerUsage) => IVariableReserve | undefined): boolean {
    const store = stores.characters.getState();
    const current = store.getCharacterById(characterId)?.character;
    if (!current) return false;
    const latestSource = getPowerSources(current, stores.resources.getState().resources).find(item => item.key === source.key);
    if (!latestSource || !powerBranches(latestSource.power).some(branch =>
      branch.components.some(component => component.id === componentId && component.effectId === 'variable'))) return false;
    const latestUsage = current.powerUsage?.[source.key] ?? {};
    const currentReserve = latestUsage.variable?.[componentId] ?? { configurations: [] };
    const next = change(currentReserve, latestSource, latestUsage);
    if (!next) return false;
    store.updateCharacter(characterId, { powerUsage: withVariableReserve(current, source.key, componentId, next) });
    return true;
  }

  function save(configuration: ICharacterPower, apply = false): boolean {
    const saved = update((previous, latestSource, latestUsage) => {
      const exists = previous.configurations.some(item => item.id === configuration.id);
      const next = { ...previous,
        configurations: exists ? previous.configurations.map(item => item.id === configuration.id ? configuration : item)
          : [...previous.configurations, configuration],
      };
      return apply ? applyVariableConfiguration(latestSource, {
        ...latestUsage, variable: { ...latestUsage.variable, [componentId]: next },
      }, componentId, configuration.id) : next;
    });
    if (saved) {
      setEditor(null);
      if (apply) setOpen(false);
    }
    return saved;
  }

  function remove(id: string) {
    update(previous => {
      const configurations = previous.configurations.filter(item => item.id !== id);
      return previous.activeId === id ? { configurations } : { ...previous, configurations };
    });
  }

  return <>
    <div className="variable-reserve">
      <span><strong>{name}</strong>{reserve.active && <> · {reserve.active.name || t('powers.unnamed')}</>}</span>
      <small>{allocation}</small>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        {t(reserve.active ? 'variableReserve.change' : reserve.configurations.length ? 'variableReserve.choose' : 'variableReserve.configure')}
      </Button>
    </div>
    <Modal isOpen={open && !editor} onClose={() => setOpen(false)} title={name} compact>
      <div className="variable-reserve-dialog">
        <p>{allocation} · {action} · {t(`rulesInfo.duration.${reserve.duration}`)}</p>
        {scope && <p>{scope}</p>}
        {(source.resource || source.power.alternateEffects.length > 0) && <PowerUsageControls source={source} enabledLabel={t('variableReserve.sourceEnabled')} />}
        {!reserve.available && <p role="status">{t('variableReserve.unavailable')}</p>}
        {reserve.active && <Button variant="secondary" size="sm" onClick={() => update(previous => ({ configurations: previous.configurations }))}>
          {t('variableReserve.end')}
        </Button>}
        {reserve.configurations.length === 0 && <p>{t('variableReserve.empty')}</p>}
        {reserve.configurations.map(configuration => {
          const branches = powerBranches(configuration);
          const selected = reserve.active?.id === configuration.id;
          const requestedBranch = selectedBranches[configuration.id] ?? (selected ? reserve.activeBranch : undefined);
          const branch = branches.find(option => option.id === requestedBranch)?.id ?? 'base';
          const cost = getVariableConfigurationPrice(source, configuration).total;
          const canApply = !!applyVariableConfiguration(source, usage, componentId, configuration.id, branch);
          return <article key={configuration.id} className="variable-configuration">
            <ResourcePowerSummary power={configuration} onEdit={() => setEditor(configuration)} onRemove={() => remove(configuration.id)} />
            <div className="variable-configuration__actions">
              <small>{t('traits.allocationPool', { cost, budget: reserve.budget })}{selected ? ` · ${t('variableReserve.active')}` : ''}</small>
              {!stores.draft && branches.length > 1 && <select className="app-select" value={branch} aria-label={t('traits.branch')}
                onChange={event => setSelectedBranches(previous => ({ ...previous, [configuration.id]: event.target.value }))}>
                {branches.map(option => <option key={option.id} value={option.id}>{option.id === 'base' ? t('builder.baseEffect') : option.name}</option>)}
              </select>}
              {!stores.draft && <Button variant="secondary" size="sm" disabled={!canApply} onClick={() => {
                if (update((_previous, latestSource, latestUsage) =>
                  applyVariableConfiguration(latestSource, latestUsage, componentId, configuration.id, branch))) setOpen(false);
              }}>{t('variableReserve.apply')}</Button>}
            </div>
            {reserve.available && !canApply && <small role="status">{t(cost > reserve.budget ? 'variableReserve.overBudget'
              : containsVariable(configuration) ? 'variableReserve.nested' : 'variableReserve.invalid')}</small>}
          </article>;
        })}
        <Button size="sm" onClick={() => setEditor(createPowerDraft())}>{t('variableReserve.new')}</Button>
      </div>
    </Modal>
    {editor && <Suspense fallback={<p>{t('common.loading')}</p>}>
      <PowerBuilderOverlay existingPower={editor} sourceCharacterId={characterId} draftCharacter={character} templateMode
        variableContext={{ name, scope, budget: reserve.budget, strength: source.pricingStrength,
          onApply: !stores.draft && reserve.available ? configuration => save(configuration, true) : undefined }}
        onSave={save} onClose={() => setEditor(null)} />
    </Suspense>}
  </>;
}
