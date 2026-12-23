import { useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, Moon, RotateCcw, Sun } from 'lucide-react';
import { Modal } from '../../shared/ui/Modal';
import { useAppStore } from '../../store/appStore';
import { useCustomThemeStore } from './customThemeStore';
import {
  activatePalette, COLOR_GROUPS, COLOR_ROLES, PRESET_THEMES, SEED_ROLES, STYLE_IDS,
  THEME_STYLES, contrastIssues, createCustomTheme, isDarkPalette, paletteList,
  presetSelection, themeVariables, type ColorRole, type Palette, type ThemeColor,
} from './themeModel';
import { PRESET_PALETTES, type PresetTheme } from './presetPalettes';
import { generatePalette, paletteSeeds, presetPalette } from './simplePalette';
import { ThemeColorField } from './ThemeColorField';
import './customTheme.css';

export function CustomThemeEditor({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const saved = useCustomThemeStore(s => s.palette);
  const selected = presetSelection(useAppStore.getState().theme);
  const original = selected || !saved ? null : paletteList(saved)[0];
  const [draft, setDraft] = useState<Palette>(() => {
    if (original) return original;
    return presetPalette(selected?.base ?? 'dark-knight', selected?.style ?? 'solid');
  });
  const [name, setName] = useState(original?.name ?? '');
  const [advanced, setAdvanced] = useState(!draft.seeds);
  const [error, setError] = useState('');
  const [fieldRevision, setFieldRevision] = useState(0);
  const [pickerRole, setPickerRole] = useState<ColorRole | null>(null);
  const [invalidRoles, setInvalidRoles] = useState<Partial<Record<ColorRole, boolean>>>({});
  const invalidFields = Object.values(invalidRoles).some(Boolean);
  const base = createCustomTheme(draft.baseTheme);
  const seeds = paletteSeeds(draft);
  const style = draft.style ?? 'solid';
  const dark = isDarkPalette(draft);
  const issues = contrastIssues(draft);
  const variables = themeVariables(draft) as CSSProperties;
  const library = paletteList(saved);
  const needsCopy = original && !original.seeds && !advanced;
  const defaultName = t('theme.custom') + ' ' + (library.length + 1);
  const label = name.trim() || ((!original && saved) || needsCopy ? defaultName : undefined);
  const duplicate = library.some(item => item.name === label && (!original || needsCopy || original.name !== label));
  function resetFields() {
    setFieldRevision(n => n + 1);
    setPickerRole(null);
    setInvalidRoles({});
    setError('');
  }
  function copyBase(id: PresetTheme) {
    setDraft(presetPalette(id));
    resetFields();
  }
  function save() {
    if (invalidFields || duplicate) return;
    const next = { ...draft, style, name: label, seeds: advanced ? undefined : seeds };
    if (!useCustomThemeStore.getState().save(activatePalette(next, saved))) {
      setError(t('theme.saveError'));
      return;
    }
    try { useAppStore.getState().setTheme('custom'); }
    catch { setError(t('theme.selectionError')); return; }
    onClose();
  }
  function field(role: ColorRole, color: ThemeColor, update: (color: ThemeColor) => void, transparent = false) {
    return <ThemeColorField key={role} role={role} color={color} base={base.colors[role]} transparent={transparent}
      labelOverride={advanced ? undefined : t(`theme.seed.${role}`)}
      open={pickerRole === role} onToggle={() => setPickerRole(current => current === role ? null : role)}
      onClose={() => setPickerRole(null)}
      onValidityChange={valid => setInvalidRoles(current => ({ ...current, [role]: !valid }))}
      onChange={next => { update(next); setError(''); }} />;
  }

  return <div className="theme-editor">
    <Modal isOpen onClose={onClose} title={t('theme.editorTitle')} compact>
      <form className="theme-editor-form" onSubmit={event => { event.preventDefault(); save(); }}>
        <div className="theme-editor-layout">
          <div className="theme-controls">
            <h3>{t('theme.style')}</h3>
            <div className="style-choices">
              {STYLE_IDS.map(id => <button type="button" key={id} aria-pressed={style === id}
                onClick={() => {
                  const isDefault = !advanced && SEED_ROLES.every(role => seeds[role] === base.colors[role].hex);
                  setDraft(isDefault && dark === isDarkPalette(base) ? presetPalette(draft.baseTheme, id) : { ...draft, style: id });
                }}>
                <span className="material-sample" data-style={id} data-scheme={dark ? 'dark' : 'light'} style={variables} aria-hidden="true">
                  <span className="sample-panel"><i /><i /><b /></span>
                </span>
                <span>{THEME_STYLES[id]}{style === id && <Check size={15} />}</span>
              </button>)}
            </div>
            <div className="theme-group-title">
              <h3>{t('theme.palette')}</h3>
              <button type="button" onClick={() => copyBase(draft.baseTheme)}><RotateCcw size={14} />{t('theme.reset')}</button>
            </div>
            <div className="palette-choices">
              {PRESET_THEMES.map(item => <button type="button" key={item.id} aria-pressed={draft.baseTheme === item.id}
                onClick={() => copyBase(item.id)}>
                <span aria-hidden="true">{SEED_ROLES.slice(0, 3).map(key =>
                  <i key={key} style={{ background: PRESET_PALETTES[item.id][key] }} />)}</span>
                {item.label}
              </button>)}
            </div>
            <div className="theme-group-title">
              <h3>{t('theme.colors')}</h3>
              <label><input type="checkbox" checked={advanced} disabled={invalidFields}
                onChange={() => {
                  if (advanced && original && !original.seeds && name === original.name) setName('');
                  setAdvanced(!advanced);
                  resetFields();
                }} />{t('theme.advanced')}</label>
            </div>
            <div key={fieldRevision}>
              {advanced ? <div className="theme-groups">
                {COLOR_GROUPS.map((group, index) => <details key={group} open={index === 0}>
                  <summary>{t(`theme.group.${group}`)}</summary>
                  {COLOR_ROLES.filter(([, category]) => category === group).map(([role, , transparent]) =>
                    field(role, draft.colors[role], color => setDraft({
                      ...draft, seeds: undefined, colors: { ...draft.colors, [role]: color },
                    }), transparent))}
                </details>)}
              </div> : <>
                <div className="theme-mode">
                  {[true, false].map(value => <button key={String(value)} type="button" aria-pressed={dark === value}
                    onClick={() => { if (value !== dark) setDraft(generatePalette(draft, seeds, value)); }}>
                    {value ? <Moon size={15} /> : <Sun size={15} />}{t(value ? 'theme.dark' : 'theme.light')}
                  </button>)}
                </div>
                <div className="theme-seeds">{SEED_ROLES.map(role =>
                  field(role, { hex: seeds[role], alpha: 1 }, color =>
                    setDraft(generatePalette(draft, { ...seeds, [role]: color.hex }))))}</div>
              </>}
            </div>
          </div>
          <section className="theme-preview-area" aria-label={t('theme.preview')}>
            <h3>{t('theme.preview')}</h3>
            <div className="theme-preview" data-style={style} data-scheme={dark ? 'dark' : 'light'} style={variables}>
              <h4>{t('theme.previewTitle')}</h4>
              <div className="theme-preview-card">
                <strong>{t('theme.previewCard')}</strong>
                <label>{t('theme.previewField')}<input readOnly value="10" tabIndex={-1} /></label>
                <div className="theme-preview-actions"><span>{t('theme.previewAction')}</span><span className="theme-preview-hover">{t('theme.previewHover')}</span></div>
                <div className="theme-preview-states">{(['success', 'warning', 'error', 'info'] as const).map(role =>
                  <span key={role} style={{ color: `var(--c-${role})`, background: `var(--c-${role}-bg)` }}>{t(`theme.color.${role}`)}</span>)}</div>
              </div>
            </div>
            <label className="theme-name">{t('theme.name')}
              <input maxLength={60} value={name} placeholder={label ?? t('theme.custom')} onChange={event => setName(event.target.value)} />
            </label>
            <p className="theme-name-help">{t(duplicate ? 'theme.duplicate' : original ? 'theme.nameHelp' : 'theme.copyHelp')}</p>
            {advanced && <details className="theme-contrast">
              <summary>{t('theme.contrastSummary', { count: issues.length })}</summary>
              <p>{t('theme.contrastHelp')}</p>
              <ul>{issues.map(({ foreground, background, ratio, minimum }) =>
                <li key={foreground + background}>{t(`theme.color.${foreground}`)} / {t(`theme.color.${background}`)}: {ratio.toFixed(2)}:1 ({t('theme.minimum')} {minimum}:1)</li>)}</ul>
            </details>}
          </section>
        </div>
        <footer className="theme-editor-footer">
          {error && <p role="alert">{error}</p>}
          <span>{t('theme.localOnly')}</span>
          <div><button type="button" onClick={onClose}>{t('common.cancel')}</button>
            <button type="submit" className="theme-save" disabled={invalidFields || duplicate}>{t('theme.saveApply')}</button></div>
        </footer>
      </form>
    </Modal>
  </div>;
}
