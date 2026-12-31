import { expect, it } from 'vitest';
import { createDefaultCharacter } from '../entities/characterDefaults';
import { ADVANTAGE_DEFS, MODIFIER_DEFS, POWER_DEFS, SKILL_DEFS } from '../entities/gameDataLoaders';
import { calculatePowerPricing } from '../shared/lib/mathEngine';
import { buildTargetedEffectProfiles } from '../shared/lib/offenseSummary';
import { instantiatePowerTemplate } from '../features/power-library/powerTemplateInstantiation';
import { serializeCharacterJSON } from '../services/character-file/exportCharacter';
import { importCharacterJSON } from '../services/character-file/importCharacter';
import animal from '../data/power-library/profiles/animal';
import armor from '../data/power-library/profiles/armor';
import light from '../data/power-library/profiles/light';
import sonic from '../data/power-library/profiles/sonic';
import speed from '../data/power-library/profiles/speed';
import weather from '../data/power-library/profiles/weather';

const recipes = [...animal, ...armor, ...light, ...sonic, ...speed, ...weather];
const recipe = (id: string) => recipes.find(t => t.id === id)!;
it.each([
  'light-hypnotic-strobe', 'light-blinding-beam', 'light-blinding-burst',
  'light-blinding-aura', 'light-dazzling-burst', 'weather-thunderclap',
])('uses the printed initial resistance for %s and keeps the recovery trait', id => {
  const power = instantiatePowerTemplate(recipe(id), 5);
  const sheet = createDefaultCharacter({ powers: [power] });
  const roll = buildTargetedEffectProfiles(sheet, POWER_DEFS, SKILL_DEFS, ADVANTAGE_DEFS, MODIFIER_DEFS)
    .find(row => row.sourceType === 'power');
  const will = id === 'light-hypnotic-strobe';
  expect(roll?.resistance).toBe(will ? 'Will DC 15' : 'Dodge DC 15');
  expect(power.components[0].fieldValues?.resistance).toBe(will ? 'will' : 'fortitude');
});

it.each([
  ['animal-animal-senses-variable', 'Variable 1'],
  ['armor-surface-shock-damage', 'Damage, Reaction'],
  ['speed-vibrational-phasing-permeate', 'Movement 3'],
  ['weather-fog-concealment', 'Visual Concealment Attack 2'],
  ['weather-immunity-to-weather-10', 'Immunity 10'],
])('matches the selected variant in the original text and copied notes for %s', (id, text) => {
  const t = recipe(id);
  expect(t.sourceFormula).toContain(text);
  expect(t.audit.formula).toContain(text);
  expect(instantiatePowerTemplate(t).notes).toContain('Original book configuration: ' + text);
});

it.each([1, 2, 5, 20])('scales Extended Hearing to rank %i', ranks => {
  const p = instantiatePowerTemplate(recipe('sonic-enhanced-hearing'), ranks);
  expect(p.components[0].senseTraits?.[0].ranks).toBe(ranks);
  expect(calculatePowerPricing(p, POWER_DEFS, MODIFIER_DEFS).total).toBe(ranks);
});

it('does not reapply updated templates to an existing sheet', async () => {
  const p = instantiatePowerTemplate(recipe('light-hypnotic-strobe'), 3);
  p.components[0].fieldValues = { resistance: 'fortitude' };
  p.notes = 'Original custom notes';
  const sheet = createDefaultCharacter({ powers: [p] });
  const file = new File([serializeCharacterJSON(sheet, 'en', [])], 'legacy.json', { type: 'application/json' });
  const saved = (await importCharacterJSON(file)).powers[0];
  expect(saved.components[0].fieldValues?.resistance).toBe('fortitude');
  expect(saved.notes).toBe(p.notes);
});
