import { colord, extend } from 'colord';
import mixPlugin from 'colord/plugins/mix';
import { contrast, createCustomTheme, isDarkPalette, presetSelection, SEED_ROLES, type Palette, type Seeds, type ThemeStyle } from './themeModel';
import type { PresetTheme } from './presetPalettes';

extend([mixPlugin]);

function opaque(hex: string) {
  return { hex: hex.toUpperCase(), alpha: 1 };
}

function mix(from: string, to: string, amount: number) {
  return colord(from).mix(to, amount).toHex().toUpperCase();
}

export function paletteSeeds(palette: Palette): Seeds {
  return palette.seeds ?? Object.fromEntries(SEED_ROLES.map(role => [role, palette.colors[role].hex])) as Seeds;
}

// Move along a perceptual Lab ramp, keeping the original color whenever it already passes.
function readable(hex: string, backgrounds: string[], target: string, minimum = 4.5) {
  for (let step = 0; step < 40; step++) {
    const color = opaque(step ? mix(hex, target, step / 40) : hex);
    if (backgrounds.every(bg => contrast(color, opaque(bg)) >= minimum)) return color;
  }
  return opaque(target);
}

export function presetPalette(id: PresetTheme, style: ThemeStyle = presetSelection(id)!.style): Palette {
  const palette = createCustomTheme(id);
  const seeds = paletteSeeds(palette);
  if (style === presetSelection(id)!.style || style === 'solid') return { ...palette, seeds, style };
  return generatePalette({ ...palette, style }, seeds);
}

export function generatePalette(palette: Palette, seeds: Seeds, dark = isDarkPalette(palette)): Palette {
  const base = createCustomTheme(palette.baseTheme);
  const colors = base.colors;
  const paper = dark ? '#000000' : '#FFFFFF';
  const ink = dark ? '#FFFFFF' : '#000000';
  const bg = readable(seeds.bg, [ink], paper, dark ? 16 : 18).hex;
  const surface = readable(seeds.surface, [ink], paper, dark ? 13 : 19).hex;
  const elevated = mix(surface, ink, .065);
  const backgrounds = [bg, surface, elevated];
  colors.bg = opaque(bg);
  colors.surface = opaque(surface);
  colors['surface-elevated'] = opaque(elevated);
  colors['surface-glass'] = { ...colors.surface, alpha: .78 };
  colors.text = opaque(mix(ink, surface, .06));
  colors['text-secondary'] = readable(mix(ink, surface, .25), backgrounds, ink);
  colors['text-muted'] = readable(mix(ink, surface, .45), backgrounds, ink, 5.5);
  colors.primary = readable(seeds.primary, backgrounds, ink, 5.5);
  colors.accent = readable(seeds.accent, backgrounds, ink);
  colors['primary-hover'] = opaque(mix(colors.primary.hex, ink, .14));
  colors['primary-muted'] = { ...colors.primary, alpha: .15 };
  colors['text-inverse'] = colors['action-text'] = opaque(paper);
  colors.border = { ...opaque(ink), alpha: .16 };
  colors['border-active'] = { ...colors.primary, alpha: .85 };
  for (const role of ['error', 'success', 'warning', 'info'] as const) {
    colors[role] = readable(colors[role].hex, backgrounds, ink);
  }
  colors['danger-text'] = opaque(paper);
  return { ...palette, colors, seeds };
}
