// Run against a local Vite server with Playwright (see check-view-session.cjs).
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const url = process.argv[2] || 'http://localhost:5173';
assert.ok(['localhost', '127.0.0.1'].includes(new URL(url).hostname));

async function check() {
  const browser = await chromium.launch(process.env.CHROME_CHANNEL ? { channel: process.env.CHROME_CHANNEL } : {});
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      locale: 'pt-BR',
      reducedMotion: 'reduce',
    });
    page.setDefaultTimeout(5000);
    await page.addInitScript(() => {
      if (!localStorage.getItem('mm3e-app-preferences')) {
        localStorage.setItem('mm3e-app-preferences', JSON.stringify({ state: { language: 'pt-BR' }, version: 0 }));
      }
      localStorage.setItem('mm3e:feedback-introduction-seen', 'true');
      localStorage.setItem('mm3e:point-calculation-revision', '7');
    });
    const store = page.waitForRequest((r) => new URL(r.url()).pathname.endsWith('/src/store/charactersStore.ts'));
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.evaluate(
      async (storeURL) => {
        const { useCharactersStore } = await import(storeURL);
        const { createDefaultCharacter } = await import('/src/entities/characterDefaults.ts');
        const id = () => crypto.randomUUID();
        const tabs = ['Helios', 'Aurora'].map((label) => {
          const character = createDefaultCharacter({ characterId: id() });
          character.header.name = label;
          character.abilities.str = 6;
          return { character, label, id: id(), isDirty: false, lastModified: Date.now() };
        });
        useCharactersStore.getState().loadTabs(tabs, tabs[0].id);
        window.testSheets = useCharactersStore;
      },
      (await store).url(),
    );
    const budgets = () =>
      page.evaluate(() =>
        window.testSheets.getState().tabs.map((t) => t.character.validationRules.enforcePPBudget),
      );
    const capture = async (name) => {
      await page.waitForTimeout(300);
      if (process.env.CAPTURES) await page.screenshot({ path: process.env.CAPTURES + '/' + name + '.png' });
    };
    const budget = page.locator('.cfg-rule input[id$=enforcePPBudget]');
    await page.locator('.menubar button:has(.lucide-settings)').click();
    await budget.click();
    assert.deepEqual(await budgets(), [false, true]);
    await capture('actual-desktop');
    const pages = ['appearance', 'language', 'data', 'privacy', 'campaign', 'about'];
    for (const section of pages) {
      await page.locator('button[data-page=' + section + ']').click();
      if (process.env.CAPTURES)
        await page
          .locator('.desktop-settings')
          .screenshot({ path: process.env.CAPTURES + '/actual-' + section + '.png' });
      if (section === 'appearance') {
        const themes = page.locator('.cfg-themes button');
        await themes.nth(1).click();
        assert.equal(await themes.nth(1).getAttribute('aria-pressed'), 'true');
        await themes.first().click();
        assert.equal(await page.locator('.cfg-page [lang]').count(), 0);
      } else if (section === 'language') {
        assert.equal(await page.locator('.cfg-themes').count(), 0);
        await page.locator('.cfg-choices [lang=en]').click();
        assert.equal(await page.locator('.cfg-page h2').textContent(), 'Language');
        await page.locator('.cfg-choices [lang="pt-BR"]').click();
      } else if (section === 'privacy') {
        const control = page.locator('.cfg-switch input');
        await control.click();
        await page.locator('.cfg-page [role=status]').waitFor();
        await control.click();
      } else if (section === 'data') {
        const choice = page.locator('.cfg-choices button');
        await choice.last().click();
        assert.equal(await choice.last().getAttribute('aria-pressed'), 'true');
        await choice.first().click();
      } else if (section === 'about') {
        assert.match(await page.locator('.cfg-page .feedback-link').getAttribute('href'), /^mailto:/);
      }
    }
    await page.locator('button[data-page=defaults]').click();
    assert.ok(await budget.isChecked());
    await budget.click();
    assert.deepEqual(await budgets(), [false, true]);
    await page.evaluate(() => window.testSheets.getState().addCharacter());
    assert.deepEqual(await budgets(), [false, true, false]);
    await budget.click();
    await page.keyboard.press('Escape');
    await page.evaluate(() => {
      const s = window.testSheets.getState();
      s.setActiveCharacter(s.tabs[0].id);
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('.menubar-hamburger').click();
    await page.locator('.mobile-drawer-item:has(.lucide-settings)').click();
    await page.locator('nav button[data-page=language]').waitFor();
    assert.equal(await page.locator('.cfg-page').isVisible(), false);
    assert.equal(await page.locator('.cfg-body nav [aria-current]').count(), 0);
    await page.mouse.move(0, 0);
    await capture('settings-menu-mobile');
    await page.locator('button[data-page=sheet]').click();
    assert.equal(await budget.isChecked(), false);
    await capture('actual-mobile');
    for (const section of [...pages, 'sheet']) {
      await page.locator('.cfg-back').click();
      await page.locator('button[data-page=' + section + ']').click();
      if (section !== 'sheet') await capture(section + '-mobile');
    }
    await page.setViewportSize({ width: 320, height: 568 });
    await page.locator('.cfg-rule button').last().click();
    await page.locator('.cfg-hint').scrollIntoViewIfNeeded();
    assert.ok(
      await page.locator('.cfg-page').evaluate((el) => el.scrollWidth <= el.clientWidth && el.scrollTop > 0),
    );
    for (const section of [...pages, 'defaults']) {
      await page.locator('.cfg-back').click();
      await page.locator('button[data-page=' + section + ']').click();
      assert.ok(await page.locator('.cfg-page').evaluate((el) => el.scrollWidth <= el.clientWidth), section);
      if (section === 'language') await page.locator('.cfg-choices [lang=en]').click();
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('.cfg-back').click();
    await page.locator('button[data-page=sheet]').click();
    await page.locator('.cfg-footer button').click();
    await page.locator('.cfg-back').click();
    await page.locator('button[data-page=language]').click();
    await page.locator('.cfg-choices [lang="pt-BR"]').click();
    assert.deepEqual(await budgets(), [true, true, false]);
    await page.keyboard.press('Escape');
    await page.locator('.menubar-character-badge').click();
    await page.locator('[data-rules][aria-label*="Aurora"]').click();
    await budget.click();
    assert.deepEqual(await budgets(), [true, false, false]);
    await capture('actual-quick');
    await page.keyboard.press('Escape');
    await page.locator('[data-rules][aria-label*="Aurora"][data-rules=custom]').waitFor();
    assert.equal(
      await page.evaluate(
        () => window.testSheets.getState().activeCharacterId === window.testSheets.getState().tabs[0].id,
      ),
      true,
    );
    await capture('actual-roster');
    await page.waitForFunction(() => {
      const saved = JSON.parse(localStorage.getItem('mm3e-draft-characters') || '{}');
      return (
        saved.characters?.length === 3 && saved.characters[1].character.validationRules?.enforcePPBudget === false
      );
    });
    const reloaded = page.waitForRequest((r) =>
      new URL(r.url()).pathname.endsWith('/src/store/charactersStore.ts'),
    );
    await page.reload({ waitUntil: 'networkidle' });
    await page.evaluate(
      async (storeURL) => {
        window.testSheets = (await import(storeURL)).useCharactersStore;
      },
      (await reloaded).url(),
    );
    assert.deepEqual(await budgets(), [true, false, false]);
    console.log('Settings and per-character rules passed');
  } finally {
    await browser.close();
  }
}
check().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
