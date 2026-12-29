import { useState, lazy, Suspense } from 'react';
import type { IResource, ResourceType } from '../../entities/types';
import { useActiveCharacter } from '../../shared/hooks/useActiveCharacter';
import { useSheetResources } from '../../store/sheetScope';
import { getResourcePowers, type ResourceEditTarget } from '../../shared/lib/resourcePowers';
import { replaceResourcePower } from '../../shared/lib/powerEditing';
import { isDeviceResource } from '../../shared/lib/resourceCalculations';
import { makeResource } from '../resources/resourceDefaults';
import { ResourceEditor } from '../resources/ResourcesView';

const Builder = lazy(() =>
  import('../power-builder/PowerBuilderOverlay').then((m) => ({ default: m.PowerBuilderOverlay })),
);
export default function ArchetypeResource({
  target,
  close,
  save,
}: {
  target: ResourceEditTarget | ResourceType;
  close: () => void;
  save: (r: IResource, isNew: boolean) => void;
}) {
  const { character, characterId } = useActiveCharacter();
  const resources = useSheetResources((s) => s.resources);
  const [resource] = useState(() =>
    typeof target === 'string'
      ? makeResource(target, character.header.powerLevel)
      : resources.find((r) => r.id === target.resourceId),
  );
  if (!resource) return null;
  if (typeof target === 'string' || target.kind === 'traits')
    return (
      <ResourceEditor
        resource={resource}
        character={character}
        resources={resources}
        isNew={typeof target === 'string'}
        onSave={(r) => save(r, typeof target === 'string')}
        onClose={close}
      />
    );
  const existing = getResourcePowers(resource).find((p) => p.power.id === target.powerId)?.power;
  return (
    <Suspense fallback={null}>
      <Builder
        sourceCharacterId={characterId}
        equipmentMode={!isDeviceResource(resource)}
        resourceContext={{ resource, kind: target.kind, effectId: target.powerId }}
        existingPower={existing}
        onClose={close}
        onSave={(power) => {
          const updated = replaceResourcePower(resource, target, power);
          if (updated) save(updated, false);
        }}
      />
    </Suspense>
  );
}
