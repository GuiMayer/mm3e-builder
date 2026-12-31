import { expect, it, vi } from 'vitest';
import { REFERENCE_SECTIONS } from '../features/references/referenceCatalog';

it('migrates the previous session once and isolates toggles and clearing across sheets and reloads', async () => {
  const key = 'mm3e-active-conditions';
  const data = new Map([[key, JSON.stringify({ version: 0, state: { activeConditions: ['dazed'] } })]]);
  vi.stubGlobal('sessionStorage', {
    getItem: (name: string) => data.get(name) ?? null,
    setItem: (name: string, value: string) => data.set(name, value),
    removeItem: (name: string) => data.delete(name),
  });
  try {
    const { useConditionSessions } = await import('../store/sessionStore');
    const state = useConditionSessions.getState;
    state().claimLegacy('a');
    state().toggle('a', 'stunned');
    state().claimLegacy('b');
    expect(state().byCharacter.b).toBeUndefined();
    state().toggle('b', 'dazed');
    state().clear('b');
    await useConditionSessions.persist.rehydrate();
    expect(state().byCharacter).toEqual({ a: ['dazed', 'stunned'], b: [] });
    state().toggle('a', 'stunned');
    expect(state().byCharacter.a).toEqual(['dazed']);
  } finally {
    vi.unstubAllGlobals();
  }
});

it.each(['accurate','allout'])('specifies the start of the next turn for %s', id => {
  const rule = REFERENCE_SECTIONS.flatMap(section => section.rows).find(row => row.id === id);
  expect(rule?.cells[1][0]).toContain('until the start of your next turn');
  expect(rule?.cells[1][1]).toContain('até o início do seu próximo turno');
});
