import {duplicateResource} from '../../shared/lib/resourceDuplication';
import {usePackSource} from '../content-packs/usePackSource';
import { useSheetCharacters, useSheetResources } from '../../store/sheetScope';
import { useSectionCost } from './SectionCost';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Edit3, PackagePlus, Plus, Search, Trash2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ICharacterResourceLink, ResourceType } from '../../entities/types';
import { useActiveCharacter } from '../../shared/hooks/useActiveCharacter';
import { useCharacterActions } from '../../shared/hooks/useCharacterActions';
import { useCalculatedPP } from '../../shared/hooks/useCalculatedPP';
import { vehicleAdvisories, getActiveAlternateEquipmentLink, getAlternateEquipmentSets, getLinkedResourceCharges, getLocalContributionTotals, isDeviceResource } from '../../shared/lib/resourceCalculations';
import { createId } from '../../shared/lib/identity';
import { Button } from '../../shared/ui/Button';
import { NumberInput } from '../../shared/ui/NumberInput';
import { getResourcePowers, type ResourceEditTarget } from '../../shared/lib/resourcePowers';
import { resourcePowerUsageKey } from '../../shared/lib/powerUsageKeys';
import { ResourcePowerSummary } from '../resources/ResourcePowerSummary';
import { VariableReserveControls } from '../trait-modifiers/VariableReserveControls';
import { containsVariable } from '../../shared/lib/powerUsage';
import { Tooltip } from '../../shared/ui/Tooltip';

const RESOURCE_TYPES: ResourceType[] = ['gadget', 'gear', 'vehicle', 'headquarters', 'custom'];
const EMPTY_RESOURCE_LINKS: ICharacterResourceLink[] = [];

export function ResourcesPanel({ onEditResource, onCreateResource }: {
  onEditResource: (target: ResourceEditTarget) => void;
  onCreateResource: (type: ResourceType) => void;
}) {
  const { t, i18n } = useTranslation();
  const costs = useSectionCost('resources');
  const { character, characterId } = useActiveCharacter();
  const { setResourceLinks } = useCharacterActions();
  const resources = useSheetResources((state) => state.resources);
  const { equipmentEPLimit, totalEPUsed, isEquipmentEnforced, isOverEquipmentLimit, resourcePPUsed } = useCalculatedPP();
  const tabs = useSheetCharacters((state) => state.tabs);
  const [showSelector, setShowSelector] = useState(false);
  const [showCreateSelector, setShowCreateSelector] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeFilters, setActiveFilters] = useState<Set<ResourceType>>(new Set());
  const searchRef = useRef<HTMLInputElement>(null);
  const createPickerRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const links = character.resourceLinks ?? EMPTY_RESOURCE_LINKS;
  const charges = useMemo(() => getLinkedResourceCharges(character, resources), [character, resources]);
  const byLink = useMemo(() => new Map(charges.map(charge => [charge.link, charge])), [charges]);
  const contributions = useMemo(() => getLocalContributionTotals(tabs, resources, character, charges), [tabs, resources, character, charges]);
  const alternateSets = useMemo(() => getAlternateEquipmentSets(links, resources), [links, resources]);

  useEffect(() => {
    if (showSelector) searchRef.current?.focus();
  }, [showSelector]);

  useEffect(() => {
    if (showCreateSelector) createPickerRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
  }, [showCreateSelector]);

  function closeCreateSelector() {
    setShowCreateSelector(false);
    toolbarRef.current?.querySelector<HTMLButtonElement>('.resources-panel__create-trigger')?.focus();
  }

  function addLink(resourceId: string) {
    if (links.some((link) => link.resourceId === resourceId)) return;
    setResourceLinks([...links, { id: createId(), resourceId, isFree: false }]);
  }

  function updateLink(id: string, updates: Partial<(typeof links)[number]>) {
    setResourceLinks(links.map((link) => link.id === id ? { ...link, ...updates } : link));
  }

  function removeLink(id: string) {
    setResourceLinks(links.filter((link) => link.id !== id));
  }

  function selectAlternateEquipment(group: ICharacterResourceLink[], selected: ICharacterResourceLink) {
    setResourceLinks(links.map(link => group.includes(link)
      ? { ...link, alternateActive: link === selected ? true : undefined }
      : link));
  }

  function toggleFilter(type: ResourceType) {
    setActiveFilters((previous) => {
      const next = new Set(previous);
      if (next.has(type)) next.delete(type);
      else next.add(type);
      return next;
    });
  }

  function closeSelector() {
    setShowSelector(false);
    setSearchTerm('');
    setActiveFilters(new Set());
  }

  const packs=usePackSource('resource',resources)
  const addResource=useSheetResources(s=>s.addResource)
  const selectableResources = useMemo(() => {
    const linkedResourceIds = new Set(links.map((link) => link.resourceId));
    const term = searchTerm.trim().toLowerCase();
    return packs.values.filter((resource) =>
      !linkedResourceIds.has(resource.id)
      && (activeFilters.size === 0 || activeFilters.has(resource.type))
      && (term === '' || resource.name.toLowerCase().includes(term))
    ).sort((a, b) => a.name.localeCompare(b.name, i18n.language, { sensitivity: 'base', numeric: true }));
  }, [packs.values,activeFilters, links, searchTerm, i18n.language]);

  return (
    <section data-audit="resources" className="panel resources-panel">
      <div className="panel-header">
        <h2 className="panel-title">{t('resources.characterTitle')}</h2>
        {costs.toggle(<>{resourcePPUsed > 0 ? `${resourcePPUsed} PP · ` : ''}{totalEPUsed}{isEquipmentEnforced ? ' / '+equipmentEPLimit : ''} EP</>,isOverEquipmentLimit)}
      </div>
      <p className="resources-panel__hint">{t('resources.characterHint')}</p>

      {isOverEquipmentLimit && <div className="resources-panel__warning">{t('resources.overBudget')}</div>}

      <div className="resources-panel__list">
        {links.map((link) => {
          const charge = byLink.get(link);
          if (!charge) return <div className="resources-panel__missing" key={link.id}>{t('resources.missing')}<button onClick={() => removeLink(link.id)} aria-label={t('common.remove')}><Trash2 size={14} /></button></div>;
          const resource = charge.resource;
          const alternateSet = alternateSets.get(link.alternateSetId ?? '');
          const hasAlternateSelection = alternateSet && alternateSet.length > 1 && alternateSet.includes(link);
          const localPaid = contributions.get(resource.id) ?? 0;
          return (
            <article className="resources-panel__item" key={link.id}>
              <div className="resources-panel__item-main"><strong>{resource.name || t('resources.unnamed')}</strong><span>{t(`resources.type.${resource.type}`)}</span></div>
              <label className="resources-panel__free"><input className="app-checkbox" type="checkbox" checked={link.isFree} onChange={(event) => updateLink(link.id, { isFree: event.target.checked })} /> {t('resources.free')}</label>
              <strong className="resources-panel__cost">{costs.item(charge.total+' →')} {charge.charged} {charge.unit}</strong>
              <div className="resources-panel__actions">
                <Tooltip content={t('resources.editInLibrary')}><button className="resources-panel__edit" onClick={() => onEditResource({ resourceId: resource.id, kind: 'traits' })} aria-label={t('resources.editResourceNamed', { name: resource.name || t('resources.unnamed') })}><Edit3 size={14}/></button></Tooltip>
                <button className="resources-panel__remove" onClick={() => removeLink(link.id)} title={t('common.remove')} aria-label={t('common.remove')}><Trash2 size={14} /></button>
              </div>
              {hasAlternateSelection && <label className="resources-panel__ownership">
                <input type="radio" name={`alternate-equipment-${characterId}-${link.alternateSetId}`}
                  checked={getActiveAlternateEquipmentLink(alternateSet) === link}
                  aria-label={t('resources.selectAlternateEquipmentNamed', { name: resource.name || t('resources.unnamed') })}
                  onChange={() => selectAlternateEquipment(alternateSet, link)} /> {t('resources.selectAlternateEquipment')}
              </label>}
              <div className="resources-panel__powers">{getResourcePowers(resource).map(({ power, target }) => {
                const sourceKey = resourcePowerUsageKey(resource.id, power.id);
                return <div key={`${characterId}:${power.id}`}>
                  <ResourcePowerSummary usageSourceKey={sourceKey} power={power} label={target.kind === 'movement' ? t('resources.movement') : undefined} onEdit={() => onEditResource(target)} />
                  {containsVariable(power) && resource.type !== 'vehicle' && resource.type !== 'headquarters' && <VariableReserveControls sourceKey={sourceKey} />}
                </div>;
              })}</div>
              <details className="resources-panel__ownership"><summary>{t('resources.ownership')}</summary>
                <p>{t('resources.fullCost', { cost: charge.total, unit: charge.unit })}{charge.alternate ? ` · ${t('resources.alternatePrice')}` : ''}</p>
                {vehicleAdvisories(resource, isEquipmentEnforced, !!hasAlternateSelection && (link.contributionEP ?? 0) > 0)
                  .map(key => <p className="resource-warning" key={key}>{t(key)}</p>)}
                {!isDeviceResource(resource) && <>
                  <label><input type="checkbox" className="app-checkbox" checked={link.contributionEP !== undefined} onChange={(event) => updateLink(link.id, { contributionEP: event.target.checked ? charge.total : undefined, ...(resource.type === 'headquarters' && event.target.checked ? { alternateSetId: undefined } : {}) })}/> {t('resources.shared')}</label>
                  {link.contributionEP !== undefined && <><label>{t('resources.contribution')}<NumberInput aria-label={t('resources.contribution')} value={link.contributionEP} min={0} variant="compact" onChange={(contributionEP) => updateLink(link.id, { contributionEP })}/></label><p>{t('resources.contributionCharge', { declared: link.contributionEP, charged: charge.charged })}</p><p>{t('resources.localContributions', { paid: localPaid, cost: charge.total })}</p></>}
                  {!(resource.type === 'headquarters' && link.contributionEP !== undefined) && <><label>{t('resources.alternateGroup')}<input type="text" value={link.alternateSetId ?? ''} placeholder={t('resources.alternateGroupPlaceholder')} onChange={(event) => updateLink(link.id, { alternateSetId: event.target.value || undefined, alternateActive: undefined })}/></label><p>{t('resources.alternateGroupHint')}</p></>}
                  {(resource.type === 'vehicle' || resource.type === 'headquarters') && <p>{t('resources.sharedHint')}</p>}
                </>}
              </details>
            </article>
          );
        })}
        {links.length === 0 && <p className="resources-panel__empty">{t('resources.empty')}</p>}
      </div>

      <div className="resources-panel__toolbar" ref={toolbarRef}>
        {!showSelector && <Button variant="ghost" size="md" onClick={() => { setShowCreateSelector(false); setShowSelector(true); }}>
          <Plus size={16}/> {t('resources.add')}
        </Button>}
        <Button variant="ghost" size="md" className="resources-panel__create-trigger" onClick={() => { closeSelector(); setShowCreateSelector((previous) => !previous); }}>
          <PackagePlus size={16}/> {t('resources.createTitle')}
        </Button>
      </div>

      {showSelector && (
        <div className="resources-panel__selector">{packs.filter}
          <div className="resources-panel__search">
            <Search size={14} className="resources-panel__search-icon" />
            <input
              ref={searchRef}
              className="resources-panel__search-input"
              type="text"
              placeholder={t('resources.searchPlaceholder')}
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
            />
          </div>

          <div className="resources-panel__filters" aria-label={t('resources.filterLabel')}>
            {RESOURCE_TYPES.map((type) => (
              <button
                type="button"
                key={type}
                className={`resources-panel__filter ${activeFilters.has(type) ? 'resources-panel__filter--active' : ''}`}
                onClick={() => toggleFilter(type)}
                aria-pressed={activeFilters.has(type)}
              >
                {t(`resources.type.${type}`)}
              </button>
            ))}
          </div>

          <div className="resources-panel__results">
            {selectableResources.length === 0 && (
              <p className="resources-panel__no-results">{t('resources.noResults')}</p>
            )}
            {selectableResources.map((resource) => (
              <button
                type="button"
                key={resource.id}
                className="resources-panel__result"
                onClick={() => {if(!packs.origin(resource))return addLink(resource.id);const copy=duplicateResource(resource,resource.name);if(addResource(copy))addLink(copy.id)}}
              >
                <span className="resources-panel__result-name">{resource.name || t('resources.unnamed')}{packs.suffix(resource)}</span>
                <span className="resources-panel__result-type">{t(`resources.type.${resource.type}`)}</span>
              </button>
            ))}
          </div>

          <div className="resources-panel__selector-footer">
            <button type="button" className="resources-panel__close-selector" onClick={closeSelector}>
              <X size={14} /> {t('resources.closeSelector')}
            </button>
          </div>
        </div>
      )}

      {showCreateSelector && (
        <div className="resources-panel__selector resources-panel__create-picker" ref={createPickerRef}
          onKeyDown={(event) => { if (event.key === 'Escape') { event.stopPropagation(); closeCreateSelector(); } }}>
          <p className="resources-panel__create-label">{t('resources.chooseType')}</p>
          <div className="resources-panel__results" role="group" aria-label={t('resources.chooseType')}>
            {RESOURCE_TYPES.map((type) => (
              <button type="button" key={type} className="resources-panel__result" onClick={() => onCreateResource(type)}>
                <span className="resources-panel__result-name">{t(`resources.type.${type}`)}</span>
                <Plus size={14} aria-hidden="true"/>
              </button>
            ))}
          </div>
          <div className="resources-panel__selector-footer">
            <button type="button" className="resources-panel__close-selector" onClick={closeCreateSelector}>
              <X size={14}/> {t('resources.closeSelector')}
            </button>
          </div>
        </div>
      )}

      <style>{`
        .resources-panel .panel-header { align-items:center; justify-content:space-between; }
        .resources-panel__toolbar { display:flex; flex-wrap:wrap; gap:var(--s-xs); }
        .resources-panel__create-label { color:var(--c-text-muted); font-size:.78rem; font-weight:600; margin:0 0 var(--s-sm); }
        .resources-panel__create-picker .resources-panel__results { max-height:none; }
        .resources-panel__create-picker .resources-panel__result { min-height:36px; }
        .resources-panel__create-picker .resources-panel__result svg { color:var(--c-text-muted); flex-shrink:0; }
        .resources-panel__create-picker .resources-panel__result:focus-visible { outline:2px solid var(--c-primary); outline-offset:-2px; background:var(--c-primary-muted); }
        @media (max-width:768px) { .resources-panel__toolbar .btn { min-height:44px; padding-inline:var(--s-sm); font-size:.8rem; } .resources-panel__create-picker .resources-panel__result,.resources-panel__create-picker .resources-panel__close-selector { min-height:44px; } }
        .resources-panel__hint,.resources-panel__empty { color:var(--c-text-muted); font-size:.82rem; margin:0 0 var(--s-md); }
        .resources-panel__warning { background:rgba(var(--c-error-rgb, 248, 113, 113), .12); border:1px solid var(--c-error); border-radius:var(--r-sm); color:var(--c-error); font-size:.8rem; margin-bottom:var(--s-md); padding:var(--s-sm); }
        .resources-panel__list { display:flex; flex-direction:column; gap:var(--s-xs); }
        .resources-panel__item,.resources-panel__missing { align-items:center; background:var(--c-surface-elevated); border:1px solid var(--c-border); border-radius:var(--r-sm); display:grid; gap:var(--s-sm); grid-template-columns:minmax(0,1fr) auto auto auto; padding:var(--s-sm); }
        .resources-panel__item-main { display:flex; flex-direction:column; min-width:0; }
        .resources-panel__item-main strong { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
        .resources-panel__item-main span { color:var(--c-text-muted); font-size:.7rem; text-transform:capitalize; }
        .resources-panel__free { color:var(--c-text-secondary); font-size:.76rem; white-space:nowrap; }
        .resources-panel__cost { color:var(--c-primary); font-variant-numeric:tabular-nums; }
        .resources-panel__actions { display:flex; }
        .resources-panel__powers { grid-column:1/-1; min-width:0; }
        .resources-panel__edit { background:transparent; border:0; color:var(--c-text-muted); cursor:pointer; display:flex; align-items:center; justify-content:center; min-width:36px; min-height:36px; }
        .resources-panel__edit:hover { color:var(--c-primary); }
        .resources-panel__remove,.resources-panel__missing button { background:transparent; border:0; color:var(--c-text-muted); cursor:pointer; display:flex; align-items:center; justify-content:center; min-width:36px; min-height:36px; padding:4px; }
        .resources-panel__ownership { grid-column:1/-1; font-size:.8rem; color:var(--c-text-secondary); min-width:0; }
        .resources-panel__ownership summary { cursor:pointer; padding:var(--s-xs) 0; }
        .resources-panel__ownership p { color:var(--c-text-muted); margin:var(--s-sm) 0; }
        .resources-panel__ownership label { display:flex; flex-wrap:wrap; align-items:center; gap:var(--s-sm); margin:var(--s-sm) 0; }
        .resources-panel__ownership input[type=text] { background:var(--c-surface); color:var(--c-text); border:1px solid var(--c-border); border-radius:var(--r-sm); padding:var(--s-xs); max-width:100%; }
        .resources-panel__remove:hover,.resources-panel__missing button:hover { color:var(--c-error); }
        .resources-panel__selector { animation:fadeIn .2s ease; background:var(--c-surface-elevated); border:1px solid var(--c-border); border-radius:var(--r-md); margin-top:var(--s-sm); padding:var(--s-md); }
        .resources-panel__search { align-items:center; border-bottom:1px solid var(--c-border); display:flex; gap:var(--s-xs); padding-bottom:var(--s-sm); }
        .resources-panel__search-icon { color:var(--c-text-muted); flex-shrink:0; }
        .resources-panel__search-input { background:transparent; border:0; color:var(--c-text); flex:1; font:inherit; font-size:.85rem; min-width:0; }
        .resources-panel__search-input:focus { outline:0; }
        .resources-panel__search-input::placeholder { color:var(--c-text-muted); }
        .resources-panel__filters { display:flex; flex-wrap:wrap; gap:var(--s-xs); padding:var(--s-sm) 0; }
        .resources-panel__filter { background:transparent; border:1px solid var(--c-border); border-radius:var(--r-full); color:var(--c-text-secondary); cursor:pointer; font:inherit; font-size:.72rem; font-weight:600; letter-spacing:.03em; padding:var(--s-xs) var(--s-sm); text-transform:uppercase; transition:all var(--t-fast); }
        .resources-panel__filter:hover { border-color:var(--c-primary); color:var(--c-text); }
        .resources-panel__filter--active { background:var(--c-primary-muted); border-color:rgba(var(--c-primary-rgb),.5); color:var(--c-primary); }
        .resources-panel__results { display:flex; flex-direction:column; gap:2px; max-height:220px; overflow-y:auto; }
        .resources-panel__no-results { color:var(--c-text-muted); font-size:.82rem; font-style:italic; margin:0; padding:var(--s-sm) 0; }
        .resources-panel__result { align-items:center; background:transparent; border:0; border-radius:var(--r-sm); color:var(--c-text); cursor:pointer; display:flex; font:inherit; font-size:.84rem; gap:var(--s-sm); padding:6px var(--s-sm); text-align:left; transition:background var(--t-fast); width:100%; }
        .resources-panel__result:hover { background:var(--c-primary-muted); }
        .resources-panel__result-name { flex:1; font-weight:500; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
        .resources-panel__result-type { color:var(--c-text-muted); font-size:.7rem; font-weight:600; text-transform:uppercase; }
        .resources-panel__selector-footer { border-top:1px solid var(--c-border); display:flex; justify-content:flex-end; margin-top:var(--s-sm); padding-top:var(--s-sm); }
        .resources-panel__close-selector { align-items:center; background:var(--c-surface-elevated); border:1px solid var(--c-border); border-radius:var(--r-sm); color:var(--c-text-secondary); cursor:pointer; display:flex; font:inherit; font-size:.78rem; gap:4px; padding:var(--s-xs) var(--s-sm); }
        .resources-panel__close-selector:hover { border-color:var(--c-primary); color:var(--c-primary); }
        @media (max-width:768px) { .resources-panel__item { grid-template-columns:minmax(0,1fr) auto; } .resources-panel__free { grid-column:1; } .resources-panel__cost { grid-column:2; grid-row:2; } .resources-panel__actions { grid-column:2; grid-row:1; } .resources-panel__remove,.resources-panel__edit { min-width:44px; min-height:44px; } }
      `}</style>
    </section>
  );
}
