import { describe, expect, it } from 'vitest';
import { createDefaultCharacter } from '../entities/characterDefaults';
import { ADVANTAGE_DEFS, MODIFIER_DEFS, POWER_DEFS, SKILL_DEFS } from '../entities/gameDataLoaders';
import type { ICharacter, ICharacterPowerComponent } from '../entities/types';
import { collectSheetAudit } from '../shared/hooks/usePLValidation';
import { calcComponentCost, calculatePowerPricing } from '../shared/lib/mathEngine';
import { resolveEffectiveRange, resolveEffectiveAction } from '../shared/lib/effectParameters';
import { buildTargetedEffectProfiles } from '../shared/lib/offenseSummary';
import { validateCharacterSemantics, validatePowerForSave } from '../shared/lib/semanticValidation';
import { DEFAULT_VALIDATION_RULES as defaults, SANDBOX_VALIDATION_RULES as sandbox } from '../shared/lib/validationRules';
import { effectiveTraitCharacter } from '../shared/lib/traitValues';
import { getSkillTrainingWarning } from '../shared/lib/skillEligibility';
import { calculateSkillCheck } from '../shared/lib/skillCheck';
import { serializeCharacterJSON } from '../services/character-file/exportCharacter';
import { importCharacterJSON } from '../services/character-file/importCharacter';

const context = { powerDefs: POWER_DEFS, modifierDefs: MODIFIER_DEFS, advantageDefs: ADVANTAGE_DEFS, skillDefs: SKILL_DEFS };
function component(effectId: string, ...ids: string[]): ICharacterPowerComponent {
  return { id: 'test', effectId, ranks: 6, modifiers: ids.map(modifierId => ({
    modifierId, ranks: 1, isPowerSpecific: !['reaction', 'increased_range', 'reduced_range', 'area'].includes(modifierId),
  })) };
}
function sheet(c: ICharacterPowerComponent) {
  const character = createDefaultCharacter({ powers: [{ id: 'p', name: 'Test', components: [c], notes: '', alternateEffects: [] }] });
  character.header.powerLevel = 10;
  return character;
}
function enhanced(enhancedAdvantageId: string) {
  return sheet({ ...component('enhanced-trait'), ranks: 1, variableCostOption: 'Enhanced Advantage', fieldValues: { enhancedAdvantageId } });
}
function warnings(c: ICharacterPowerComponent, rules = defaults) {
  return validatePowerForSave(sheet(c).powers[0], rules, context).filter(x => x.severity === 'warning').map(x => x.messageKey);
}
const def = (c: ICharacterPowerComponent) => POWER_DEFS.find(p => p.id === c.effectId)!;
const cost = (c: ICharacterPowerComponent) => calcComponentCost(c, def(c), MODIFIER_DEFS);
const attacks = (h: ICharacter) => buildTargetedEffectProfiles(h, POWER_DEFS, SKILL_DEFS, ADVANTAGE_DEFS, MODIFIER_DEFS);
const violations = (h: ICharacter, rules = defaults) => collectSheetAudit(h, [], SKILL_DEFS, rules).checks.filter(row => row.violation);
const semantics = (advantages: ICharacter['advantages']) => validateCharacterSemantics(createDefaultCharacter({ advantages }), context).map(x => x.messageKey);

describe('Power prerequisites and legacy purchases', () => {
  it.each([
    ['deflect','redirect','reflect','redirectReflect'],
    ['immunity','redirect_immunity','reflect_immunity','redirectReflect'],
    ['luck-control','selective_luck','area_luck','luckArea'],
    ['teleport','limited_to_extended','extended','teleportExtended'],
    ['mind-reading','close_mind_reading','ranged_mind_reading','mindClose'],
  ])('%s warns without the prerequisite and preserves the purchase', (id, dependent, base, key) => {
    const c = component(id, dependent);
    const before = JSON.stringify(c);
    expect(warnings(c)).toContain('diagnostic.' + key);
    expect(warnings(c, sandbox)).not.toContain('diagnostic.' + key);
    expect(JSON.stringify(c)).toBe(before);
    expect(warnings(component(id, dependent, base))).not.toContain('diagnostic.' + key);
  });

  it('round-trips a legacy Close-only purchase without repricing it', async () => {
    const c = component('mind-reading','close_mind_reading');
    delete c.modifiers[0].isPowerSpecific;
    const restored = await importCharacterJSON(new File([serializeCharacterJSON(sheet(c), 'en', [])], 'hero.json', {type:'application/json'}));
    const saved = restored.powers[0].components[0];
    expect(cost(saved)).toBe(6);
    expect(saved.modifiers).toHaveLength(1);
    expect(attacks(restored).find(a => a.componentId === c.id)?.range).toBe('close');
    expect(warnings(saved)).toContain('diagnostic.mindClose');
  });

  it('keeps Deflect standard even with a legacy Reaction', () => {
    const c = component('deflect','reaction');
    c.modifiers[0].options = { trigger: 'Attacked' };
    expect(resolveEffectiveAction('standard', c, {effect:def(c),modifierDefs:MODIFIER_DEFS}).value).toBe('standard');
    expect(cost(c)).toBe(24);
    expect(warnings(c)).toContain('diagnostic.deflectAction');
  });
  it('limits forms and defaults Insubstantial Attack to Dodge', () => {
    const form = component('insubstantial','absent_strength');
    expect(warnings(form)).toEqual(expect.arrayContaining(['diagnostic.fluidStrength','diagnostic.formCap']));
    expect(warnings({...form,ranks:1})).toEqual([]);
    const attack = {...component('insubstantial','attack_insubstantial'),ranks:3};
    expect(attacks(sheet(attack)).find(a => a.componentId === attack.id)?.resistance).toBe('Dodge DC 13');
    attack.fieldValues = {resistance:'will'};
    expect(attacks(sheet(attack)).find(a => a.componentId === attack.id)?.resistance).toBe('Will DC 13');
  });
});

describe('Effective advantages and skill checks', () => {
  it.each([0,5])('combines Luck Control with %i natural ranks', ranks => {
    const c = component('luck-control','luck_advantage');
    c.ranks = 1;
    c.modifiers[0].ranks = 6 - ranks;
    const h = sheet(c);
    if (ranks) h.advantages.push({advantageId:'luck',ranks});
    expect(violations(h)[0]?.violation).toMatchObject({actual:6,limit:5});
    expect(violations(h,sandbox)).toEqual([]);
    expect(h.advantages[0]?.ranks ?? 0).toBe(ranks);
  });
  it.each(['evasion','attractive','inspire','takedown','precise_attack'])('checks the effective %s cap', id => {
    const h = enhanced(id);
    const max = ADVANTAGE_DEFS.find(a => a.id === id)!.maxRank!;
    h.advantages.push({advantageId:id,ranks:max});
    expect(violations(h)[0]?.violation).toMatchObject({actual:max+1,limit:max});
    expect(violations(h,sandbox)).toEqual([]);
  });
  it('distinguishes foe categories, qualified skills and attack choices', () => {
    expect(semantics([{advantageId:'favored_foe',subtype:'Undead',ranks:1},{advantageId:'skill_mastery',subtype:'Expertise: Magic',ranks:1}])).toEqual([]);
    for (const advantageId of ['improved_critical','precise_attack']) {
      expect(semantics([{advantageId,ranks:1}])).toContain('diagnostic.attackChoice');
    }
    const daze = {advantageId:'daze',ranks:1,subtype:'Deception'};
    expect(semantics([daze,{...daze,subtype:'Intimidation'}])).toEqual([]);
    for (const other of [daze,{...daze,subtype:'Athletics'},{...daze,ranks:2}]) {
      expect(semantics([daze,other])).toContain('diagnostic.dazeChoice');
    }
  });
  it('round-trips old and specialized advantage purchases without merging or splitting ranks', async () => {
    const h = createDefaultCharacter({ advantages: [
      { advantageId: 'precise_attack', ranks: 2 },
      { advantageId: 'precise_attack', ranks: 1, subtype: 'Ranged: Cover' },
      { advantageId: 'precise_attack', ranks: 1, subtype: 'Ranged: Concealment' },
      { advantageId: 'daze', ranks: 1, subtype: 'Deception' },
      { advantageId: 'daze', ranks: 1, subtype: 'Intimidation' },
      { advantageId: 'improved_critical', ranks: 2 },
    ] });
    const restored = await importCharacterJSON(new File([serializeCharacterJSON(h, 'en', [])], 'legacy.json', { type: 'application/json' }));
    expect(restored.advantages.map(a => [a.advantageId, a.ranks, a.subtype ?? null]))
      .toEqual(h.advantages.map(a => [a.advantageId, a.ranks, a.subtype ?? null]));
  });

  it('checks unpurchased INT skills with active Jack-of-all-trades', () => {
    const h = enhanced('jack_of_all_trades');
    h.abilities.int = 21;
    expect(violations(h).some(v => v.rule === 'validation.skill')).toBe(true);
    const tech = SKILL_DEFS.find(s => s.id === 'technology')!;
    expect(getSkillTrainingWarning({skillId:tech.id,ranks:0,subtype:null},tech,effectiveTraitCharacter(h).advantages,true)).toBeNull();
    h.abilities.int = 20;
    expect(violations(h)).toEqual([]);
  });
  it('suppresses unavailable attacks and checks without erasing ranks', () => {
    const c = component('damage');
    c.fieldValues = {damageBasis:'strength-based'};
    const h = sheet(c);
    h.absentAbilities = ['dex'];
    expect(attacks(h)).toEqual([]);
    h.absentAbilities = ['str'];
    const s = {skillId:'athletics',ranks:7,subtype:null};
    const skill = SKILL_DEFS.find(d => d.id === s.skillId)!;
    expect(calculateSkillCheck(h,s,skill)).toMatchObject({unavailable:true,ranks:7});
    h.absentAbilities = [];
    expect(calculateSkillCheck(h,s,skill).unavailable).toBeFalsy();
    expect(attacks(h)).toHaveLength(2);
  });
});

describe('Wave 10 composition', () => {
  it('keeps the dynamic allocation and the Variable reserve separate', () => {
    const h = sheet({ ...component('variable'), ranks: 2 });
    const power = h.powers[0];
    power.baseDynamic = true;
    power.alternateEffects.push({ id: 'other', name: 'Speed', notes: '', dynamic: true,
      components: [{ ...component('speed'), id: 'speed', ranks: 14 }] });
    const config = { ...sheet(component('damage')).powers[0], id: 'blast', name: 'Blast' };
    config.components[0].id = 'hit';
    const variable = { test: { activeId: 'blast', configurations: [config] } };
    const price = () => calculatePowerPricing(power, POWER_DEFS, MODIFIER_DEFS).total;
    const costBefore = price();
    h.powerUsage = { 'power:p': { allocations: { test: 1, speed: 7 }, variable } };
    expect(attacks(h).some(row => row.componentId === 'hit')).toBe(false);
    h.powerUsage = { 'power:p': { allocations: { test: 2, speed: 0 }, variable } };
    expect(attacks(h).filter(row => row.componentId === 'hit')).toHaveLength(1);
    expect(price()).toBe(costBefore);
    expect(variable.test.activeId).toBe('blast');
  });

  it('keeps device discounts independent of Linked, alternate and activated benefits', () => {
    const h = enhanced('improved_initiative');
    const p = h.powers[0];
    p.activation = 'move';
    p.removable = 'removable';
    p.components.push({ ...component('enhanced-trait'), id: 'def', ranks: 5,
      enhancedTarget: { kind: 'defense', key: 'dodge' } });
    p.alternateEffects.push({ id: 'ae', name: 'Speed', notes: '', dynamic: false, components: [{...component('speed'),id:'speed'}] });
    const price = () => calculatePowerPricing(p, POWER_DEFS, MODIFIER_DEFS).total;
    expect(price()).toBe(4); // (1 + 5 + 1 - 1) minus two points of Removable
    expect(effectiveTraitCharacter(h).defenses.dodge).toBe(5);
    for (const usage of [{enabled:false}, {branchId:'ae'}]) {
      h.powerUsage = { 'power:p': usage };
      expect(effectiveTraitCharacter(h).defenses.dodge).toBe(0);
      expect(effectiveTraitCharacter(h).advantages).toEqual([]);
      expect(price()).toBe(4);
    }
  });

  it.each([
    ['mind-reading','ranged_mind_reading','close_mind_reading','close',3],
    ['mind-reading','reduced_range','close_mind_reading','close',3],
    ['healing','increased_range','perception_healing','perception',24],
    ['variable','increased_range','perception_variable','perception',60],
  ] as const)('%s composes %s in either order', (id, first, second, target, pp) => {
    const c = component(id,first,second,...(id === 'variable' ? ['affects_others_variable'] : []));
    for (const modifiers of [c.modifiers,[...c.modifiers].reverse()]) {
      const test = {...c,modifiers};
      expect(resolveEffectiveRange(def(test).range,test,{effect:def(test),modifierDefs:MODIFIER_DEFS})).toEqual({value:target,diagnostics:[]});
      expect(cost(test)).toBe(pp);
      if (id === 'mind-reading') expect(attacks(sheet(test)).find(a=>a.componentId === c.id)).toMatchObject({range:'close',requiresAttackCheck:true});
    }
  });
  it.each([
    ['summon','multiple_minions_ranked','horde'],['weaken','broad','simultaneous'],
    ['deflect','reflect','redirect'],['teleport','extended','limited_to_extended'],
    ['mind-reading','ranged_mind_reading','close_mind_reading'],['healing','increased_range','perception_healing'],
  ])('%s checks prerequisite coverage, including legacy affected ranks', (id, base, dependent) => {
    const c = component(id,base,dependent);
    c.modifiers[0].options = {affectedRanks:3};
    expect(warnings(c)).toContain('diagnostic.prereqRanks');
    expect(warnings(c,sandbox)).not.toContain('diagnostic.prereqRanks');
    c.modifiers[1].affectedRanks = 3;
    expect(warnings(c)).not.toContain('diagnostic.prereqRanks');
  });
});
