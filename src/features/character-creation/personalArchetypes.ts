import { z } from 'zod';
import type { ICharacter, IResource } from '../../entities/types';
import { createDefaultCharacter } from '../../entities/characterDefaults';
import { duplicateCharacterWithNewIds } from '../../entities/characterOperations';
import { CharacterSchema } from '../../entities/schemas';
import { ResourceSchema } from '../../services/storage/resourceLibraryStorage';
import { validateImportedReferences } from '../../services/character-file/validateImportedReferences';
import { duplicateResource } from '../../shared/lib/resourceDuplication';
import { getResourcePowers } from '../../shared/lib/resourcePowers';
import { getPowerSources } from '../../shared/lib/powerUsage';
import { resourcePowerUsageKey } from '../../shared/lib/powerUsageKeys';
import { createId } from '../../shared/lib/identity';
import type { Package } from '../../data/archetypes/model';

export const sections = [
  'abilities',
  'defenses',
  'skills',
  'advantages',
  'powers',
  'resources',
  'attacks',
  'complications',
  'physical',
  'portrait',
  'notes',
  'rules',
  'identity',
] as const;
export type Section = (typeof sections)[number];
export const standard = sections.slice(0, 7);
export const physical = ['gender', 'age', 'height', 'weight', 'eyes', 'hair'] as const;
export interface PersonalArchetype extends Package {
  id: string;
  name: string;
  description: string;
  included: Section[];
  portrait?: string;
}

// Whitelist reusable data. Session state and character identity must never leave the source.
export function filteredCharacter(c: ICharacter, included: Section[], resources: IResource[]) {
  const next = createDefaultCharacter();
  const h = next.header;
  h.name = c.header.name;
  h.powerLevel = c.header.powerLevel;
  for (const field of included) {
    switch (field) {
      case 'identity': h.identity=c.header.identity;h.identityType=c.header.identityType;break;
      case 'physical':
        for (const key of physical) h[key] = c.header[key];
        break;
      case 'portrait':
        h.portraitUrl = c.header.portraitUrl;
        h.portraitFit = c.header.portraitFit;
        break;
      case 'resources':
        next.resourceLinks = c.resourceLinks?.map((link) => ({ ...link, alternateActive: undefined }));
        next.equipment = c.equipment;
        next.equipmentNotes = c.equipmentNotes;
        break;
      case 'rules':
        next.validationRules = c.validationRules;
        break;
      case 'abilities':
        next.abilities = c.abilities;
        next.absentAbilities = c.absentAbilities;
        break;
      case 'attacks':
        next.manualOffenseRows = c.manualOffenseRows;
        break;
      default:
        Object.assign(next, { [field]: c[field] });
    }
  }
  if (c.powerUsage) {
    for (const { key, power } of getPowerSources(next, resources)) {
      const reserves = c.powerUsage[key]?.variable;
      if (!reserves) continue;
      for (const slot of [power, ...power.alternateEffects])
        for (const component of slot.components) {
          const configs = reserves[component.id]?.configurations;
          if (!configs?.length) continue;
          const usage = ((next.powerUsage ??= {})[key] ??= {});
          (usage.variable ??= {})[component.id] = { configurations: configs };
        }
    }
  }
  return next;
}

export function copyPackage(input: Package, name: string): Package {
  const character = duplicateCharacterWithNewIds(input.character, name);
  const ids = new Map<string, string>();
  const resources: IResource[] = [];
  for (const link of character.resourceLinks ?? []) {
    const source = input.resources.find((r) => r.id === link.resourceId);
    if (!source) throw new Error('transfer.missing');
    if (!ids.has(source.id)) {
      const copy = duplicateResource(source, source.name);
      ids.set(source.id, copy.id);
      resources.push(copy);
      const copies = getResourcePowers(copy);
      getResourcePowers(source).forEach(({ power }, index) => {
        const oldKey = resourcePowerUsageKey(source.id, power.id);
        const usage = character.powerUsage?.[oldKey];
        if (!usage?.variable || !character.powerUsage) return;
        const newPower = copies[index].power;
        const components = [newPower, ...newPower.alternateEffects].flatMap((p) => p.components);
        const variable = Object.fromEntries(
          [power, ...power.alternateEffects]
            .flatMap((p) => p.components)
            .flatMap((c, i) => (usage.variable?.[c.id] ? [[components[i].id, usage.variable[c.id]]] : [])),
        );
        delete character.powerUsage[oldKey];
        character.powerUsage[resourcePowerUsageKey(copy.id, newPower.id)] = { variable };
      });
    }
    link.resourceId = ids.get(source.id)!;
  }
  return { character, resources };
}

export function instantiatePersonal(
  model: PersonalArchetype,
  name = model.name,
  level = model.character.header.powerLevel,
  resources = true,
  rules = true,
): Package {
  const included = model.included.filter((k) => (resources || k !== 'resources') && (rules || k !== 'rules'));
  const character = filteredCharacter(model.character, included, model.resources);
  character.header.powerLevel = level;
  return copyPackage({ character, resources: model.resources }, name);
}

export function makeModel(
  input: Package,
  included: Section[],
  description: string,
  id = createId(),
  portrait?: string,
): PersonalArchetype {
  const name = input.character.header.name.trim();
  const character = filteredCharacter(input.character, included, input.resources);
  const copy = copyPackage({ character, resources: input.resources }, name);
  delete copy.character.characterId;
  return {
    id,
    name,
    description,
    included,
    ...copy,
    portrait: included.includes('portrait') ? portrait : undefined,
  };
}

export const ARCHETYPE_FORMAT = 'mm3e-archetypes';
const library = z.object({
  format: z.literal(ARCHETYPE_FORMAT),
  version: z.literal(1),
  items: z
    .array(
      z.object({
        id: z.string().uuid(),
        name: z.string().trim().min(1).max(200),
        description: z.string().max(4000),
        included: z.array(z.enum(sections)),
        character: CharacterSchema,
        resources: z.array(ResourceSchema),
        portrait: z
          .string()
          .max(14_000_000)
          .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/)
          .optional(),
      }),
    )
    .max(1000),
});
export function serializeArchetypes(items: PersonalArchetype[]) {
  return JSON.stringify({ format: ARCHETYPE_FORMAT, version: 1, items });
}
export function parseArchetypes(text: string): PersonalArchetype[] {
  const { items } = library.parse(JSON.parse(text));
  if (new Set(items.map((x) => x.id)).size !== items.length) throw new Error('duplicate archetype');
  return items.map((item) => {
    const resources = item.resources as IResource[];
    const character = filteredCharacter(item.character as ICharacter, item.included, resources);
    character.header.name = item.name;
    const linked = new Set(character.resourceLinks?.map((link) => link.resourceId));
    if (
      linked.size !== resources.length ||
      new Set(resources.map((r) => r.id)).size !== linked.size ||
      resources.some((r) => !linked.has(r.id))
    )
      throw new Error('transfer.missing');
    validateImportedReferences([character], resources);
    return {
      ...item,
      character,
      resources,
      portrait: item.included.includes('portrait') ? item.portrait : undefined,
    };
  });
}
