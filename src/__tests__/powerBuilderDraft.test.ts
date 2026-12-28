import { describe, expect, it } from 'vitest';
import { MODIFIER_DEFS, POWER_DEFS } from '../entities/gameDataLoaders';
import { completedPower, createPowerDraft, createPowerPricingSelector } from '../features/power-builder/powerBuilderModel';
import { calculatePowerPricing } from '../shared/lib/mathEngine';

describe('Power Builder incomplete effects', () => {
  const preview = createPowerPricingSelector(POWER_DEFS, MODIFIER_DEFS, 0);
  const blank = () => createPowerDraft().components[0];
  const damage = () => ({ ...blank(), effectId: 'damage', ranks: 8 });
  const alt = () => ({ id: 'empty', name: 'Unfinished', notes: '', dynamic: true, components: [blank()] });

  it('does not charge the minimum purchase price before choosing an effect', () => {
    expect(preview(createPowerDraft())).toMatchObject({ total: 0, equipmentTotal: 0 });
  });

  it('omits an empty dynamic alternative and its base surcharge without mutating the draft', () => {
    const draft = { ...createPowerDraft(), components: [damage()], baseDynamic: true, alternateEffects: [alt()] };
    expect(preview(draft).total).toBe(8);
    expect(completedPower(draft)).toMatchObject({ alternateEffects: [], baseDynamic: false });
    expect(draft.alternateEffects[0].name).toBe('Unfinished');
    expect(draft.baseDynamic).toBe(true);
  });

  it('keeps prices in their original slots across gaps and matches the saved cost', () => {
    const draft = { ...createPowerDraft(), components: [blank(), damage()], baseDynamic: true,
      alternateEffects: [alt(), { ...alt(), id: 'valid', components: [blank(), damage()] }] };
    const price = preview(draft);
    expect(price.components.map(c => c.total)).toEqual([0, 8]);
    expect(price.alternateEffects.map(a => a.total)).toEqual([0, 8]);
    expect(price.alternateEffects[1].components.map(c => c.total)).toEqual([0, 8]);
    expect(price.total).toBe(11);
    expect(price.total).toBe(calculatePowerPricing(completedPower(draft), POWER_DEFS, MODIFIER_DEFS, 0).total);
  });
});
