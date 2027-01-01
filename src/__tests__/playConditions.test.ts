import { describe, expect, it } from 'vitest';
import { createDefaultCharacter } from '../entities/characterDefaults';
import { POWER_DEFS, SKILL_DEFS, MODIFIER_DEFS, ADVANTAGE_DEFS } from '../entities/gameDataLoaders';
import { resolveConditions, skillKey, attackCheck, type CheckKind, type DebilitatedAbility, type Scopes } from '../shared/lib/playConditions';
import { deriveCharacterDefenses } from '../shared/lib/derivedDefenses';
import { buildTargetedEffectProfiles } from '../shared/lib/offenseSummary';
import { calculateCharacterPointSummary } from '../shared/lib/pointSummary';
import { collectSheetAudit } from '../shared/hooks/usePLValidation';
import { generateCharacterPDF } from '../services/pdf/pdfGenerator';
import { serializeCharacterJSON } from '../services/character-file/exportCharacter';
import { importCharacterJSON } from '../services/character-file/importCharacter';

const live = (ids: string[], scopes: Scopes = {}, perks: string[] = [], debilitated: DebilitatedAbility[] = []) =>
  resolveConditions(new Set(ids), scopes, perks.map(advantageId => ({ advantageId, ranks: 1 })), debilitated);
const kinds: CheckKind[] = ['attack', 'resistance', 'skill', 'ability', 'initiative'];

describe('Live checks', () => {
  for (const kind of kinds) {
    it.each([['impaired', 3], ['disabled', 0], ['normal', 5]] as const)('%s on ' + kind, (id, expected) => {
      expect(live([id]).adjust(5, { kind }).value).toBe(expected);
    });
    it('keeps resistance and initiative available under Stunned for ' + kind, () => {
      expect(live(['stunned']).adjust(5, { kind }).blocked).toBe(!['resistance','initiative'].includes(kind));
    });
    it('limits an attack penalty for ' + kind, () => {
      const state = live(['disabled'], { disabled: ['attack'] });
      expect(state.adjust(5, { kind }).value).toBe(kind === 'attack' ? 0 : 5);
    });
  }

  it.each(['skill', 'ability'] as const)('scopes independent penalties to one %s', kind => {
    const effects = live(['impaired','disabled'], { disabled: [`${kind}:abc`] });
    expect(effects.adjust(7, { kind, key: 'abc' }).value).toBe(2);
    expect(effects.adjust(7, { kind, key: 'xyz' }).value).toBe(5);
    expect(effects.superseded('impaired')).toBeUndefined();
  });
  it('keeps partial supersession local and does not double charge overlapping scopes', () => {
    const effects = live(['impaired','disabled'], { impaired: ['attack','skill:a','skill:b'], disabled: ['skill:a','skill'] });
    expect(effects.adjust(5, { kind: 'skill', key: 'a' }).value).toBe(0);
    expect(effects.adjust(5, { kind: 'attack' }).value).toBe(3);
    expect(effects.adjust(5, { kind: 'initiative' }).value).toBe(5);
    expect(live(['impaired','disabled']).superseded('impaired')).toBe('disabled');
  });
  it('preserves a global penalty from Exhausted alongside manual scopes', () => {
    const effects = live(['exhausted','impaired','bound'], { impaired: ['skill:a'] });
    expect(effects.adjust(8, { kind: 'attack' }).value).toBe(6);
    expect(effects.adjust(8, { kind: 'skill', key: 'a' }).value).toBe(6);
  });
  it('ties a targeted penalty to the correct combat specialization', () => {
    const skill = { skillId: 'close_combat', subtype: 'Unarmed', ranks: 4 };
    const sheet = createDefaultCharacter({ skills: [skill] });
    const row = buildTargetedEffectProfiles(sheet, POWER_DEFS, SKILL_DEFS, ADVANTAGE_DEFS, MODIFIER_DEFS)[0];
    const state = live(['impaired'], { impaired: [`skill:${skillKey(skill)}`] });
    expect(state.adjust(4, attackCheck(row)).value).toBe(2);
    expect(state.adjust(4, attackCheck({ range: 'close', attackSkillEntry: { ...skill, subtype: 'Swords' } })).value).toBe(4);
  });
  it.each(['close','ranged'])('applies Prone only in close combat for %s', range => {
    expect(live(['prone']).adjust(6, { kind: 'attack', range }).value).toBe(range === 'close' ? 1 : 6);
    expect(live(['prone'], {}, ['prone_fighting']).adjust(6, { kind: 'attack', range }).value).toBe(6);
  });
});

describe('Defense precedence', () => {
  it.each([[-4,-2],[-3,-1],[0,0],[1,1],[5,3],[7,4],[10,5],[11,6]])('rounds %i up and restores it independently', (rank, expected) => {
    expect(live(['vulnerable']).activeDefense(rank)).toBe(expected);
    expect(live(['defenseless','vulnerable']).activeDefense(rank)).toBe(0);
    expect(live([]).activeDefense(rank)).toBe(rank);
  });
  it.each(['dodge','parry','fortitude','will','toughness'])('distinguishes active ranks and check penalties on %s', key => {
    const state = live(['vulnerable','impaired']);
    expect(state.adjust(7, { kind: 'resistance', key }).value).toBe(['dodge','parry'].includes(key) ? 2 : 5);
  });
  it.each(['bound','paralyzed','incapacitated','dying','asleep'])('resolves %s without adding cards', id => {
    const ids = new Set([id]);
    expect(resolveConditions(ids).activeDefense(9)).toBe(0);
    expect([...ids]).toEqual([id]);
  });
  it.each(['restrained','blind','surprised'])('retains the source of vulnerability for %s', id => {
    expect(live([id]).activeDefense(9)).toBe(5);
    expect(live([id], {}, ['uncanny_dodge']).activeDefense(9)).toBe(id === 'surprised' ? 9 : 5);
  });
  it('retains independent mobility effects even with Uncanny Dodge', () => {
    const state = live(['surprised','restrained'], {}, ['uncanny_dodge']);
    expect(state.activeDefense(9)).toBe(5);
    expect(state.adjust(5, { kind: 'attack' }).blocked).toBe(true);
  });
  it.each(['fatigued','prone','staggered','exhausted','restrained'])('tracks Hindered from %s', id => {
    expect(live([id]).origins.get('hindered')?.has(id)).toBe(true);
  });
  it.each([['dazed','stunned'],['compelled','controlled'],['hindered','immobile'],['vulnerable','defenseless']])('restores %s on removal of %s', (a,b) => {
    expect(live([a,b]).superseded(a)).toBe(b);
    expect(live([a]).superseded(a)).toBeUndefined();
  });
  it.each([0,3,5,8])('selects remaining armor of rank %i after losing Defensive Roll', armor => {
    const c = createDefaultCharacter({ advantages: [{ advantageId: 'defensive_roll', ranks: 5 }] });
    c.abilities.sta = 4;
    if (armor) c.equipment = [{ id: 'a', name: 'Armor', notes: '', alternateEffects: [],
      components: [{ id: 'p', effectId: 'protection', ranks: armor, modifiers: [] }] }];
    const d = deriveCharacterDefenses(c, POWER_DEFS);
    expect(d.toughnessTotal).toBe(4 + Math.max(armor, 5));
    for (const id of ['vulnerable','defenseless']) {
      expect(live([id]).adjust(d.toughnessTotal, { kind: 'resistance', key: 'toughness' }, d.defensiveRollLoss).value).toBe(4 + armor);
    }
  });
});

describe('Debilitated abilities', () => {
  it('applies no derived effects until at least one ability is selected', () => {
    const state = live(['debilitated']);
    expect(state.activeDefense(9)).toBe(9);
    expect(state.adjust(5, { kind: 'attack', range: 'close' }).blocked).toBe(false);
    expect(state.adjust(5, { kind: 'resistance', key: 'fortitude' }).value).toBe(5);
    expect(state.origins.has('defenseless')).toBe(false);
  });

  it.each(['str', 'agl', 'dex'] as const)('makes %s debilitated impose defenseless, immobile, and stunned', ability => {
    const state = live(['debilitated', 'hindered'], {}, [], [ability]);
    expect(state.activeDefense(9)).toBe(0);
    expect(state.superseded('hindered')).toBe('immobile');
    expect(state.origins.has('stunned')).toBe(true);
    expect(state.adjust(5, { kind: 'attack', range: 'close' })).toMatchObject({ blocked: true, blockReason: 'stunned' });
    expect(state.adjust(5, { kind: 'skill' })).toMatchObject({ blocked: true, blockReason: 'stunned' });
    expect(state.adjust(5, { kind: 'ability' })).toMatchObject({ blocked: true, blockReason: 'stunned' });
    expect(state.adjust(5, { kind: 'resistance', key: 'fortitude' }).blocked).toBe(false);
    expect(state.adjust(5, { kind: 'initiative' }).blocked).toBe(false);

    const sheet = createDefaultCharacter({ advantages: [{ advantageId: 'defensive_roll', ranks: 3 }] });
    sheet.abilities.sta = 4;
    const d = deriveCharacterDefenses(sheet, POWER_DEFS);
    expect(state.adjust(d.toughnessTotal, { kind: 'resistance', key: 'toughness' }, d.defensiveRollLoss).value).toBe(4);
  });

  it('handles debilitated Stamina as dying without penalizing generic Fortitude checks', () => {
    const state = live(['debilitated'], {}, [], ['sta']);
    expect(state.origins.has('dying')).toBe(true);
    expect(state.origins.has('defenseless')).toBe(true);
    expect(state.origins.has('stunned')).toBe(true);
    expect(state.origins.has('unaware')).toBe(true);
    expect(state.activeDefense(8)).toBe(0);
    expect(state.adjust(6, { kind: 'resistance', key: 'fortitude' }).value).toBe(6);
  });

  it('handles debilitated Fighting as dazed, defenseless, and blocking only close attacks', () => {
    const state = live(['debilitated'], {}, [], ['fgt']);
    expect(state.origins.has('dazed')).toBe(true);
    expect(state.activeDefense(8)).toBe(0);
    expect(state.adjust(6, { kind: 'attack', range: 'close' })).toMatchObject({ blocked: true, blockReason: 'debilitatedFgt' });
    expect(state.adjust(6, { kind: 'attack', range: 'ranged' }).blocked).toBe(false);
    expect(state.adjust(6, { kind: 'skill' }).blocked).toBe(false);
    expect(state.adjust(6, { kind: 'ability' }).blocked).toBe(false);
    expect(state.adjust(6, { kind: 'resistance', key: 'will' }).blocked).toBe(false);
  });

  it.each(['int', 'awe', 'pre'] as const)('handles debilitated %s as unaware without dropping defenses or blocking actions', ability => {
    const state = live(['debilitated'], {}, [], [ability]);
    expect(state.origins.has('unaware')).toBe(true);
    expect(state.origins.has('defenseless')).toBe(false);
    expect(state.origins.has('stunned')).toBe(false);
    expect(state.activeDefense(8)).toBe(8);
    expect(state.adjust(6, { kind: 'attack', range: 'close' }).blocked).toBe(false);
  });

  it('combines multiple debilitated abilities cleanly', () => {
    const fgtInt = live(['debilitated'], {}, [], ['fgt', 'int']);
    expect(fgtInt.origins.has('dazed')).toBe(true);
    expect(fgtInt.origins.has('defenseless')).toBe(true);
    expect(fgtInt.origins.has('unaware')).toBe(true);
    expect(fgtInt.adjust(6, { kind: 'attack', range: 'close' })).toMatchObject({ blocked: true, blockReason: 'debilitatedFgt' });
    expect(fgtInt.adjust(6, { kind: 'attack', range: 'ranged' }).blocked).toBe(false);

    const strSta = live(['debilitated'], {}, [], ['str', 'sta']);
    expect(strSta.origins.has('immobile')).toBe(true);
    expect(strSta.origins.has('dying')).toBe(true);
    expect(strSta.origins.has('unaware')).toBe(true);
    expect(strSta.adjust(6, { kind: 'attack', range: 'close' })).toMatchObject({ blocked: true, blockReason: 'stunned' });
  });
});

it('keeps purchased defenses, audit, PP and exported character independent of live conditions', async () => {
  const sheet = createDefaultCharacter({ advantages: [{ advantageId: 'defensive_roll', ranks: 3 }] });
  sheet.abilities.sta = 4;
  const exportSheet = () => serializeCharacterJSON(sheet, 'en', []);
  const original = exportSheet();
  const audit = () => collectSheetAudit(sheet, [], SKILL_DEFS);
  const pp = () => calculateCharacterPointSummary(sheet, [], POWER_DEFS, MODIFIER_DEFS);
  const checks = audit();
  const before = pp();
  const d = deriveCharacterDefenses(sheet, POWER_DEFS);
  expect(d.toughnessTotal).toBe(7);
  expect(live(['vulnerable']).adjust(7, { kind: 'resistance', key: 'toughness' }, d.defensiveRollLoss).value).toBe(4);
  expect(pp()).toEqual(before);
  expect(audit()).toEqual(checks);
  const restored = await importCharacterJSON(new File([original], 'sheet.json', { type: 'application/json' }));
  expect(deriveCharacterDefenses(restored, POWER_DEFS).toughnessTotal).toBe(7);
  const pdf = await generateCharacterPDF({ character: restored, powerDefs: POWER_DEFS, modifierDefs: MODIFIER_DEFS, skillDefs: {}, advantageDefs: {}, language: 'en' });
  expect(pdf.success).toBe(true);
  expect(pdf.html).toMatch(/Toughness<\/div>\s*<div class="defense-value">7<\/div>/);
  expect(JSON.parse(await exportSheet().text()).character).toEqual(JSON.parse(await original.text()).character);
});
