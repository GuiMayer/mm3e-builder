import { useTranslation } from 'react-i18next';
import { useMemo } from 'react';

interface LocalizedOption {
  label?: string;
  notes?: string;
}

interface ModifierOption {
  label: string;
  notes?: string;
  displayLabel?: string;
}

interface LocalizedFields {
  name?: string;
  description?: string;
  longDescription?: string;
  usages?: unknown[];
  options?: LocalizedOption[];
}

interface I18nData {
  name: string;
  description?: string;
  longDescription?: string;
  usages?: unknown[];
  options?: ModifierOption[];
  i18n?: Record<string, LocalizedFields>;
}

/**
 * Resolves name and description based on the active i18next language.
 * Falls back to the root fields (English).
 * Preserves option `label` as the stable value key while localizing `notes`
 * and attaching `displayLabel` when localized options exist.
 */
export function useLocalizedData<T extends I18nData>(items: T[]): T[] {
  const { i18n } = useTranslation();
  const lang = i18n.language;

  return useMemo(() =>
    items.map((item) => {
      const localized = item.i18n?.[lang];
      const options = item.options && localized?.options
        ? item.options.map((opt, index) => {
            const localizedOpt = localized.options?.[index];
            return localizedOpt
              ? {
                  ...opt,
                  notes: localizedOpt.notes ?? opt.notes,
                  displayLabel: localizedOpt.label ?? opt.displayLabel ?? opt.label,
                }
              : opt;
          })
        : item.options;

      return {
        ...item,
        name:            localized?.name            ?? item.name,
        description:     localized?.description     ?? item.description,
        longDescription: localized?.longDescription ?? item.longDescription,
        usages:          localized?.usages          ?? item.usages,
        ...(options !== undefined ? { options } : {}),
      };
    }),
    [items, lang]
  );
}
