import { AnimatedDetails } from './AnimatedDetails';
import { useCompactLibrary, focusLibraryPane } from './useLibraryLayout';
import { PageSearch } from '../../shared/ui/PageHeader';
import type { PricingStrength } from '../../shared/lib/strengthContributions';
import { useViewState } from '../../shared/hooks/viewSession';
import { lazy, Suspense, Fragment, useEffect, useEffectEvent, useLayoutEffect, useMemo, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Search, X } from 'lucide-react';
import { POWER_LIBRARY_INDEX, POWER_PROFILES, getCachedPowerProfile, loadPowerProfile, searchLibrary, type LibraryEntry } from '../../data/power-library';
import type { ICharacterPower, ICharacterPowerComponent } from '../../entities/types';
import { POWER_DEFS, MODIFIER_DEFS } from '../../entities/gameDataLoaders';
import { calculatePowerPricing } from '../../shared/lib/mathEngine';
import { validateRequiredPowerFields } from '../../shared/lib/validation';
import { useDialogFocus } from '../../shared/hooks/useDialogFocus';
import { createDefaultCharacter } from '../../entities/characterDefaults';
import { afflictionSummary, isAfflictionField } from '../../shared/lib/afflictionConfiguration';
import { NumberInput } from '../../shared/ui/NumberInput';
import { Tooltip } from '../../shared/ui/Tooltip';
import { ConfigurableFieldSelector } from '../power-builder/components/ConfigurableFieldSelector';
import { EffectReference } from '../power-builder/components/EffectReference';
import { EnhancedTargetEditor } from '../power-builder/components/EnhancedTargetEditor';
import { SenseTraitsEditor } from '../power-builder/components/SenseTraitsEditor';
import { SENSE_TRAITS } from '../../data/senseTraits';
import { useLocalizedData } from '../../shared/hooks/useLocalizedData';
import { resolveModifierDefinition } from '../../shared/lib/rulesCatalog';
import type { IPowerEffect } from '../../entities/types';
import { applyPowerTemplate, canApplyPowerTemplate } from './powerTemplateApplication';
import { instantiatePowerTemplate, needsEnhancedTarget } from './powerTemplateInstantiation';
import { libraryText, powerBookTitle, type PowerLibraryTarget, type PowerTemplate } from './types';
import './powerLibrary.css';
import './personalLibrary.css';
import { PowerCompositionPreview } from './PowerCompositionPreview';

interface Props {
  power?: ICharacterPower; target?: PowerLibraryTarget; strength: PricingStrength; costUnit: 'PP' | 'EP';
  onApply?: (recipe: ICharacterPower, useName: boolean) => void; onClose?: () => void;
  embedded?: boolean; onUse?: (recipe: ICharacterPower) => void; useDisabled?: boolean;
  strengthForPower?: (recipe: ICharacterPower) => PricingStrength;
}
const PersonalModelPicker = lazy(() => import('./PersonalModelPicker').then(module => ({ default: module.PersonalModelPicker })));
function LibraryEnhancedTraitEditor({ component, onChange }: { component: ICharacterPowerComponent; onChange: (values: Partial<ICharacterPowerComponent>) => void }) {
  const [character] = useState(createDefaultCharacter);
  return <EnhancedTargetEditor requireTarget component={component} character={character} onChange={onChange}/>;
}
export function PowerLibraryDialog({ power, target, strength, costUnit, onApply, onClose, embedded, onUse, useDisabled, strengthForPower }: Props) {
  const { t, i18n } = useTranslation();
  const language = i18n.resolvedLanguage ?? i18n.language;
  const effects = useLocalizedData(POWER_DEFS) as IPowerEffect[];
  const contentRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLElement>(null);
  const userNavigatedRef = useRef(false);
  const loadingTimerRef = useRef<number | null>(null);
  const request = useRef(0);
  const titleId = useId();
  useDialogFocus(contentRef, !embedded, () => onClose?.());
  const [source, setSource] = useState<'profiles' | 'models'>('profiles');
  const [query, setQuery] = useViewState('query', '', !!embedded);
  const [profile, setProfile] = useViewState('profile', '', !!embedded);
  const [recipe, setRecipe] = useViewState('recipe', '', !!embedded);
  const [selected, setSelected] = useState<PowerTemplate | null>(null);
  const [draft, setDraft] = useState<ICharacterPower | null>(null);
  const [useName, setUseName] = useState(false);
  const [status, setStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [pending, setPending] = useState<LibraryEntry | null>(null);
  const compact = useCompactLibrary();
  const results = useMemo(() => searchLibrary(POWER_LIBRARY_INDEX, query, profile, language), [query, profile, language]);
  const match = results.find(item => item.id === recipe);
  const active = match ?? (embedded && !compact ? results[0] : undefined);
  if (recipe && !match) setRecipe('');
  const ready = !!active && selected?.id === active.id;
  const clearLoadingTimer = () => {
    if (loadingTimerRef.current !== null) {
      window.clearTimeout(loadingTimerRef.current);
      loadingTimerRef.current = null;
    }
  };
  const select = async (entry: LibraryEntry) => {
    clearLoadingTimer();
    const cached = getCachedPowerProfile(entry.profileId);
    if (cached) {
      const template = cached.find(candidate => candidate.id === entry.id);
      if (template) {
        request.current++;
        setPending(entry);
        setSelected(template);
        setDraft(instantiatePowerTemplate(template, 1, language));
        setUseName(false);
        setStatus('idle');
        return;
      }
    }
    const serial = ++request.current;
    setPending(entry);
    loadingTimerRef.current = window.setTimeout(() => {
      if (request.current !== serial) return;
      loadingTimerRef.current = null;
      setStatus('loading');
      setSelected(null);
      setDraft(null);
    }, 120);
    try {
      const templates = await loadPowerProfile(entry.profileId);
      clearLoadingTimer();
      if (request.current !== serial) return;
      const template = templates.find(candidate => candidate.id === entry.id);
      if (!template) throw new Error('Missing template');
      setSelected(template); setDraft(instantiatePowerTemplate(template, 1, language));
      setUseName(false); setStatus('idle');
    } catch {
      clearLoadingTimer();
      if (request.current === serial) {
        setSelected(null);
        setDraft(null);
        setStatus('error');
        userNavigatedRef.current = false;
      }
    }
  };
  // Only load the effective selection. An obsolete request cannot restore a filtered-out power.
  const activeId = active?.id;
  const loadSelection = useEffectEvent(() => {
    if (active) void select(active);
    else {
      clearLoadingTimer();
      request.current++;
      setSelected(null);
      setDraft(null);
      setStatus('idle');
    }
  });
  useEffect(() => {
    loadSelection();
  }, [activeId]);
  useEffect(() => clearLoadingTimer, []);
  useLayoutEffect(() => {
    if (!selected || !userNavigatedRef.current) return;
    userNavigatedRef.current = false;
    if (previewRef.current) previewRef.current.scrollTop = 0;
  }, [selected]);
  const compatible = draft && (power && target ? canApplyPowerTemplate(power, draft, target) : true);
  const pricing = draft ? calculatePowerPricing(draft, POWER_DEFS, MODIFIER_DEFS, strengthForPower?.(draft) ?? strength) : null;
  const allComponents = draft ? [...draft.components, ...draft.alternateEffects.flatMap(ae => ae.components)] : [];
  const originalComponents = selected ? [...selected.components, ...(selected.alternateEffects ?? []).flatMap(ae => ae.components)] : [];
  const missingFields = allComponents.some((component, index) => {
    const original = originalComponents[index];
    return validateRequiredPowerFields(component, POWER_DEFS.find(effect => effect.id === component.effectId))
      || (original.chooseEnhancedTrait && needsEnhancedTarget(component))
      || original.choices?.some(choice => {
        const value = component.fieldValues?.[choice.id];
        return typeof value !== 'string' || !value.trim();
      })
      || (original.chooseSenses && (!component.senseTraits?.length || component.senseTraits.some(trait => {
        const definition = SENSE_TRAITS.find(item => item.id === trait.id);
        return !definition || (definition.requiresSense && !trait.senseType) || (definition.requiresDetail && !(trait.id === 'counters_concealment' && trait.ranks === 5) && !trait.detail?.trim());
      })));
  });
  const applied = compatible && draft && power && target ? applyPowerTemplate(power, draft, target, useName) : null;
  const finalPricing = applied ? calculatePowerPricing(applied, POWER_DEFS, MODIFIER_DEFS, draft ? strengthForPower?.(draft) ?? strength : strength) : null;
  const cost = (value: NonNullable<typeof pricing>) => costUnit === 'EP' ? value.equipmentTotal : value.total;
  const update = (id: string, values: Partial<ICharacterPowerComponent>) => setDraft(previous => previous && ({ ...previous,
    components: previous.components.map(component => component.id === id ? { ...component, ...values } : component),
    alternateEffects: previous.alternateEffects.map(ae => ({ ...ae, components: ae.components.map(component => component.id === id ? { ...component, ...values } : component) })),
  }));
  const targetName = !target || !power ? t('personalLibrary.profilesHelp') : target.kind === 'alternate'
    ? power.alternateEffects.find(ae => ae.id === target.alternateId)?.name || t('builder.addAlternate')
    : target.alternateId ? t('builder.addLinkedEffect') : power.components[0]?.id === target.componentId ? t('builder.baseEffect') : t('builder.addLinkedEffect');
  const apply = () => {
    if (!draft || !ready) return;
    const choices = allComponents.flatMap((component, index) => (originalComponents[index].choices ?? []).map(choice => {
      const value = component.fieldValues?.[choice.id];
      const option = choice.options?.find(item => item.value === value);
      return option || (!choice.options && typeof value === 'string' && value.trim())
        ? `${libraryText(choice.label, language)}: ${option ? libraryText(option.label, language) : String(value).trim()}` : '';
    })).filter(Boolean);
    const recipe = { ...draft, notes: [draft.notes, ...choices].join('\n') };
    if (embedded) onUse?.(recipe); else onApply?.(recipe, useName);
  };

  return <div className={embedded ? 'power-library-embedded' : 'power-library-overlay'} onClick={embedded ? undefined : onClose}>
    <div ref={contentRef} role={embedded ? undefined : 'dialog'} aria-modal={embedded ? undefined : true} aria-labelledby={embedded ? undefined : titleId} tabIndex={-1} className={`power-library-dialog ${active ? 'power-library-dialog--detail' : ''}`} onClick={event => event.stopPropagation()}>
      {!embedded && <header><div><h2 id={titleId}>{t('powerLibrary.title')}</h2><p>{t('powerLibrary.target', { name: targetName })}</p></div><button type="button" aria-label={t('builder.close')} onClick={onClose}><X size={20}/></button></header>}
      {!embedded && <nav className="personal-library-tabs" aria-label={t('personalLibrary.sources')}><button type="button" aria-pressed={source === 'profiles'} onClick={() => setSource('profiles')}>{t('personalLibrary.profiles')}</button><button type="button" aria-pressed={source === 'models'} onClick={() => setSource('models')}>{t('personalLibrary.models')}</button></nav>}
      {source === 'models' && power && target ? <Suspense fallback={<p>{t('common.loading')}</p>}><PersonalModelPicker power={power} target={target} strength={strength} strengthForPower={strengthForPower} costUnit={costUnit} onApply={(recipe, name) => onApply?.(recipe, name)}/></Suspense> : <>
      <div className="power-library-filters">
        {embedded ? <PageSearch value={query} onChange={setQuery} label={t('powerLibrary.search')} /> : <label className="power-library-search"><Search size={17}/><input value={query} placeholder={t('powerLibrary.search')} aria-label={t('powerLibrary.search')} onChange={event => setQuery(event.target.value)}/></label>}
        {embedded && profile && <button className="library-clear" type="button" onClick={() => { setQuery(''); setProfile(''); }}>{t('resources.clearFilters')}</button>}
        <select className="app-select" aria-label={t('powerLibrary.profile')} value={profile} onChange={event => setProfile(event.target.value)}><option value="">{t('powerLibrary.allProfiles')}</option>{POWER_PROFILES.filter(item => POWER_LIBRARY_INDEX.some(entry => entry.profileId === item.id)).map(item => <option value={item.id} key={item.id}>{libraryText(item.name, language)}</option>)}</select></div>
      <div className="power-library-workspace">
        <nav className="power-library-profiles" aria-label={t('powerLibrary.profile')}><button type="button" aria-pressed={!profile} onClick={() => setProfile('')}>{t('powerLibrary.allProfiles')}</button>{POWER_PROFILES.filter(item => POWER_LIBRARY_INDEX.some(entry => entry.profileId === item.id)).map(item => <button type="button" key={item.id} aria-pressed={item.id === profile} onClick={() => setProfile(item.id)}>{libraryText(item.name, language)}</button>)}</nav>
        <div className="power-library-results" aria-label={t('powerLibrary.results')}>
          <p className="power-library-count">{t('powerLibrary.count', { count: results.length })}</p>
          {results.map(entry => <button type="button" className="power-library-result" key={entry.id} aria-pressed={activeId === entry.id} onClick={event => {
            const sameItem = activeId === entry.id;
            if (sameItem && !compact) return;
            if (!sameItem) {
              userNavigatedRef.current = true;
              setRecipe(entry.id);
            }
            focusLibraryPane(event.currentTarget, false);
          }}><strong>{libraryText(entry.name, language)}</strong><small>{libraryText(POWER_PROFILES.find(item => item.id === entry.profileId)!.name, language)} · {libraryText(entry.section, language)} · p. {entry.page}{entry.referenceOnly ? ` · ${t('powerLibrary.referenceOnly')}` : ''}</small><span>{libraryText(entry.summary, language)}</span></button>)}
          {!results.length && <p>{t('powerLibrary.noResults')}</p>}
        </div>
        <section ref={previewRef} className="power-library-preview" aria-label={t('powerLibrary.preview')}>
          <button type="button" className="power-library-back" onClick={event => { focusLibraryPane(event.currentTarget, true); setRecipe(''); }}><ArrowLeft size={16}/>{t('powerLibrary.back')}</button>
          {active && status === 'loading' && <p role="status">{t('powerLibrary.loading')}</p>}
          {active && pending?.id === activeId && status === 'error' && <div role="alert"><p>{t('powerLibrary.loadError')}</p><button type="button" onClick={() => { if (pending) void select(pending); }}>{t('powerLibrary.retry')}</button></div>}
          {active && selected && draft && pricing && status !== 'error' ? <Fragment key={selected.id}>
            <h3>{libraryText(selected.name, language)}</h3><p>{libraryText(selected.summary, language)}</p><p className="power-library-source">{powerBookTitle(selected)} · p. {selected.page}{language.startsWith('pt') ? ` · ${selected.name.en}` : ''}</p>
            {selected.audit.discrepancy && <p role="note" className="power-library-discrepancy">{libraryText(selected.audit.discrepancy.reason, language)}</p>}
            {selected.ruleNote && <p role="note" className="power-library-source">{libraryText(selected.ruleNote, language)}</p>}
            {selected.requiresCharacterChanges && <p role="alert" className="power-library-discrepancy">{libraryText(selected.requiresCharacterChanges, language)}</p>}
            {selected.sourceFormula && <AnimatedDetails className="power-library-book-reference" summary={t('powerLibrary.sourceFormula')}><p>{selected.sourceFormula}</p></AnimatedDetails>}
            {allComponents.map((component, index) => {
              const definition = effects.find(effect => effect.id === component.effectId);
              const originalComponent = originalComponents[index];
              if (!definition) return null;
              return <article className="power-library-component" key={component.id}>
                <div className="power-library-component-header"><strong>{definition.name}</strong>{originalComponent.scalable ? <NumberInput value={originalComponent.modifierRanksOnly ? component.modifiers.find(modifier => originalComponent.scaledModifiers?.includes(modifier.modifierId))?.ranks ?? 1 : component.ranks / (originalComponent.rankMultiplier ?? 1)} min={1} onChange={ranks => update(component.id, { ranks: originalComponent.modifierRanksOnly ? 0 : ranks * (originalComponent.rankMultiplier ?? 1), ...(originalComponent.scaledSenseTraits ? { senseTraits: originalComponent.senseTraits?.map(trait => ({ ...trait, ranks: trait.ranks * ranks })) } : {}), modifiers: component.modifiers.map((modifier, modIndex) => originalComponent.scaledModifiers?.includes(modifier.modifierId) ? { ...modifier, ranks: originalComponent.modifiers[modIndex].ranks * ranks } : modifier) })} aria-label={`${t('builder.ranks')}: ${definition.name}`}/> : <span>{t('powerLibrary.fixedRanks', { count: component.ranks })}</span>}</div>
                <div className="power-library-modifiers">{component.modifiers.map((modifier, modifierIndex) => {
                  const resolved = resolveModifierDefinition(modifier, definition, MODIFIER_DEFS).definition;
                  const subtype = resolved?.subtypes?.find(item => item.id === modifier.options?.subtypeId);
                  return <Tooltip key={`${modifier.modifierId}-${modifierIndex}`} content={resolved?.i18n?.[language]?.description ?? resolved?.description ?? ''}><span tabIndex={0}>{resolved?.i18n?.[language]?.name ?? resolved?.name ?? modifier.modifierId}{modifier.ranks > 1 ? ` ${modifier.ranks}` : ''}{modifier.option ? ` (${modifier.option})` : ''}{subtype ? ` · ${subtype.i18n?.[language]?.label ?? subtype.label}` : ''}</span></Tooltip>;
                })}</div>
                {component.senseTraits?.length ? <ul className="power-library-purchases">{component.senseTraits.map((trait, traitIndex) => <li key={traitIndex}>{t(`powerLibrary.sense.${trait.id}`, { defaultValue: SENSE_TRAITS.find(item => item.id === trait.id)?.label ?? trait.id })} {trait.ranks}{trait.senseType ? ` · ${trait.senseType}` : ''}{trait.detail ? ` · ${trait.detail}` : ''}</li>)}</ul> : null}
                {afflictionSummary(component, key => t(key), definition, MODIFIER_DEFS).map((line, index) => <p className="power-library-field-value" key={`condition-${index}`}>{line}</p>)}
                {Object.entries(component.fieldValues ?? {}).filter(([id]) => !isAfflictionField(id) && !['enhancedAdvantageId', 'enhancedAdvantageSubtype', 'enhancedScope', 'enhancedExtraId', 'enhancedExtraTarget'].includes(id) && !originalComponent.choices?.some(choice => choice.id === id) && !(id === 'resistance' && component.modifiers.some(modifier => modifier.modifierId === 'alternate_resistance' && modifier.options?.subtypeId))).map(([id, value]) => {
                  const field = definition.configurableFields?.find(field => field.id === id);
                  const values = (Array.isArray(value) ? value : [value]).map(value => field?.options?.find(option => option.value === value)?.label ?? value);
                  return <p className="power-library-field-value" key={id}><strong>{field?.label ?? id}: </strong>{values.join(', ')}</p>;
                })}
                {definition.configurableFields?.some(field => field.required && !originalComponent.fieldValues?.[field.id]) && <ConfigurableFieldSelector fields={definition.configurableFields} values={component.fieldValues ?? {}} onChange={(id, value) => update(component.id, { fieldValues: { ...component.fieldValues, [id]: value } })} t={t}/>}
                {originalComponent.choices?.map(choice => <label className="power-library-choice compact-field" key={choice.id}><span>{libraryText(choice.label, language)}</span>{choice.options ? <select className="app-select" value={component.fieldValues?.[choice.id] as string ?? ''} onChange={event => update(component.id, { fieldValues: { ...component.fieldValues, [choice.id]: event.target.value } })}><option value="">{t('builder.selectOption')}</option>{choice.options.map(option => <option key={option.value} value={option.value}>{libraryText(option.label, language)}</option>)}</select> : <input className="app-input" value={component.fieldValues?.[choice.id] as string ?? ''} onChange={event => update(component.id, { fieldValues: { ...component.fieldValues, [choice.id]: event.target.value } })}/>}</label>)}
                {originalComponent.chooseEnhancedTrait && <>
                  <LibraryEnhancedTraitEditor component={component} onChange={values => update(component.id, values)}/>
                  {needsEnhancedTarget(component) && <p className="power-library-field-value">{t('powerLibrary.chooseTarget')}</p>}
                </>}
                {component.fieldValues?.enhancedScope === 'manual' && component.variableCostOption?.startsWith('Enhanced Extra') &&
                  <p className="power-library-field-value">{t('powerLibrary.manualExtra')}</p>}
                {originalComponent.triggerText && <p className="power-library-field-value">
                  {t('builder.trigger')}: {libraryText(originalComponent.triggerText, language)}
                </p>}
                {originalComponent.chooseSenses && <SenseTraitsEditor storedRanks={component.ranks} traits={component.senseTraits ?? []} onChange={(senseTraits, ranks) => update(component.id, { senseTraits, ranks: senseTraits.length ? ranks : 0 })}/>}
                <AnimatedDetails summary={t('powerLibrary.effectInfo')}><EffectReference effect={definition} component={component} t={t}/></AnimatedDetails>
              </article>;
            })}
            {embedded && allComponents.length > 0 && <AnimatedDetails className="personal-alternate" summary={t('personalLibrary.fullReference')}><PowerCompositionPreview power={draft} strength={strengthForPower?.(draft) ?? strength} costUnit={costUnit}/></AnimatedDetails>}
            {draft.alternateEffects.length > 0 && <p>{t('powerLibrary.includesAlternates', { count: draft.alternateEffects.length })}</p>}
            {!embedded && <><label className="power-library-name-option"><input className="app-checkbox" type="checkbox" checked={useName} onChange={event => setUseName(event.target.checked)}/>{t('powerLibrary.useName')}</label>
            <p className="power-library-impact">{t(draft.alternateEffects.length ? 'powerLibrary.replaceArray' : target?.kind === 'alternate' ? 'powerLibrary.replaceAlternate' : 'powerLibrary.replaceComponent')}</p></>}
            {!compatible && <p role="alert">{t('powerLibrary.incompatible')}</p>}
            {missingFields && <p role="status">{t('powerLibrary.requiredChoices')}</p>}
            <footer><div>{allComponents.length ? <><strong>{cost(pricing)} {costUnit}</strong>{finalPricing && <small>{t('powerLibrary.resultTotal', { cost: cost(finalPricing), unit: costUnit })}</small>}</> : <span>{t('powerLibrary.openCompositionCost')}</span>}</div><button type="button" className="power-library-apply" disabled={!ready || useDisabled || !compatible || missingFields || pricing.diagnostics.length > 0 || !!selected.requiresCharacterChanges} onClick={apply}>{t(embedded ? 'personalLibrary.useCharacter' : draft.alternateEffects.length ? 'powerLibrary.applyArray' : 'powerLibrary.apply')}</button></footer>
          </Fragment> : !active && status === 'idle' && <p>{t(results.length ? 'powerLibrary.choose' : 'powerLibrary.noResults')}</p>}
        </section>
      </div>
      </>}
    </div>
  </div>;
}
