import { Check, Palette, ChevronRight, Layers, Droplets, Minus, Monitor, Zap, Crosshair, Contrast } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useCustomThemeStore } from '../../features/themes/customThemeStore';
import {
  activatePalette,
  cssColor,
  paletteList,
  presetSelection,
  THEME_STYLES,
  STYLE_IDS,
} from '../../features/themes/themeModel';
import { useState } from 'react';
import { resolvedThemeId } from '../../features/themes/applyTheme';
import { presetPalette } from '../../features/themes/simplePalette';

const familyIcons = {
  solid: Layers,
  glass: Droplets,
  minimalist: Minus,
  comic: Zap,
  tactical: Crosshair,
  retro: Monitor,
  'high-contrast': Contrast,
  mine: Palette,
};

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
  const saved = paletteList(palette);
  const groups = STYLE_IDS.map(style => ({
    id: style,
    name: THEME_STYLES[style],
    options: themes.filter(theme => presetSelection(theme.id)?.style === style),
  }));
  const custom = saved.map((item, index) => ({
    id: index ? 'saved-' + index : 'custom',
    label: (item.name ?? t('theme.custom')) + ' · ' + THEME_STYLES[item.style ?? 'solid'],
  }));
  if (preset && selected !== preset.base) {
    custom.unshift({ id: selected, label: t('theme.custom') + ' · ' + THEME_STYLES[preset.style] });
  }
  const families = [...groups, { id: 'mine' as const, name: t('theme.mine'), options: custom }];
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
        {families.map(({ id, name, options }) => {
          if (!options.length) return null;
          const Icon = familyIcons[id];
          return (
            <section key={id} data-family={id} aria-label={name}>
              <h3><Icon size={16} aria-hidden="true" />{name}</h3>
              <div className="cfg-theme-grid">
                {options.map((option) => {
                  const fixed = presetSelection(option.id);
                  const userPalette = saved[option.id === 'custom' ? 0 : Number(option.id.slice(6))];
                  const colors = fixed ? presetPalette(fixed.base, fixed.style).colors : userPalette?.colors;
                  return (
                    <button
                      type="button"
                      key={option.id}
                      data-finish={fixed?.style ?? userPalette?.style ?? 'solid'}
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
            </section>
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
