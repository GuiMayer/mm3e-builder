import { describe, expect, it } from 'vitest';
import { createDefaultCharacter } from '../entities/characterDefaults';
import { SKILL_DEFS } from '../entities/gameDataLoaders';
import type { IVehicleResource } from '../entities/types';
import { getLinkedResourceCharges, getLocalContributionTotals, getVehicleBaseTraits } from '../shared/lib/resourceCalculations';
import { getSkillTrainingWarning, memoryBonus, memoryChoices } from '../shared/lib/skillEligibility';

describe('alternate vehicle contributions', () => {
  it.each([[0, 0, 0], [2, 0, 2], [0, 2, 2], [2, 2, 3]])('prices %i and %i EP without charging for a zero share', (a, b, expected) => {
    const vehicles: IVehicleResource[] = ['a', 'b'].map(id => ({
      id, name: id, notes: '', createdAt: '', updatedAt: '', type: 'vehicle',
      ...getVehicleBaseTraits('huge'), size: 'huge', speed: 0, features: [], systems: [],
    }));
    const hero = createDefaultCharacter({ resourceLinks: vehicles.map(({ id }, i) => ({
      id, resourceId: id, alternateSetId: 'g', contributionEP: i ? b : a, isFree: false,
    })) });
    const charges = getLinkedResourceCharges(hero, vehicles);
    expect(charges).toHaveLength(2);
    expect(charges.reduce((n, item) => n + item.charged, 0)).toBe(expected);
    const totals = getLocalContributionTotals([{ character: hero }], vehicles, hero, charges);
    for (const item of charges) {
      expect(totals.get(item.resource.id)).toBe(item.charged);
      if (item.link.contributionEP === 0) expect(item.charged).toBe(0);
    }
  });
});

describe('Eidetic Memory', () => {
  const advantages = [{ advantageId: 'eidetic_memory', ranks: 1 }];
  const skill = { skillId: 'expertise', ranks: 0, subtype: 'Science' };
  const expertise = SKILL_DEFS.find(d => d.id === skill.skillId)!;

  it('keeps the training warning for practical tasks and other trained skills', () => {
    expect(getSkillTrainingWarning(skill, expertise, advantages, true)?.messageKey).toBe('skills.memoryTraining');
    expect(getSkillTrainingWarning(skill, expertise, advantages, true, 'information')).toBeNull();
    expect(getSkillTrainingWarning(skill, expertise, advantages, true, 'recall')).toBeNull();
    expect(getSkillTrainingWarning(skill, expertise, [], true, 'information')).toBeTruthy();
    expect(getSkillTrainingWarning(skill, expertise, advantages, false)).toBeNull();
    const tech = SKILL_DEFS.find(d => d.id === 'technology')!;
    expect(getSkillTrainingWarning({ ...skill, skillId: tech.id }, tech, advantages, true, 'recall')).toBeTruthy();
  });

  it('only adds five for recall or resistance to memory alteration', () => {
    expect(memoryChoices(advantages, 'expertise').map(memoryBonus)).toEqual([0, 5]);
    expect(memoryChoices(advantages, 'int')).toEqual(['recall']);
    expect(memoryChoices(advantages, 'resistance').map(memoryBonus)).toEqual([5]);
    expect(memoryChoices(advantages, undefined)).toEqual([]);
    expect(memoryChoices([], 'expertise')).toEqual([]);
  });
});
