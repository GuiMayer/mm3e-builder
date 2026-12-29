import type { ICharacterPower, ICharacterPowerComponent } from '../../entities/types';

export type ComponentEdit = (component: ICharacterPowerComponent) => ICharacterPowerComponent;

// Scope the lookup to one branch, even if an imported power repeats component IDs.
export function editPowerComponent(
  power: ICharacterPower,
  alternateId: string | undefined,
  componentId: string,
  edit: ComponentEdit,
): ICharacterPower {
  const update = (components: ICharacterPowerComponent[]) =>
    components.map((component) => (component.id === componentId ? edit(component) : component));
  if (alternateId === undefined) return { ...power, components: update(power.components) };
  return {
    ...power,
    alternateEffects: power.alternateEffects.map((alternate) =>
      alternate.id === alternateId ? { ...alternate, components: update(alternate.components) } : alternate,
    ),
  };
}
