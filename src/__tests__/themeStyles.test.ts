import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyTheme } from '../features/themes/applyTheme';
import { applyThemeWithTransition } from '../shared/hooks/useTheme';
import {
  activatePalette, contrast, createCustomTheme, isDarkPalette, paletteList,
  PRESET_THEMES, presetSelection, STYLE_IDS, validateCustomTheme,
} from '../features/themes/themeModel';
import { generatePalette, presetPalette } from '../features/themes/simplePalette';
import { parsePreferences } from '../services/transferPreferences';

describe('Appearance', () => {
  it('opens a version 1 theme as an advanced palette and keeps it when saving a new combination', () => {
    const old = createCustomTheme('arc-reactor');
    old.colors.primary.hex = '#8800AB';
    old.colors.shadow.alpha = .37;
    const restored = validateCustomTheme(JSON.parse(JSON.stringify(old)))!;
    expect(restored).toEqual(old);
    expect(restored.seeds).toBeUndefined();
    const copy = { ...presetPalette('cyberpunk', 'glass'), name: 'Neon' };
    const active = activatePalette(copy, restored);
    const backup = parsePreferences(JSON.parse(JSON.stringify({ theme: 'custom', palette: active })));
    expect(backup.palette).toEqual(active);
    const original = activatePalette(paletteList(backup.palette!)[1], backup.palette!);
    expect(paletteList(original)).toEqual([old, copy]);
    expect(activatePalette({ ...copy, style: 'retro' }, original).saved).toEqual([old]);
  });

  it('accepts all preset/style combinations and clears material effects on return to Solid', () => {
    const variables = new Map<string, string>();
    const root = { dataset: {}, style: {
      setProperty: (key: string, value: string) => variables.set(key, value),
      removeProperty: (key: string) => variables.delete(key),
    } } as unknown as HTMLElement;
    for (const style of STYLE_IDS) {
      for (const { id } of PRESET_THEMES) {
        const theme = style + ':' + id;
        expect(parsePreferences({ theme }).theme).toBe(theme);
        applyTheme(root, theme, null);
        expect(root.dataset.style).toBe(style);
        expect(variables.get('--c-primary')).toBe(presetPalette(id, style).colors.primary.hex);
      }
    }
    applyTheme(root, 'dark-knight', null);
    expect(root.dataset.style).toBe('solid');
    expect(variables.has('--c-shadow-alpha')).toBe(false);
  });

  it('restores the fixed style, scheme and colors after editing a copy of each preset', () => {
    const root = { dataset: {}, style: {
      setProperty: (key: string, value: string) => variables.set(key, value),
      removeProperty: (key: string) => variables.delete(key),
    } } as unknown as HTMLElement;
    const variables = new Map<string, string>();
    expect(PRESET_THEMES.map(item => item.label)).toEqual([
      'Dark Knight', 'Arc Reactor', 'Cyberpunk', 'Light Print', 'Dark Glass', 'Light Glass',
      'Dark Minimalist', 'Light Minimalist',
    ]);
    for (const { id, style, scheme } of PRESET_THEMES) {
      const copy = presetPalette(id);
      const primary = copy.colors.primary.hex;
      copy.colors.primary.hex = '#AB1234';
      copy.style = 'retro';
      applyTheme(root, 'custom', copy);
      expect(root.dataset.style).toBe('retro');
      expect(variables.get('--c-primary')).toBe('#AB1234');
      applyTheme(root, parsePreferences({ theme: id }).theme!, copy);
      expect(root.dataset.style).toBe(style);
      expect(root.style.colorScheme).toBe(scheme);
      expect(variables.get('--c-primary')).toBe(primary);
      expect(presetPalette(id).colors.primary.hex).toBe(primary);
    }
  });

  it('rejects unsupported material IDs, malformed seeds and duplicate saved palettes', () => {
    const base = presetPalette('dark-knight', 'retro');
    expect(presetSelection('glass:cyberpunk:extra')).toBeNull();
    expect(presetSelection(null)).toBeNull();
    expect(validateCustomTheme({ ...base, style: 'unknown' })).toBeNull();
    expect(validateCustomTheme({ ...base, seeds: { ...base.seeds, bg: 'url(example)' } })).toBeNull();
    expect(validateCustomTheme({ ...base, saved: [base] })).toBeNull();
  });

  it('derives legible colors in both modes while preserving the four original choices', () => {
    for (const dark of [true, false]) {
      for (const hex of ['#FFFFFF', '#000000', '#777777', '#FFFF00', '#0420F4']) {
        const seeds = { bg: hex, surface: hex, primary: hex, accent: hex };
        const palette = generatePalette(createCustomTheme('dark-knight'), seeds, dark);
        expect(isDarkPalette(palette)).toBe(dark);
        expect(palette.seeds).toEqual(seeds);
        const c = palette.colors;
        for (const bg of [c.bg, c.surface, c['surface-elevated']]) {
          for (const fg of [c.text, c['text-secondary'], c['text-muted'], c.primary, c.accent]) {
            expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
          }
        }
        expect(contrast(c['action-text'], c.primary)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('keeps Minimalist open-document visuals without altering sheet box-model geometry', () => {
    const css = readFileSync(resolve(__dirname, '../features/themes/minimalist.css'), 'utf8');
    expect(css).toContain('background: transparent;');
    expect(css).toContain('border-color: transparent;');
    expect(css).toContain('border-top-color: var(--c-border);');
    expect(css).not.toContain('padding-inline: 0;');
    expect(css).not.toContain('padding-block: var(--s-sm);');
    expect(css).not.toContain('padding-bottom: 0;');
    expect(css).not.toContain('border: 0;');
    expect(css).not.toContain('border: none;');
    expect(css).not.toContain('font-size: 1.08rem;');
  });

  it('uses View Transitions or paint-only fallback on explicit theme switches and respects reduced motion', () => {
    const variables = new Map<string, string>();
    const root = {
      dataset: {} as Record<string, string | undefined>,
      style: {
        setProperty: (key: string, value: string) => variables.set(key, value),
        removeProperty: (key: string) => variables.delete(key),
      },
    } as unknown as HTMLElement;

    const startViewTransition = vi.fn((cb: () => void) => cb());
    vi.stubGlobal('document', { startViewTransition });
    vi.stubGlobal('window', {
      matchMedia: () => ({ matches: false }),
      setTimeout,
    });

    // Initial mount / live color edit stays synchronous.
    applyThemeWithTransition(root, 'dark-knight', null, false);
    expect(startViewTransition).not.toHaveBeenCalled();
    expect(root.dataset.style).toBe('solid');

    // Explicit switch uses View Transitions when supported.
    applyThemeWithTransition(root, 'dark-minimalist', null, true);
    expect(startViewTransition).toHaveBeenCalledTimes(1);
    expect(root.dataset.style).toBe('minimalist');

    // Reduced motion skips View Transitions.
    vi.stubGlobal('window', {
      matchMedia: () => ({ matches: true }),
      setTimeout,
    });
    startViewTransition.mockClear();
    applyThemeWithTransition(root, 'light-minimalist', null, true);
    expect(startViewTransition).not.toHaveBeenCalled();
    expect(root.dataset.scheme).toBe('light');

    // Missing View Transitions uses paint-only fallback class and clears it.
    vi.useFakeTimers();
    vi.stubGlobal('document', {});
    vi.stubGlobal('window', {
      matchMedia: () => ({ matches: false }),
      setTimeout,
    });
    applyThemeWithTransition(root, 'dark-knight', null, true);
    expect(root.dataset.themeTransitioning).toBe('true');
    vi.advanceTimersByTime(250);
    expect(root.dataset.themeTransitioning).toBeUndefined();
  });
});
