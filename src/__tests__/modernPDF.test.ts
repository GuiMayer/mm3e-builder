import { describe, expect, it } from 'vitest';
import { createDefaultCharacter } from '../entities/characterDefaults';
import type { ICharacter, ICharacterPower, IResource } from '../entities/types';
import { POWER_DEFS, MODIFIER_DEFS, SKILL_DEFS, ADVANTAGE_DEFS } from '../entities/gameDataLoaders';
import { calculateCharacterPointSummary } from '../shared/lib/pointSummary';
import { generateCharacterPDF } from '../services/pdf/pdfGenerator';
import { printablePDFText } from '../services/pdf/pdfGlyphs';
import { DEFAULT_CUSTOMIZATION, type PDFCustomizationOptions } from '../services/pdf/types';

function power(id: string, effectId: string, ranks: number): ICharacterPower {
  return { id, name: id, notes: '', alternateEffects: [], components: [{ id, effectId, ranks, modifiers: [] }] };
}

function enhancedSheet() {
  const muscle = power('Muscle', 'enhanced-trait', 5);
  muscle.components[0].enhancedTarget = { kind: 'ability', key: 'str' };
  const pulse = power('Pulse', 'damage', 3);
  pulse.components[0].fieldValues = { damageBasis: 'strength-based' };
  pulse.components[0].modifiers.push({ modifierId: 'increased_range', ranks: 1 });
  const sheet = createDefaultCharacter({ powers: [muscle, pulse] });
  sheet.abilities.str = 2;
  return sheet;
}

async function render(character: ICharacter, options: Partial<PDFCustomizationOptions> = {}, resources: IResource[] = [], language = 'en') {
  const result = await generateCharacterPDF({
    character, resources, language, includeStyles: false,
    customization: { ...DEFAULT_CUSTOMIZATION, ...options },
    powerDefs: POWER_DEFS, modifierDefs: MODIFIER_DEFS,
    skillDefs: Object.fromEntries(SKILL_DEFS.map(def => [def.id, def])),
    advantageDefs: Object.fromEntries(ADVANTAGE_DEFS.map(def => [def.id, def])),
  });
  expect(result.success).toBe(true);
  return result.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
}

describe('modern PDF pricing and rules', () => {
  it('uses purchased Strength for each power even when disabled during play', async () => {
    const c = enhancedSheet();
    c.powerUsage = { 'power:Muscle': { enabled: false } };
    const before = structuredClone(c);
    const summary = calculateCharacterPointSummary(c, [], POWER_DEFS, MODIFIER_DEFS);
    expect(summary.powerPricing[1].total).toBe(13);
    expect(await render(c)).toContain('Powers 23 PP Muscle 10 PP Enhanced Trait 5 Pulse 13 PP');
    expect(c).toEqual(before);
  });

  it('uses the same pricing for a legacy equipment item without changing its unit', async () => {
    const c = enhancedSheet();
    c.equipment = c.powers.splice(1);
    expect(await render(c)).toContain('Devices & Resources 13 EP Pulse (Equipment) 13 EP');
  });

  it.each([true, false])('separates purchased devices from the Powers subtotal, equipment shown = %s', async includeEquipment => {
    const beam = power('Beam', 'damage', 5);
    const shield = power('Shield', 'protection', 10);
    shield.removable = 'removable';
    const device: IResource = { id: 'dev', name: 'Armor', type: 'gadget', costMode: 'device',
      power: shield, notes: '', createdAt: '', updatedAt: '' };
    const c = createDefaultCharacter({ powers: [shield, beam], resourceLinks: [{ id: 'link', resourceId: 'dev', isFree: false }] });
    const text = await render(c, { includeEquipment }, [device]);
    expect(text).toContain('Powers 5 · Devices 16');
    expect(text).toContain('Powers 5 PP Beam 5 PP');
    expect(text.includes('Devices & Resources 16 PP')).toBe(includeEquipment);
    expect(text.includes('Armor')).toBe(includeEquipment);
  });

  it.each(['filled', 'worksheet'] as const)('respects unlimited PP in %s and campaign history', async contentMode => {
    const c = enhancedSheet();
    c.header.powerLevel = 1;
    c.campaignMode = true;
    c.validationRules = { enforcePPBudget: false };
    const text = await render(c, { contentMode, includeCampaignHistory: true });
    expect(text).toContain('27 PP · Unlimited PP');
    expect(text).not.toMatch(/Over Budget|Points Remaining|Available PP|27 \/ 15/);
    delete c.validationRules;
    expect(await render(c)).toContain('27 / 15 PP · Points Remaining -12 · Over Budget!');
  });

  it('only includes an attack bonus for checks that actually roll', async () => {
    const c = createDefaultCharacter({ manualOffenseRows: [
      { id: 'one', name: 'Sight', effect: 'Damage 4', range: 'perception', notes: '', bonus: 9 },
      { id: 'two', name: 'Ray', effect: 'Damage 4', range: 'ranged', notes: '', bonus: 9 },
    ] });
    const text = await render(c, {}, [], 'pt-BR');
    expect(text).toContain('Sight — Percepção Damage 4 Resistência CD 19');
    expect(text).toContain('Ray +9');
  });
});

describe('modern PDF labels and font coverage', () => {
  it('preserves common symbols and gives unsupported characters a printable fallback', () => {
    expect(printablePDFText('Ação → Defesa ∞ Ω ≥ 5 🛡 日')).toBe('Ação → Defesa ∞ Ω ≥ 5 [U+1F6E1] [U+65E5]');
  });

  it.each(['filled', 'worksheet'] as const)('uses the translated complication type only when the title is missing in %s', async contentMode => {
    const c = createDefaultCharacter({ complications: [
      { title: '', type: 'secret', description: 'Identity' },
      { title: 'Custom', type: 'enemy', description: 'Details' },
      { title: '', description: 'No title' },
    ] });
    const text = await render(c, { contentMode }, [], 'pt-BR');
    expect(text).toContain('Segredo');
    expect(text).toContain('Custom');
    expect(text).not.toContain('Inimigo');
    if (contentMode === 'filled') expect(text).not.toContain(': No title');
  });

  it('translates old Weaken fields and avoids arithmetic on absent abilities', async () => {
    const weaken = power('Test', 'weaken', 6);
    weaken.components[0].fieldValues = { targetTrait: 'Toughness', resistance: 'will' };
    const c = createDefaultCharacter({ powers: [weaken], absentAbilities: ['sta'] });
    const text = await render(c, {}, [], 'pt-BR');
    expect(text).toContain('Característica alvo: Resistência');
    expect(text).toContain('Tipo de Resistência: Vontade');
    expect(text).not.toMatch(/targetTrait|Base: —/);
  });
});
