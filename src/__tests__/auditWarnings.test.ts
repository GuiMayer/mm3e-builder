import { describe, expect, it } from 'vitest';
import type { TFunction } from 'i18next';
import { createDefaultCharacter } from '../entities/characterDefaults';
import { MODIFIER_DEFS, POWER_DEFS, SKILL_DEFS } from '../entities/gameDataLoaders';
import { collectSheetAudit } from '../shared/hooks/usePLValidation';
import { budgetStatus, calculateCharacterPointSummary } from '../shared/lib/pointSummary';
import { auditWarnings, groupAuditWarningsByCategory, nextWarningState, warningCopy } from '../features/sheet-core/auditWarnings';
import { alternateWarnings, allAlternateWarnings } from '../features/sheet-core/auditCosts';
import type { IResource } from '../entities/types';
import { useCharactersStore } from '../store/charactersStore';

const t = ((key: string) => key) as TFunction;
function warnings(c: ReturnType<typeof createDefaultCharacter>, enabled = true, epEnabled = enabled) {
  const audit = collectSheetAudit(c, [], SKILL_DEFS, {
    enforcePLLimits: enabled,
    enforceAbsentAbilityRestrictions: enabled,
  });
  const summary = calculateCharacterPointSummary(c, [], POWER_DEFS, MODIFIER_DEFS);
  const pp = {
    ...summary,
    ...budgetStatus(summary, { enforcePPBudget: enabled, enforceEquipmentPPLimit: epEnabled }),
  };
  return auditWarnings(audit, pp, alternateWarnings(pp, enabled), c, t);
}
describe('sheet warning notifications', () => {
  it('uses a silent baseline on first load, tab switches and imports over the same tab', () => {
    const store = useCharactersStore.getState();
    const id = store.addCharacter();
    const scope = () => String(useCharactersStore.getState().sheetLoadVersion);
    const initial = nextWarningState(undefined, scope(), ['a']);
    expect(initial.visible).toEqual([]);
    store.updateCharacter(id, { absentAbilities: ['awe'] });
    const edit = nextWarningState(initial, scope(), ['a', 'b']);
    expect(edit.visible).toEqual(['b']);
    store.replaceCharacter(id, createDefaultCharacter());
    expect(nextWarningState(edit, scope(), ['c']).visible).toEqual([]);
    expect(nextWarningState(edit, 'other-tab', ['d']).visible).toEqual([]);
    const before = scope();
    store.loadTabs([], null);
    expect(scope()).not.toBe(before);
  });
  it('does not restart a dismissed warning as an over-limit value increases; crossing again notifies', () => {
    const c = createDefaultCharacter();
    c.header.powerLevel = 10;
    c.defenses.dodge = 21;
    const ids = () => warnings(c).map((w) => w.id);
    const initial = nextWarningState(undefined, 'sheet', []);
    const over = nextWarningState(initial, 'sheet', ids());
    expect(over.visible).toHaveLength(1);
    c.defenses.dodge++;
    const more = nextWarningState({ ...over, visible: [] }, 'sheet', ids());
    expect(more.sequence).toBe(over.sequence);
    expect(more.visible).toEqual([]);
    const corrected = nextWarningState(over, 'sheet', []);
    expect(corrected.visible).toEqual([]);
    expect(nextWarningState(corrected, 'sheet', ids()).sequence).toBe(2);
  });
  it('groups the three AWE warnings, clears resolved ones and respects disabled rules', () => {
    const c = createDefaultCharacter({
      absentAbilities: ['awe'],
      defenses: { dodge: 1, parry: 2, will: 1, fortitude: 0 },
    });
    const alerts = warnings(c);
    expect(alerts).toHaveLength(3);
    const group = nextWarningState(
      nextWarningState(undefined, 'sheet', []),
      'sheet',
      alerts.map((a) => a.id),
    );
    expect(group.visible).toHaveLength(3);
    expect(group.sequence).toBe(1);
    const translate = ((key: string, params?: { traits: string }) => params?.traits || key) as TFunction;
    expect(warningCopy(alerts, translate, 'pt-BR').message).toBe('defenses.dodge, defenses.parry e defenses.will');
    expect(warningCopy(alerts, t).title).toBe('audit.newWarnings');
    expect(nextWarningState(group, 'sheet', [alerts[1].id]).visible).toEqual([alerts[1].id]);
    expect(warnings(c, false)).toEqual([]);
  });
  it('keeps a stable identity when the attack rank changes, including the profile boundary', () => {
    const c = createDefaultCharacter();
    c.header.powerLevel = 5;
    c.powers = [
      {
        id: 'ray',
        name: 'Ray',
        notes: '',
        alternateEffects: [],
        components: [{ id: 'c', effectId: 'damage', ranks: 12, modifiers: [] }],
      },
    ];
    const first = warnings(c);
    expect(first).toHaveLength(1);
    c.powers[0].components[0].ranks++;
    expect(warnings(c)[0].id).toBe(first[0].id);
    expect(warnings(c)[0].text).not.toBe(first[0].text);
  });
  it('keeps the 5 EP per rank threshold with unlimited PP and warns only above it', () => {
    const item = {
      id: 'item', name: 'Weapon', notes: '', alternateEffects: [],
      components: [{ id: 'hit', effectId: 'damage', ranks: 10, modifiers: [] }],
    };
    const c = createDefaultCharacter({ advantages: [{ advantageId: 'equipment', ranks: 2 }] });
    c.equipment = [item];
    expect(warnings(c, false, true)).toEqual([]);
    item.components[0].ranks++;
    expect(warnings(c, false, true)).toMatchObject([{ kind: 'ep', text: '11 / 10 EP' }]);
  });
  it('counts PP, equipment and alternate limits independently, without a disabled-rule toast', () => {
    const c = createDefaultCharacter();
    c.header.powerLevel = 1;
    const power = {
      id: 'p',
      name: 'Flight',
      notes: '',
      alternateEffects: [],
      components: [{ id: 'base', effectId: 'flight', ranks: 10, modifiers: [] }],
    };
    c.powers = [
      {
        ...power,
        alternateEffects: [
          {
            id: 'ae',
            name: 'Fast',
            notes: '',
            dynamic: false,
            components: [{ ...power.components[0], id: 'alt', ranks: 11 }],
          },
        ],
      },
    ];
    c.equipment = [power];
    expect(warnings(c).map((w) => w.kind)).toEqual(['pp', 'ep', 'alternate']);
    expect(warnings(c, false, true).map((w) => w.kind)).toEqual(['ep']);
    expect(warnings(c, true, false).map((w) => w.kind)).toEqual(['pp', 'alternate']);
    expect(warnings(c, false)).toEqual([]);
  });
  it('notifies once when an absent-defense PL cap is crossed and keeps baseline silent', () => {
    const c = createDefaultCharacter({ absentAbilities: ['sta'], defenses: { dodge: 0, parry: 0, fortitude: 0, will: 10 } });
    c.header.powerLevel = 10;
    const ids = () => warnings(c).map((w) => w.id);
    const baseline = nextWarningState(undefined, 'construct', ids());
    expect(baseline.visible).toEqual([]);
    c.defenses.will = 11;
    const crossed = nextWarningState(baseline, 'construct', ids());
    expect(crossed.visible).toHaveLength(1);
    expect(crossed.visible[0]).toContain('validation.fortitudeWill');
    c.defenses.will = 12;
    expect(nextWarningState({ ...crossed, visible: [] }, 'construct', ids()).visible).toEqual([]);
    expect(warnings(c, false)).toEqual([]);
  });
  it('includes linked device alternate effect details in warnings', () => {
    const oversized = {
      id: 'dev-power',
      name: 'Blaster',
      notes: '',
      components: [{ id: 'c1', effectId: 'damage', ranks: 4, modifiers: [] }],
      alternateEffects: [{ id: 'ae1', name: 'Overcharge', notes: '', dynamic: false, components: [{ id: 'c2', effectId: 'damage', ranks: 5, modifiers: [] }] }],
    };
    const resources: IResource[] = [
      { id: 'res-1', type: 'gadget', costMode: 'device', name: 'Laser', notes: '', createdAt: '', updatedAt: '', power: oversized },
    ];
    const c = createDefaultCharacter({ resourceLinks: [{ id: 'l1', resourceId: 'res-1', isFree: false }] });
    const summary = calculateCharacterPointSummary(c, resources, POWER_DEFS, MODIFIER_DEFS);
    const pp = {
      ...summary,
      isBudgetEnforced: true,
      isEquipmentEnforced: true,
      isOverBudget: false,
      isOverEquipmentLimit: false,
    };
    const audit = collectSheetAudit(c, resources, SKILL_DEFS);
    const alerts = auditWarnings(audit, pp, allAlternateWarnings(c, resources, pp, true), c, t);
    const aeAlert = alerts.find((a) => a.kind === 'alternate');
    expect(aeAlert).toBeDefined();
    expect(aeAlert?.text).toBe('5 / 4 PP');
    if (aeAlert?.kind === 'alternate') {
      expect(aeAlert.detail.power).toBe(oversized);
      expect(aeAlert.detail.unit).toBe('PP');
    }
  });
  it('keeps active visible warnings from one category when another category triggers', () => {
    const baseline = nextWarningState(undefined, 'sheet', []);
    const afterPP = nextWarningState(baseline, 'sheet', ['pp:0']);
    const afterLimit = nextWarningState(afterPP, 'sheet', ['pp:0', 'limit:0']);
    expect(afterLimit.visible).toEqual(['pp:0', 'limit:0']);
    expect(nextWarningState(afterLimit, 'sheet', ['limit:0']).visible).toEqual(['limit:0']);
  });
  it('groups warnings by category while keeping distinct categories separate', () => {
    const c = createDefaultCharacter({
      absentAbilities: ['awe'],
      defenses: { dodge: 1, parry: 2, will: 1, fortitude: 4 },
    });
    c.header.powerLevel = 3;
    const alerts = warnings(c);
    const grouped = groupAuditWarningsByCategory(alerts);
    expect([...grouped.keys()]).toEqual(['absent', 'limit']);
    expect(grouped.get('absent')).toHaveLength(3);
    expect(grouped.get('limit')).toHaveLength(1);
  });
});
