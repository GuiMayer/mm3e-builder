import { describe, expect, it } from 'vitest';
import { createDefaultCharacter } from '../entities/characterDefaults';
import { ADVANTAGE_DEFS, MODIFIER_DEFS, POWER_DEFS, SKILL_DEFS } from '../entities/gameDataLoaders';
import type { ICharacter, ICharacterPower, ICharacterPowerComponent, IResource } from '../entities/types';
import { collectCharacterValidationNotices } from '../shared/hooks/usePLValidation';
import { deriveCharacterDefenses } from '../shared/lib/derivedDefenses';
import { buildTargetedEffectProfiles } from '../shared/lib/offenseSummary';
import { calculateSkillCheck } from '../shared/lib/skillCheck';
import { effectiveTraitCharacter } from '../shared/lib/traitValues';
import { renderDefensesSection } from '../services/pdf/components/DefensesSection';

function power(id: string, components: ICharacterPowerComponent[]): ICharacterPower {
  return { id, name: id, components, notes: '', alternateEffects: [] };
}

function profiles(character: ICharacter, resources: IResource[] = []) {
  return buildTargetedEffectProfiles(character, POWER_DEFS, SKILL_DEFS, ADVANTAGE_DEFS, MODIFIER_DEFS, undefined, resources);
}

function skillTotal(character: ICharacter, skillId: string) {
  const definition = SKILL_DEFS.find(candidate => candidate.id === skillId)!;
  const skill = character.skills.find(candidate => candidate.skillId === skillId) ?? { skillId, subtype: null, ranks: 0 };
  return calculateSkillCheck(character, skill, definition).total;
}

const damage: ICharacterPowerComponent = { id: 'strike', effectId: 'damage', ranks: 8, modifiers: [], fieldValues: { damageBasis: 'strength-based' } };
const strength: ICharacterPowerComponent = { id: 'strength', effectId: 'enhanced-trait', ranks: 8, modifiers: [], enhancedTarget: { kind: 'ability', key: 'str' } };

describe('targeted effect and Power Level regressions', () => {
  it('previews a regular alternate attack with its own traits regardless of selection', () => {
    const character = createDefaultCharacter({
      powers: [{
        ...power('Strong Form', [strength]),
        alternateEffects: [{ id: 'strike-branch', name: 'Power Strike', dynamic: false, notes: '', components: [damage] }],
      }],
    });
    character.abilities.str = 2;
    character.abilities.fgt = 8;

    for (const branchId of ['base', 'strike-branch']) {
      character.powerUsage = { 'power:Strong Form': { branchId } };
      expect(profiles(character).find(row => row.componentId === damage.id)).toMatchObject({
        bonusValue: 8, effectRank: 10, resistance: 'Toughness DC 25',
      });
      expect(collectCharacterValidationNotices(character, [], SKILL_DEFS)).toEqual([]);
    }
  });

  it('includes the alternate attack’s own enhancement when previewing an inactive branch', () => {
    const character = createDefaultCharacter({
      powers: [{
        ...power('Array', []),
        alternateEffects: [{ id: 'strong-strike', name: 'Strong Strike', dynamic: false, notes: '', components: [strength, damage] }],
      }],
    });
    character.abilities.fgt = 5;
    expect(profiles(character).find(row => row.componentId === damage.id)).toMatchObject({ effectRank: 16 });
    expect(collectCharacterValidationNotices(character, [], SKILL_DEFS)).toContainEqual(expect.objectContaining({
      rule: 'validation.attackDamage', severity: 'warning', actual: 21, limit: 20,
    }));
  });

  it('previews alternate equipment without the currently selected item’s enhancement', () => {
    const resources: IResource[] = [
      { id: 'belt', type: 'gear', name: 'Belt', notes: '', createdAt: '', updatedAt: '', power: power('Belt', [strength]) },
      { id: 'glove', type: 'gear', name: 'Glove', notes: '', createdAt: '', updatedAt: '', power: power('Glove', [damage]) },
    ];
    const character = createDefaultCharacter({
      resourceLinks: [
        { id: 'belt-link', resourceId: 'belt', isFree: false, alternateSetId: 'equipment' },
        { id: 'glove-link', resourceId: 'glove', isFree: false, alternateSetId: 'equipment' },
      ],
    });

    expect(profiles(character, resources).find(row => row.sourceType === 'unarmed')?.effectRank).toBe(8);
    expect(profiles(character, resources).find(row => row.componentId === damage.id)?.effectRank).toBe(8);
  });

  it.each(['Desarmado', 'Unarmed', 'Ataque Desarmado', 'Unarmed Attack'])('applies the %s specialization and scoped Improved Critical', subtype => {
    const character = createDefaultCharacter({
      skills: [{ skillId: 'close_combat', ranks: 7, subtype }],
      advantages: [{ advantageId: 'improved_critical', ranks: 4, subtype: 'Desarmado' }],
      powers: [power('Other Attack', [{ ...damage, ranks: 1, fieldValues: undefined }])],
    });
    character.abilities.fgt = 5;
    character.abilities.str = 10;

    expect(profiles(character).find(row => row.sourceType === 'unarmed')).toMatchObject({ bonusValue: 12, effectRank: 10, notes: 'Crit 16–20' });
    expect(profiles(character).find(row => row.sourceType === 'power')?.notes).toBe('');
    expect(collectCharacterValidationNotices(character, [], SKILL_DEFS)).toContainEqual(expect.objectContaining({
      rule: 'validation.attackDamage', severity: 'warning', actual: 22, limit: 20,
    }));
    expect(collectCharacterValidationNotices(character, [], SKILL_DEFS, { enforcePLLimits: false })).toEqual([]);
  });

  it('handles touch Healing and the intrinsic resistances of Mind Reading and Illusion', () => {
    const character = createDefaultCharacter({
      powers: [
        power('Healing', [{ id: 'heal', effectId: 'healing', ranks: 11, modifiers: [] }]),
        power('Mind Reading', [{ id: 'read', effectId: 'mind-reading', ranks: 11, modifiers: [] }]),
        power('Illusion', [{ id: 'illusion', effectId: 'illusion', ranks: 8, modifiers: [] }]),
      ],
    });
    const entries = profiles(character);
    expect(entries.find(entry => entry.componentId === 'heal')).toMatchObject({
      range: 'close', interaction: 'targeted', causesResistance: false, requiresAttackCheck: false,
    });
    expect(entries.find(entry => entry.componentId === 'read')).toMatchObject({ causesResistance: true, requiresAttackCheck: false, resistance: 'Will DC 21' });
    expect(entries.find(entry => entry.componentId === 'illusion')).toMatchObject({ causesResistance: true, requiresAttackCheck: false, resistance: 'Insight DC 18' });
    expect(collectCharacterValidationNotices(character, [], SKILL_DEFS)).toEqual([
      expect.objectContaining({ rule: 'validation.resistedEffect', severity: 'warning', params: { effect: 'Mind Reading', rank: 11, powerLevel: 10 } }),
    ]);
    expect(collectCharacterValidationNotices(character, [], SKILL_DEFS, { enforcePLLimits: false, enforceAccuratePLCap: true })).toEqual([]);
  });

  it('uses the attack trade-off for Mind Reading that requires a ranged attack check', () => {
    const character = createDefaultCharacter({
      powers: [power('Ranged Mind Reading', [{
        id: 'read', effectId: 'mind-reading', ranks: 11,
        modifiers: [{ modifierId: 'ranged_mind_reading', ranks: 1, isPowerSpecific: true }],
      }])],
    });
    expect(profiles(character).find(entry => entry.componentId === 'read')).toMatchObject({
      range: 'ranged', requiresAttackCheck: true, causesResistance: true, resistance: 'Will DC 21',
    });
    expect(collectCharacterValidationNotices(character, [], SKILL_DEFS)).toEqual([]);
  });
});

describe('defense and size regressions', () => {
  it('preserves purchased ranks while removing unavailable defenses and close attacks', () => {
    const character = createDefaultCharacter({
      absentAbilities: ['agl', 'sta', 'int', 'fgt'],
      defenses: { dodge: 4, parry: 0, fortitude: 4, will: 4 },
      advantages: [{ advantageId: 'close_attack', ranks: 5, subtype: null }],
      powers: [
        power('Close Attack', [{ ...damage, id: 'close' }]),
        power('Ranged Attack', [{ ...damage, id: 'ranged', modifiers: [{ modifierId: 'increased_range', ranks: 1 }] }]),
      ],
    });
    const defenses = deriveCharacterDefenses(character, POWER_DEFS);
    expect(defenses).toMatchObject({ dodgeTotal: null, fortitudeTotal: null, willTotal: null });
    expect(character.defenses).toMatchObject({ dodge: 4, fortitude: 4, will: 4 });
    expect(profiles(character).map(profile => profile.componentId)).toEqual(['ranged']);

    const defensePdf = renderDefensesSection({ character, defensesCost: 12, toughnessTotal: 0, initiativeTotal: 0 });
    expect(defensePdf.match(/class="defense-value">—</g)).toHaveLength(3);
    expect(collectCharacterValidationNotices(character, [], SKILL_DEFS, { enforcePLLimits: false, enforceAbsentAbilityRestrictions: true }))
      .toEqual(expect.arrayContaining([
        expect.objectContaining({ rule: 'validation.absentAbility', params: { ability: 'INT' } }),
        expect.objectContaining({ formula: 'validation.closeAttackUsesAbsentFighting', params: { power: 'Close Attack' } }),
      ]));
    expect(collectCharacterValidationNotices(character, [], SKILL_DEFS, { enforcePLLimits: false, enforceAbsentAbilityRestrictions: false })).toEqual([]);
  });

  it('projects active Growth, adds its penalties and restores traits on deactivation', () => {
    const character = createDefaultCharacter({
      powers: [power('Growth', [{ id: 'growth', effectId: 'growth', ranks: 8, modifiers: [] }])],
      skills: [{ skillId: 'stealth', ranks: 2, subtype: null, otherBonus: 1 }],
    });
    expect(profiles(character).find(row => row.sourceType === 'unarmed')?.effectRank).toBe(8);
    expect(deriveCharacterDefenses(character, POWER_DEFS)).toMatchObject({ toughnessTotal: 8, fortitudeTotal: 8, dodgeTotal: -4, parryTotal: -4 });
    expect(skillTotal(character, 'stealth')).toBe(-5);
    expect(skillTotal(character, 'intimidation')).toBe(4);
    expect(character.skills[0]).toMatchObject({ ranks: 2, otherBonus: 1 });

    character.powerUsage = { 'power:Growth': { enabled: false } };
    expect(deriveCharacterDefenses(character, POWER_DEFS)).toMatchObject({ toughnessTotal: 0, fortitudeTotal: 0, dodgeTotal: 0, parryTotal: 0 });
    expect(skillTotal(character, 'stealth')).toBe(3);
  });

  it('applies Growth to Toughness for constructs lacking Stamina and rounds Dodge and Parry penalties up', () => {
    const character = createDefaultCharacter({
      absentAbilities: ['sta'],
      powers: [power('Growth', [{ id: 'growth', effectId: 'growth', ranks: 3, modifiers: [] }])],
    });
    expect(deriveCharacterDefenses(character, POWER_DEFS)).toMatchObject({ toughnessTotal: 3, fortitudeTotal: null, dodgeTotal: -2, parryTotal: -2 });
    expect(effectiveTraitCharacter(character).abilities.sta).toBe(0);
  });

  it('applies Shrinking to damage, active defenses and skills and checks the resulting NP', () => {
    const character = createDefaultCharacter({
      powers: [power('Shrinking', [{ id: 'shrinking', effectId: 'shrinking', ranks: 12, modifiers: [] }])],
      skills: [{ skillId: 'stealth', ranks: 9, subtype: null }],
    });
    expect(profiles(character).find(row => row.sourceType === 'unarmed')?.effectRank).toBe(-3);
    expect(deriveCharacterDefenses(character, POWER_DEFS)).toMatchObject({ dodgeTotal: 6, parryTotal: 6 });
    expect(skillTotal(character, 'stealth')).toBe(21);
    expect(skillTotal(character, 'intimidation')).toBe(-6);
    expect(collectCharacterValidationNotices(character, [], SKILL_DEFS)).toContainEqual(expect.objectContaining({ actual: 21, limit: 20, severity: 'warning' }));
    expect(collectCharacterValidationNotices(character, [], SKILL_DEFS, { enforcePLLimits: false })).toEqual([]);
  });
});
