import { Sun, Moon, Palette } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useCustomThemeStore } from '../../features/themes/customThemeStore';
import { activatePalette, isDarkPalette, paletteList, presetSelection, THEME_STYLES } from '../../features/themes/themeModel';
import { useState } from 'react';
import { resolvedThemeId } from '../../features/themes/applyTheme';
import '../../features/themes/customTheme.css';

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

/**
 * Theme selector dropdown component.
 * Displays available themes and applies the selected theme.
 */
export function ThemeSelector({ theme, onThemeChange, themes, onCustomize }: ThemeSelectorProps) {
  const { t } = useTranslation();
  const palette = useCustomThemeStore(s => s.palette);
  const [error, setError] = useState(false);
  const selected = resolvedThemeId(theme, palette);
  const preset = presetSelection(selected);
  const isDark = selected === 'custom' && palette ? isDarkPalette(palette) : preset?.scheme !== 'light';
  const options = [...themes];
  if (preset && selected !== preset.base) {
    options.push({ id: selected, label: t('theme.custom') + ' · ' + THEME_STYLES[preset.style] });
  }
  const saved = paletteList(palette);
  saved.forEach((item, index) => options.push({
    id: index ? 'saved-' + index : 'custom',
    label: (item.name ?? t('theme.custom')) + ' · ' + THEME_STYLES[item.style ?? 'solid'],
  }));
  function select(value: string) {
    setError(false);
    if (!value.startsWith('saved-')) return onThemeChange(value);
    const next = saved[Number(value.slice(6))];
    if (useCustomThemeStore.getState().save(activatePalette(next, palette))) onThemeChange('custom');
    else setError(true);
  }

  return (
    <div className="theme-selector-row"><div className="menubar-setting">
      <label>
        {isDark ? <Moon size={14} /> : <Sun size={14} />}
        <select aria-label={t('menu.theme')} value={selected} onChange={(e) => select(e.target.value)}>
          {options.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      </label>
      {error && <span role="alert">{t('theme.saveError')}</span>}
    </div><button className="theme-custom-button" type="button" aria-label={t('theme.customize')} title={t('theme.customize')} onClick={onCustomize}><Palette size={20} /></button></div>
  );
}
