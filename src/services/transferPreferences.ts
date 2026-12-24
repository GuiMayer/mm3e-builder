import { z } from 'zod';
import { useAppStore } from '../store/appStore';
import { DEFAULT_VALIDATION_RULES } from '../shared/lib/validationRules';
import { CUSTOM_THEME_KEY, readCustomTheme } from '../features/themes/themeStorage';
import { resolvedThemeId } from '../features/themes/applyTheme';
import { validateCustomTheme, presetSelection } from '../features/themes/themeModel';
import { REFERENCE_FAVORITES_KEY } from '../features/references/favoritePreferences';
import { MEASUREMENT_SYSTEM_KEY, loadMeasurementSystem } from '../features/references/measurementPreferences';
import { DICE_PREFERENCES_KEY, loadRollState } from '../features/dice-roller/rollStorage';
import { validRollLimit } from '../features/dice-roller/rollModel';

const appKey = 'mm3e-app-preferences';
export const preferenceKeys = [
  appKey,
  CUSTOM_THEME_KEY,
  REFERENCE_FAVORITES_KEY,
  MEASUREMENT_SYSTEM_KEY,
  DICE_PREFERENCES_KEY,
];
const rules = z
  .record(z.string(), z.boolean())
  .refine((v) => Object.keys(v).every((k) => Object.hasOwn(DEFAULT_VALIDATION_RULES, k)));
const dice = z.object({ limit: z.number().refine(validRollLimit), keepHistory: z.boolean() }).strict();
const schema = z
  .object({
    theme: z.string().refine((v) => v === 'custom' || !!presetSelection(v)),
    palette: z.unknown().transform((v, ctx) => {
      if (v === undefined || v === null) return v;
      const parsed = validateCustomTheme(v);
      if (!parsed) ctx.addIssue({ code: 'custom', message: 'theme' });
      return parsed;
    }),
    language: z.enum(['pt-BR', 'en']),
    validationRules: rules,
    useLegacyPdfExporter: z.boolean(),
    units: z.enum(['metric', 'imperial']),
    favorites: z.array(z.string()),
    dice,
    history: z.array(z.unknown()).transform((v, ctx) => {
      const data = JSON.stringify({
        version: 1,
        keepHistory: true,
        limit: Math.max(1, v.length),
        history: v,
      });
      const parsed = loadRollState({ getItem: () => data, setItem: () => {} }).history;
      if (parsed.length !== v.length) ctx.addIssue({ code: 'custom', message: 'history' });
      return parsed;
    }),
  })
  .partial()
  .strict();
export type Preferences = z.infer<typeof schema>;
export function parsePreferences(v: unknown) {
  const result = schema.parse(v);
  if (result.theme === 'custom' && !result.palette) throw new Error('theme');
  return result;
}
function readLocalFavorites(): string[] {
  try {
    const raw = localStorage.getItem(REFERENCE_FAVORITES_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !('sectionIds' in parsed) || !Array.isArray(parsed.sectionIds)) {
      return [];
    }
    return parsed.sectionIds.filter((id): id is string => typeof id === 'string');
  } catch {
    return [];
  }
}

export function readPreferences(): Preferences {
  const { theme, language, validationRules, useLegacyPdfExporter } = useAppStore.getState();
  const { history, ...dice } = loadRollState();
  const palette = readCustomTheme(localStorage);
  const normalizedRules = Object.fromEntries(
    Object.keys(DEFAULT_VALIDATION_RULES).map((key) => {
      const ruleKey = key as keyof typeof DEFAULT_VALIDATION_RULES;
      const value = validationRules?.[ruleKey];
      return [key, typeof value === 'boolean' ? value : DEFAULT_VALIDATION_RULES[ruleKey]];
    }),
  );
  const normalizedLanguage = language === 'pt-BR' || language === 'en' ? language : 'en';
  return parsePreferences({
    theme: resolvedThemeId(theme, palette),
    palette,
    language: normalizedLanguage,
    validationRules: normalizedRules,
    useLegacyPdfExporter,
    units: loadMeasurementSystem(normalizedLanguage),
    favorites: readLocalFavorites(),
    dice,
    history,
  });
}
// Only explicitly supported settings cross devices. Consent stays local.
export function preferenceWrites(p: Preferences, restore: boolean) {
  const writes = new Map<string, string | null>();
  const { theme, language, validationRules, useLegacyPdfExporter, analyticsEnabled } = useAppStore.getState();
  if (p.theme || p.language || p.validationRules || p.useLegacyPdfExporter !== undefined) {
    writes.set(
      appKey,
      JSON.stringify({
        version: 0,
        state: {
          theme: p.theme ?? theme,
          language: p.language ?? language,
          validationRules: p.validationRules ?? validationRules,
          useLegacyPdfExporter: p.useLegacyPdfExporter ?? useLegacyPdfExporter,
          analyticsEnabled,
        },
      }),
    );
  }
  if (p.palette) writes.set(CUSTOM_THEME_KEY, JSON.stringify(p.palette));
  else if (restore && p.palette === null) writes.set(CUSTOM_THEME_KEY, null);
  if (p.units) writes.set(MEASUREMENT_SYSTEM_KEY, p.units);
  if (p.favorites) {
    const current = restore ? [] : readLocalFavorites();
    writes.set(
      REFERENCE_FAVORITES_KEY,
      JSON.stringify({ version: 1, sectionIds: [...new Set([...current, ...p.favorites])] }),
    );
  }
  if (p.dice || p.history) {
    const current = loadRollState();
    const merged = restore ? [] : [...current.history];
    const used = new Set(merged.map(roll => roll.id));
    const known = new Set(merged.map(roll => JSON.stringify(roll)));
    let next = 1;
    for (const roll of p.history ?? []) {
      if (known.has(JSON.stringify(roll))) continue;
      while (used.has(next)) next++;
      const id = used.has(roll.id) ? next : roll.id;
      used.add(id);
      merged.push({ ...roll, id });
    }
    const limit = Math.max(p.dice?.limit ?? current.limit, merged.length);
    if (!validRollLimit(limit)) throw Error('roll limit');
    writes.set(
      DICE_PREFERENCES_KEY,
      JSON.stringify({
        version: 1,
        limit,
        keepHistory: merged.length > 0 || (p.dice?.keepHistory ?? current.keepHistory),
        history: merged,
      }),
    );
  }
  return writes;
}
