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
    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).not.toContain('data-page="sheet"');
    expect(html).toContain('data-page="defaults"');
  });

  it('mounts DesktopSettingsPanel outside <header className="menubar"> to avoid nested Backdrop Root', () => {
    const menuBarSource = readSource('src/shared/ui/MenuBar.tsx');
    const panelSource = readSource('src/shared/ui/DesktopSettingsPanel.tsx');

    const headerStart = menuBarSource.search(/<header\b[^>]*className="menubar"[^>]*>/);
    const headerEnd = menuBarSource.indexOf('</header>');
    const panelMount = menuBarSource.indexOf('<DesktopSettingsPanel');

    expect(headerStart).toBeGreaterThan(-1);
    expect(headerEnd).toBeGreaterThan(headerStart);
    expect(panelMount).toBeGreaterThan(headerEnd);

    expect(panelSource).toContain('useDialogFocus(');

  });

  it('positions .desktop-settings fixed above .dice-panel and .menubar and below modals', () => {
    const css = readSource('src/shared/ui/desktopSettingsPanel.css');
    const blockMatch = css.match(/\.cfg-overlay\s*\{([^}]*)\}/);
    expect(blockMatch).not.toBeNull();
    const block = blockMatch![1];

    expect(block).toContain('position: fixed;');
    expect(block).toContain('z-index: 300;');
    expect(block).toContain('inset: 0;');
    expect(css).toContain('100dvh');
  });

  it('keeps [data-scheme] specificity on glass surface and fallback rules in materials.css', () => {
    const css = readSource('src/features/themes/materials.css');

    const nonSolidRule = css.indexOf(':root[data-style]:not([data-style="solid"])');
    const glassRulePattern = /:root\[data-style="glass"\]\[data-scheme\] :is\([^)]*\.desktop-settings[^)]*\)/g;
    const glassSurfaceRule = css.search(glassRulePattern);

    expect(nonSolidRule).toBeGreaterThan(-1);
    expect(glassSurfaceRule).toBeGreaterThan(nonSolidRule);
    expect(css).toContain(':root[data-style="glass"][data-scheme] .desktop-settings {');

    // Both @supports not and prefers-reduced-transparency fallbacks must also carry [data-scheme].
    const fallbackMatches = css.match(glassRulePattern) ?? [];
    expect(fallbackMatches.length).toBeGreaterThanOrEqual(3);

    // Ensure .desktop-settings blurs behind live confirmation dialogs while ignoring exiting snapshots
    // and avoiding blurring .app-main when it wraps .builder-overlay.
    expect(css).toMatch(/:root\[data-style="glass"\]:has\(:not\(\[data-dialog-exit\]\) > \.modal-overlay\) :is\([\s\S]*?\.desktop-settings[\s\S]*?\.app-main:not\(:has\(\.builder-overlay\)\), \.builder-overlay\):not\(:has\(:not\(\[data-dialog-exit\]\) > \.modal-overlay\)\)/);
    expect(css).toMatch(/:root\[data-style="glass"\]:has\(:not\(\[data-dialog-exit\]\) > \.modal-overlay\) :is\([^)]*\.desktop-settings[^)]*\.builder-overlay\)/);
  });
});
