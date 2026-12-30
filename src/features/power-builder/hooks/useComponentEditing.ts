import { useState, useCallback, type Dispatch, type SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  ICharacterPower,
  ICharacterPowerComponent,
  IModifierDef,
  IPowerEffect,
} from '../../../entities/types';
import { createId } from '../../../shared/lib/identity';
import { useAlternateEffects } from './useAlternateEffects';
import { addComponentModifier } from '../modifierApplication';
import { editPowerComponent, type ComponentEdit } from '../componentEditing';

interface EditingOptions {
  power: ICharacterPower;
  setPower: Dispatch<SetStateAction<ICharacterPower>>;
  powerDefs: IPowerEffect[];
  modifierDefs: IModifierDef[];
  equipmentMode?: boolean;
  initialComponentId?: string;
}

export function useComponentEditing({
  power,
  setPower,
  powerDefs,
  modifierDefs,
  equipmentMode,
  initialComponentId,
}: EditingOptions) {
  const { t } = useTranslation();
  const [undo, setUndo] = useState<{ name: string; restore: () => void } | null>(null);
  const [activeComponentId, setActiveComponentId] = useState<string>(
    power.components.find((component) => component.id === initialComponentId)?.id ??
      power.components[0]?.id ??
      '',
  );
  // AE state: which AE card is expanded + which component within each AE is active
  const [expandedAEId, setExpandedAEId] = useState<string | null>(
    () =>
      power.alternateEffects.find((alternate) =>
        alternate.components.some((component) => component.id === initialComponentId),
      )?.id ?? null,
  );
  const [activeAEComponentId, setActiveAEComponentId] = useState<Record<string, string>>(() => {
    const alternate = power.alternateEffects.find((item) =>
      item.components.some((component) => component.id === initialComponentId),
    );
    return alternate && initialComponentId ? { [alternate.id]: initialComponentId } : {};
  });

  const { removeAlternateEffect, removeAEComponent, ...alternates } = useAlternateEffects({
    setPower,
    expandedAEId,
    setExpandedAEId,
    setActiveAEComponentId,
  });
  const currentAE = power.alternateEffects.find((ae) => ae.id === expandedAEId);
  const selectedId = currentAE
    ? (activeAEComponentId[currentAE.id] ?? currentAE.components[0]?.id ?? '')
    : activeComponentId;
  function selectComponent(id: string, parent: string | null) {
    setExpandedAEId(parent);
    if (parent) setActiveAEComponentId((prev) => ({ ...prev, [parent]: id }));
    else setActiveComponentId(id);
  }

  const editComponent = useCallback(
    (componentId: string, edit: ComponentEdit, alternateId?: string) => {
      setPower((current) => editPowerComponent(current, alternateId, componentId, edit));
    },
    [setPower],
  );

  function updateComponent(id: string, fields: Partial<ICharacterPowerComponent>, alternateId?: string) {
    editComponent(id, (component) => ({ ...component, ...fields }), alternateId);
  }

  const addModifier = useCallback(
    (id: string, modId: string, specific?: boolean, alternateId?: string) => {
      // Power-wide flaws are configured in the top power metadata controls, never on a single component.
      if (modId === 'removable' || modId === 'activation') {
        if (modId === 'removable' && !equipmentMode)
          setPower((current) => ({
            ...current,
            removable:
              current.removable === 'removable'
                ? 'easily_removable'
                : current.removable === 'easily_removable'
                  ? 'none'
                  : 'removable',
          }));
        return;
      }
      if (id)
        editComponent(
          id,
          (component) =>
            addComponentModifier(
              component,
              powerDefs.find((effect) => effect.id === component.effectId),
              modifierDefs,
              modId,
              specific,
            ),
          alternateId,
        );
    },
    [editComponent, equipmentMode, modifierDefs, powerDefs, setPower],
  );

  const handleAddModifierFromPalette = useCallback(
    (id: string, specific?: boolean) => {
      addModifier(selectedId, id, specific, currentAE?.id);
    },
    [addModifier, selectedId, currentAE?.id],
  );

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
    const index = rows.findIndex((row) => row.id === id);
    const removed = rows[index];
    if (!removed || rows.length < 2) return;
    const insert = (components: ICharacterPowerComponent[]) => [
      ...components.slice(0, index),
      removed,
      ...components.slice(index),
    ];
    setUndo({
      name:
        powerDefs.find((def) => def.id === removed.effectId)?.name ??
        t('builder.componentNumber', { n: index + 1 }),
      restore: () => {
        setPower((prev) =>
          parent
            ? {
                ...prev,
                alternateEffects: prev.alternateEffects.map((ae) =>
                  ae.id === parent ? { ...ae, components: insert(ae.components) } : ae,
                ),
              }
            : { ...prev, components: insert(prev.components) },
        );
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
        setPower((prev) => ({
          ...prev,
          baseDynamic:
            removed.dynamic && !prev.alternateEffects.some((a) => a.dynamic) ? baseDynamic : prev.baseDynamic,
          alternateEffects: [
            ...prev.alternateEffects.slice(0, index),
            removed,
            ...prev.alternateEffects.slice(index),
          ],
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

  function removeAlternateComponent(ae: ICharacterPower['alternateEffects'][number], id: string) {
    rememberComponent(ae.components, id, ae.id);
    if (ae.components.length > 1 && id === (activeAEComponentId[ae.id] ?? ae.components[0]?.id)) {
      selectComponent(ae.components.find((component) => component.id !== id)!.id, ae.id);
    }
    removeAEComponent(ae.id, id);
  }
  return {
    ...alternates,
    activeComponentId,
    activeAEComponentId,
    expandedAEId,
    currentAE,
    selectedId,
    setActiveComponentId,
    setActiveAEComponentId,
    setExpandedAEId,
    selectComponent,
    addComponent,
    removeComponent,
    removeAlternateComponent,
    updateComponent,
    deleteAlternate,
    editComponent,
    addModifier,
    handleAddModifierFromPalette,
    undo,
    setUndo,
  };
}
