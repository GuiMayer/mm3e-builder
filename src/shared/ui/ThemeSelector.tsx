import { Check, Palette, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useCustomThemeStore } from '../../features/themes/customThemeStore';
import {
  activatePalette,
  cssColor,
  paletteList,
  presetSelection,
  THEME_STYLES,
} from '../../features/themes/themeModel';
import { useState } from 'react';
import { resolvedThemeId } from '../../features/themes/applyTheme';
import { presetPalette } from '../../features/themes/simplePalette';

interface Theme {
  id: string;
  label: string;
}

interface ThemeSelectorProps {
  theme: string;
  onThemeChange: (theme: string) => void;
  themes: Theme[];
  onCustomize: () => void;
}

export function ThemeSelector({ theme, onThemeChange, themes, onCustomize }: ThemeSelectorProps) {
  const { t } = useTranslation();
  const palette = useCustomThemeStore((s) => s.palette);
  const [error, setError] = useState(false);
  const selected = resolvedThemeId(theme, palette);
  const preset = presetSelection(selected);
  const options = [...themes];
  if (preset && selected !== preset.base) {
    options.push({ id: selected, label: t('theme.custom') + ' · ' + THEME_STYLES[preset.style] });
  }
  const saved = paletteList(palette);
  saved.forEach((item, index) =>
    options.push({
      id: index ? 'saved-' + index : 'custom',
      label: (item.name ?? t('theme.custom')) + ' · ' + THEME_STYLES[item.style ?? 'solid'],
    }),
  );
  function select(value: string) {
    setError(false);
    if (!value.startsWith('saved-')) return onThemeChange(value);
    const next = saved[Number(value.slice(6))];
    if (useCustomThemeStore.getState().save(activatePalette(next, palette))) onThemeChange('custom');
    else setError(true);
  }

  return (
    <>
      <div className="cfg-themes" role="group" aria-label={t('menu.theme')}>
        {options.map((option) => {
          const fixed = presetSelection(option.id);
          const colors = fixed
            ? presetPalette(fixed.base, fixed.style).colors
            : saved[option.id === 'custom' ? 0 : Number(option.id.slice(6))]?.colors;
          return (
            <button
              type="button"
              key={option.id}
              aria-pressed={selected === option.id}
              onClick={() => select(option.id)}
            >
              {colors && (
                <span aria-hidden="true" className="cfg-swatches">
                  {[colors.bg, colors.primary, colors.accent].map((color, i) => (
                    <i key={i} style={{ backgroundColor: cssColor(color) }} />
                  ))}
                </span>
              )}
              <span>{option.label}</span>
              {selected === option.id && <Check size={15} />}
            </button>
          );
        })}
      </div>
      {error && <p role="alert">{t('theme.saveError')}</p>}
      <button type="button" className="cfg-action" onClick={onCustomize}>
        <Palette size={17} />
        {t('theme.customize')}
        <ChevronRight size={16} />
      </button>
    </>
  );
}
