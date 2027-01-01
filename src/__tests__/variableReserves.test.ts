import { describe, expect, it } from 'vitest';
import handbook from '../data/power-library/profiles/handbook';
import { createDefaultCharacter } from '../entities/characterDefaults';
import { duplicateCharacterWithNewIds } from '../entities/characterOperations';
import { ADVANTAGE_DEFS, MODIFIER_DEFS, POWER_DEFS, SKILL_DEFS } from '../entities/gameDataLoaders';
import type { ICharacter, ICharacterPower, ICharacterPowerComponent, IResource } from '../entities/types';
import { createPowerDraft } from '../features/power-builder/powerBuilderModel';
import { applyPowerTemplate } from '../features/power-library/powerTemplateApplication';
import { instantiatePowerTemplate } from '../features/power-library/powerTemplateInstantiation';
import { generateCharacterPDF } from '../services/pdf/pdfGenerator';
import { serializeCharacterJSON } from '../services/character-file/exportCharacter';
import { importCharacterJSON } from '../services/character-file/importCharacter';
import { describeActiveVariableAllocations } from '../services/variableAllocationExport';
import { collectCharacterValidationNotices } from '../shared/hooks/usePLValidation';
import { deriveCharacterDefenses } from '../shared/lib/derivedDefenses';
import { buildTargetedEffectProfiles } from '../shared/lib/offenseSummary';
import { calculateCharacterPointSummary } from '../shared/lib/pointSummary';
import {
  applyVariableConfiguration, clearUnavailableVariableAllocations, getActiveVariableAllocations,
  getPowerSources, resolvePowerUsage, resolveVariableReserves, withVariableReserve,
} from '../shared/lib/powerUsage';
import { prepareResourceImport } from '../shared/lib/resourceImport';
import { DEFAULT_VALIDATION_RULES } from '../shared/lib/validationRules';

function component(id: string, effectId: string, ranks: number): ICharacterPowerComponent {
  return { id, effectId, ranks, modifiers: [] };
}

function power(id: string, ...components: ICharacterPowerComponent[]): ICharacterPower {
  return { id, name: id, components, notes: '', alternateEffects: [] };
}

const suit: IResource = {
  id: '79fc67cc-4db4-4ec6-8c83-6bc34a1cf11a', type: 'custom', costMode: 'device',
  name: 'Modular suit', notes: '', createdAt: '', updatedAt: '',
  power: {
    ...power('Body systems', component('arms', 'variable', 2), component('legs', 'variable', 1)),
    removable: 'removable',
  },
};
const armGuard = power('Guard', component('armor', 'protection', 5));
const legAttack = power('Kick', component('kick', 'damage', 4));

function owner(...resources: IResource[]) {
  return createDefaultCharacter({
    resourceLinks: resources.map(resource => ({ id: `link-${resource.id}`, resourceId: resource.id, isFree: false })),
  });
}

function saveConfiguration(character: ICharacter, resources: IResource[], id: string, configuration: ICharacterPower, apply = false) {
  const source = getPowerSources(character, resources)[0];
  const usage = character.powerUsage?.[source.key] ?? {};
  const existing = usage.variable?.[id];
  const configurations = [...(existing?.configurations ?? []).filter(item => item.id !== configuration.id), configuration];
  const reserve = { ...existing, configurations };
  const nextUsage = { ...usage, variable: { ...usage.variable, [id]: reserve } };
  const next = apply ? applyVariableConfiguration(source, nextUsage, id, configuration.id)! : reserve;
  return { ...character, powerUsage: withVariableReserve(character, source.key, id, next) };
}

function profiles(character: ICharacter, resources: IResource[]) {
  return buildTargetedEffectProfiles(character, POWER_DEFS, SKILL_DEFS, ADVANTAGE_DEFS, MODIFIER_DEFS, undefined, resources);
}

describe('Variable reserves', () => {
  it('keeps the purchase cost and source-specific budgets separate from active grants', () => {
    const paid = owner(suit);
    const guarded = saveConfiguration(paid, [suit], 'arms', armGuard, true);
    const configured = saveConfiguration(guarded, [suit], 'legs', legAttack, true);
    const [source] = getPowerSources(configured, [suit]);
    expect(resolveVariableReserves(source, configured.powerUsage?.[source.key]).map(({ budget, spent }) => [budget, spent]))
      .toEqual([[10, 5], [5, 4]]);
    expect(deriveCharacterDefenses(configured, POWER_DEFS, [suit]).toughnessTotal).toBe(5);
    expect(profiles(configured, [suit]).find(profile => profile.componentId === 'kick')).toMatchObject({ effectRank: 4 });
    for (const character of [paid, configured]) {
      expect(calculateCharacterPointSummary(character, [suit], POWER_DEFS, MODIFIER_DEFS)).toMatchObject({
        resourcePPUsed: 16, totalSpent: 16, resourceEPUsed: 0,
      });
    }
  });

  it('keeps unallocated characters in manual use and rejects spending another reserve’s available PP', () => {
    const overBudget = power('Expensive', component('expensive', 'damage', 6));
    const character = saveConfiguration(owner(suit), [suit], 'legs', overBudget);
    const [source] = getPowerSources(character, [suit]);
    const usage = character.powerUsage![source.key];
    expect(applyVariableConfiguration(source, usage, 'legs', overBudget.id)).toBeUndefined();
    expect(usage.variable?.legs.configurations).toEqual([overBudget]);
    expect(getActiveVariableAllocations(character, [suit])).toEqual([]);
    expect(resolvePowerUsage(source, usage).components.map(entry => entry.id)).toEqual(['arms', 'legs']);
  });

  it('copies a published power through the same Builder library path and applies it as an allocation', () => {
    const recipe = instantiatePowerTemplate(handbook.find(item => item.id === 'handbook-blast')!, 2, 'en');
    const draft = createPowerDraft();
    const configuration = applyPowerTemplate(draft, recipe, { kind: 'component', componentId: draft.components[0].id }, true);
    const character = saveConfiguration(owner(suit), [suit], 'legs', configuration, true);
    expect(getActiveVariableAllocations(character, [suit])[0]).toMatchObject({ spent: 4, budget: 5 });
    expect(profiles(character, [suit]).find(profile => profile.componentId === configuration.components[0].id))
      .toMatchObject({ range: 'ranged', effectRank: 2 });
    expect(character.powers).toEqual([]);
  });

  it('keeps the applied snapshot when editing the saved copy and clears the allocation when the source is lost', () => {
    const active = saveConfiguration(owner(suit), [suit], 'arms', armGuard, true);
    const editedGuard = power(armGuard.id, component('armor', 'protection', 2));
    const edited = saveConfiguration(active, [suit], 'arms', editedGuard);
    expect(deriveCharacterDefenses(edited, POWER_DEFS, [suit]).toughnessTotal).toBe(5);
    const unlinked = clearUnavailableVariableAllocations({ ...edited, resourceLinks: [] }, [suit]);
    const restoredLink = { ...unlinked, resourceLinks: active.resourceLinks };
    const [source] = getPowerSources(restoredLink, [suit]);
    const reserve = resolveVariableReserves(source, restoredLink.powerUsage?.[source.key])[0];
    expect(reserve.configurations).toEqual([editedGuard]);
    expect(reserve.active).toBeUndefined();
    expect(deriveCharacterDefenses(restoredLink, POWER_DEFS, [suit]).toughnessTotal).toBe(0);
  });

  it('uses the actual active branch of a configuration copied with alternate effects', () => {
    const configuration = {
      ...power('Modes', component('armor', 'protection', 5)),
      alternateEffects: [{ id: 'strike', name: 'Strike', notes: '', dynamic: false, components: legAttack.components }],
    };
    const character = saveConfiguration(owner(suit), [suit], 'arms', configuration);
    const [source] = getPowerSources(character, [suit]);
    const active = applyVariableConfiguration(source, character.powerUsage![source.key], 'arms', configuration.id, 'strike')!;
    const switched = { ...character, powerUsage: withVariableReserve(character, source.key, 'arms', active) };
    expect(deriveCharacterDefenses(switched, POWER_DEFS, [suit]).toughnessTotal).toBe(0);
    expect(profiles(switched, [suit]).filter(profile => profile.componentId === 'kick')).toHaveLength(1);
  });

  it('ends the active reserve when switching its parent branch and keeps the saved configuration', () => {
    const sourcePower = {
      ...suit.power,
      alternateEffects: [{ id: 'other', name: 'Other mode', notes: '', dynamic: false, components: [component('loud', 'feature', 1)] }],
    };
    const active = saveConfiguration(createDefaultCharacter({ powers: [sourcePower] }), [], 'arms', armGuard, true);
    const [source] = getPowerSources(active);
    const usage = active.powerUsage![source.key];
    const changed = clearUnavailableVariableAllocations({
      ...active, powerUsage: { [source.key]: { ...usage, branchId: 'other' } },
    }, []);
    const switchedBack = { ...changed, powerUsage: { [source.key]: { ...changed.powerUsage![source.key], branchId: 'base' } } };
    expect(getActiveVariableAllocations(switchedBack)).toEqual([]);
    expect(switchedBack.powerUsage![source.key].variable?.arms.configurations).toEqual([armGuard]);
  });

  it('turns a Variable attack over NP into an advisory and respects the disabled rule', () => {
    const character = saveConfiguration(owner(suit), [suit], 'legs', legAttack, true);
    character.header.powerLevel = 1;
    expect(collectCharacterValidationNotices(character, [suit], SKILL_DEFS))
      .toContainEqual(expect.objectContaining({ actual: 4, limit: 2, severity: 'warning' }));
    expect(collectCharacterValidationNotices(character, [suit], SKILL_DEFS, {
      ...DEFAULT_VALIDATION_RULES, enforcePLLimits: false,
    })).toEqual([]);
  });

  it('round-trips active and saved configurations through schema validation and resource conflict copy', async () => {
    const initial = saveConfiguration(owner(suit), [suit], 'arms', armGuard, true);
    const character = saveConfiguration(initial, [suit], 'legs', legAttack);
    const portable = { ...character, characterId: 'fdbe0d0c-9fc7-4d00-9135-a3cdbaf7de49' };
    const json = serializeCharacterJSON(portable, 'en', [suit]);
    const loaded = await importCharacterJSON(new File([json], 'hero.json', { type: 'application/json' }));
    const imported = prepareResourceImport(loaded, [suit], [{ ...suit, name: 'Old suit' }], 'copy');
    const [source] = getPowerSources(imported.character, imported.resources);
    const reserves = resolveVariableReserves(source, imported.character.powerUsage?.[source.key]);
    expect(reserves[0].active?.id).toBe(armGuard.id);
    expect(reserves[1].configurations).toEqual([legAttack]);
    expect(reserves[1].active).toBeUndefined();
    const [exported] = describeActiveVariableAllocations(imported.character, imported.resources, POWER_DEFS);
    expect(exported).toMatchObject({ configuration: 'Guard', allocation: '5/10 PP', effects: 'Protection 5' });
    const pdf = await generateCharacterPDF({
      character: imported.character, resources: imported.resources, powerDefs: POWER_DEFS, modifierDefs: MODIFIER_DEFS,
      skillDefs: Object.fromEntries(SKILL_DEFS.map(def => [def.id, def])),
      advantageDefs: Object.fromEntries(ADVANTAGE_DEFS.map(def => [def.id, def])),
    });
    expect(pdf.html).toContain('Variable reserves');
    expect(pdf.html).toContain('10 PP');
    expect(pdf.html).not.toContain('Variable allocations');
    expect(pdf.html).not.toContain('5/10 PP');
    expect(pdf.html).not.toContain('Guard');
  });

  it('remaps the reserve component identity when duplicating a character-owned power', () => {
    const character = createDefaultCharacter({ powers: [suit.power] });
    const active = saveConfiguration(character, [], 'arms', armGuard, true);
    const duplicate = duplicateCharacterWithNewIds(active, 'Copy');
    const [reserve] = getActiveVariableAllocations(duplicate);
    expect(reserve.component.id).not.toBe('arms');
    expect(reserve.active.id).not.toBe(armGuard.id);
    expect(reserve.configurations[0].id).toBe(reserve.active.id);
    expect(reserve.active.name).toBe(armGuard.name);
  });
});
