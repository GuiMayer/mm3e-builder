import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PowerPrice } from '../features/sheet-core/PowerPrice';
import { describe, expect, it, vi } from 'vitest';
import { createDefaultCharacter } from '../entities/characterDefaults';
import type { ICharacterPower, IResource } from '../entities/types';
import { POWER_DEFS, MODIFIER_DEFS, SKILL_DEFS, ADVANTAGE_DEFS } from '../entities/gameDataLoaders';
import { collectSheetAudit } from '../shared/hooks/usePLValidation';
import { calculateCharacterPointSummary } from '../shared/lib/pointSummary';
import { auditCosts, alternateWarnings, allAlternateWarnings, priceExpression } from '../features/sheet-core/auditCosts';

vi.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }) }));
function power(ranks: number): ICharacterPower {
  return {
    id: 'ray',
    name: 'Ray',
    notes: '',
    components: [{ id: 'damage', effectId: 'damage', ranks, modifiers: [] }],
    alternateEffects: [],
  };
}
describe('sheet audit', () => {
  it('keeps legal and exceeded totals, links notices and honors disabled PL rules', () => {
    const c = createDefaultCharacter();
    c.header.powerLevel = 9;
    c.defenses.dodge = 14;
    c.abilities.sta = 5;
    c.advantages = [{ advantageId: 'luck', ranks: 5 }];
    const before = JSON.stringify(c);
    const { checks, notices } = collectSheetAudit(c, [], SKILL_DEFS);
    expect(checks.find((r) => r.target === 'defense-dodge')).toMatchObject({
      terms: [14, 5],
      limit: 18,
      violation: { actual: 19 },
    });
    expect(checks.find((r) => r.target === 'defense-parry')?.violation).toBeNull();
    expect(checks.find((r) => r.target === 'adv-luck')).toMatchObject({ limit: 4 });
    expect(checks.filter((r) => r.violation).map((r) => r.rule)).toEqual(notices.map((n) => n.rule));
    expect(collectSheetAudit(c, [], SKILL_DEFS, { enforcePLLimits: false })).toEqual({ checks: [], notices: [] });
    expect(JSON.stringify(c)).toBe(before);
  });
  it('separates circumstance bonuses from combat skill limits and paid ranks', () => {
    const c = createDefaultCharacter();
    c.header.powerLevel = 10;
    c.abilities.dex = 5;
    c.skills = [{ skillId: 'ranged_combat', subtype: 'Ray', ranks: 9, otherBonus: 2 }];
    c.advantages = [{ advantageId: 'ranged_attack', ranks: 4 }];
    c.traitModifiers = [
      {
        id: 'modifier',
        source: 'Aim',
        value: 5,
        active: true,
        scope: 'check',
        target: { kind: 'skill', skillId: 'ranged_combat', subtype: 'Ray' },
      },
    ];
    const { checks } = collectSheetAudit(c, [], SKILL_DEFS);
    expect(checks.find((r) => r.target === 'skill-ranged_combat-Ray')).toMatchObject({
      terms: [5, 9, 2, 4],
      limit: 20,
      violation: null,
    });
    expect(checks.some((r) => r.target === 'ability-str')).toBe(true);
  });
  it('reconciles fractional skills, absent abilities, free and paid devices and legacy EP', () => {
    const c = createDefaultCharacter();
    c.skills = [
      { skillId: 'athletics', subtype: null, ranks: 1 },
      { skillId: 'stealth', subtype: null, ranks: 2 },
    ];
    c.absentAbilities = ['str'];
    c.abilities.str = 8;
    c.equipment = [{ ...power(10), removable: 'removable' }];
    const resources: IResource[] = ['a', 'b'].map((id) => ({
      id,
      type: 'gadget',
      createdAt: '',
      updatedAt: '',
      name: id,
      notes: '',
      power: power(5),
      costMode: 'device',
    }));
    c.resourceLinks = resources.map((r) => ({ id: r.id, resourceId: r.id, isFree: r.id === 'a' }));
    const pp = calculateCharacterPointSummary(c, resources, POWER_DEFS, MODIFIER_DEFS);
    const groups = auditCosts(c, resources, pp, (k) => k, SKILL_DEFS, ADVANTAGE_DEFS);
    expect(groups[0].rows.find((r) => r.name === 'abilities.str')?.amount).toBe(-10);
    expect(groups[2].rows.map((r) => r.amount)).toEqual([0.5, 1]);
    expect(groups[2].total).toBe(2);
    expect(groups[4].rows.map((r) => r.amount)).toEqual([0, 5]);
    expect(groups[5].total).toBe(10);
    expect(groups.slice(0, 5).reduce((sum, g) => sum + g.total, 0)).toBe(pp.totalSpent);
  });
  it('renders partial modifier tiers and the same total as the builder', () => {
    const p = power(7);
    p.components[0].modifiers = [{ modifierId: 'increased_range', ranks: 1, affectedRanks: 4 }];
    const price = calculateCharacterPointSummary(createDefaultCharacter({ powers: [p] }), [], POWER_DEFS, MODIFIER_DEFS)
      .powerPricing[0];
    const html = renderToStaticMarkup(createElement(PowerPrice, { power: p, price, onClose: () => {} }));
    expect(html).toContain('R1–4');
    expect(html).toContain('4 × 2 = 8 PP');
    expect(html).toContain('3 × 1 = 3 PP');
    expect(html).toContain('11 PP');
  });
  it('prices dynamic branches once, applies activation before removal and suppresses disabled AE checks', () => {
    const p = power(18);
    p.baseDynamic = true;
    p.activation = 'move';
    p.removable = 'removable';
    p.alternateEffects = [{ ...power(19), id: 'alt', dynamic: true }];
    const pp = calculateCharacterPointSummary(createDefaultCharacter({ powers: [p] }), [], POWER_DEFS, MODIFIER_DEFS);
    const price = pp.powerPricing[0];
    expect(priceExpression(price)).toBe('18 × 1 + 3 − 1 − 4');
    expect(priceExpression(price, 'EP')).toBe('18 × 1 + 3 − 1');
    expect(price.total).toBe(16);
    expect(alternateWarnings(pp, true)).toEqual([{ index: 0, i: 0, actual: 19, limit: 18 }]);
    expect(alternateWarnings(pp, false)).toEqual([]);
  });
  it('enforces the RAW PL cap on the remaining defense when its pair is absent', () => {
    const noSta = createDefaultCharacter({ absentAbilities: ['sta'] });
    noSta.header.powerLevel = 10;
    noSta.defenses.will = 10;
    const legal = collectSheetAudit(noSta, [], SKILL_DEFS);
    expect(legal.checks.find((r) => r.rule === 'validation.fortitudeWill')).toMatchObject({
      target: 'defense-will',
      warningId: 'defense-fortitude',
      terms: [10],
      limit: 10,
      violation: null,
    });

    noSta.defenses.will = 11;
    const overWill = collectSheetAudit(noSta, [], SKILL_DEFS);
    expect(overWill.checks.find((r) => r.rule === 'validation.fortitudeWill')).toMatchObject({
      target: 'defense-will',
      warningId: 'defense-fortitude',
      terms: [11],
      limit: 10,
      violation: { actual: 11, limit: 10, formula: 'Will 11 > 10' },
    });
    expect(overWill.notices.some((n) => n.rule === 'validation.fortitudeWill')).toBe(true);

    const construct = createDefaultCharacter({ absentAbilities: ['sta', 'awe'] });
    construct.header.powerLevel = 10;
    construct.powers = [
      {
        id: 'armor',
        name: 'Armor',
        notes: '',
        alternateEffects: [],
        components: [{ id: 'p', effectId: 'protection', ranks: 11, modifiers: [] }],
      },
    ];
    const constructAudit = collectSheetAudit(construct, [], SKILL_DEFS);
    expect(constructAudit.checks.find((r) => r.rule === 'validation.fortitudeWill')).toBeUndefined();
    expect(constructAudit.checks.find((r) => r.rule === 'validation.dodgeToughness')).toMatchObject({
      target: 'defense-toughness',
      terms: [11],
      limit: 10,
      violation: { actual: 11, limit: 10, formula: 'Toughness 11 > 10' },
    });
    expect(constructAudit.checks.find((r) => r.rule === 'validation.parryToughness')).toMatchObject({
      target: 'defense-toughness',
      terms: [11],
      limit: 10,
      violation: { actual: 11, limit: 10, formula: 'Toughness 11 > 10' },
    });

    expect(collectSheetAudit(construct, [], SKILL_DEFS, { enforcePLLimits: false })).toEqual({
      checks: [],
      notices: [],
    });
  });
  it('detects oversized alternate effects on linked devices, gear and legacy equipment', () => {
    const oversized = {
      ...power(5),
      id: 'device-array',
      name: 'Array',
      alternateEffects: [{ ...power(6), id: 'ae-big', name: 'Big', dynamic: false }],
    };
    const c = createDefaultCharacter({ equipment: [{ ...oversized, id: 'legacy-eq', name: 'Legacy' }] });
    const resources: IResource[] = [
      {
        id: 'dev-1',
        type: 'gadget',
        costMode: 'device',
        name: 'Device',
        notes: '',
        createdAt: '',
        updatedAt: '',
        power: oversized,
      },
      {
        id: 'gear-1',
        type: 'gear',
        costMode: 'equipment',
        name: 'Gear',
        notes: '',
        createdAt: '',
        updatedAt: '',
        power: { ...oversized, id: 'gear-array' },
      },
    ];
    c.resourceLinks = resources.map((r) => ({ id: 'link-' + r.id, resourceId: r.id, isFree: false }));
    const pp = calculateCharacterPointSummary(c, resources, POWER_DEFS, MODIFIER_DEFS);
    const items = allAlternateWarnings(c, resources, pp, true);
    expect(items).toHaveLength(3);
    expect(items.map((item) => [item.labelName, item.detail.unit, item.actual, item.limit])).toEqual([
      ['Legacy', 'EP', 6, 5],
      ['Device', 'PP', 6, 5],
      ['Gear', 'EP', 6, 5],
    ]);
    expect(allAlternateWarnings(c, resources, pp, false)).toEqual([]);
  });
});
