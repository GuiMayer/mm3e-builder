import { useSheetCharacters, useSheetResources } from '../../store/sheetScope';
import { BuilderHeader } from './components/BuilderHeader';
import { BuilderFooter } from './components/BuilderFooter';
import { MainEffectCard } from './components/MainEffectCard';
import { BuilderMetadata } from './components/BuilderMetadata';
import { useComponentEditing } from './hooks/useComponentEditing';
import { useDescriptors } from './hooks/useDescriptors';
import { formatDiagnostic } from '../../shared/lib/formatDiagnostic';
import { InfoDialog } from '../../shared/ui/InfoDialog';
import {
  getResourceCharacter,
  getResourceAttackBonus,
  type ResourceBuilderContext,
} from '../../shared/lib/resourceContext';
import { getResourcePowerWarnings } from '../../shared/lib/resourceWarnings';
import { lazy, useEffect, useLayoutEffect, Suspense, useState, useMemo, useCallback, useId, useRef } from 'react';
import { PowerStructure } from './PowerStructure';
import { useStructuredBuilder, useCompactBuilder } from './hooks/useStructuredBuilder';
import { DndContext, DragOverlay, type Announcements } from '@dnd-kit/core';
import type { ICharacterPower, IModifierDef, ICharacterPowerComponent, IPowerEffect } from '../../entities/types';
import { getCharacterStrength } from '../../shared/lib/componentRanks';
import { SKILL_DEFS, POWER_DEFS, MODIFIER_DEFS } from '../../entities/gameDataLoaders';
import { EffectPalette, type PaletteTab } from './EffectPalette';
import { AltEffectCard } from './AltEffectCard';
import { usePowerDragAndDrop } from './hooks/usePowerDragAndDrop';
import { usePowerCostCalculation } from './hooks/usePowerCostCalculation';
import { MobileModifierDrawer } from './components/MobileModifierDrawer';
import { MobileFold, MobilePowerRail } from './components/MobilePowerRail';
import { useMobileDrawer } from './hooks/useMobileDrawer';
import { useDialogFocus } from '../../shared/hooks/useDialogFocus';
import { Pencil, X, Plus, Info, AlertTriangle } from 'lucide-react';
import { useLocalizedData } from '../../shared/hooks/useLocalizedData';
import { useTranslation } from 'react-i18next';
import { Button } from '../../shared/ui/Button';
import { useAppDialog } from '../../shared/ui/appDialogContext';
import { useActiveCharacter } from '../../shared/hooks/useActiveCharacter';
import { getLibraryRecipeStrength } from '../power-library/libraryPricing';
import { createDefaultCharacter } from '../../entities/characterDefaults';
import { BudgetPreview } from './components/BudgetPreview';
import type { BudgetEditTarget } from './budgetProjection';
import { useAppStore } from '../../store/appStore';
import { BuilderRules } from '../../shared/hooks/useValidationRules';
import { getActiveValidationRules } from '../../shared/lib/validationRules';
import { containsVariable } from '../../shared/lib/powerUsage';
import type { PricingStrength } from '../../shared/lib/strengthContributions';
import { PowerNotesTextarea } from './components/PowerNotesTextarea';
import type { PowerLibraryTarget } from '../power-library/types';
import { applyPowerTemplate } from '../power-library/powerTemplateApplication';
import { validatePowerForSave } from '../../shared/lib/semanticValidation';
import { getBlockingPowerSaveIssues } from './powerSavePolicy';
import {
  collectModifierDefinitions,
  createPowerDraft,
  findModifierIncompatibilities,
  getPaletteContext,
  completedPower,
} from './powerBuilderModel';
import './powerBuilderOverlay.css';

interface Props {
  initialComponentId?: string;
  isNewPower?: boolean;
  existingPower?: ICharacterPower;
  sourceCharacterId?: string | null;
  onSave: (power: ICharacterPower) => void;
  onClose: () => void;
  /** When true, hides the Removable modifier from the palette and badge UI. */
  equipmentMode?: boolean;
  resourceContext?: ResourceBuilderContext;
  saveError?: string | null;
  /** Authoring a reusable composition without writing to a character. */
  templateMode?: boolean;
  /** Isolated character context for creation recipes, without adding a temporary tab. */
  draftCharacter?: import('../../entities/types').ICharacter;
  variableContext?: { name: string; scope?: string; budget: number; strength?: PricingStrength; onApply?: (power: ICharacterPower) => boolean };
}

const NON_BLOCKING_APPLICABILITY_KEYS = new Set([
  'diagnostic.affectsOthers',
  'diagnostic.reaction',
  'diagnostic.trigger',
  'diagnostic.triggered',
  'diagnostic.powerSpecific',
]);

const PowerLibraryDialog = lazy(() => import('../power-library/PowerLibraryDialog').then(module => ({ default: module.PowerLibraryDialog })));

export function PowerBuilderOverlay({ existingPower, initialComponentId, isNewPower, sourceCharacterId, onSave, onClose, equipmentMode, resourceContext, saveError, templateMode, draftCharacter, variableContext }: Props) {
  const associationReviewIds = useMemo(() => {
    const components = !isNewPower && existingPower
      ? [...existingPower.components, ...existingPower.alternateEffects.flatMap(alternate => alternate.components)]
      : [];
    return new Set(components
      .filter(component => component.effectId === 'enhanced-trait' && !component.enhancedTarget)
      .map(component => component.id));
  }, [existingPower, isNewPower]);
  const { t, i18n } = useTranslation();
  const dialog = useAppDialog();
  const isMobile = useCompactBuilder();
  const desktop = useStructuredBuilder();
  const structured = desktop || isMobile;
  const [showStructure, setShowStructure] = useState(false);
  const [showCost, setShowCost] = useState(false);
  const workspace = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const powerDefs = useLocalizedData(POWER_DEFS) as IPowerEffect[];
  const modifierDefs = useLocalizedData(MODIFIER_DEFS) as IModifierDef[];

  // Read character and validation rules from stores
  const active = useActiveCharacter();
  const resources = useSheetResources(state => state.resources);
  const [originId] = useState(() => sourceCharacterId ?? active.characterId);
  const origin = useSheetCharacters(state => state.tabs.find(tab => tab.id === originId)?.character);
  const [initialCharacter] = useState(() => templateMode ? createDefaultCharacter() : active.character);
  const activeCharacter = draftCharacter ?? (templateMode ? initialCharacter : origin ?? initialCharacter);
  const budgetTarget = useMemo<BudgetEditTarget>(() => resourceContext
    ? { kind: 'resource', target: { resourceId: resourceContext.resource.id, kind: resourceContext.kind, powerId: resourceContext.effectId } }
    : { kind: equipmentMode ? 'equipment' : 'power', powerId: isNewPower ? undefined : existingPower?.id }, [resourceContext, equipmentMode, existingPower?.id, isNewPower]);
  const character = useMemo(() => resourceContext ? getResourceCharacter(activeCharacter, resourceContext.resource) : activeCharacter, [activeCharacter, resourceContext]);
  const powerLevel = character.header.powerLevel;
  const isHQEffect = resourceContext?.kind === 'headquarters-effect';
  const costUnit = equipmentMode && !isHQEffect ? 'EP' : 'PP';
  const defaults = useAppStore(s => s.validationRules);
  const ruleSource = templateMode || (resourceContext && !sourceCharacterId) ? defaults : activeCharacter.validationRules ?? defaults;
  const validationRules = useMemo(() => getActiveValidationRules(ruleSource), [ruleSource]);

  // Build initial state — if existing power has legacy format, migration handles it at store level
  const [power, setPower] = useState<ICharacterPower>(() =>
    createPowerDraft(existingPower)
  );
  const [originalPower] = useState(power);
  const cleanPower = useMemo(() => completedPower(power), [power]);
  const [paletteTab, setPaletteTab] = useState<PaletteTab>('extras');
  const [scrollPositions] = useState(() => new Map<string, number>());
  const descriptorEditor = useDescriptors(power, setPower);

  const [paletteFilter, setPaletteFilter] = useState('');
  const [paletteCollapsed, setPaletteCollapsed] = useState(false);
  const paletteState = {
    filter: paletteFilter, tab: paletteTab, setActiveTab: setPaletteTab, scrollPositions,
    onFilterChange: (value: string) => { scrollPositions.clear(); setPaletteFilter(value); },
  };
  const {
    activeComponentId, activeAEComponentId, expandedAEId, currentAE, selectedId,
    setActiveComponentId, setActiveAEComponentId, setExpandedAEId, selectComponent,
    addComponent, removeComponent, updateComponent, editComponent, addModifier,
    addAlternateEffect, updateAlternateEffect, addAEComponent, removeAlternateComponent,
    deleteAlternate, handleAddModifierFromPalette, undo, setUndo,
  } = useComponentEditing({ power, setPower, powerDefs, modifierDefs, equipmentMode, initialComponentId });

  const [effectModalPower, setEffectModalPower] = useState<IPowerEffect | null>(null);
  const [libraryTarget, setLibraryTarget] = useState<PowerLibraryTarget | null>(null);
  const activationSelectRef = useRef<HTMLSelectElement>(null);
  const removableSelectRef = useRef<HTMLSelectElement>(null);
  const [highlightedGlobal, setHighlightedGlobal] = useState<'activation' | 'removable' | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const focusTimerRef = useRef<number | null>(null);
  useEffect(() => () => {
    if (highlightTimerRef.current !== null) window.clearTimeout(highlightTimerRef.current);
    if (focusTimerRef.current !== null) window.clearTimeout(focusTimerRef.current);
  }, []);


  // Mobile drawer state
  const { isOpen: drawerOpen, height: drawerHeight, openDrawer, closeDrawer, setHeight: setDrawerHeight } = useMobileDrawer();

  // All modifier defs (general + power-specific merged for lookup)
  // Includes extras/flaws from AE components so the palette is correct
  // when editing an AE with a different effect than the main power.
  const allModDefs = useMemo(
    () => collectModifierDefinitions(power, powerDefs, modifierDefs),
    [modifierDefs, power, powerDefs]
  );

  // Detect modifier incompatibilities for all components
  const modifierIncompatibilities = useMemo(
    () => validationRules.enforceIncompatibleModifiers ? findModifierIncompatibilities(power, powerDefs, modifierDefs) : {},
    [power, powerDefs, modifierDefs, validationRules.enforceIncompatibleModifiers]
  );

  // Use cost calculation hook
  const costs = usePowerCostCalculation({
    power,
    powerDefs,
    modifierDefs,
    powerLevel,
    validationRules,
    character,
    attackBonusOverride: resourceContext ? getResourceAttackBonus(resourceContext.resource, power) : undefined,
    pricingStrengthOverride: variableContext?.strength,
  });
  const { pricing, componentCosts, mainCost, adjustedArrayCost, totalCost, equipmentEPCost, aeCosts, aeValidations,
    plViolation, pricingDiagnostics, strengthForBranch, removableDiscount } = costs;
  const semanticWarnings = useMemo(
    () => validatePowerForSave(power, validationRules, {
      powerDefs,
      modifierDefs,
      character,
      skillDefs: SKILL_DEFS,
      language: i18n.language,
    }).filter((validationIssue) => (validationIssue.severity === 'warning' || validationIssue.messageKey === 'diagnostic.permanentArray'
      || NON_BLOCKING_APPLICABILITY_KEYS.has(validationIssue.messageKey ?? ''))
      && !(variableContext && validationIssue.path === 'components' && validationIssue.messageKey?.startsWith('diagnostic.linked'))),
    [modifierDefs, power, powerDefs, validationRules, character, i18n.language, variableContext]
  );
  const resourceWarnings = resourceContext ? getResourcePowerWarnings(resourceContext.resource, power, character, powerDefs, allModDefs, validationRules) : [];

  // Palette context: when an AE is expanded, palette serves that AE's active component
  const paletteContext = useMemo(
    () =>
      getPaletteContext(
        power,
        powerDefs,
        activeComponentId,
        expandedAEId,
        activeAEComponentId
      ),
    [power, powerDefs, activeComponentId, expandedAEId, activeAEComponentId]
  );
  const paletteSelectedEffect = paletteContext.selectedEffect;
  const rankRange = paletteSelectedEffect?.range === 'rank'
    && !(paletteSelectedEffect.id === 'teleport' && paletteContext.component?.modifiers.some(m => m.modifierId === 'attack'));

  const paletteContextName = useMemo(() => {
    if (expandedAEId === null) return null;
    const ae = power.alternateEffects.find((a) => a.id === expandedAEId);
    if (!ae) return null;
    const compId = activeAEComponentId[expandedAEId] ?? ae.components[0]?.id;
    const compIdx = ae.components.findIndex((c) => c.id === compId);
    return `${ae.name || 'AE'} · Comp. ${compIdx + 1}`;
  }, [expandedAEId, power.alternateEffects, activeAEComponentId]);

  const togglePalette = useCallback(() => setPaletteCollapsed((value) => !value), []);

  const focusPowerModifier = useCallback((modifier: 'activation' | 'removable') => {
    if (isMobile) closeDrawer();
    if (highlightTimerRef.current !== null) window.clearTimeout(highlightTimerRef.current);
    if (focusTimerRef.current !== null) window.clearTimeout(focusTimerRef.current);
    setHighlightedGlobal(modifier);
    highlightTimerRef.current = window.setTimeout(() => {
      highlightTimerRef.current = null;
      setHighlightedGlobal(null);
    }, 1200);
    const performFocus = () => {
      const target = modifier === 'activation' ? activationSelectRef.current : removableSelectRef.current;
      if (!target) return;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      target.scrollIntoView({ block: 'center', behavior: reduced ? 'instant' : 'smooth' });
      target.focus({ preventScroll: true });
    };
    if (isMobile) {
      focusTimerRef.current = window.setTimeout(() => {
        focusTimerRef.current = null;
        performFocus();
      }, 60);
    } else {
      requestAnimationFrame(performFocus);
    }
  }, [closeDrawer, isMobile]);

  const focusBySelectors = useCallback((selectors: string[]) => {
    if (isMobile) closeDrawer();
    if (focusTimerRef.current !== null) window.clearTimeout(focusTimerRef.current);
    const performFocus = () => {
      const root = overlayRef.current;
      if (!root) return;
      let target: HTMLElement | null = null;
      for (const selector of selectors) {
        const candidate = root.querySelector<HTMLElement>(selector);
        if (candidate) {
          target = candidate;
          break;
        }
      }
      if (!target) return;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      target.scrollIntoView({ block: 'center', behavior: reduced ? 'instant' : 'smooth' });
      if (target.matches('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')) {
        target.focus({ preventScroll: true });
      }
    };
    if (isMobile) {
      focusTimerRef.current = window.setTimeout(() => {
        focusTimerRef.current = null;
        performFocus();
      }, 60);
    } else {
      requestAnimationFrame(performFocus);
    }
  }, [closeDrawer, isMobile]);

  const focusLinkedEffect = useCallback(() => {
    focusBySelectors(['.build-add-comp-btn', '.power-structure button']);
  }, [focusBySelectors]);

  const focusAlternateEffects = useCallback(() => {
    focusBySelectors(['.ae-section button', '.ae-section']);
  }, [focusBySelectors]);

  // Selected target for the mobile palette action
  const fabContextLabel = paletteContext.fabLabel;
  // Use drag-and-drop hook
  const { sensors, activeId, activeDrag, collisionDetection, handleDragStart, handleDragEnd, handleDragCancel } = usePowerDragAndDrop({
    powerDefs, modifierDefs,
    onDropToComponent: (id, modifierId, specific) => {
      selectComponent(id, null);
      addModifier(id, modifierId, specific);
    },
    onDropToAEComponent: (aeId, id, modifierId, specific) => {
      selectComponent(id, aeId);
      addModifier(id, modifierId, specific, aeId);
    },
  });

  async function handleSave(apply = false) {
    if (!cleanPower.components.length) {
      await dialog.alert({ title: t('builder.title'), message: t('builder.noEffectError') });
      return;
    }
    const unfinished: string[] = [];
    const checkRows = (rows: ICharacterPowerComponent[], name: string) => {
      rows.forEach((row, index) => {
        if (!row.effectId) unfinished.push(name + ' · ' + t('builder.componentNumber', { n: index + 1 }));
      });
    };
    checkRows(power.components, t('builder.baseEffect'));
    power.alternateEffects.forEach((ae, index) => {
      const name = ae.name || 'AE ' + (index + 1);
      if (!ae.components.some(row => row.effectId)) unfinished.push(name);
      else checkRows(ae.components, name);
    });
    if (unfinished.length && !await dialog.confirm({
      title: t('builder.incomplete'), message: t('builder.skipItems', { items: unfinished.join(', ') }),
      cancelLabel: t('builder.keepEditing'), confirmLabel: t('builder.saveWithout'), danger: true,
    })) return;
    if (apply && variableContext && containsVariable(cleanPower)) {
      await dialog.alert({ title: t('variableReserve.title'), message: t('variableReserve.nested') });
      return;
    }

    const saveIssues = getBlockingPowerSaveIssues(cleanPower, validationRules, {
      powerDefs,
      modifierDefs,
      character,
      skillDefs: SKILL_DEFS,
    });

    if (saveIssues.length > 0) {
      const firstIssue = saveIssues[0];
      await dialog.alert({ title: t('builder.title'), message: `${firstIssue.path}: ${firstIssue.message}`, messageDiagnostic: { ...firstIssue, messageKey: 'errors.validationError', params: { field: firstIssue.path }, nested: firstIssue } });
      return;
    }

    // Validate alternate effects against main cost
    const invalidAEs = aeValidations
      .map((v, i) => ({ ...v, ae: power.alternateEffects[i] }))
      .filter((v) => !v.valid && v.ae.components.some((c) => c.effectId !== ''));

    if (invalidAEs.length > 0) {
      const names = invalidAEs.map((v, index) => v.ae.name || `AE ${index + 1}`).join(', ');
      const confirmed = await dialog.confirm({
        title: t('builder.title'),
        message: t('builder.saveInvalidAEsConfirm', { count: invalidAEs.length, cap: mainCost, names }),
        confirmLabel: t('common.save'),
      });
      if (!confirmed) return;
    }

    if (!templateMode && !resourceContext && !origin) return;
    if (apply && variableContext?.onApply) {
      if (!variableContext.onApply(cleanPower)) {
        await dialog.alert({ title: t('variableReserve.title'), message: t('variableReserve.invalid') });
      }
      return;
    }
    onSave(cleanPower);
  }

  const activeMod = activeDrag?.modifier;
  async function requestClose() {
    const pendingText = descriptorEditor.hasPendingText;
    if ((pendingText || JSON.stringify(originalPower) !== JSON.stringify(power)) && !await dialog.confirm({
      title: t('builder.discardTitle'), message: t('builder.discardBody'),
      cancelLabel: t('builder.keepEditing'), confirmLabel: t('builder.discard'), danger: true,
    })) return;
    onClose();
  }
  useDialogFocus(overlayRef, true, requestClose, !activeId);
  const hasEffect = power.components.some((c) => c.effectId !== '');
  useLayoutEffect(() => {
    if (!isMobile) return;
    const root = overlayRef.current;
    const viewport = window.visualViewport;
    function fitEditor() {
      const height = viewport?.height ?? window.innerHeight;
      if (height < 560 && document.activeElement?.matches('input,textarea,select,[contenteditable=true]')) {
        setShowCost(false);
      }
      if (root && viewport?.scale === 1) {
        root.style.maxHeight = height + 'px';
        root.style.top = viewport.offsetTop + 'px';
      }
    }
    fitEditor();
    root?.addEventListener('focusin', fitEditor);
    viewport?.addEventListener('resize', fitEditor);
    viewport?.addEventListener('scroll', fitEditor);
    window.addEventListener('resize', fitEditor);
    return () => {
      root?.removeEventListener('focusin', fitEditor);
      viewport?.removeEventListener('resize', fitEditor);
      viewport?.removeEventListener('scroll', fitEditor);
      window.removeEventListener('resize', fitEditor);
      root?.style.removeProperty('max-height');
      root?.style.removeProperty('top');
    };
  }, [isMobile]);

  const mobileScroll = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const el = workspace.current;
    if (!el || !structured) return;
    el.scrollTop = mobileScroll.current.get(selectedId) ?? 0;
    const positions = mobileScroll.current;
    const remember = () => positions.set(selectedId, el.scrollTop);
    el.addEventListener('scroll', remember);
    return () => el.removeEventListener('scroll', remember);
  }, [structured, isMobile, selectedId, expandedAEId]);

  const dynamicControl = power.alternateEffects.some(ae => ae.dynamic) && (
      <label className="applied-mod-checkbox" title={t('builder.dynamicBaseTooltip')}>
        <input
          className="app-checkbox"
          type="checkbox"
          checked={power.baseDynamic === true}
          onChange={(e) => setPower((current) => ({
            ...current,
            baseDynamic: e.target.checked,
          }))}
        />
        {t('builder.dynamicBase')}
      </label>
  );
  const announcements = useMemo<Announcements>(() => ({
    onDragStart: ({ active }) => t('builder.dragStarted', { name: active.data.current?.modifier?.name ?? '' }),
    onDragOver: ({ over }) => over ? t('builder.dragOver', { name: over.data.current?.label ?? '' }) : t('builder.dragOutside'),
    onDragEnd: ({ over }) => t(over ? 'builder.dragAdded' : 'builder.dragCancelled', { name: over?.data.current?.label ?? '' }),
    onDragCancel: () => t('builder.dragCancelled'),
  }), [t]);

  const structure = <PowerStructure power={power} effects={powerDefs} pricing={pricing}
    unit={costUnit} variable={!!variableContext} validations={aeValidations} remembered={activeAEComponentId}
    selected={selectedId} alternateId={expandedAEId}
    onSelect={(id, parent) => { selectComponent(id, parent); closeDrawer(); }}
    onAdd={() => { addComponent(); closeDrawer(); }}
    onAddAlternate={() => { addAlternateEffect(); closeDrawer(); }} dynamicControl={dynamicControl} />;
  const showDeflectHint = validationRules.enforcePLLimits && [power, ...power.alternateEffects]
    .some(branch => branch.components.some(c => c.effectId === 'deflect'));
  const hasWarnings = showDeflectHint || saveError || resourceWarnings.length || plViolation || semanticWarnings.length
    || pricingDiagnostics.length || aeValidations.some(item => !item.valid);
  const modifierEditor = { allModDefs, genericModifierDefs: modifierDefs, modifierIncompatibilities, onEditComponent: editComponent, costUnit: (costUnit === 'EP' ? 'EP' : 'PP') as 'PP' | 'EP' };
  return (
    <BuilderRules.Provider value={validationRules}>
    <div ref={overlayRef} className="builder-overlay" data-structured={desktop || undefined} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} data-history-shortcuts-disabled>
      <DndContext sensors={sensors} collisionDetection={collisionDetection} onDragStart={handleDragStart} onDragEnd={handleDragEnd} onDragCancel={handleDragCancel} accessibility={{ announcements, screenReaderInstructions: { draggable: t('builder.dragInstructions') } }}>
        <BuilderHeader titleId={titleId} variableContext={variableContext} hasEffect={hasEffect}
          totalCost={totalCost} handleSave={handleSave} requestClose={requestClose} />

        {isMobile && <MobilePowerRail
          components={currentAE?.components ?? power.components} effects={powerDefs}
          selected={selectedId} count={power.alternateEffects.length}
          branch={currentAE ? currentAE.name || 'AE' : t(variableContext ? 'builder.component' : 'builder.baseEffects')}
          variable={!!variableContext && !currentAE}
          openStructure={() => { setShowStructure(true); openDrawer('full'); }}
          select={id => selectComponent(id, expandedAEId)}
          add={() => currentAE ? addAEComponent(currentAE.id) : addComponent()}
        />}
        <div className="builder-body">
          {/* Sidebar: Modifier Palette (Desktop) */}
          {!isMobile && <div className="builder-palette-desktop">
            {structured && !paletteCollapsed && <h3>{t('builder.modifierPanel')}</h3>}
            <EffectPalette
              {...paletteState}
              selectedEffect={paletteSelectedEffect} rankRange={rankRange}
              onAddModifier={handleAddModifierFromPalette}
              collapsed={paletteCollapsed}
              onToggleCollapse={togglePalette}
              contextName={paletteContextName ?? paletteSelectedEffect?.name}
              equipmentMode={equipmentMode}
              onFocusPowerModifier={focusPowerModifier}
              onFocusLinkedEffect={focusLinkedEffect}
              onFocusAlternateEffects={focusAlternateEffects}
            />
          </div>}

          {/* Main: Build Workspace */}
          <div className="builder-workspace" ref={workspace}>
            <BuilderMetadata power={power} setPower={setPower} descriptorEditor={descriptorEditor}
              costUnit={costUnit} equipmentMode={equipmentMode} removableDiscount={removableDiscount}
              adjustedArrayCost={adjustedArrayCost} isMobile={isMobile}
              activationSelectRef={activationSelectRef} removableSelectRef={removableSelectRef}
              highlightedGlobal={highlightedGlobal} />
            {desktop && <div className="builder-path">
              <span>{power.name || t('powers.unnamed')}</span>
              <span aria-hidden="true">›</span>
              <strong>{currentAE?.name || paletteContext.selectedEffect?.name || t('builder.selectEffect')}</strong>
            </div>}
            {(!structured || !currentAE) && <div className="build-section">
              {!structured && <div className="build-section-header">
                <label className="build-label">{t('builder.component')}</label>
                <button className="build-add-comp-btn" onClick={addComponent}>
                  <Plus size={12} /> {t(variableContext ? 'builder.addComponent' : 'builder.addLinkedEffect')}
                </button>
              </div>}
              {!hasEffect && (
                <p className="builder-draft-guidance" role="status">
                  <Info size={14} /> {t('builder.selectEffectToStart')}
                </p>
              )}
              {!structured && !variableContext && hasEffect && power.components.length === 1 && (
                <p className="builder-relationship-hint">{t('builder.linkedEffectHint')}</p>
              )}

              {power.components.map((comp, idx) => {
                const isActive = comp.id === activeComponentId;
                if (structured && !isActive) return null;
                return <MainEffectCard key={comp.id} comp={comp} idx={idx}
                  attackProfiles={costs.attackProfiles} costInfo={componentCosts[idx]} costUnit={costUnit} character={character}
                  powerDefs={powerDefs} modifierEditor={modifierEditor} isActive={isActive}
                  isMobile={isMobile} activeId={activeId} reviewAssociation={associationReviewIds.has(comp.id)}
                  hasAlternates={power.alternateEffects.length > 0} canRemove={power.components.length > 1}
                  variable={!!variableContext} setLibraryTarget={setLibraryTarget} setEffectModalPower={setEffectModalPower}
                  onSelect={() => selectComponent(comp.id, null)} onRemove={() => removeComponent(comp.id)}
                  onUpdate={fields => updateComponent(comp.id, fields)} />;
              })}
            </div>}

            <MobileFold mobile={isMobile} label={<><Pencil size={15} />{t('builder.notes')}{currentAE && ' · ' + (power.name || t('powers.unnamed'))}</>}>
            <div className="build-section builder-power-notes">
              <label className="build-label">{structured && currentAE && (power.name || t('powers.unnamed')) + ' · '}{t('builder.notes')}</label>
              <PowerNotesTextarea
                className="build-textarea"
                value={power.notes}
                onChange={(e) => setPower((p) => ({ ...p, notes: e.target.value }))}
                placeholder={t('builder.notesPlaceholder')}
                rows={2}
              />
            </div>
            </MobileFold>

            {/* Alternate Effects Section */}
            {(!structured || currentAE) && <div className="build-section ae-section">
              <div className="ae-section-header">
                <label className="build-label">{t('builder.alternateEffects')}</label>
                {mainCost > 0 && (
                  <span className="ae-cap-badge">{t('builder.capLabel', { cap: mainCost, unit: costUnit })}</span>
                )}
              </div>
              {mainCost > 0 && (
                <div className="ae-rules-note">
                  <Info size={11} /> {t('builder.altRuleNote')}
                </div>
              )}
              {power.alternateEffects.length === 0 && (
                <p className="builder-relationship-hint">{t('builder.alternateEffectHint')}</p>
              )}
              {!structured && dynamicControl}
              {power.alternateEffects.map((ae, aeIdx) => (!structured || ae.id === expandedAEId) && (
                <AltEffectCard
                  attackProfiles={costs.attackProfiles}
                  associationReviewIds={associationReviewIds}
                  character={character}
                  strength={strengthForBranch(ae.components)}
                  key={ae.id}
                  ae={ae}
                  aeIdx={aeIdx}
                  cost={aeCosts[aeIdx] ?? 0}
                  cap={mainCost}
                  validation={aeValidations[aeIdx] ?? { valid: true, overageBy: 0 }}
                  singleEditor={structured}
                  mobile={isMobile}
                  isExpanded={expandedAEId === ae.id}
                  onToggleExpand={() => setExpandedAEId((prev) => prev === ae.id ? null : ae.id)}
                  activeCompId={activeAEComponentId[ae.id] ?? ae.components[0]?.id ?? ''}
                  onSetActiveComp={(compId) => setActiveAEComponentId((prev) => ({ ...prev, [ae.id]: compId }))}
                  allEffects={powerDefs}
                  {...modifierEditor}

                  activeId={activeId}
                  onUpdateAE={(update) => updateAlternateEffect(ae.id, update)}
                  onRemoveAE={() => deleteAlternate(aeIdx)}
                  onAddComponent={() => addAEComponent(ae.id)}
                  onRemoveComponent={(id) => removeAlternateComponent(ae, id)}
                  onUpdateComponent={(id, update) => updateComponent(id, update, ae.id)}
                  onInfoClick={setEffectModalPower}
                  onOpenLibrary={setLibraryTarget}
                  t={t}
                />
              ))}
              {!structured && <Button variant="secondary" size="sm" onClick={addAlternateEffect}>
                <Plus size={13} /> {t('builder.addAlternate')}
              </Button>}
            </div>}
          </div>
          {desktop && structure}
        </div>

        {undo && <div className="builder-undo">
          <span role="status">{t('builder.removed', { name: undo.name })}</span>
          <button type="button" onClick={() => { undo.restore(); setUndo(null); }}>{t('menu.undo')}</button>
          <button type="button" aria-label={t('common.close')} onClick={() => setUndo(null)}><X size={16} /></button>
        </div>}
        <BuilderFooter power={power} powerDefs={powerDefs} costs={costs} costUnit={costUnit}
          showCost={showCost} setShowCost={setShowCost} hasWarnings={!!hasWarnings}
          isMobile={isMobile} isHQEffect={isHQEffect} structured={structured} hasEffect={hasEffect}
          equipmentMode={equipmentMode} saveError={saveError} variable={!!variableContext}
          fabContextLabel={fabContextLabel} onOpenModifiers={() => { setShowStructure(false); openDrawer('full'); }}>
          {variableContext && <div className="pl-violation-banner resource-context-banner">
            <Info size={13} />
            <span>{t('traits.allocationPool', { cost: totalCost, budget: variableContext.budget })}{variableContext.scope ? ` · ${variableContext.scope}` : ''}</span>
          </div>}
          {hasEffect && !templateMode && <BudgetPreview characterId={originId} target={budgetTarget} power={cleanPower} rules={validationRules} />}
          {!isMobile && saveError && <div role="alert" className="pl-violation-banner">{t(saveError)}</div>}
          {resourceContext && <div className="pl-violation-banner resource-context-banner">
            <Info size={13} /><span>{t('resources.builder.context', { name: resourceContext.resource.name || t('resources.unnamed'), strength: getCharacterStrength(character), level: powerLevel })}{resourceContext.resource.type === 'headquarters' ? ` · ${t('resources.hq.effectCost', { cost: equipmentEPCost, limit: powerLevel * 2 })}` : ''}</span>
          </div>}
          {resourceWarnings.map((warning) => <div className="pl-violation-banner" key={warning.key}><AlertTriangle size={13} /><span>{t(warning.key, warning.values)}</span></div>)}
          {showDeflectHint && <p className="field-description">{t('validation.deflectTarget')}</p>}
          {plViolation && (
            <div className="pl-violation-banner">
              <AlertTriangle size={13} />
              <span>{t(plViolation.rule === 'validation.deflectToughness' ? plViolation.rule : 'validation.attackDamage')} — {plViolation.formula} (max {plViolation.limit})</span>
            </div>
          )}
          {semanticWarnings.map((warning) => (
            <div className={`pl-violation-banner${warning.messageKey === 'builder.duplicateModifierWarning' ? ' duplicate-modifier-banner' : ''}`} key={`${warning.path}:${warning.message}`}>
              <AlertTriangle size={13} />
              <span>
                {formatDiagnostic(warning, t, i18n.language)}
              </span>
            </div>
          ))}
          {pricingDiagnostics.length > 0 && (
            <div className="pl-violation-banner" title={pricingDiagnostics.map((diagnostic) => formatDiagnostic(diagnostic, t, i18n.language)).join('\n')}>
              <AlertTriangle size={13} />
              <span>{t(pricingDiagnostics.every(diagnostic => diagnostic.code === 'ambiguous-modifier') ? 'builder.pricingAmbiguityWarning' : 'builder.pricingDataWarning', { count: pricingDiagnostics.length })}</span>
              <Button variant="ghost" onClick={async () => { const original = JSON.stringify(power); const reviewed = await dialog.reviewModifierSources(power, original); if (reviewed) setPower(reviewed); }}>{t('recovery.review')}</Button>
            </div>
          )}
        </BuilderFooter>

        <DragOverlay zIndex={1200} dropAnimation={null}>
          {activeMod && (
            <div className="drag-ghost">
              <span>{activeMod.name}</span>
              <span className="drag-ghost-cost">
                {activeMod.costValue > 0 ? '+' : ''}{activeMod.costValue}
              </span>
            </div>
          )}
        </DragOverlay>

        {/* Mobile Modifier Drawer */}
        {isMobile && <MobileModifierDrawer
          isOpen={drawerOpen}
          height={drawerHeight}
          onHeightChange={setDrawerHeight}
          onClose={closeDrawer}
          title={t(showStructure ? 'builder.structure' : 'builder.modifierPanel')}
        >
          {showStructure ? structure : <EffectPalette
            {...paletteState}
            selectedEffect={paletteSelectedEffect} rankRange={rankRange}
            onAddModifier={handleAddModifierFromPalette}
            collapsed={false}
            onToggleCollapse={closeDrawer}
            contextName={paletteContextName ?? paletteSelectedEffect?.name}
            equipmentMode={equipmentMode}
            onFocusPowerModifier={focusPowerModifier}
            onFocusLinkedEffect={focusLinkedEffect}
            onFocusAlternateEffects={focusAlternateEffects}
          />}
        </MobileModifierDrawer>}


      </DndContext>

      {libraryTarget && <Suspense fallback={null}><PowerLibraryDialog
        power={power} target={libraryTarget} strength={getCharacterStrength(character)} costUnit={costUnit}
        strengthForPower={recipe => variableContext?.strength ?? getLibraryRecipeStrength(character, power, recipe, libraryTarget, resources)}
        onClose={() => setLibraryTarget(null)}
        onApply={(recipe, useName) => {
          setUndo(null);
          const next = applyPowerTemplate(power, recipe, libraryTarget, useName);
          setPower(next);
          if (libraryTarget.alternateId) {
            const alternate = next.alternateEffects.find(ae => ae.id === libraryTarget.alternateId);
            setExpandedAEId(libraryTarget.alternateId);
            if (alternate) {
              const selected = libraryTarget.kind === 'component' && alternate.components.some(component => component.id === libraryTarget.componentId)
                ? libraryTarget.componentId : alternate.components[0].id;
              setActiveAEComponentId(previous => ({ ...previous, [alternate.id]: selected }));
            }
          } else setActiveComponentId(libraryTarget.kind === 'component' && next.components.some(component => component.id === libraryTarget.componentId)
            ? libraryTarget.componentId : next.components[0].id);
          setLibraryTarget(null);
        }}/></Suspense>}

      {/* Effect Detail Modal */}
      {effectModalPower && (
        <InfoDialog isOpen={true} title={effectModalPower.name} onClose={() => setEffectModalPower(null)}>
          <div className="effect-modal-content">
            <div className="effect-modal-meta">
              <span className="effect-badge">{effectModalPower.type}</span>
              <span className="effect-detail">{t(`rulesInfo.action.${effectModalPower.action}`)}</span>
              <span className="effect-detail">{t(`rulesInfo.range.${effectModalPower.range}`)}</span>
              <span className="effect-detail">{t(`rulesInfo.duration.${effectModalPower.duration}`)}</span>
              <span className="effect-detail">
                {effectModalPower.variableCost
                  ? t('rulesInfo.variableCost')
                  : `${effectModalPower.baseCost} ${costUnit}/${t('common.rank')}`}
              </span>
            </div>
            <p className="effect-modal-desc">
              {effectModalPower.longDescription || effectModalPower.description}
            </p>
          </div>
        </InfoDialog>
      )}

    </div>
    </BuilderRules.Provider>
  );
}
