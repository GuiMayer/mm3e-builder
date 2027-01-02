import {usePackSource} from '../content-packs/usePackSource';
import { blankPower, makeResource } from './resourceDefaults';
import { PageHeader, PageSearch } from '../../shared/ui/PageHeader';
import { useViewState } from '../../shared/hooks/viewSession';
import { useViewPosition } from '../../shared/hooks/useViewPosition';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { replaceResourcePower } from '../../shared/lib/powerEditing';
import { Plane, Shield, Footprints, Headphones, Crosshair, ArrowLeft, ArrowDownAZ, Building2, Box, Car, ChevronDown, ChevronRight, Cpu, Ellipsis, Layers, SlidersHorizontal, Users, Zap, Archive, CircleCheck, Copy, Edit3, Plus, Trash2, Wand2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ICharacter, ICharacterPower, IResource, IResourceFeature, IVehicleResource, IHeadquartersResource, ResourceType } from '../../entities/types';
import { getResourcePricingStrength } from '../../shared/lib/pricingStrength';
import { useResourcesStore } from '../../store/resourcesStore';
import { useAppStore } from '../../store/appStore';
import { useCharactersStore } from '../../store/charactersStore';
import { useActiveCharacter } from '../../shared/hooks/useActiveCharacter';
import { useAppDialog } from '../../shared/ui/appDialogContext';
import { vehicleAdvisories, getResourceCost, getResourceCostDetails, getVehicleBaseTraits, changeVehicleSize, isDeviceResource } from '../../shared/lib/resourceCalculations';
import { getResourcePowerWarnings } from '../../shared/lib/resourceWarnings';
import { needsResourceReview } from '../../shared/lib/resourceReview';
import { Button } from '../../shared/ui/Button';
import { Modal } from '../../shared/ui/Modal';
import { NumberInput } from '../../shared/ui/NumberInput';
import { createId } from '../../shared/lib/identity';
import { resolveResourceEditTarget, type ResourceEditTarget, type ResourcePowerTarget } from '../../shared/lib/resourcePowers';
import { ResourcePowerSummary } from './ResourcePowerSummary';
import { duplicateResource, getResourceCopyName } from '../../shared/lib/resourceDuplication';
import { calcEquipmentEPCost } from '../../shared/lib/mathEngine';
import { POWER_DEFS, MODIFIER_DEFS } from '../../entities/gameDataLoaders';
import { localizeReference } from '../sheet-core/powerReference';
import { getActiveValidationRules } from '../../shared/lib/validationRules';
import { PowerBuilderOverlay } from '../power-builder/PowerBuilderOverlay';
import { ResourceReviewDialog } from './ResourceReviewDialog';
import { useResourceDismiss } from './useResourceDismiss';
import { searchResources, type ResourceAcquisitionFilter, type ResourceTypeFilter } from './resourceSearch';
import './resources.css';

const icons = { gadget: Cpu, gear: Box, vehicle: Car, headquarters: Building2, custom: Layers };
const gearIcons: Record<string, typeof Box> = { senses: Headphones, damage: Crosshair, leaping: Footprints, protection: Shield };
function ResourceIcon({ resource }: { resource: IResource }) {
  const { type } = resource;
  const effect = resource.type === 'vehicle' ? resource.movement?.components[0]?.effectId :
    resource.type === 'headquarters' ? undefined : resource.power.components[0]?.effectId;
  const Icon = type === 'vehicle' && effect === 'flight' ? Plane :
    type === 'gear' && effect && Object.hasOwn(gearIcons, effect) ? gearIcons[effect] : icons[type];
  return <span className={'resource-icon resource-icon--' + type}><Icon size={19} aria-hidden="true" /></span>;
}

const TYPES: ResourceType[] = ['gadget', 'gear', 'vehicle', 'headquarters', 'custom'];
const VEHICLE_SIZES: IVehicleResource['size'][] = ['medium', 'large', 'huge', 'gargantuan', 'colossal', 'awesome'];
const HQ_SIZES: IHeadquartersResource['size'][] = ['miniscule', 'fine', 'diminutive', 'tiny', 'small', 'medium', 'large', 'huge', 'gargantuan', 'colossal', 'awesome'];
export function ResourcesView({ initialEditTarget, initialCreateType }: {
  initialEditTarget?: ResourceEditTarget;
  initialCreateType?: ResourceType;
}) {
  const { t, i18n } = useTranslation();
  const { character, characterId } = useActiveCharacter();
  const [ownerId, setOwnerId] = useState(initialEditTarget || initialCreateType ? characterId : null);
  const localResources = useResourcesStore((state) => state.resources);
  const [detail, showDetail] = useViewState('resourceDetail', false);
  const [hiddenId, setHiddenId] = useState<string>();
  const packs=usePackSource('resource',localResources,()=>{showDetail(false);setHiddenId(undefined)})
  const resources=packs.values;
  const defaults = useAppStore(state => state.validationRules);
  const owner = useCharactersStore(state => state.tabs.find(tab => tab.id === ownerId)?.character);
  const validationRules = owner?.validationRules ?? defaults;
  const saveError = useResourcesStore((state) => state.storageError);
  const [editing, setEditing] = useState<{ resource: IResource; isNew: boolean } | null>(() => {
    if (initialCreateType) return { resource: makeResource(initialCreateType, character.header.powerLevel), isNew: true };
    const resolved = resolveResourceEditTarget(resources, initialEditTarget);
    return resolved?.target.kind === 'traits' ? { resource: resolved.resource, isNew: false } : null;
  });
  const [powerTarget, setPowerTarget] = useState<ResourcePowerTarget | null>(() => {
    if (initialCreateType) return null;
    const resolved = resolveResourceEditTarget(resources, initialEditTarget);
    return resolved && resolved.target.kind !== 'traits' ? resolved.target : null;
  });
  const [review, setReview] = useState(false);
  useViewPosition('page', !!(initialCreateType || initialEditTarget) && !!(editing || powerTarget));
  const [query, setQuery] = useViewState('query', '');
  const [typeFilter, setTypeFilter] = useViewState('typeFilter', 'all');
  const [acquisitionFilter, setAcquisitionFilter] = useViewState('acquisitionFilter', 'all');
  const search = useDeferredValue(query);
  const [selectedId, select] = useViewState('selectedResource', '');
  const [scroll, rememberScroll] = useViewState('resourceScroll', 0);
  const [usageId, setUsage] = useViewState('resourceUsage', 'all');
  const [sort, setSort] = useViewState('resourceSort', 'name');
  const [filters, toggleFilters] = useViewState('resourceFiltersOpen', false);
  const [priceId, setPriceId] = useState<string>();
  const [menu, setMenu] = useState<'new' | 'actions'>();
  const tabs = useCharactersStore(state => state.tabs);
  const usage = ['all', 'used', 'unused'].includes(usageId) || tabs.some(tab => tab.id === usageId) ? usageId : 'all';
  const hasFilters = !!query.trim() || typeFilter !== 'all' || acquisitionFilter !== 'all' || usage !== 'all';
  const dialog = useAppDialog();
  const entries = useMemo(() => {
    const links = new Map<string, Set<string>>();
    for (const tab of tabs) for (const link of tab.character.resourceLinks ?? []) {
      if (!links.has(link.resourceId)) links.set(link.resourceId, new Set());
      links.get(link.resourceId)!.add(tab.id);
    }
    return resources.map(resource => {
      const strength = getResourcePricingStrength(character, resource, resources);
      const cost = getResourceCost(resource, undefined, undefined, strength);
      const users = tabs.filter(tab => links.get(resource.id)?.has(tab.id));
      return { resource, cost, users, strength };
    });
  }, [resources, character, tabs]);
  const matchesUsage = useCallback((users: typeof tabs) => {
    if (usage === 'all') return true;
    if (usage === 'used') return users.length > 0;
    if (usage === 'unused') return !users.length;
    return users.some(tab => tab.id === usage);
  }, [usage]);
  const ordered = useMemo(() => {
    const matches = searchResources(resources, { query: search, type: typeFilter, acquisition: acquisitionFilter, language: i18n.language });
    const byId = new Map(entries.map(entry => [entry.resource.id, entry]));
    const result = matches.map(item => byId.get(item.id)!).filter(({ users }) => matchesUsage(users));
    if (sort === 'cost') result.sort((a, b) => b.cost.total - a.cost.total);
    if (sort === 'recent') result.sort((a, b) => b.resource.updatedAt.localeCompare(a.resource.updatedAt));
    return result;
  }, [entries, resources, search, typeFilter, acquisitionFilter, i18n.language, matchesUsage, sort]);
  const selected = ordered.find(entry => entry.resource.id === selectedId) ?? ordered[0];
  const mobileDetail = detail && selected?.resource.id === selectedId;
  const back = useRef<HTMLButtonElement>(null);
  function openResource(id: string) {
    select(id);
    if (!mobileDetail) rememberScroll(window.scrollY);
    showDetail(true);
    requestAnimationFrame(() => {
      if (back.current?.offsetWidth) {
        window.scrollTo(0, 0);
        back.current.focus({ preventScroll: true });
      } else {
        document.getElementById('resource-' + id)?.scrollIntoView({ block: 'nearest' });
        const panel = document.querySelector('.resource-card');
        if (panel && panel.getBoundingClientRect().top < 60) panel.scrollIntoView({ block: 'start' });
      }
    });
  }
  function returnToList() {
    showDetail(false);
    requestAnimationFrame(() => {
      window.scrollTo(0, scroll);
      document.getElementById('resource-' + selectedId)?.focus({ preventScroll: true });
    });
  }
  function subtitle(resource: IResource) {
    if (resource.type === 'headquarters') return t('resources.library.feature', { count: resource.features.length });
    const component = (resource.type === 'vehicle' ? resource.movement : resource.power)?.components[0];
    const effect = POWER_DEFS.find(def => def.id === component?.effectId);
    if (effect && component) return localizeReference(effect, i18n.language).name + ' ' + component.ranks;
    return resource.type === 'vehicle' ? t('resources.movement.speed') + ' ' + resource.speed : '';
  }
  const hidden = hiddenId && resources.find(item => item.id === hiddenId);
  const reveal = useRef<string | undefined>(undefined);
  function clearFilters() {
    setHiddenId(undefined);
    showDetail(false);
    setUsage('all');
    setQuery('');
    setTypeFilter('all');
    setAcquisitionFilter('all');
  }
  // Wait for deferred search to render the target, even when names are duplicated.
  useEffect(() => {
    if (!reveal.current || hasFilters || search) return;
    const target = document.getElementById('resource-' + reveal.current);
    reveal.current = undefined;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'center' });
  }, [hasFilters, search]);
  // Forget the source sheet once its editor closes. Library entries use app defaults.
  if (ownerId && !editing && !powerTarget) setOwnerId(null);
  const targetResource = resources.find((resource) => resource.id === powerTarget?.resourceId);
  const currentPower = targetResource && (targetResource.type === 'vehicle' ? powerTarget?.kind === 'movement' ? targetResource.movement : targetResource.systems.find((power) => power.id === powerTarget?.powerId) : targetResource.type === 'headquarters' ? targetResource.effects.find((power) => power.id === powerTarget?.powerId) : targetResource.power);
  const builderContext = useMemo(() => targetResource && powerTarget ? { resource: targetResource, kind: powerTarget.kind, effectId: powerTarget.powerId } : undefined, [targetResource, powerTarget]);
  function save(resource: IResource) {
    const state = useResourcesStore.getState();
    const current = state.getResource(resource.id);
    // Trait editing must retain systems which may have changed in another editor.
    const merged = current && resource.type === 'vehicle' && current.type === 'vehicle' ? { ...resource, systems: current.systems, movement: current.movement } : current && resource.type === 'headquarters' && current.type === 'headquarters' ? { ...resource, effects: current.effects, effectSettings: current.effectSettings } : current && resource.type !== 'vehicle' && resource.type !== 'headquarters' && current.type !== 'vehicle' && current.type !== 'headquarters' ? { ...resource, power: { ...current.power, removable: resource.power.removable } } : resource;
    const next = { ...merged, updatedAt: new Date().toISOString() };
    if (editing?.isNew ? state.addResource(next) : state.updateResource(next)) {
      if(editing?.isNew) packs.personal();
      setEditing(null);
      if (editing?.isNew || selectedId === next.id) {
        const matches = searchResources([next], { query, type: typeFilter, acquisition: acquisitionFilter });
        const users = entries.find(entry => entry.resource.id === next.id)?.users ?? [];
        if (matches.length && matchesUsage(users)) {
          setHiddenId(undefined);
          if (editing?.isNew || !mobileDetail) openResource(next.id);
        } else {
          showDetail(false);
          setHiddenId(next.id);
        }
      }
    }
  }
  async function remove(resource: IResource) {
    if (useCharactersStore.getState().tabs.some((tab) => tab.character.resourceLinks?.some((link) => link.resourceId === resource.id))) { await dialog.alert({ title: t('resources.deleteInUseTitle'), message: t('resources.deleteInUse', { count: useCharactersStore.getState().tabs.filter((tab) => tab.character.resourceLinks?.some((link) => link.resourceId === resource.id)).length }) }); return; }
    if (await dialog.confirm({ title: t('resources.deleteTitle'), message: t('resources.deleteConfirm', { name: resource.name || t('resources.unnamed') }), confirmLabel: t('common.delete'), danger: true })) {
      if (useCharactersStore.getState().tabs.some((tab) => tab.character.resourceLinks?.some((link) => link.resourceId === resource.id))) return;
      useResourcesStore.getState().removeResource(resource.id);
      showDetail(false);
    }
  }
  function duplicate(resourceId: string) {
    const state = useResourcesStore.getState();
    const original = state.getResource(resourceId);
    if (!original) return;
    const name = getResourceCopyName(t('resources.copyName', { name: original.name || t('resources.unnamed') }), state.resources);
    const copy = duplicateResource(original, name);
    if (state.addResource(copy)) {
      select(copy.id);
      setEditing({ resource: copy, isNew: false });
    }
  }
  function savePower(power: ICharacterPower) {
    if (!powerTarget) return;
    const state = useResourcesStore.getState(), current = state.getResource(powerTarget.resourceId);
    if (!current) return;
    const next = replaceResourcePower(current, powerTarget, power);
    if (!next) return;
    if (state.updateResource({ ...next, updatedAt: new Date().toISOString() })) setPowerTarget(null);
  }
  async function removePower(resource: IResource, id: string) {
    if (!await dialog.confirm({ message: t('resources.removePowerConfirm'), confirmLabel: t('common.remove'), danger: true })) return;
    const current = useResourcesStore.getState().getResource(resource.id);
    if (current?.type === 'vehicle') useResourcesStore.getState().updateResource({ ...current, systems: current.systems.filter((power) => power.id !== id) });
    else if (current?.type === 'headquarters') useResourcesStore.getState().updateResource({ ...current, effects: current.effects.filter((power) => power.id !== id) });
  }
  function renderDetails(entry: typeof entries[number]) {
    const { resource, cost, users, strength: pricingStrength } = entry;
    const origin=packs.origin(resource); if(origin)return <article className="resource-card"><h2>{resource.name}</h2><p>{origin.name} · {cost.total} {cost.unit}</p><p>{resource.notes}</p><button className="app-btn" onClick={()=>{const copy=duplicateResource(resource,resource.name);if(useResourcesStore.getState().addResource(copy)){packs.personal();clearFilters();openResource(copy.id)}}}>{t('pack.copy')}</button></article>
    const stats = resource.type === 'vehicle' || resource.type === 'headquarters' ? [
      [t('resources.size'), t(`resources.size.${resource.size}`)],
      [t('resources.toughness'), resource.toughness],
      ...(resource.type === 'vehicle' ? [[t('resources.strengthShort'), resource.strength], [t('resources.defense'), resource.defense]] :
        [[t('resources.hq.level'), resource.powerLevel ?? 10],
         ...(getActiveValidationRules(validationRules).enforcePLLimits ? [[t('resources.library.limit'), (resource.powerLevel ?? 10) * 2 + ' PP']] : [])]),
    ] : [];
    const powers = resource.type === 'vehicle' ? resource.systems : resource.type === 'headquarters' ? resource.effects : [];
    return <article className="resource-card" key={resource.id} aria-label={resource.name || t('resources.unnamed')}>
      <header>
        <ResourceIcon resource={resource}/>
        <div><small>{t(`resources.type.${resource.type}`)}</small><h2>{resource.name || t('resources.unnamed')}</h2></div>
        <button className="resource-more" aria-label={t('resources.library.more')} onClick={() => setMenu('actions')}><Ellipsis size={19}/></button>
        <button className="resource-price" aria-label={t('resources.totalCost') + ' ' + cost.total + ' ' + cost.unit}
          aria-expanded={priceId === resource.id} onClick={() => setPriceId(priceId === resource.id ? undefined : resource.id)}>
          {cost.total} {cost.unit} <ChevronDown size={16}/>
        </button>
      </header>
      {vehicleAdvisories(resource, getActiveValidationRules(validationRules).enforceEquipmentPPLimit)
        .map(key => <p className="resource-warning" key={key}>{t(key)}</p>)}
      {priceId === resource.id && <div className="resource-card__cost-details"><dl>{getResourceCostDetails(resource, pricingStrength).map((part, index) => <div key={index}><dt>{part.key ? t(part.key) : part.name || t('resources.unnamedEffect')}</dt><dd>{part.cost} {cost.unit}</dd></div>)}</dl></div>}
      {needsResourceReview(resource) && <p className="resource-warning">{t('resources.review.required')}</p>}
      {resource.notes && <p>{resource.notes}</p>}
      {!!stats.length && <dl className="resource-stats">{stats.map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
      {(resource.type === 'vehicle' || resource.type === 'headquarters') && resource.features.length > 0 && <><h3>{t('resources.features')}</h3><ul className="resource-card__features">{resource.features.map((feature) => <li key={feature.id}>{feature.name || t('resources.feature')} {(feature.ranks ?? 1) > 1 ? `×${feature.ranks}` : ''}{feature.notes && <small>{feature.notes}</small>}</li>)}</ul></>}
      {resource.type === 'vehicle' && (resource.movement ? <ResourcePowerSummary power={resource.movement} label={t('resources.movement')} onEdit={() => setPowerTarget({ resourceId: resource.id, kind: 'movement', powerId: resource.movement!.id })}/> : <div className="resource-card__power"><span>{t('resources.movement')}: {resource.speed ? `${t('resources.movement.speed')} ${resource.speed}` : t('resources.movement.none')}</span><button aria-label={t('resources.movement.edit')} onClick={() => setPowerTarget({ resourceId: resource.id, kind: 'movement' })}><Wand2 size={16}/></button></div>)}
      {resource.type === 'vehicle' || resource.type === 'headquarters' ? <><h3>{t(resource.type === 'vehicle' ? 'resources.systems' : 'resources.effects')} · {powers.length}</h3>{powers.map((power) => <div className="resource-card__system" key={power.id}><ResourcePowerSummary power={power}
        price={resource.type === 'headquarters' ? 1 : calcEquipmentEPCost(power, POWER_DEFS, MODIFIER_DEFS, resource.strength)}
        onEdit={() => setPowerTarget({ resourceId: resource.id, kind: resource.type === 'vehicle' ? 'system' : 'headquarters-effect', powerId: power.id })} onRemove={() => void removePower(resource, power.id)}/>{resource.type === 'headquarters' && <><details><summary>{t(resource.effectSettings?.[power.id]?.kind === 'defense-system' ? 'resources.hq.defenseSystem' : 'resources.hq.effect')} · {t(`resources.hq.target.${resource.effectSettings?.[power.id]?.target ?? 'resource'}`)}</summary><label>{t('resources.hq.kind')}<select value={resource.effectSettings?.[power.id]?.kind ?? 'effect'} onChange={(event) => {
        const current = useResourcesStore.getState().getResource(resource.id);
        if (current?.type === 'headquarters') useResourcesStore.getState().updateResource({ ...current, effectSettings: { ...current.effectSettings, [power.id]: { ...current.effectSettings?.[power.id], target: current.effectSettings?.[power.id]?.target ?? 'resource', kind: event.target.value as 'effect' | 'defense-system' } } });
      }}><option value="effect">{t('resources.hq.effect')}</option><option value="defense-system">{t('resources.hq.defenseSystem')}</option></select></label><label>{t('resources.hq.target')}<select value={resource.effectSettings?.[power.id]?.target ?? 'resource'} onChange={(event) => {
        const current = useResourcesStore.getState().getResource(resource.id);
        if (current?.type === 'headquarters') useResourcesStore.getState().updateResource({ ...current, effectSettings: { ...current.effectSettings, [power.id]: { ...current.effectSettings?.[power.id], kind: current.effectSettings?.[power.id]?.kind ?? 'effect', target: event.target.value as 'resource' | 'occupants' | 'both' } } });
      }}>{['resource', 'occupants', 'both'].map((target) => <option key={target} value={target}>{t(`resources.hq.target.${target}`)}</option>)}</select></label></details>{getResourcePowerWarnings(resource, power, character, undefined, undefined, validationRules).map((warning) => <p className="resource-warning" key={warning.key}>{t(warning.key, warning.values)}</p>)}</>}</div>)}</>
        : <ResourcePowerSummary power={resource.power} onEdit={() => setPowerTarget({ resourceId: resource.id, kind: 'power', powerId: resource.power.id })}/>}
      <footer>
        <span title={t('resources.libraryHint')}><Users size={16}/>{users.map(tab => tab.character.header.name || t('resources.unnamed')).join(', ') || t('resources.library.unused')}</span>
        <Button variant="secondary" onClick={() => setEditing({resource, isNew:false})}><Edit3 size={15}/>{t('resources.editTitle')}</Button>
        {resource.type === 'vehicle' || resource.type === 'headquarters'
          ? <Button onClick={() => setPowerTarget({resourceId:resource.id,kind: resource.type === 'vehicle' ? 'system' : 'headquarters-effect'})}><Plus size={16}/>{t(resource.type === 'vehicle' ? 'resources.library.system' : 'resources.library.effect')}</Button>
          : <Button onClick={() => setPowerTarget({resourceId:resource.id,kind:'power',powerId:resource.power.id})}><Zap size={16}/>{t('builder.title')}</Button>}
      </footer>
    </article>;
  }

  return <div className="resources-view" data-detail={mobileDetail}>
    <div className="resource-tools">
    <PageHeader title={<>{t('resources.title')} <small>{resources.length}</small>{packs.filter}</>} icon={Archive}>
      <Button aria-label={t('resources.library.new')} onClick={() => setMenu('new')}><Plus size={16}/><span className="resource-wide">{t('resources.library.new')}</span><span className="resource-narrow">{t('resources.library.short')}</span></Button>
    </PageHeader>
    {localResources.some(needsResourceReview) && <div className="resource-notice"><p>{t('resources.review.pending')}</p><Button size="sm" onClick={() => setReview(true)}>{t('resources.review.title')}</Button></div>}
    <div className="resources-view__filters" data-open={filters} role="search" aria-label={t('resources.searchPlaceholder')} onChangeCapture={() => { setHiddenId(undefined); showDetail(false); }}>
      <PageSearch value={query} onChange={value => { setQuery(value); showDetail(false); setHiddenId(undefined); }} label={t('resources.librarySearchPlaceholder')} placeholder={t('resources.searchPlaceholder')} />
      <button className="resource-narrow resource-filter-toggle" aria-expanded={filters} onClick={() => toggleFilters(!filters)}><SlidersHorizontal size={16}/>{t('resources.library.filters')}</button>
      <label className="resources-view__filter"><select className="app-select" value={typeFilter} aria-label={t('resources.filterLabel')} onChange={event => setTypeFilter(event.target.value as ResourceTypeFilter)}><option value="all">{t('resources.allTypes')}</option>{TYPES.map(type => <option value={type} key={type}>{t(`resources.type.${type}`)}</option>)}</select></label>
      <label className="resources-view__filter"><select className="app-select" aria-label={t('resources.costMode')} value={acquisitionFilter} onChange={event => setAcquisitionFilter(event.target.value as ResourceAcquisitionFilter)}><option value="all">{t('resources.allAcquisitions')}</option><option value="equipment">{t('resources.costMode.equipment')}</option><option value="device">{t('resources.costMode.device')}</option></select></label>
      <select className="app-select resources-view__filter" aria-label={t('resources.library.usage')} value={usage} onChange={e => setUsage(e.target.value)}>
        {(['usage','used','unused'] as const).map(key => <option key={key} value={key === 'usage' ? 'all' : key}>{t(`resources.library.${key}`)}</option>)}
        {tabs.map(tab => <option key={tab.id} value={tab.id}>{tab.character.header.name || t('resources.unnamed')}</option>)}
      </select>
      <label className="resource-sort"><ArrowDownAZ size={18}/><span className="resource-wide">{t(`resources.library.${sort}`)}</span>
        <select aria-label={t('resources.library.sort')} value={sort} onChange={e => setSort(e.target.value as typeof sort)}>
          {(['name','cost','recent'] as const).map(key => <option key={key} value={key}>{t(`resources.library.${key}`)}</option>)}
        </select>
      </label>
    </div>
    <div hidden={!hasFilters} className="resources-view__results"><span role="status">{t('resources.resultCount', { count: ordered.length, total: resources.length })}</span>{hasFilters && <Button variant="ghost" size="sm" onClick={clearFilters}>{t('resources.clearFilters')}</Button>}</div>
    {hidden && <div className="resources-view__saved">
      <CircleCheck size={18} aria-hidden="true" />
      <span role="status">{t('resources.savedHidden', { name: hidden.name || t('resources.unnamed') })}</span>
      <Button size="sm" variant="secondary" onClick={() => { reveal.current = hidden.id; select(hidden.id); clearFilters(); }}>{t('resources.revealSaved')}</Button>
      <button className="resources-view__dismiss" aria-label={t('common.close')} onClick={() => setHiddenId(undefined)}><X size={16} /></button>
    </div>}
    </div>
    <button className="resource-back" ref={back} onClick={returnToList}><ArrowLeft size={17}/>{t('resources.library.all')}</button>
    <div className="resource-workspace">
    {ordered.length > 0 && <div className="resource-list">
      {ordered.map(({resource, cost}) => {
        const description = subtitle(resource);
        return <button key={resource.id} id={'resource-' + resource.id} data-landmark={resource.id}
          aria-current={selected?.resource.id === resource.id}
          onClick={() => openResource(resource.id)}>
          <ResourceIcon resource={resource}/>
          <span><strong>{resource.name || t('resources.unnamed')}</strong>
            <small>{t(`resources.type.${resource.type}`)}{description && ' · ' + description}{packs.suffix(resource)}{needsResourceReview(resource) && ' · ' + t('resources.review.required')}</small>
          </span>
          <b>{cost.total} {cost.unit}</b><ChevronRight size={14}/>
        </button>;
      })}
    </div>}
    {selected && renderDetails(selected)}
    {!ordered.length && <p className="resources-view__empty">{t(resources.length ? 'resources.noResults' : 'resources.libraryEmpty')}</p>}
    </div>
    {menu === 'new' && <Modal isOpen compact onClose={() => setMenu(undefined)} title={t('resources.library.new')}>
      <div className="resource-choices"><p>{t('resources.libraryHint')}</p>
      {TYPES.map(type => { const Icon = icons[type]; return <Button variant="secondary" key={type} onClick={() => {
        setMenu(undefined);
        setEditing({resource:makeResource(type,character.header.powerLevel),isNew:true});
      }}><Icon size={18}/>{t(`resources.type.${type}`)}</Button>; })}</div>
    </Modal>}
    {menu === 'actions' && selected && <Modal isOpen compact onClose={() => setMenu(undefined)} title={selected.resource.name || t('resources.unnamed')}>
      <div className="resource-choices">
        <Button variant="secondary" onClick={() => {setMenu(undefined); duplicate(selected.resource.id);}}><Copy size={16}/>{t('resources.duplicate')}</Button>
        <Button variant="danger" onClick={() => {setMenu(undefined); void remove(selected.resource);}}><Trash2 size={16}/>{t('common.delete')}</Button>
      </div>
    </Modal>}
    {editing && <ResourceEditor resource={editing.resource} isNew={editing.isNew} character={character} resources={localResources} onClose={() => setEditing(null)} onSave={save}/>}
    {builderContext && <PowerBuilderOverlay sourceCharacterId={ownerId} key={`${builderContext.resource.id}:${builderContext.kind}:${powerTarget?.powerId ?? 'new'}`} existingPower={currentPower && !currentPower.components.length ? { ...currentPower, components: blankPower().components } : currentPower} resourceContext={builderContext} saveError={saveError} equipmentMode={!isDeviceResource(builderContext.resource)} onSave={savePower} onClose={() => setPowerTarget(null)}/>}
    {review && <ResourceReviewDialog resources={localResources} character={character} onClose={() => setReview(false)}/>}
  </div>;
}
export function ResourceEditor({ resource, isNew, character, resources, onClose, onSave }: { resource: IResource; isNew: boolean; character: ICharacter; resources: IResource[]; onClose: () => void; onSave: (resource: IResource) => void }) {
  const { t } = useTranslation();
  const defaults = useAppStore(state => state.validationRules);
  const equipmentEnabled = getActiveValidationRules(character.validationRules ?? defaults).enforceEquipmentPPLimit;
  const [draft, setDraft] = useState(resource);
  const requestClose = useResourceDismiss(draft, onClose);
  const saveError = useResourcesStore((state) => state.storageError);
  const strength = getResourcePricingStrength(character, draft, resources);
  const cost = getResourceCost(draft, undefined, undefined, strength);
  const base = draft.type === 'vehicle' ? getVehicleBaseTraits(draft.size) : null;
  return <div className="resource-editor-dialog"><Modal isOpen compact onClose={requestClose} title={t(isNew ? 'resources.createTitle' : 'resources.editTitle')}><div className="resource-editor">
    {isNew && <p>{t('resources.createLinkHint')}</p>}
    <label>{t('resources.name')}<input autoFocus value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })}/></label>
    <label>{t('resources.notes')}<textarea rows={3} value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })}/></label>
    {draft.type === 'vehicle' && base && <fieldset><legend>{t('resources.vehicleTraits')}</legend><label>{t('resources.size')}<select value={draft.size} onChange={(event) => setDraft(changeVehicleSize(draft, event.target.value as IVehicleResource['size']))}>{VEHICLE_SIZES.map((size) => <option value={size} key={size}>{t(`resources.size.${size}`)}</option>)}</select></label><p className="field-description">{t('resources.sizeChangeHint')}</p><div className="resource-fields__numbers">{(['strength', 'defense', 'toughness'] as const).map((key) => <label key={key}>{t(key === 'strength' ? 'resources.strengthShort' : `resources.${key}`)}<NumberInput value={draft[key]} min={base[key]} variant="compact" onChange={(value) => setDraft({ ...draft, [key]: value })}/></label>)}</div>{vehicleAdvisories(draft, equipmentEnabled).map(key => <p className="resource-warning" key={key}>{t(key)}</p>)}<p className="field-description">{t('resources.movement.builderHint')}</p><FeatureEditor features={draft.features} onChange={(features) => setDraft({ ...draft, features })}/></fieldset>}
    {draft.type === 'headquarters' && <fieldset><legend>{t('resources.headquartersTraits')}</legend><label>{t('resources.size')}<select value={draft.size} onChange={(event) => setDraft({ ...draft, size: event.target.value as IHeadquartersResource['size'] })}>{HQ_SIZES.map((size) => <option value={size} key={size}>{t(`resources.size.${size}`)}</option>)}</select></label><label>{t('resources.toughness')}<NumberInput value={draft.toughness} min={6} variant="compact" onChange={(toughness) => setDraft({ ...draft, toughness })}/></label><label>{t('resources.hq.level')}<NumberInput value={draft.powerLevel ?? 10} min={1} max={100} onChange={(powerLevel) => setDraft({ ...draft, powerLevel })}/></label><p>{t('resources.hq.levelHint')}</p><FeatureEditor features={draft.features} onChange={(features) => setDraft({ ...draft, features })}/></fieldset>}
    {draft.type !== 'vehicle' && draft.type !== 'headquarters' && <><label>{t('resources.costMode')}<select value={draft.costMode ?? 'equipment'} onChange={(event) => setDraft({ ...draft, costMode: event.target.value as 'equipment' | 'device', costReviewRequired: false, power: event.target.value === 'device' && !draft.power.removable ? { ...draft.power, removable: 'removable' } : draft.power })}><option value="equipment">{t('resources.costMode.equipment')}</option><option value="device">{t('resources.costMode.device')}</option></select></label><p>{t('resources.costMode.hint')}</p>{isDeviceResource(draft) && <label>{t('resources.removable')}<select value={draft.power.removable ?? 'none'} onChange={(event) => setDraft({ ...draft, power: { ...draft.power, removable: event.target.value as 'none' | 'removable' | 'easily_removable' } })}>{['none', 'removable', 'easily_removable'].map((value) => <option value={value} key={value}>{t(`resources.removable.${value}`)}</option>)}</select></label>}</>}
    <p className="resource-editor__cost">{t('resources.totalCost')}: <strong>{cost.total} {cost.unit}</strong></p>
    {saveError && <p role="alert" className="resource-warning">{t(saveError)}</p>}
    <div className="resource-editor__actions"><Button variant="ghost" onClick={requestClose}>{t('common.cancel')}</Button><Button onClick={() => onSave(draft.type !== 'vehicle' && draft.type !== 'headquarters' ? { ...draft, costReviewRequired: false } : draft)}>{t('common.save')}</Button></div>
  </div></Modal></div>;
}
function FeatureEditor({ features, onChange }: { features: IResourceFeature[]; onChange: (features: IResourceFeature[]) => void }) {
  const { t } = useTranslation();
  function update(id: string, value: Partial<IResourceFeature>) { onChange(features.map((feature) => feature.id === id ? { ...feature, ...value } : feature)); }
  return <div className="resource-features"><b>{t('resources.features')}</b>{features.map((feature) => <fieldset key={feature.id}><div className="resource-feature__row"><label>{t('resources.feature')}<input value={feature.name} onChange={(event) => update(feature.id, { name: event.target.value })}/></label><label>{t('resources.feature.ranks')}<NumberInput value={feature.ranks ?? 1} min={1} variant="compact" onChange={(ranks) => update(feature.id, { ranks: Math.max(1, Math.trunc(ranks)) })}/></label><button type="button" aria-label={t('common.remove')} onClick={() => onChange(features.filter((item) => item.id !== feature.id))}><Trash2 size={16}/></button></div><label>{t('resources.notes')}<input value={feature.notes ?? ''} onChange={(event) => update(feature.id, { notes: event.target.value })}/></label></fieldset>)}<Button variant="ghost" size="sm" onClick={() => onChange([...features, { id: createId(), name: '', ranks: 1, notes: '' }])}><Plus size={14}/> {t('resources.feature.add')}</Button></div>;
}
