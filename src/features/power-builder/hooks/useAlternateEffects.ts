import type { ICharacterPower, IAlternateEffect, ICharacterPowerComponent } from '../../../entities/types';
import { createId } from '../../../shared/lib/identity';

interface UseAlternateEffectsParams {
  setPower: React.Dispatch<React.SetStateAction<ICharacterPower>>;
  /** Read by removeAlternateEffect to clear expanded state when the open AE is deleted */
  expandedAEId: string | null;
  setExpandedAEId: (id: string | null) => void;
  setActiveAEComponentId: React.Dispatch<React.SetStateAction<Record<string, string>>>;
}

function getNextAlternateEffectName(alternateEffects: IAlternateEffect[]): string {
  const existingNames = new Set(
    alternateEffects.map((ae) => ae.name.trim().toLowerCase()).filter(Boolean)
  );
  let index = alternateEffects.length + 1;

  while (existingNames.has(`ae ${index}`.toLowerCase())) {
    index += 1;
  }

  return `AE ${index}`;
}

export function useAlternateEffects({
  setPower,
  expandedAEId,
  setExpandedAEId,
  setActiveAEComponentId,
}: UseAlternateEffectsParams) {
  function addAlternateEffect() {
    const newAEId = createId();
    const newComponentId = createId();
    const newAE: IAlternateEffect = {
      id: newAEId,
      name: '',
      components: [{ id: newComponentId, effectId: '', ranks: 1, modifiers: [], fieldValues: {} }],
      dynamic: false,
      notes: '',
    };
    setPower((p) => ({
      ...p,
      alternateEffects: [
        ...p.alternateEffects,
        { ...newAE, name: getNextAlternateEffectName(p.alternateEffects) },
      ],
    }));
    setExpandedAEId(newAEId);
    setActiveAEComponentId((prev) => ({ ...prev, [newAEId]: newComponentId }));
  }

  function removeAlternateEffect(id: string) {
    setPower((p) => {
      const alternateEffects = p.alternateEffects.filter((a) => a.id !== id);
      return {
        ...p,
        alternateEffects,
        baseDynamic: alternateEffects.some((a) => a.dynamic) ? p.baseDynamic : false,
      };
    });
    if (expandedAEId === id) setExpandedAEId(null);
  }

  function updateAlternateEffect(id: string, update: Partial<IAlternateEffect>) {
    setPower((p) => {
      const alternateEffects = p.alternateEffects.map((a) =>
        a.id === id ? { ...a, ...update } : a
      );
      return {
        ...p,
        alternateEffects,
        baseDynamic: alternateEffects.some((a) => a.dynamic) ? p.baseDynamic : false,
      };
    });
  }

  // ── AE Component CRUD ──

  function addAEComponent(aeId: string) {
    const newComp: ICharacterPowerComponent = { id: createId(), effectId: '', ranks: 1, modifiers: [], fieldValues: {} };
    setPower((p) => ({
      ...p,
      alternateEffects: p.alternateEffects.map((ae) =>
        ae.id !== aeId ? ae : { ...ae, components: [...ae.components, newComp] }
      ),
    }));
    setActiveAEComponentId((prev) => ({ ...prev, [aeId]: newComp.id }));
  }

  function removeAEComponent(aeId: string, compId: string) {
    setPower((p) => ({
      ...p,
      alternateEffects: p.alternateEffects.map((ae) => {
        if (ae.id !== aeId || ae.components.length <= 1) return ae;
        return { ...ae, components: ae.components.filter((c) => c.id !== compId) };
      }),
    }));
  }

  return {
    addAlternateEffect,
    removeAlternateEffect,
    updateAlternateEffect,
    addAEComponent,
    removeAEComponent,
  };
}
