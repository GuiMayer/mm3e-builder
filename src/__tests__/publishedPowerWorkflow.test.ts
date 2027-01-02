import { describe, expect, it } from 'vitest';
import { createDefaultCharacter } from '../entities/characterDefaults';
import { ADVANTAGE_DEFS, MODIFIER_DEFS, POWER_DEFS, SKILL_DEFS } from '../entities/gameDataLoaders';
import { CharacterPowerSchema } from '../entities/schemas';
import type { ICharacterPower } from '../entities/types';
import { getBlockingPowerSaveIssues } from '../features/power-builder/powerSavePolicy';
import { instantiatePowerTemplate, needsEnhancedTarget } from '../features/power-library/powerTemplateInstantiation';
import type { PowerTemplate } from '../features/power-library/types';
import { deriveCharacterDefenses } from '../shared/lib/derivedDefenses';
import { calculatePowerPricing } from '../shared/lib/mathEngine';
import { resolveEffectiveDuration, resolveEffectiveAction } from '../shared/lib/effectParameters';
import { buildTargetedEffectProfiles } from '../shared/lib/offenseSummary';
import { migratePower } from '../shared/lib/powerMigration';
import { validatePowerForSave } from '../shared/lib/semanticValidation';
import { resolveTraitState } from '../shared/lib/traitValues';
import { DEFAULT_VALIDATION_RULES as rules } from '../shared/lib/validationRules';

const templates = Object.values(import.meta.glob<PowerTemplate[]>('../data/power-library/profiles/*.ts',
  { eager: true, import: 'default' })).flat().filter(t => !t.requiresCharacterChanges);
const context = { powerDefs: POWER_DEFS, modifierDefs: MODIFIER_DEFS };
const draft = (id: string, ranks = 5) => instantiatePowerTemplate(templates.find(t => t.id === id)!, ranks);
const reopen = (power: ICharacterPower) => migratePower(CharacterPowerSchema.parse(JSON.parse(JSON.stringify(power))));
const price = (power: ICharacterPower) => calculatePowerPricing(power, POWER_DEFS, MODIFIER_DEFS).total;
const warnings = (power: ICharacterPower) => validatePowerForSave(power, rules, context).map(i => i.messageKey);

describe('published purchases in the builder', () => {
  it.each([
    ['speed-untouchable', 30],
    ['talent-perfect-defense-40', 20],
    ['talent-perfect-defense-80', 40],
    ['time-temporal-sidestep', 32],
  ] as const)('maintains %s with a standard action at the published cost', (id, total) => {
    const power = reopen(draft(id));
    const component = power.components.find(item => item.effectId === 'immunity')!;
    const effect = POWER_DEFS.find(item => item.id === 'immunity')!;
    const params = { effect, modifierDefs: MODIFIER_DEFS };
    expect(resolveEffectiveDuration(effect.duration, component, params).value).toBe('concentration');
    expect(resolveEffectiveAction(effect.action, component, params).maintenanceAction).toBe('standard');
    expect(warnings(power)).not.toContain('builder.validation.duration.concentration');
    expect(price(power)).toBe(total);
  });

  it('can save every published Immunity without inventing a package or changing its rank', () => {
    const recipes = templates.filter(t => t.components.some(c => c.effectId === 'immunity'));
    expect(recipes.length).toBeGreaterThanOrEqual(93);
    for (const recipe of recipes) {
      const power = instantiatePowerTemplate(recipe, 5);
      const saved = reopen(power);
      expect(getBlockingPowerSaveIssues(saved, rules, context), recipe.id).toEqual([]);
      expect(price(saved), recipe.id).toBe(price(power));
      expect(saved.components.find(c => c.effectId === 'immunity')?.ranks).toBe(
        power.components.find(c => c.effectId === 'immunity')?.ranks);
    }
  });

  it('distinguishes custom Immunity from incomplete legacy purchases and fixed packages', () => {
    const p = draft('meta-adaptive-immunity');
    expect(p.components[0]).toMatchObject({ immunityByRank: true, ranks: 140 });
    expect(price(p)).toBe(70);
    delete p.components[0].immunityByRank;
    expect(warnings(reopen(p))).toContain('diagnostic.variableCost');
    const option = POWER_DEFS.find(e => e.id === 'immunity')!.variableCost!.options.find(o => o.cost === 10)!;
    p.components[0] = { ...p.components[0], modifiers: [], variableCostOption: option.name };
    expect(price(reopen(p))).toBe(10);
    expect(price(reopen(draft('talent-perfect-defense-40')))).toBe(20);
  });

  it('projects Strength, defenses and skills after loading and removes bonuses on deactivation', () => {
    const powers = ['armor-strength-enhancement', 'speed-fast-defense', 'animal-terrifying-roar'].map(id => reopen(draft(id)));
    const hero = createDefaultCharacter({ powers });
    expect(resolveTraitState(hero).character.abilities.str).toBe(5);
    expect(deriveCharacterDefenses(hero, POWER_DEFS)).toMatchObject({ dodgeTotal: 5, parryTotal: 5 });
    expect(resolveTraitState(hero).character.skills.find(s => s.skillId === 'intimidation')?.ranks).toBe(5);
    expect(hero.abilities.str).toBe(0);
    hero.powerUsage = { ['power:' + powers[0].id]: { enabled: false } };
    expect(resolveTraitState(hero).character.abilities.str).toBe(0);
    expect(price(powers[0])).toBe(10);
  });

  it('does not generalize restricted bonuses or bind old text-only saves', () => {
    for (const id of ['strength-power-lifting', 'animal-crushing-grip', 'morphing-slingshot']) {
      const hero = createDefaultCharacter({ powers: [reopen(draft(id))] });
      expect(resolveTraitState(hero).character.abilities.str).toBe(0);
      expect(resolveTraitState(hero).warnings).toEqual([]);
    }
    const legacy = draft('armor-strength-enhancement');
    delete legacy.components[0].enhancedTarget;
    expect(resolveTraitState(createDefaultCharacter({ powers: [reopen(legacy)] })).character.abilities.str).toBe(0);
  });

  it('uses real advantage ids including selectable Combat Computer purchases', () => {
    const ids = ADVANTAGE_DEFS.map(a => a.id);
    for (const template of templates) for (const c of template.components) {
      if (c.fieldValues?.enhancedAdvantageId) expect(ids).toContain(c.fieldValues.enhancedAdvantageId);
      for (const choice of c.choices ?? []) if (choice.id === 'enhancedAdvantageId') {
        for (const option of choice.options ?? []) expect(ids).toContain(option.value);
      }
    }
    const hero = createDefaultCharacter({ powers: [reopen(draft('speed-lightning-reflexes', 2))] });
    expect(resolveTraitState(hero).character.advantages).toContainEqual(expect.objectContaining({ advantageId: 'improved_initiative', ranks: 2 }));
  });

  it('requires an actual choice for open enhancements', () => {
    const component = draft('kinetic-kinetic-absorption').components[0];
    expect(needsEnhancedTarget(component)).toBe(true);
    component.enhancedTarget = { kind: 'ability', key: 'str' };
    expect(needsEnhancedTarget(component)).toBe(false);
    expect(needsEnhancedTarget(draft('martial-natural-fighter').components[0])).toBe(true);
  });

  it('keeps localized circumstances on saved modifiers and catalog metadata out of saves', () => {
    const reactions = templates.filter(t => t.components.some(c => c.triggerText));
    expect(reactions.length).toBeGreaterThanOrEqual(23);
    for (const template of reactions) for (const language of ['en', 'pt-BR']) {
      const saved = reopen(instantiatePowerTemplate(template, 1, language));
      expect(warnings(saved), template.id).not.toContain('diagnostic.trigger');
      template.components.forEach((c, i) => {
        if (!c.triggerText) return;
        expect(saved.components[i]).not.toHaveProperty('triggerText');
        expect(saved.components[i].modifiers.some(m => m.options?.trigger === c.triggerText?.[language === 'en' ? 'en' : 'pt'])).toBe(true);
      });
    }
  });

  it('keeps Linked checks for real links and user-created duplicates', () => {
    for (const t of templates.filter(t => t.components.some(c => c.independentEffect))) {
      expect(warnings(reopen(instantiatePowerTemplate(t))).filter(k => k?.startsWith('diagnostic.linked')), t.id).toEqual([]);
    }
    expect(warnings(draft('armor-homing-missile'))).toContain('diagnostic.linkedRange');
    const linked = draft('speed-fast-defense');
    delete linked.components[1].independentEffect;
    expect(warnings(linked)).toContain('diagnostic.linkedDuplicate');
  });

  it.each([
    ['armor-mind-shield-one-power', 'Immunity 5'],
    ['armor-mind-shield-mental-effects', 'Immunity 10'],
    ['electrical-electrical-absorption-enhanced-trait', 'Enhanced Trait, Fades'],
    ['meta-power-theft-nullify', 'Nullify Powers'],
  ])('copies the matching formula for %s', (id, formula) => {
    expect(draft(id).notes).toContain('Original book configuration: ' + templates.find(t => t.id === id)!.sourceFormula);
    expect(templates.find(t => t.id === id)!.sourceFormula).toContain(formula);
  });
});

describe('Power Profiles edge cases', () => {
  it.each([
    ['martial-breaking-blow', 'Penetrating 2'],
    ['martial-ghost-fighting-1', 'Affects Insubstantial 1'],
    ['martial-ghost-fighting-2', 'Affects Insubstantial 2'],
    ['strength-finger-flick', 'Subtle 1'],
  ])('retains the modified unarmed attack for %s at zero Strength', (id, note) => {
    const power = reopen(draft(id));
    const hero = createDefaultCharacter({ powers: [power] });
    const profiles = () => buildTargetedEffectProfiles(hero, POWER_DEFS, SKILL_DEFS, ADVANTAGE_DEFS, MODIFIER_DEFS);
    expect(profiles().find(row => row.name === power.name)).toMatchObject({ resistance: 'Toughness DC 15', notes: note });
    hero.absentAbilities = ['str'];
    expect(profiles().some(row => row.name === power.name)).toBe(false);
    hero.absentAbilities = [];
    power.components[0].modifiers = [];
    expect(profiles().some(row => row.name === power.name)).toBe(false);
  });

  it('quotes the full Breaking Blow progression and prices additional Penetrating ranks', () => {
    const power = reopen(draft('martial-breaking-blow'));
    expect(power.notes).toContain('+1 point per additional rank');
    const penetrating = power.components[0].modifiers.find(m => m.modifierId === 'penetrating')!;
    for (const ranks of [2, 3, 5]) {
      penetrating.ranks = ranks;
      expect(price(power)).toBe(ranks - 1);
    }
  });

  it('grants Enhanced Teleport to others at one point per rank without changing legacy purchases', () => {
    const power = reopen(draft('teleport-spatial-beacon'));
    const c = power.components[0];
    expect(c).toMatchObject({ effectId: 'enhanced-trait', variableCostOption: 'Enhanced Teleport' });
    expect(needsEnhancedTarget(c)).toBe(false);
    expect(warnings(power)).toEqual([]);
    expect(price(power)).toBe(5);
    c.effectId = 'teleport';
    delete c.variableCostOption;
    delete c.fieldValues;
    power.notes = 'My old beacon';
    const legacy = reopen(power);
    expect(legacy.components[0].effectId).toBe('teleport');
    expect(legacy.notes).toBe(power.notes);
    expect(price(legacy)).toBe(5);
  });

  it('distinguishes dependent Power Theft from an explicitly linked legacy purchase', () => {
    const power = reopen(draft('meta-power-theft-affliction'));
    expect(power.components[1].independentEffect).toBe(true);
    expect(warnings(power)).toEqual([]);
    expect(price(power)).toBe(45);
    delete power.components[1].independentEffect;
    power.components[0].modifiers.push({ modifierId: 'linked', ranks: 1, isPowerSpecific: false });
    const legacy = reopen(power);
    expect(warnings(legacy)).toContain('diagnostic.linkedRange');
    expect(getBlockingPowerSaveIssues(legacy, rules, context)).toEqual([]);
    expect(price(legacy)).toBe(45);
  });

  it.each([
    ['armor-homing-missile', 13], ['earth-chasm', 20],
    ['mental-psychic-vampirism', 27], ['meta-power-theft-nullify', 45],
  ] as const)('explains the published exception in %s without suppressing range checks', (id, cost) => {
    const template = templates.find(t => t.id === id)!;
    for (const language of ['en', 'pt'] as const) {
      const power = reopen(instantiatePowerTemplate(template, 5, language));
      expect(power.notes).toContain(template.ruleNote![language]);
      expect(warnings(power)).toContain('diagnostic.linkedRange');
      expect(price(power)).toBe(cost);
    }
  });
});
