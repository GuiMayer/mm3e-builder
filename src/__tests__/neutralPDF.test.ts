import { describe, expect, it } from 'vitest';
import { createDefaultCharacter } from '../entities/characterDefaults';
import type { ICharacter, ICharacterPower, IResource, IPowerUsage } from '../entities/types';
import { POWER_DEFS, MODIFIER_DEFS, SKILL_DEFS, ADVANTAGE_DEFS } from '../entities/gameDataLoaders';
import { generateCharacterPDF } from '../services/pdf/pdfGenerator';
import { DEFAULT_CUSTOMIZATION } from '../services/pdf/types';
import { createNeutralPDFSnapshot, neutralPDFCharacter } from '../services/pdfSnapshot';
import { getLegacyPDFOverflow } from '../services/pdf-legacy';
import { serializeCharacterJSON } from '../services/character-file/exportCharacter';
import { importCharacterJSON } from '../services/character-file/importCharacter';

const defs = {
  powerDefs: POWER_DEFS, modifierDefs: MODIFIER_DEFS,
  skillDefs: Object.fromEntries(SKILL_DEFS.map(def => [def.id, def])),
  advantageDefs: Object.fromEntries(ADVANTAGE_DEFS.map(def => [def.id, def])),
};
function power(id: string, effectId: string, ranks: number): ICharacterPower {
  return { id, name: id, notes: '', alternateEffects: [], components: [{ id, effectId, ranks, modifiers: [] }] };
}
function character() {
  const base = power('Suit', 'enhanced-trait', 5);
  base.components[0].enhancedTarget = { kind: 'ability', key: 'str' };
  base.activation = 'move';
  base.baseDynamic = true;
  base.alternateEffects = [{ ...power('Shield', 'protection', 4), dynamic: true }];
  const c = createDefaultCharacter({
    powers: [base, power('Reserve', 'variable', 2)], notes: 'Keep this note',
    skills: [{ skillId: 'technology', ranks: 3, subtype: null, otherBonus: 2 }],
    advantages: [{ advantageId: 'defensive_roll', ranks: 2 }],
  });
  c.abilities.str = 2;
  c.abilities.sta = 3;
  c.header.heroPoints = 4;
  return c;
}
async function render(c: ICharacter, resources: IResource[] = [], language = 'en', worksheet = false) {
  const result = await generateCharacterPDF({ character: c, resources, language, ...defs, includeStyles: false,
    customization: { ...DEFAULT_CUSTOMIZATION, contentMode: worksheet ? 'worksheet' : 'filled' } });
  expect(result.success, result.error).toBe(true);
  return result.html;
}
function armor(id: string, ranks: number): IResource {
  return { id, name: id, type: 'gear', notes: '', createdAt: '', updatedAt: '', power: power(id, 'protection', ranks) };
}

describe('Neutral print state', () => {
  const cases: [string, IPowerUsage][] = [
    ['disabled', { enabled: false }],
    ['alternate', { branchId: 'Shield' }],
    ['split', { branchId: 'Shield', allocations: { Suit: 1, Shield: 2 } }],
    ['empty', { allocations: {} }],
    ['other recipient', { recipient: 'resource' }],
    ['orphan branch', { branchId: 'missing' }],
    ['invalid allocation', { allocations: { deleted: 12 } }],
  ];
  for (const language of ['en', 'pt-BR']) {
    for (const worksheet of [true, false]) {
      it.each(cases)(language + ' worksheet=' + worksheet + ' ignores %s', async (_, usage) => {
        const c = character();
        const original = await render(c, [], language, worksheet);
        c.powerUsage = { 'power:Suit': usage };
        const before = structuredClone(c);
        const html = await render(c, [], language, worksheet);
        expect(html).toBe(original);
        expect(html).toContain('Shield');
        expect(html).toContain('Keep this note');
        expect(html).toContain('<div class="ability-value">7</div>');
        expect(html).toContain('<span class="skill-total">+5</span>');
        expect(c).toEqual(before);
      });
    }
  }
  it.each([-5, 2, 0])('removes manual modifiers (%i), keeping permanent skill bonuses', async value => {
    const c = character();
    const original = await render(c);
    c.traitModifiers = [
      { id: 'a', target: { kind: 'defense', key: 'dodge' }, value, scope: 'active-defense', active: true, source: 'Cover' },
      { id: 'b', target: { kind: 'skill', skillId: 'technology' }, value, scope: 'check', active: true, source: 'Temp tools' },
      { id: 'c', target: { kind: 'ability', key: 'str' }, value, scope: 'check', active: false, source: 'Old modifier' },
    ];
    expect(await render(c)).toBe(original);
    expect(c.traitModifiers).toHaveLength(3);
  });
  it('prints each reserve without applying any configuration or temporary overflow attacks', async () => {
    const c = character();
    c.powers.push(power('Legs','variable', 3));
    const baseline = await render(c);
    const grant = power('Temporary beam', 'damage', 2);
    grant.components.push(...[1,2,3].map(i => power('beam' + i, 'damage', 1).components[0]));
    const reserve = { activeId: grant.id, configurations: [grant], appliedConfiguration: grant };
    c.powerUsage = { 'power:Reserve': { variable: { Reserve: reserve } }, 'power:Legs': { variable: { Legs: reserve } } };
    expect(await render(c)).toBe(baseline);
    expect(baseline).toContain('Reserve · Variable · 10 PP');
    expect(baseline).toContain('Legs · Variable · 15 PP');
    expect(getLegacyPDFOverflow(c).some(item => item.section === 'Attacks')).toBe(false);
    expect(c.powerUsage['power:Reserve'].variable?.Reserve.activeId).toBe(grant.id);
  });
  it.each([true,false])('selects first valid alternate gear regardless of current selection %s', async first => {
    const c = character();
    const resources = [armor('B', 8), armor('A', 4)];
    c.resourceLinks = ['missing','A','B'].map(id => ({ id, resourceId: id, isFree: false, alternateSetId: 'set',
      alternateActive: id === (first ? 'A' : 'B') }));
    const html = await render(c, resources);
    expect(html).toMatch(/Toughness<\/div>\s*<div class="defense-value">7<\/div>/);
    expect(c.resourceLinks[1].alternateActive).toBe(first);
  });
  it('isolates preview inputs from subsequent character, power and shared resource edits', () => {
    const c = character();
    c.resourceLinks = [{ id:'link', resourceId:'A', isFree:false, contributionEP:2 }];
    const resource = armor('A', 5);
    const snapshot = createNeutralPDFSnapshot(c, [resource, armor('unrelated',4)]);
    c.header.name = 'Replacement';
    c.powers[0].components[0].ranks = 20;
    resource.name = 'Modified';
    expect(snapshot.character.header.name).not.toBe(c.header.name);
    expect(snapshot.character.powers[0].components[0].ranks).toBe(5);
    expect(snapshot.resources.map(r => r.name)).toEqual(['A']);
    expect(snapshot.character.resourceLinks?.[0].contributionEP).toBe(2);
  });
  it('preserves an absent ability and older sheets with optional fields omitted', async () => {
    const c = character();
    delete c.traitModifiers;
    delete c.powerUsage;
    delete c.resourceLinks;
    c.absentAbilities = ['sta'];
    const file = new File([serializeCharacterJSON(c, 'en', [])], 'older.json', { type: 'application/json' });
    const restored = await importCharacterJSON(file);
    expect(await render(restored)).toContain('<div class="ability-box absent">');
    expect(neutralPDFCharacter(restored).header.heroPoints).toBe(4);
  });
});
