import { z } from 'zod';
import { VariableReservesSchema } from '../../entities/schemas';
import type { ICharacter } from '../../entities/types';

// Published builds strip unknown object fields but keep powerUsage entries and
// their string branch IDs. No actual power source uses this reserved key.
const COMPATIBILITY_KEY = 'mm3e:character-extensions:v1';
const ExtensionsSchema = z.object({
  variables: z.record(z.string(), VariableReservesSchema),
  alternateEquipment: z.record(z.string(), z.boolean()),
});

/** Serializes newer fields once, in a slot that survives a save in older builds. */
export function encodeRollbackCompatibleCharacter(character: ICharacter): ICharacter {
  const variables: z.infer<typeof ExtensionsSchema>['variables'] = Object.fromEntries(
    Object.entries(character.powerUsage ?? {}).flatMap(([key, usage]) =>
      usage.variable ? [[key, usage.variable]] : []),
  );
  const alternateEquipment = Object.fromEntries((character.resourceLinks ?? []).flatMap(link =>
    link.alternateActive === undefined ? [] : [[link.id, link.alternateActive]],
  ));
  if (!Object.keys(variables).length && !Object.keys(alternateEquipment).length) return character;

  const powerUsage = Object.fromEntries(Object.entries(character.powerUsage ?? {}).map(([key, usage]) => {
    const compatibleUsage = { ...usage };
    delete compatibleUsage.variable;
    return [key, compatibleUsage];
  }));
  powerUsage[COMPATIBILITY_KEY] = { branchId: JSON.stringify({ variables, alternateEquipment }) };
  return {
    ...character,
    powerUsage,
    resourceLinks: character.resourceLinks?.map(link => {
      const compatibleLink = { ...link };
      delete compatibleLink.alternateActive;
      return compatibleLink;
    }),
  };
}

export function restoreRollbackCompatibleCharacter(character: ICharacter): ICharacter {
  const payload = character.powerUsage?.[COMPATIBILITY_KEY]?.branchId;
  if (!payload) return character;

  let raw: unknown;
  try {
    raw = JSON.parse(payload);
  } catch {
    return character;
  }
  const extensions = ExtensionsSchema.safeParse(raw);
  if (!extensions.success) return character;

  const powerUsage = { ...character.powerUsage };
  delete powerUsage[COMPATIBILITY_KEY];
  for (const [key, variable] of Object.entries(extensions.data.variables)) {
    if (key === COMPATIBILITY_KEY || !Object.hasOwn(powerUsage, key)) continue;
    const usage = powerUsage[key];
    powerUsage[key] = { ...usage, variable: usage.variable ?? variable };
  }
  return {
    ...character,
    powerUsage: Object.keys(powerUsage).length ? powerUsage : undefined,
    resourceLinks: character.resourceLinks?.map(link => {
      const active = extensions.data.alternateEquipment[link.id];
      return link.alternateActive !== undefined || typeof active !== 'boolean'
        ? link
        : { ...link, alternateActive: active };
    }),
  };
}
