import { describe, expect, it } from 'vitest';
import { createDefaultCharacter } from '../entities/characterDefaults';
import type { IResource } from '../entities/types';
import { getCharacterResourceEPUsed, getLinkedResourceCharges, getLocalContributionTotals, getResourceEPCost, getVehicleBaseTraits } from '../shared/lib/resourceCalculations';
import { migrateLegacyEquipmentToResources } from '../shared/lib/resourceMigration';
import { getPowerSources, resolvePowerUsage } from '../shared/lib/powerUsage';
import { buildTargetedEffectProfiles } from '../shared/lib/offenseSummary';

const now = '2026-08-16T00:00:00.000Z';
const gear: IResource = { id: 'gear-1', type: 'gear', name: 'Scanner', notes: '', createdAt: now, updatedAt: now, power: { id: 'power-1', name: 'Scanner', components: [], notes: '', alternateEffects: [] } };

describe('Resources domain', () => {
  it('aggregates only needed shared EP, preserving free items and alternate pricing on other sheets', () => {
    const scanner = { ...gear, power: { ...gear.power, components: [{ id: 'scan', effectId: 'damage', ranks: 5, modifiers: [] }] } };
    const library: IResource[] = [scanner, { ...scanner, id: 'other' }, { ...scanner, id: 'device', costMode: 'device' }];
    const link = { id: 'link', resourceId: gear.id, isFree: false };
    const active = createDefaultCharacter({ resourceLinks: [
      { ...link, contributionEP: 2 },
      { ...link, id: 'device', resourceId: 'device', contributionEP: 9 },
    ] });
    const partner = createDefaultCharacter({ resourceLinks: [
      { ...link, alternateSetId: 'pair', contributionEP: 3 },
      { ...link, alternateSetId: 'pair', id: 'second', resourceId: 'other', contributionEP: 6 },
    ] });
    const free = createDefaultCharacter({ resourceLinks: [{ ...link, isFree: true }] });
    const tabs = [active, partner, free].map(character => ({ character }));
    const charges = getLinkedResourceCharges(active, library);
    expect(getLocalContributionTotals(tabs, library, active, charges)).toEqual(new Map([[gear.id, 3]]));
    expect(getLocalContributionTotals(tabs, library, free, getLinkedResourceCharges(free, library)).size).toBe(0);
  });

  it('counts only paid linked resources', () => {
    const character = createDefaultCharacter({ resourceLinks: [{ id: 'link-1', resourceId: 'gear-1', isFree: false, contributionEP: 4 }, { id: 'link-2', resourceId: 'gear-1', isFree: true, contributionEP: 99 }] });
    expect(getCharacterResourceEPUsed(character, [gear])).toBe(4);
  });

  it('uses the vehicle base traits and never produces a negative EP cost', () => {
    const base = getVehicleBaseTraits('large');
    const vehicle: IResource = { id: 'vehicle-1', type: 'vehicle', name: 'Van', notes: '', createdAt: now, updatedAt: now, size: 'large', strength: base.strength, speed: 0, defense: base.defense, toughness: base.toughness, features: [], systems: [] };
    expect(getResourceEPCost(vehicle)).toBeGreaterThanOrEqual(0);
  });

  it('migrates legacy equipment to paid Gear links exactly once', () => {
    const character = createDefaultCharacter({ equipment: [{ id: 'old-item', name: 'Legacy belt', components: [], notes: '', alternateEffects: [] }] });
    const result = migrateLegacyEquipmentToResources(character);
    expect(result.character.equipment).toEqual([]);
    expect(result.character.resourceLinks).toHaveLength(1);
    expect(result.resources[0].type).toBe('gear');
    expect(migrateLegacyEquipmentToResources(result.character).resources).toEqual([]);
  });

  it('uses stable IDs when an interrupted Equipment migration is retried', () => {
    const character = createDefaultCharacter({
      characterId: '3d594650-3436-4e36-a785-6ad065f3c7b4',
      equipment: [{ id: 'old-item', name: 'Legacy belt', components: [], notes: '', alternateEffects: [] }],
    });

    const first = migrateLegacyEquipmentToResources(character);
    const retry = migrateLegacyEquipmentToResources(character);

    if (first.resources[0].type !== 'gear' || retry.resources[0].type !== 'gear') {
      throw new Error('Expected legacy Equipment to migrate as Gear.');
    }
    expect(retry.resources[0].id).toBe(first.resources[0].id);
    expect(retry.resources[0].power.id).toBe(first.resources[0].power.id);
    expect(retry.character.resourceLinks?.[0].id).toBe(first.character.resourceLinks?.[0].id);
  });

  it('preserves an equipment power selection while moving it into the library', () => {
    const equipment = {
      ...gear.power, id: 'old-item',
      components: [{ id: 'movement', effectId: 'flight', ranks: 5, modifiers: [] }],
    };
    const oldKey = `equipment:${equipment.id}`;
    const selection = { enabled: false, recipient: 'character' as const };
    const character = createDefaultCharacter({ equipment: [equipment], powerUsage: { [oldKey]: selection } });
    const result = migrateLegacyEquipmentToResources(character);
    const [source] = getPowerSources(result.character, result.resources);

    expect(source.key).not.toBe(oldKey);
    expect(result.character.powerUsage).toEqual({ [source.key]: selection });
    expect(resolvePowerUsage(source, result.character.powerUsage?.[source.key]).components).toEqual([]);
    expect(character.powerUsage).toEqual({ [oldKey]: selection });
  });

  it('includes linked resource effects in the shared Targeted Effects derivation', () => {
    const character = createDefaultCharacter({ resourceLinks: [{ id: 'link-1', resourceId: 'blaster', isFree: false }] });
    const blaster: IResource = { ...gear, id: 'blaster', name: 'Blaster', power: { ...gear.power, components: [{ id: 'component-1', effectId: 'damage', ranks: 5, modifiers: [] }] } };
    const profiles = buildTargetedEffectProfiles(character, [{ id: 'damage', name: 'Damage', type: 'attack', baseCost: 1, action: 'standard', range: 'ranged', duration: 'instant', description: '', variableCost: null, extras: [], flaws: [] }], [], [], [], undefined, [blaster]);
    expect(profiles.some((profile) => profile.sourceType === 'resource' && profile.sourceName === 'Blaster')).toBe(true);
  });
});
