import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DesktopSettingsPanel } from '../shared/ui/DesktopSettingsPanel';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const repoRoot = resolve(__dirname, '../..');
const readSource = (relativePath: string) => readFileSync(resolve(repoRoot, relativePath), 'utf8');

describe('Desktop settings glass backdrop fix', () => {
  beforeEach(() => {
    vi.stubGlobal('__APP_VERSION__', '0.0.0-test');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('renders DesktopSettingsPanel markup with expected section id and class', () => {
    const html = renderToStaticMarkup(
      createElement(DesktopSettingsPanel, {
        id: 'settings-test',
        themeControl: createElement('div', null, 'theme'),
        languageControl: createElement('div', null, 'lang'),
        campaignMode: false,
        canChangeCampaign: true,
        onCampaign: () => {},
        onExportDraft: () => {},
        onImportDraft: () => {},
        onClearDraft: () => {},
        onClose: () => {},
      }),
    );

    expect(html).toContain('class="desktop-settings"');
    expect(html).toContain('id="settings-test"');
  });

  it('mounts DesktopSettingsPanel outside <header className="menubar"> to avoid nested Backdrop Root', () => {
    const menuBarSource = readSource('src/shared/ui/MenuBar.tsx');
    const panelSource = readSource('src/shared/ui/DesktopSettingsPanel.tsx');

    const headerStart = menuBarSource.indexOf('<header className="menubar">');
    const headerEnd = menuBarSource.indexOf('</header>');
    const panelMount = menuBarSource.indexOf('<DesktopSettingsPanel');

    expect(headerStart).toBeGreaterThan(-1);
    expect(headerEnd).toBeGreaterThan(headerStart);
    expect(panelMount).toBeGreaterThan(headerEnd);

    expect(menuBarSource).toContain('panelRef={settingsPanelRef}');
    expect(menuBarSource).toContain('dropdownRef.current?.contains(target) || settingsPanelRef.current?.contains(target)');
    expect(menuBarSource).toContain("panel.style.setProperty('--settings-top'");
    expect(menuBarSource).toContain("panel.style.setProperty('--settings-right'");
    expect(menuBarSource).toContain('rect.width === 0 && rect.height === 0');
    expect(panelSource).toContain('<section ref={panelRef} className="desktop-settings"');
  });

  it('positions .desktop-settings fixed above .dice-panel and .menubar and below modals', () => {
    const css = readSource('src/shared/ui/desktopSettingsPanel.css');
    const blockMatch = css.match(/\.desktop-settings\s*\{([^}]*)\}/);
    expect(blockMatch).not.toBeNull();
    const block = blockMatch![1];

    expect(block).toContain('position: fixed;');
    expect(block).toContain('z-index: 300;');
    expect(block).toContain('top: var(--settings-top, 4rem);');
    expect(block).toContain('right: var(--settings-right, 1rem);');
    expect(block).toContain('max-height: calc(100dvh - var(--settings-top, 4rem) - 1rem);');
  });

  it('keeps [data-scheme] specificity on glass surface and fallback rules in materials.css', () => {
    const css = readSource('src/features/themes/materials.css');

    const nonSolidRule = css.indexOf(':root[data-style]:not([data-style="solid"])');
    const glassSurfaceSelector = ':root[data-style="glass"][data-scheme] :is(.menubar, .desktop-settings, .mobile-drawer, .modal-content)';
    const glassSurfaceRule = css.indexOf(glassSurfaceSelector);

    expect(nonSolidRule).toBeGreaterThan(-1);
    expect(glassSurfaceRule).toBeGreaterThan(nonSolidRule);
    expect(css).toContain(':root[data-style="glass"][data-scheme] .desktop-settings {');

    // Both @supports not and prefers-reduced-transparency fallbacks must also carry [data-scheme].
    const fallbackMatches = css.match(/:root\[data-style="glass"\]\[data-scheme\] :is\(\.menubar, \.desktop-settings, \.mobile-drawer, \.modal-content\)/g) ?? [];
    expect(fallbackMatches.length).toBeGreaterThanOrEqual(3);

    // Ensure .desktop-settings blurs behind confirmation dialogs opened from Settings.
    expect(css).toContain(':root[data-style="glass"]:has(.modal-overlay) :is(.menubar, .desktop-settings, .character-tabs, .app-main):not(:has(.modal-overlay))');
    expect(css).toContain(':root[data-style="glass"]:has(.modal-overlay) :is(.menubar, .desktop-settings, .character-tabs, .app-main)');
  });
});
