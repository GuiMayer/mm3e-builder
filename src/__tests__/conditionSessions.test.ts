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
    expect(state().automatic.a).toBe(false);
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

it('preserves v1 sessions without applying penalties twice, and restores scope per character', async () => {
  vi.resetModules();
  let saved = JSON.stringify({ version: 1, state: { byCharacter: { a: ['impaired'], b: [] } } });
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => key === 'mm3e-active-conditions' ? saved : null,
    setItem: (key: string, value: string) => { if (key === 'mm3e-active-conditions') saved = value; },
  });
  try {
    const { useConditionSessions } = await import('../store/sessionStore');
    const state = useConditionSessions.getState;
    expect(state().automatic).toEqual({ a: false });
    expect(state().byCharacter.a).toEqual(['impaired']);
    state().setAuto('a', true);
    state().setScope('a', 'impaired', ['ability:str', 'attack']);
    state().toggle('b', 'weakened');
    state().setNote('b', 'weakened', 'Strength −2');
    await useConditionSessions.persist.rehydrate();
    expect(state().scopes.a.impaired).toEqual(['ability:str', 'attack']);
    expect(state().notes.b.weakened).toBe('Strength −2');
    state().toggle('a', 'impaired');
    expect(state().scopes.a.impaired).toBeUndefined();
    expect(state().automatic.a).toBe(true);
    state().clear('b');
    expect(state().notes.b).toEqual({});

    state().toggle('a', 'debilitated');
    state().setDebilitatedAbilities('a', ['fgt', 'int', 'fgt']);
    state().toggle('b', 'debilitated');
    state().setDebilitatedAbilities('b', ['sta']);
    await useConditionSessions.persist.rehydrate();
    expect(state().debilitatedAbilities.a).toEqual(['fgt', 'int']);
    expect(state().debilitatedAbilities.b).toEqual(['sta']);
    state().toggle('a', 'debilitated');
    expect(state().debilitatedAbilities.a).toBeUndefined();
    expect(state().debilitatedAbilities.b).toEqual(['sta']);
    state().clear('b');
    expect(state().debilitatedAbilities.b).toEqual([]);
  } finally {
    vi.unstubAllGlobals();
  }
});
