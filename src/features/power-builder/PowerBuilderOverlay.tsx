import { ModifierDefinitionNotice } from '../../shared/ui/ModifierDefinitionNotice';
import { AfflictionConditionsEditor } from './components/AfflictionConditionsEditor';
import { EnhancedTargetEditor } from './components/EnhancedTargetEditor';
import { AttackSkillEditor } from './components/AttackSkillEditor';
import { formatDiagnostic } from '../../shared/lib/formatDiagnostic';
import { InfoDialog } from '../../shared/ui/InfoDialog';
import { getResourceCharacter, getResourceAttackBonus, type ResourceBuilderContext } from '../../shared/lib/resourceContext';
import { getResourcePowerWarnings } from '../../shared/lib/resourceWarnings';
import { lazy, useLayoutEffect, Suspense, useState, useMemo, useCallback, useId, useRef } from 'react';
import { PowerStructure } from './PowerStructure';
import { useStructuredBuilder, useCompactBuilder } from './hooks/useStructuredBuilder';
import { DndContext, DragOverlay, type Announcements } from '@dnd-kit/core';
import type {
  ICharacterPower,
  IModifierDef,
  ICharacterPowerComponent,
  IPowerEffect,
} from '../../entities/types';
import { getCharacterStrength, getComponentEffectRanks, getFixedPackageRanks } from '../../shared/lib/componentRanks';
import { SKILL_DEFS, POWER_DEFS, MODIFIER_DEFS } from '../../entities/gameDataLoaders';
import { EffectPalette, type PaletteTab } from './EffectPalette';
import { AltEffectCard } from './AltEffectCard';
import { useAlternateEffects } from './hooks/useAlternateEffects';
import { usePowerDragAndDrop } from './hooks/usePowerDragAndDrop';
import { usePowerCostCalculation } from './hooks/usePowerCostCalculation';
import { ModifierDropzone } from './components/ModifierDropzone';
import { MobileModifierDrawer } from './components/MobileModifierDrawer';
import { MobileFold, MobilePowerRail } from './components/MobilePowerRail';
import { ChevronUp, Pencil } from 'lucide-react';
import { ModifierDrawerFAB } from './components/ModifierDrawerFAB';
import { createId } from '../../shared/lib/identity';
import { useMobileDrawer } from './hooks/useMobileDrawer';
import { useDialogFocus } from '../../shared/hooks/useDialogFocus';
import { X, Save, Plus, Zap, Info, AlertTriangle, Shield, CircleCheck } from 'lucide-react';
import { useLocalizedData } from '../../shared/hooks/useLocalizedData';
import { useTranslation } from 'react-i18next';
import { NumberInput } from '../../shared/ui/NumberInput';
import { Button } from '../../shared/ui/Button';
import { useAppDialog } from '../../shared/ui/appDialogContext';
import { useActiveCharacter } from '../../shared/hooks/useActiveCharacter';
import { useCharactersStore } from '../../store/charactersStore';
import { useResourcesStore } from '../../store/resourcesStore';
import { getLibraryRecipeStrength } from '../power-library/libraryPricing';
import { createDefaultCharacter } from '../../entities/characterDefaults';
import { BudgetPreview } from './components/BudgetPreview';
import type { BudgetEditTarget } from './budgetProjection';
import { useAppStore } from '../../store/appStore';
import { BuilderRules } from '../../shared/hooks/useValidationRules';
import { getActiveValidationRules } from '../../shared/lib/validationRules';
import { EffectCombobox } from '../../shared/ui/EffectCombobox';
import { VariableCostSelector } from './components/VariableCostSelector';
import { containsVariable } from '../../shared/lib/powerUsage';
import type { PricingStrength } from '../../shared/lib/strengthContributions';
import { ConfigurableFieldSelector } from './components/ConfigurableFieldSelector';
import { SenseTraitsEditor } from './components/SenseTraitsEditor';
import { ModifierParameterControls } from './components/ModifierParameterControls';
import { EffectReference } from './components/EffectReference';
import { PowerNotesTextarea } from './components/PowerNotesTextarea';
import { PowerLibraryButton } from '../power-library/PowerLibraryButton';
import type { PowerLibraryTarget } from '../power-library/types';
import { applyPowerTemplate } from '../power-library/powerTemplateApplication';
import { validatePowerForSave } from '../../shared/lib/semanticValidation';
import { addComponentModifier } from './modifierApplication';
import { modifierInstanceKey, removeComponentModifier, updateComponentModifier } from './modifierInstances';
import { getBlockingPowerSaveIssues } from './powerSavePolicy';
import { resolveModifierDefinition } from '../../shared/lib/rulesCatalog';
import {
  collectModifierDefinitions,
  createPowerDraft,
  findModifierIncompatibilities,
  getPaletteContext,
  completedPower,
  applyDescriptor,
  hasDuplicateDescriptor,
  normalizeDescriptor,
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
  const resources = useResourcesStore(state => state.resources);
  const [originId] = useState(() => sourceCharacterId ?? active.characterId);
  const origin = useCharactersStore(state => state.tabs.find(tab => tab.id === originId)?.character);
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
  const [undo, setUndo] = useState<{ name: string; restore: () => void } | null>(null);
  const [paletteTab, setPaletteTab] = useState<PaletteTab>('extras');
  const [scrollPositions] = useState(() => new Map<string, number>());
  const [descriptorInput, setDescriptorInput] = useState('');
  const [selectedDescriptorIndex, setSelectedDescriptorIndex] = useState<number | null>(null);
  const descriptorInputRef = useRef<HTMLInputElement>(null);

  const [paletteFilter, setPaletteFilter] = useState('');
  const [paletteCollapsed, setPaletteCollapsed] = useState(false);
  const paletteState = {
    filter: paletteFilter, tab: paletteTab, setActiveTab: setPaletteTab, scrollPositions,
    onFilterChange: (value: string) => { scrollPositions.clear(); setPaletteFilter(value); },
  };
  const [activeComponentId, setActiveComponentId] = useState<string>(
    power.components.find(component => component.id === initialComponentId)?.id ?? power.components[0]?.id ?? ''
  );

  const [effectModalPower, setEffectModalPower] = useState<IPowerEffect | null>(null);
  const [libraryTarget, setLibraryTarget] = useState<PowerLibraryTarget | null>(null);
  // AE state: which AE card is expanded + which component within each AE is active
  const [expandedAEId, setExpandedAEId] = useState<string | null>(() => power.alternateEffects.find(alternate => alternate.components.some(component => component.id === initialComponentId))?.id ?? null);
  const [activeAEComponentId, setActiveAEComponentId] = useState<Record<string, string>>(() => {
    const alternate = power.alternateEffects.find(item => item.components.some(component => component.id === initialComponentId));
    return alternate && initialComponentId ? { [alternate.id]: initialComponentId } : {};
  });

  const descriptors = power.descriptors ?? [];
  const normalizedDescriptorInput = normalizeDescriptor(descriptorInput);
  const hasDescriptorConflict = hasDuplicateDescriptor(
    descriptors,
    normalizedDescriptorInput,
    selectedDescriptorIndex
  );
  const canApplyDescriptor = Boolean(normalizedDescriptorInput) && !hasDescriptorConflict;

  function focusDescriptorInput(selectText = false) {
    requestAnimationFrame(() => {
      descriptorInputRef.current?.focus();
      if (selectText) descriptorInputRef.current?.select();
    });
  }

  function selectDescriptor(index: number) {
    setSelectedDescriptorIndex(index);
    setDescriptorInput(descriptors[index] ?? '');
    focusDescriptorInput(true);
  }

  function applyCurrentDescriptor() {
    if (!canApplyDescriptor) return;

    setPower((current) => ({
      ...current,
      descriptors: applyDescriptor(
        current.descriptors ?? [],
        descriptorInput,
        selectedDescriptorIndex
      ),
    }));
    setDescriptorInput('');
    setSelectedDescriptorIndex(null);
    focusDescriptorInput();
  }

  function removeDescriptor(index: number) {
    setPower((current) => ({
      ...current,
      descriptors: (current.descriptors ?? []).filter((_, descriptorIndex) => descriptorIndex !== index),
    }));

    if (selectedDescriptorIndex === index) {
      setSelectedDescriptorIndex(null);
      setDescriptorInput('');
      focusDescriptorInput();
    } else if (selectedDescriptorIndex !== null && selectedDescriptorIndex > index) {
      setSelectedDescriptorIndex(selectedDescriptorIndex - 1);
    }
  }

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
  const {
    pricing,
    componentCosts,
    mainCost,
    arrayCost,
    activationDiscount,
    removableDiscount,
    totalCost,
    equipmentEPCost,
    aeCosts,
    aeValidations,
    plViolation,
    pricingDiagnostics,
    strengthForBranch,
  } = usePowerCostCalculation({
    power,
    powerDefs,
    modifierDefs,
    powerLevel,
    validationRules,
    character,
    attackBonusOverride: resourceContext ? getResourceAttackBonus(resourceContext.resource, power) : undefined,
    pricingStrengthOverride: variableContext?.strength,
  });

  const semanticWarnings = useMemo(
    () => validatePowerForSave(power, validationRules, {
      powerDefs,
      modifierDefs,
      character,
      skillDefs: SKILL_DEFS,
      language: i18n.language,
    }).filter((validationIssue) => validationIssue.severity === 'warning'
      && !(variableContext && validationIssue.path === 'components' && validationIssue.messageKey === 'diagnostic.linkedRange')),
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

  const paletteContextName = useMemo(() => {
    if (expandedAEId === null) return null;
    const ae = power.alternateEffects.find((a) => a.id === expandedAEId);
    if (!ae) return null;
    const compId = activeAEComponentId[expandedAEId] ?? ae.components[0]?.id;
    const compIdx = ae.components.findIndex((c) => c.id === compId);
    return `${ae.name || 'AE'} · Comp. ${compIdx + 1}`;
  }, [expandedAEId, power.alternateEffects, activeAEComponentId]);

  const togglePalette = useCallback(() => setPaletteCollapsed((value) => !value), []);

  // Selected target for the mobile palette action
  const fabContextLabel = paletteContext.fabLabel;

  // Define addModifierToComponent before using it in hooks
  const addModifierToComponent = useCallback(
    (componentId: string, modId: string, isPowerSpecific?: boolean) => {
      // Intercept 'removable' — it's a power-level flaw, not a component modifier
      // In equipment mode, removable is not available (EP system handles it)
      if (modId === 'removable') {
        if (equipmentMode) return; // Silently ignore in equipment mode
        // Toggle: if already removable, upgrade to easily_removable, then back to none
        setPower((p) => {
          const current = p.removable ?? 'none';
          const next = current === 'none' ? 'removable'
            : current === 'removable' ? 'easily_removable'
            : 'none';
          return { ...p, removable: next };
        });
        return;
      }

      setPower((p) => ({
        ...p,
        components: p.components.map(comp => comp.id === componentId
          ? addComponentModifier(comp, powerDefs.find(effect => effect.id === comp.effectId), modifierDefs, modId, isPowerSpecific)
          : comp),
      }));
    },
    [equipmentMode, modifierDefs, powerDefs]
  );

  // ── AE CRUD — delegado ao hook useAlternateEffects ──
  const {
    addAlternateEffect,
    removeAlternateEffect,
    updateAlternateEffect,
    addAEComponent,
    removeAEComponent,
    updateAEComponent,
    addModifierToAEComponent,
    removeModifierFromAEComponent,
    updateAEModifierRanks,
    updateAEModifierOption,
    updateAEModifierOptions,
  } = useAlternateEffects({
    setPower,
    powerDefs,
    modifierDefs,
    expandedAEId,
    setExpandedAEId,
    setActiveAEComponentId,
  });

  // Use drag-and-drop hook
  const { sensors, activeId, activeDrag, collisionDetection, handleDragStart, handleDragEnd, handleDragCancel } = usePowerDragAndDrop({
    powerDefs, modifierDefs,
    onDropToComponent: (id, modifierId, specific) => {
      setActiveComponentId(id); setExpandedAEId(null);
      addModifierToComponent(id, modifierId, specific);
    },
    onDropToAEComponent: (aeId, id, modifierId, specific) => {
      setExpandedAEId(aeId); setActiveAEComponentId((current) => ({ ...current, [aeId]: id }));
      if (modifierId === 'removable') addModifierToComponent(id, modifierId, specific);
      else addModifierToAEComponent(aeId, id, modifierId, specific);
    },
  });

  const handleAddModifierFromPalette = useCallback((modId: string, isPowerSpecific?: boolean) => {
    // Intercept 'removable' — power-level flaw, not per-component
    // In equipment mode, removable is not available
    if (modId === 'removable') {
      if (equipmentMode) return; // Silently ignore in equipment mode
      setPower((p) => {
        const current = p.removable ?? 'none';
        const next = current === 'none' ? 'removable'
          : current === 'removable' ? 'easily_removable'
          : 'none';
        return { ...p, removable: next };
      });
      return;
    }

    // Palette serves the AE context when an AE card is expanded
    if (expandedAEId !== null) {
      const ae = power.alternateEffects.find((a) => a.id === expandedAEId);
      const compId = activeAEComponentId[expandedAEId] ?? ae?.components[0]?.id;
      if (!compId) return;
      addModifierToAEComponent(expandedAEId, compId, modId, isPowerSpecific);
      return;
    }
    if (!activeComponentId) return;
    addModifierToComponent(activeComponentId, modId, isPowerSpecific);
  }, [equipmentMode, expandedAEId, power.alternateEffects, activeAEComponentId, activeComponentId, addModifierToComponent, addModifierToAEComponent]);

  function removeModifier(componentId: string, instanceKey: string) {
    setPower((p) => ({
      ...p,
      components: p.components.map((comp) =>
        comp.id !== componentId
          ? comp
          : removeComponentModifier(comp, instanceKey)
      ),
    }));
  }

  function updateModifierRanks(componentId: string, instanceKey: string, ranks: number) {
    setPower((p) => ({
      ...p,
      components: p.components.map((comp) =>
        comp.id !== componentId
          ? comp
          : updateComponentModifier(comp, instanceKey, { ranks: Math.max(1, ranks) })
      ),
    }));
  }

  function updateModifierOption(componentId: string, instanceKey: string, option: string) {
    setPower((p) => ({
      ...p,
      components: p.components.map((comp) =>
        comp.id !== componentId
          ? comp
          : updateComponentModifier(comp, instanceKey, { option })
      ),
    }));
  }

  function updateModifierOptions(componentId: string, instanceKey: string, options: Record<string, boolean | number | string>) {
    setPower((p) => ({
      ...p,
      components: p.components.map((comp) =>
        comp.id !== componentId
          ? comp
          : updateComponentModifier(comp, instanceKey, { options, ...(typeof options.affectedRanks === 'number' ? { affectedRanks: options.affectedRanks } : {}) })
      ),
    }));
  }

  function addComponent() {
    const newComp: ICharacterPowerComponent = {
      id: createId(),
      effectId: '',
      ranks: 1,
      modifiers: [],
      fieldValues: {},
    };
    setPower((p) => ({ ...p, components: [...p.components, newComp] }));
    setExpandedAEId(null);
    setActiveComponentId(newComp.id);
  }

  function rememberComponent(rows: ICharacterPowerComponent[], id: string, parent: string | null) {
    const index = rows.findIndex(row => row.id === id);
    const removed = rows[index];
    if (!removed || rows.length < 2) return;
    const insert = (components: ICharacterPowerComponent[]) =>
      [...components.slice(0, index), removed, ...components.slice(index)];
    setUndo({
      name: powerDefs.find(def => def.id === removed.effectId)?.name ?? t('builder.componentNumber', { n: index + 1 }),
      restore: () => {
        setPower(prev => parent ? {
          ...prev, alternateEffects: prev.alternateEffects.map(ae =>
            ae.id === parent ? { ...ae, components: insert(ae.components) } : ae),
        } : { ...prev, components: insert(prev.components) });
        selectComponent(id, parent);
      },
    });
  }

  function deleteAlternate(index: number) {
    const removed = power.alternateEffects[index];
    const selected = activeAEComponentId[removed.id] ?? removed.components[0]?.id;
    const baseDynamic = power.baseDynamic;
    setUndo({
      name: removed.name || 'AE ' + (index + 1),
      restore: () => {
        setPower(prev => ({
          ...prev,
          baseDynamic: removed.dynamic && !prev.alternateEffects.some(a => a.dynamic) ? baseDynamic : prev.baseDynamic,
          alternateEffects: [...prev.alternateEffects.slice(0, index), removed, ...prev.alternateEffects.slice(index)],
        }));
        selectComponent(selected, removed.id);
      },
    });
    removeAlternateEffect(removed.id);
  }

  function removeComponent(componentId: string) {
    if (power.components.length <= 1) return;
    rememberComponent(power.components, componentId, null);
    const remaining = power.components.filter((c) => c.id !== componentId);
    setPower((p) => ({ ...p, components: remaining }));
    if (activeComponentId === componentId) {
      setActiveComponentId(remaining[0]?.id ?? '');
    }
  }

  function updateComponent(componentId: string, update: Partial<ICharacterPowerComponent>) {
    setPower((p) => ({
      ...p,
      components: p.components.map((c) =>
        c.id === componentId ? { ...c, ...update } : c
      ),
    }));
  }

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
    const pendingText = descriptorInput.trim() && descriptorInput !== descriptors[selectedDescriptorIndex ?? -1];
    if ((pendingText || JSON.stringify(originalPower) !== JSON.stringify(power)) && !await dialog.confirm({
      title: t('builder.discardTitle'), message: t('builder.discardBody'),
      cancelLabel: t('builder.keepEditing'), confirmLabel: t('builder.discard'), danger: true,
    })) return;
    onClose();
  }
  useDialogFocus(overlayRef, true, requestClose, !activeId);
  const hasEffect = power.components.some((c) => c.effectId !== '');
  const currentAE = power.alternateEffects.find(ae => ae.id === expandedAEId);
  const selectedId = currentAE
    ? activeAEComponentId[currentAE.id] ?? currentAE.components[0]?.id ?? ''
    : activeComponentId;
  function selectComponent(id: string, parent: string | null) {
    setExpandedAEId(parent);
    if (parent) setActiveAEComponentId(prev => ({ ...prev, [parent]: id }));
    else setActiveComponentId(id);
  }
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
  const hasWarnings = saveError || resourceWarnings.length || plViolation || semanticWarnings.length
    || pricingDiagnostics.length || aeValidations.some(item => !item.valid);
  return (
    <BuilderRules.Provider value={validationRules}>
    <div ref={overlayRef} className="builder-overlay" data-structured={desktop || undefined} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} data-history-shortcuts-disabled>
      <DndContext sensors={sensors} collisionDetection={collisionDetection} onDragStart={handleDragStart} onDragEnd={handleDragEnd} onDragCancel={handleDragCancel} accessibility={{ announcements, screenReaderInstructions: { draggable: t('builder.dragInstructions') } }}>
        {/* Top Bar */}
        <div className="builder-topbar">
          <h2 id={titleId} className="builder-topbar-title">
            <Zap size={18} /> {variableContext ? t('variableReserve.editTitle', { name: variableContext.name }) : t('builder.title')}
          </h2>
          <div className="builder-topbar-actions">
            <button
              className="builder-action-btn builder-save-btn"
              onClick={() => void handleSave()}
              disabled={!hasEffect}
            >
              <Save size={14} /> {t('builder.save')}
            </button>
            {variableContext?.onApply && <button type="button" className="builder-action-btn builder-save-btn"
              onClick={() => void handleSave(true)} disabled={!hasEffect || totalCost > variableContext.budget}>
              {t('variableReserve.saveAndApply')}
            </button>}
            {!hasEffect && <span className="builder-save-hint">{t('builder.selectEffectToSave')}</span>}
            <button className="builder-action-btn builder-close-btn" onClick={requestClose}>
              <X size={14} /> {t('builder.close')}
            </button>
          </div>
        </div>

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
              selectedEffect={paletteSelectedEffect}
              onAddModifier={handleAddModifierFromPalette}
              collapsed={paletteCollapsed}
              onToggleCollapse={togglePalette}
              contextName={paletteContextName ?? paletteSelectedEffect?.name}
              equipmentMode={equipmentMode}
            />
          </div>}

          {/* Main: Build Workspace */}
          <div className="builder-workspace" ref={workspace}>
            <MobileFold mobile={isMobile} label={<><Pencil size={15} /><span>{power.name || t('builder.powerName')}
              <small>{[...descriptors, power.activation
                ? t(power.activation === 'move' ? 'rulesInfo.action.move' : 'rulesInfo.action.standard')
                : t('builder.activation') + ': ' + t('builder.noActivation')].join(' · ')}</small></span></>}>
            <div className="builder-meta">
            {/* Power Name + Removable badge */}
            <div className="build-section">
              <label className="build-label">{t('builder.powerName')}</label>
              <div className="build-name-row">
                    <input
                  className="build-input"
                  value={power.name}
                  onChange={(e) => setPower((p) => ({ ...p, name: e.target.value }))}
                  placeholder={t('builder.powerNamePlaceholder')}
                    />
                <select className="build-input build-input--small" value={power.activation ?? ''}
                  onChange={(e) => setPower((current) => ({ ...current, activation: e.target.value === 'move' || e.target.value === 'standard' ? e.target.value : undefined }))}
                  aria-label={t('builder.activation')}>
                  <option value="">{t('builder.activation')}: {t('builder.noActivation')}</option>
                  <option value="move">{t('rulesInfo.action.move')} (−1 {costUnit})</option>
                  <option value="standard">{t('rulesInfo.action.standard')} (−2 {costUnit})</option>
                </select>
                {!equipmentMode && (power.removable === 'removable' || power.removable === 'easily_removable') && (
                  <span
                    className="build-removable-badge"
                    title={t(`builder.removable.${power.removable}_hint`)}
                    onClick={() => {
                      // Click cycles: removable → easily_removable → none
                      setPower((p) => ({
                        ...p,
                        removable: p.removable === 'removable' ? 'easily_removable' : 'none',
                      }));
                    }}
                  >
                    <Shield size={12} />
                    {t(`builder.removable.${power.removable}`)}
                    <button
                      className="build-removable-badge-remove"
                      onClick={(e) => {
                        e.stopPropagation();
                        setPower((p) => ({ ...p, removable: 'none' }));
                      }}
                      title={t('builder.removable.remove')}
                    >
                      <X size={10} />
                    </button>
                  </span>
                )}
              </div>
              {!equipmentMode && removableDiscount > 0 && (
                <span className="build-removable-discount">
                  −{removableDiscount} PP {t('builder.removable.from')} {mainCost} PP
                </span>
              )}
            </div>

            {/* Power Descriptors */}
            <div className="build-section">
              <label className="build-label">{t('builder.descriptors')}</label>
              <div className="build-descriptor-tags">
                {descriptors.map((desc, idx) => (
                  <div
                    key={`${desc}-${idx}`}
                    className={`build-descriptor-tag${selectedDescriptorIndex === idx ? ' build-descriptor-tag--selected' : ''}`}
                  >
                    <button
                      type="button"
                      className="build-descriptor-tag-select"
                      onClick={() => selectDescriptor(idx)}
                      aria-pressed={selectedDescriptorIndex === idx}
                    >
                      {desc}
                    </button>
                    <button
                      type="button"
                      className="build-descriptor-tag-remove"
                      onClick={() => removeDescriptor(idx)}
                      title={t('builder.removeDescriptor')}
                      aria-label={`${t('builder.removeDescriptor')}: ${desc}`}
                    >
                      <X size={10} />
                    </button>
                  </div>
                ))}
                <div className="build-descriptor-add">
                <input
                  ref={descriptorInputRef}
                  className="build-input"
                  value={descriptorInput}
                  onChange={(e) => setDescriptorInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      applyCurrentDescriptor();
                    }
                  }}
                  placeholder={t('builder.descriptorsPlaceholder')}
                  aria-label={t('builder.descriptors')}
                />
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={applyCurrentDescriptor}
                    disabled={!canApplyDescriptor}
                  >
                    {selectedDescriptorIndex === null ? t('common.add') : t('common.edit')}
                  </Button>
                </div>
              </div>
            </div>
            </div>
            </MobileFold>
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
                const effectDef = powerDefs.find((d) => d.id === comp.effectId);
                const packageRanks = getFixedPackageRanks(effectDef, comp.variableCostOption);
                const costInfo = componentCosts[idx];
                const isActive = comp.id === activeComponentId;
                if (structured && !isActive) return null;

                return (
                  <div
                    key={comp.id}
                    className={`component-card ${isActive ? 'component-card--active' : ''}`}
                    onClick={() => selectComponent(comp.id, null)}
                  >
                    {/* Component header */}
                    <div className="component-header">
                      <span className="component-label">
                        {idx === 0
                          ? (power.alternateEffects.length > 0 ? t('builder.baseEffect') : t('builder.mainEffect'))
                          : t('builder.linkedComponent', { n: idx + 1 })}
                      </span>
                      <PowerLibraryButton targetLabel={idx === 0 ? t('builder.baseEffect') : t('builder.linkedComponent', { n: idx + 1 })}
                        label={variableContext && idx === 0 ? t('variableReserve.library') : isMobile ? t('nav.powerLibraryCompact') : undefined}
                        onClick={() => setLibraryTarget({ kind: 'component', componentId: comp.id })}/>
                      {costInfo.total > 0 && (
                        <span className="component-cost">{costInfo.total} {costUnit}</span>
                      )}
                      {power.components.length > 1 && (
                        <button
                          className="component-remove"
                          onClick={(e) => { e.stopPropagation(); removeComponent(comp.id); }}
                          title={t('builder.removeComponent')}
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>

                    <div className={`build-effect-layout ${effectDef ? 'build-effect-layout--with-reference' : ''}`}>
                      <div className="build-effect-controls">
                        {/* Effect selector with search */}
                        <div className="build-row build-effect-selector-row" style={{ alignItems: 'flex-end' }}>
                          <div className="build-section build-section--flex">
                            <EffectCombobox
                              value={comp.effectId}
                              onChange={(effectId) => updateComponent(comp.id, {
                                effectId,
                                ranks: 1,
                                variableCostOption: undefined,
                                enhancedTarget: undefined,
                                fieldValues: {},
                                senseTraits: effectId === 'senses' ? [] : undefined,
                              })}
                              allEffects={powerDefs}
                              t={t}
                              onInfo={(e) => setEffectModalPower(e)}
                            />
                          </div>
                          <div className="build-section">
                            <label className="build-label">{t('builder.ranks')}</label>
                            <NumberInput
                              variant="small"
                              className="build-input build-input--small"
                              aria-label={t('builder.ranks')} value={packageRanks ?? comp.ranks}
                              onChange={(value) =>
                                updateComponent(comp.id, {
                                  ranks: Math.max(1, value),
                                })
                              }
                              onClick={(e) => e.stopPropagation()}
                              min={1}
                              disabled={effectDef?.variableCost?.costType === 'flat'}
                            />
                          </div>
                        </div>

                        {comp.effectId === 'enhanced-trait' && <EnhancedTargetEditor reviewAssociation={associationReviewIds.has(comp.id)} component={comp} character={character} onChange={update => updateComponent(comp.id, update)} />}
                        {effectDef?.variableCost && comp.effectId !== 'enhanced-trait' && (
                          <div onClick={(e) => e.stopPropagation()}>
                            <VariableCostSelector
                              options={effectDef.variableCost.options}
                              costType={effectDef.variableCost.costType}
                              selected={comp.variableCostOption}
                              onChange={(optionName) => updateComponent(comp.id, {
                                variableCostOption: optionName,
                                ...(effectDef.variableCost?.costType === 'flat' ? { ranks: 1 } : {}),
                              })}
                              t={t}
                              name={`variable-cost-${comp.id}`}
                            />
                          </div>
                        )}

                        {effectDef?.configurableFields && effectDef.configurableFields.length > 0 && (
                          <div onClick={(e) => e.stopPropagation()}>
                            <ConfigurableFieldSelector
                              fields={effectDef.configurableFields}
                              values={comp.fieldValues || {}}
                              onChange={(fieldId, value) => updateComponent(comp.id, {
                                fieldValues: { ...(comp.fieldValues || {}), [fieldId]: value },
                              })}
                              t={t}
                            />
                          </div>
                        )}
                        {comp.fieldValues?.attackSkill && <AttackSkillEditor component={comp} character={character} onChange={fieldValues=>updateComponent(comp.id,{fieldValues})}/>}
                        {comp.effectId === 'affliction' && <AfflictionConditionsEditor component={comp} onChange={fieldValues => updateComponent(comp.id, { fieldValues })} />}
                        {comp.effectId === 'senses' && comp.senseTraits !== undefined && (
                          <SenseTraitsEditor traits={comp.senseTraits} onChange={(senseTraits) => updateComponent(comp.id, { senseTraits, ranks: senseTraits.reduce((sum, trait) => sum + trait.ranks, 0) })} />
                        )}

                        {/* Modifier dropzone */}
                        <div className="build-section" onClick={(e) => e.stopPropagation()}>
                          <label className="build-label">{t(isMobile ? 'builder.modifierPanel' : 'builder.modifiers')}</label>
                          <ModifierDropzone componentId={comp.id} effectId={comp.effectId} label={effectDef?.name ?? t('builder.mainEffect')}>
                            {comp.modifiers.length === 0 && !activeId && (
                              <span className="dropzone-placeholder">{t(comp.effectId ? 'builder.dropHere' : 'builder.chooseEffectForModifiers')}</span>
                            )}
                            {comp.modifiers.map((applied, modifierIndex) => {
                              const def = effectDef
                                ? resolveModifierDefinition(applied, effectDef, modifierDefs).definition
                                : undefined;
                              if (!def) return null;

                              const applicationNumber = comp.modifiers.filter(modifier => modifier.modifierId === applied.modifierId).length > 1
                                ? comp.modifiers.slice(0, modifierIndex + 1).filter(modifier => modifier.modifierId === applied.modifierId).length : undefined;
                              // Check for incompatibilities
                              const incompatKey = `${comp.id}:${applied.modifierId}`;
                              const conflicts = modifierIncompatibilities[incompatKey] || [];
                              const hasIncompatibility = conflicts.length > 0;

                              return (
                                <div
                                  key={modifierInstanceKey(applied, modifierIndex)}
                                  className={`applied-mod ${def.category === 'flaw' ? 'applied-mod--flaw' : ''} ${applied.isPowerSpecific ? 'applied-mod--specific' : ''} ${hasIncompatibility ? 'applied-mod--incompatible' : ''}`}
                                >
                                  <span className="applied-mod-name">{def.name}<ModifierDefinitionNotice effectId={comp.effectId} modifierId={def.id} />{applicationNumber && <small className="applied-mod-instance-number"> #{applicationNumber}</small>}</span>
                                  <ModifierParameterControls
                                    applied={applied}
                                    definition={def}
                                    applicationNumber={applicationNumber}
                                    effectRanks={Math.max(1, packageRanks ?? getComponentEffectRanks(comp, getCharacterStrength(character)))}
                                    effectAction={effectDef?.action}
                                    onRanksChange={(value) => updateModifierRanks(comp.id, modifierInstanceKey(applied, modifierIndex), value)}
                                    onOptionsChange={(options) => updateModifierOptions(comp.id, modifierInstanceKey(applied, modifierIndex), options)}
                                  />
                                  {/* Sub-option dropdown */}
                                  {def.options && def.options.length > 0 && (
                                    <>
                                      <select
                                        className="applied-mod-option"
                                        value={applied.option ?? ''}
                                        onChange={(e) => updateModifierOption(comp.id, modifierInstanceKey(applied, modifierIndex), e.target.value)}
                                      >
                                        <option value="">Shape...</option>
                                        {def.options.map((opt) => <option key={opt.label} value={opt.label}>{opt.label}</option>)}
                                      </select>
                                      {def.id === 'area' && applied.option === 'Perception' && (
                                        <label className="applied-mod-check"><input className="app-checkbox" type="checkbox" checked={applied.options?.includesSenseDependent === true} onChange={(e) => updateModifierOptions(comp.id, modifierInstanceKey(applied, modifierIndex), { ...applied.options, includesSenseDependent: e.target.checked })} /> Includes Sense-Dependent</label>
                                      )}
                                    </>
                                  )}
                                  {/* Conditional checkbox for Affects Objects */}
                                  {def.id === 'affects_objects' && (
                                    <label className="applied-mod-checkbox">
                                      <input
                                        className="app-checkbox"
                                        type="checkbox"
                                        checked={applied.options?.affectsOnlyObjects === true}
                                        onChange={(e) => {
                                          const newOptions = {
                                            ...applied.options,
                                            affectsOnlyObjects: e.target.checked,
                                          };
                                          updateModifierOptions(comp.id, modifierInstanceKey(applied, modifierIndex), newOptions);
                                        }}
                                      />
                                      {t('builder.affectsOnlyObjects')}
                                    </label>
                                  )}
                                  {def.id === 'affects_others' && (
                                    <label className="applied-mod-checkbox">
                                      <input
                                        className="app-checkbox"
                                        type="checkbox"
                                        checked={applied.options?.affectsOnlyOthers === true}
                                        onChange={(e) => {
                                          updateModifierOptions(comp.id, modifierInstanceKey(applied, modifierIndex), {
                                            ...applied.options,
                                            affectsOnlyOthers: e.target.checked,
                                          });
                                        }}
                                      />
                                      {t('builder.affectsOnlyOthers')}
                                    </label>
                                  )}
                                  {def.id === 'side_effect' && (
                                    <label className="applied-mod-checkbox">
                                      <input
                                        className="app-checkbox"
                                        type="checkbox"
                                        checked={applied.options?.sideEffectAlways === true}
                                        onChange={(e) => {
                                          updateModifierOptions(comp.id, modifierInstanceKey(applied, modifierIndex), {
                                            ...applied.options,
                                            sideEffectAlways: e.target.checked,
                                          });
                                        }}
                                      />
                                      {t('builder.sideEffectAlways')}
                                    </label>
                                  )}
                                  {def.id === 'alternate_resistance' && (
                                    <select
                                      className="applied-mod-subtype"
                                      value={(applied.options?.alternateResistanceCost as string) ?? 'equal'}
                                      onChange={(e) => {
                                        updateModifierOptions(comp.id, modifierInstanceKey(applied, modifierIndex), {
                                          ...applied.options,
                                          alternateResistanceCost: e.target.value,
                                        });
                                      }}
                                    >
                                      <option value="equal">{t('builder.alternateResistanceEqual')}</option>
                                      <option value="advantageous">{t('builder.alternateResistanceAdvantageous')}</option>
                                    </select>
                                  )}
                                  {(def.id === 'reaction' || def.id === 'triggered') && (
                                    <input
                                      className="applied-mod-option"
                                      value={(applied.options?.trigger as string) ?? ''}
                                      onChange={(e) => {
                                        updateModifierOptions(comp.id, modifierInstanceKey(applied, modifierIndex), {
                                          ...applied.options,
                                          trigger: e.target.value,
                                        });
                                      }}
                                      placeholder={t('builder.triggerPlaceholder')}
                                      aria-label={t('builder.trigger')}
                                    />
                                  )}
                                  {hasIncompatibility && (
                                    <span
                                      className="applied-mod-incompatible-warning"
                                      title={`${t('builder.incompatibleWith')}: ${conflicts.map(id => allModDefs.find(d => d.id === id)?.name || id).join(', ')}`}
                                    >
                                      <AlertTriangle size={14} />
                                    </span>
                                  )}
                                  <button
                                    className="applied-mod-remove"
                                    aria-label={`${t('common.remove')}: ${def.name}${applicationNumber ? ` (#${applicationNumber})` : ''}`}
                                    onClick={() => removeModifier(comp.id, modifierInstanceKey(applied, modifierIndex))}
                                  >
                                    <X size={12} />
                                  </button>
                                </div>
                              );
                            })}
                          </ModifierDropzone>
                        </div>

                        {/* Cost breakdown for this component */}
                        {costInfo.breakdown && costInfo.total > 0 && (
                          <div className="component-breakdown">
                            {costInfo.breakdown.rankGroups.map((group, groupIndex) => (
                              <span key={`${group.fromRank}-${group.toRank}`} className={group.isFractional ? 'fractional-cost-line' : undefined}>
                                {effectDef?.variableCost?.costType === 'flat'
                                  ? `${costInfo.breakdown?.selectedVariableCost ?? effectDef?.name ?? comp.effectId}: `
                                  : `R${group.fromRank}${group.toRank > group.fromRank ? `–${group.toRank}` : ''}: `}
                                {group.isFractional ? (
                                  <>
                                    <span className="fractional-cost-badge">1 {costUnit} / {group.ranksPerPP} ranks</span>
                                    {' '}× {group.rankCount} = {group.subtotal} {costUnit}
                                  </>
                                ) : (
                                  <>{group.costPerRank} {costUnit}/rank × {group.rankCount} = {group.subtotal} {costUnit}</>
                                )}
                                {groupIndex < costInfo.breakdown!.rankGroups.length - 1 ? ' + ' : ''}
                              </span>
                            ))}
                            {costInfo.breakdown.flatCost !== 0 && (
                              <span>{costInfo.breakdown.rankGroups.length > 0 ? ' + ' : ''}{costInfo.breakdown.flatCost} flat</span>
                            )}
                            {(costInfo.breakdown.rankGroups.length !== 1
                              || costInfo.breakdown.flatCost !== 0
                              || costInfo.breakdown.total !== costInfo.breakdown.rankCost) && (
                              <span>{' = '}<strong>{costInfo.breakdown.total} {costUnit}</strong></span>
                            )}
                          </div>
                        )}
                      </div>
                      {effectDef && <MobileFold mobile={isMobile} label={<><Info size={15} />{t('builder.effectReference')}</>}>
                        <EffectReference effect={effectDef} component={comp} t={t} />
                      </MobileFold>}

                    </div>
                  </div>
                );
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
                  <span className="ae-cap-badge">Cap: {mainCost} {costUnit}</span>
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
                  associationReviewIds={associationReviewIds}
                  character={character}
                  strength={strengthForBranch(ae.components)}
                  costUnit={costUnit}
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
                  allModDefs={allModDefs}
                  genericModifierDefs={modifierDefs}
                  modifierIncompatibilities={modifierIncompatibilities}

                  activeId={activeId}
                  onUpdateAE={(update) => updateAlternateEffect(ae.id, update)}
                  onRemoveAE={() => deleteAlternate(aeIdx)}
                  onAddComponent={() => addAEComponent(ae.id)}
                  onRemoveComponent={(cId) => {
                    rememberComponent(ae.components, cId, ae.id);
                    if (ae.components.length > 1 && cId === (activeAEComponentId[ae.id] ?? ae.components[0]?.id)) {
                      selectComponent(ae.components.find(c => c.id !== cId)!.id, ae.id);
                    }
                    removeAEComponent(ae.id, cId);
                  }}
                  onUpdateComponent={(cId, upd) => updateAEComponent(ae.id, cId, upd)}
                  onRemoveModifier={(cId, modId) => removeModifierFromAEComponent(ae.id, cId, modId)}
                  onUpdateModifierRanks={(cId, modId, ranks) => updateAEModifierRanks(ae.id, cId, modId, ranks)}
                  onUpdateModifierOption={(cId, modId, opt) => updateAEModifierOption(ae.id, cId, modId, opt)}
                  onUpdateModifierOptions={(cId, modId, opts) => updateAEModifierOptions(ae.id, cId, modId, opts)}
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
        {/* Footer: Cost Summary */}
        <div className="builder-footer" data-expanded={showCost || undefined}>
          {isMobile && saveError && <div role="alert" className="pl-violation-banner">{t(saveError)}</div>}
          {isMobile && <div className="mobile-cost-bar">
            <button type="button" aria-expanded={showCost} className="mobile-price" onClick={() => setShowCost(prev => !prev)}>
              <span>{isHQEffect ? t('resources.hq.budgetLabel') : t('builder.total')}
                <strong>{hasEffect ? (equipmentMode ? equipmentEPCost : totalCost) + ' ' + costUnit : '—'}</strong>
              </span>
              {hasWarnings && <AlertTriangle size={16} color="var(--c-warning)" />}
              <ChevronUp size={16} />
            </button>
            <ModifierDrawerFAB onClick={() => { setShowStructure(false); openDrawer('full'); }} contextLabel={fabContextLabel} />
          </div>}
          <div className="builder-cost-details">
          <div className="cost-breakdown">
            {structured && hasEffect && <>
              <span className="cost-comp-item">{t('builder.baseEffect')} <b>{componentCosts[0]?.total} {costUnit}</b></span>
              {componentCosts.length > 1 && <span className="cost-comp-item">
                {t(variableContext ? 'builder.component' : 'builder.addLinkedEffect')}
                <b>{mainCost - componentCosts[0].total} {costUnit}</b>
              </span>}
            </>}
            {!structured && power.components.map((comp, idx) => {
              const effectDef = powerDefs.find((d) => d.id === comp.effectId);
              const costInfo = componentCosts[idx];
              if (!effectDef || !costInfo.breakdown) return null;
              return (
                <span key={comp.id} className="cost-comp-item">
                  <span className="cost-comp-name">{effectDef.name}</span>
                  <span className="cost-comp-val">{costInfo.total} {costUnit}</span>
                </span>
              );
            })}
            {!structured && power.alternateEffects.map((ae, aeIdx) => {
              const cost = aeCosts[aeIdx] ?? 0;
              const valid = aeValidations[aeIdx]?.valid ?? true;
              if (!ae.components.some((c) => c.effectId)) return null;
              return (
                <span key={ae.id} className="cost-comp-item">
                  <span className="cost-comp-name">↪ {ae.name || 'AE'}</span>
                  <span className={`cost-comp-val ${valid ? '' : 'cost-comp-val--invalid'}`}>
                    {cost} {costUnit} {valid ? <CircleCheck size={13} aria-hidden="true" /> : <AlertTriangle size={13} aria-hidden="true" />}
                  </span>
                </span>
              );
            })}
            {power.alternateEffects.length > 0 && (
              <span className="cost-comp-item">
                <span className="cost-comp-name">{t('builder.arrayCost')}</span>
                <span className="cost-comp-val">{arrayCost - mainCost} {costUnit}</span>
              </span>
            )}
            {activationDiscount > 0 && (
              <span className="cost-comp-item">
                <span className="cost-comp-name">{t('builder.activation')}</span>
                <span className="cost-comp-val">−{activationDiscount} {costUnit}</span>
              </span>
            )}
          </div>
          <div className="cost-total">
            {!equipmentMode && removableDiscount > 0 && (
              <span className="cost-removable-line">
                {t(`builder.removable.${power.removable ?? 'none'}`)} −{removableDiscount} PP
              </span>
            )}
            <span className="cost-total-label">{isHQEffect ? t('resources.hq.budgetLabel') : equipmentMode ? t('builder.totalEP') : t('builder.total') + ':'}</span>
            <span className="cost-total-value">{hasEffect ? (equipmentMode ? equipmentEPCost : totalCost) + ' ' + costUnit : '—'}</span>
          </div>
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
          {plViolation && (
            <div className="pl-violation-banner">
              <AlertTriangle size={13} />
              <span>{t('validation.attackDamage')} — {plViolation.formula} (max {plViolation.limit})</span>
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
          </div>
        </div>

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
            selectedEffect={paletteSelectedEffect}
            onAddModifier={handleAddModifierFromPalette}
            collapsed={false}
            onToggleCollapse={closeDrawer}
            contextName={paletteContextName ?? paletteSelectedEffect?.name}
            equipmentMode={equipmentMode}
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
              <span className="effect-detail">{effectModalPower.action}</span>
              <span className="effect-detail">{effectModalPower.range}</span>
              <span className="effect-detail">{effectModalPower.duration}</span>
              <span className="effect-detail">{effectModalPower.baseCost} PP/rank</span>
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
