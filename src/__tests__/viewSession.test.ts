import { describe, expect, it } from 'vitest';
import { resolveScroll, ViewSession, type Position } from '../shared/hooks/viewSession';
import { contrast, PRESET_THEMES } from '../features/themes/themeModel';
import { presetPalette } from '../features/themes/simplePalette';

const position: Position = {
  y: 3217,
  anchors: [{ id: 'power-ray', offset: 40 }, { id: 'powers', offset: -30 }],
  lists: {},
};

describe('In-memory view state', () => {
  it('keeps each sheet by tab id across reordering and discards closed and replaced sheets', () => {
    const session = new ViewSession();
    session.sheet('a').remember('notes', true);
    session.sheet('b').remember('conditions', false);
    session.sheet('c').positions.set('page', position);
    session.reconcile(new Set(['c', 'a', 'b']), new Set());
    expect(session.sheet('a').fields).toEqual({ notes: true });
    expect(session.sheet('b').fields).toEqual({ conditions: false });
    session.reconcile(new Set(['c', 'b']), new Set(['b']));
    expect(session.sheet('a').fields).toEqual({});
    expect(session.sheet('b').fields).toEqual({});
    expect(session.sheet('c').positions.get('page')).toEqual(position);
  });

  it('isolates searches, section positions and windows and never revives a removed destination', () => {
    const session = new ViewSession();
    session.resources.remember('query', 'solar');
    session.library.remember('query', 'água');
    session.references.remember('query', 'dano');
    session.library.remember('characterQuery', 'raio');
    session.library.remember('characterFilter', 'a');
    session.library.remember('selectedPower', 'ab:ray');
    session.library.positions.set('profiles', { ...position, lists: { results: 543 } });
    session.reconcile(new Set(['a', 'ab']), new Set(['ab']));
    expect(session.library.fields.selectedPower).toBe('');
    expect(session.library.fields.characterFilter).toBe('a');
    session.reconcile(new Set(['ab']), new Set());
    expect(session.library.fields.characterFilter).toBe('');
    expect(session.library.fields.characterQuery).toBe('raio');
    expect(session.library.fields.query).toBe('água');
    expect(session.resources.fields.query).toBe('solar');
    expect(session.references.fields.query).toBe('dano');
    expect(session.library.positions.has('characters')).toBe(false);
    expect(new ViewSession().library.fields).toEqual({});
  });

  it('follows an item through a layout change, then its section, then clamps the page offset', () => {
    const tops = new Map([['powers', 3200], ['power-ray', 3333]]);
    expect(resolveScroll(position, tops, 4900)).toBe(3293);
    tops.delete('power-ray');
    expect(resolveScroll(position, tops, 4900)).toBe(3230);
    tops.clear();
    expect(resolveScroll(position, tops, 4900)).toBe(3217);
    expect(resolveScroll(position, tops, 50)).toBe(50);
    expect(resolveScroll(position, tops, -20)).toBe(0);
  });
});

describe('Preset contrast', () => {
  it.each(PRESET_THEMES)('keeps navigation and secondary text readable on $id', ({ id }) => {
    const { colors } = presetPalette(id);
    for (const background of ['surface', 'surface-elevated', 'bg'] as const) {
      for (const text of ['primary', 'text-muted', 'text-secondary'] as const) {
        expect(contrast(colors[text], colors[background]), text + ' on ' + background).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
