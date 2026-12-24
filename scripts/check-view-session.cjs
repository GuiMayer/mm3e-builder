// Optional browser regression check against a local Vite dev server.
// npm install --no-save --package-lock=false playwright
// npx playwright install chromium firefox
// node scripts/check-view-session.cjs http://localhost:5173
const { chromium, firefox } = require('playwright');
const assert = require('node:assert/strict');
const url = process.argv[2] || 'http://localhost:5173';
assert.ok(['localhost', '127.0.0.1'].includes(new URL(url).hostname));

async function check(engine) {
  const browser = await engine.launch(engine === chromium && process.env.CHROME_CHANNEL
    ? { channel: process.env.CHROME_CHANNEL } : {});
  try {
    const page = await browser.newPage({ locale: 'pt-BR', viewport: { width: 1380, height: 900 } });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      localStorage.setItem('mm3e:feedback-introduction-seen', 'true');
      localStorage.setItem('mm3e:point-calculation-revision', '7');
    });
    const moduleURL = page.waitForRequest(r => new URL(r.url()).pathname.endsWith('/store/charactersStore.ts'));
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.evaluate(async module => {
      const { useCharactersStore } = await import(module);
      const { createDefaultCharacter } = await import('/src/entities/characterDefaults.ts');
      const tabs = ['Aurora', 'Atlas'].map(label => {
        const character = createDefaultCharacter({ characterId: crypto.randomUUID() });
        character.header.name = label;
        return { character, id: crypto.randomUUID(), label, isDirty: false, lastModified: Date.now() };
      });
      useCharactersStore.getState().loadTabs(tabs, tabs[0].id);
    }, (await moduleURL).url());

    const area = async index => {
      await page.locator('.menubar-tab:visible').nth(index).click();
      await page.locator(['.sheet', '.resources-view__search', '.personal-library', '.reference-search'][index]).waitFor();
      assert.equal(await page.locator('.character-tabs-shell').count(), index === 0 ? 1 : 0);
    };
    const scroll = top => page.evaluate(top => window.scrollTo({ top, behavior: 'instant' }), top);
    const position = async expected => {
      await page.waitForFunction(y => Math.abs(scrollY - y) <= 1, expected, { timeout: 5000 });
      // A second measurement catches jumps after entry transitions.
      await page.waitForTimeout(800);
      assert.ok(Math.abs(await page.evaluate(() => scrollY) - expected) <= 1);
    };
    const names = page.locator('.character-tab-label');
    await names.first().waitFor();
    await page.locator('.character-tab-close').nth(1).click({ force: true });
    assert.equal(await names.count(), 1);
    assert.equal(await page.evaluate(async () => {
      const { useCharactersStore } = await import('/src/store/charactersStore.ts');
      return useCharactersStore.getState().tabs.length;
    }), 2);
    await page.locator('.character-tabs-selector').click();
    await page.locator('.roster-select').filter({ hasText: 'Atlas' }).first().click();
    assert.equal(await names.count(), 2);
    await names.first().click();
    await page.locator('.conditions-panel .sheet-disclosure-toggle').click();
    await page.locator('[data-audit="abilities"] .cost-toggle').click();
    const defense = page.locator('[data-audit="defense-fortitude"] .trait-control__add');
    await page.keyboard.press('Tab');
    await defense.evaluate(button => {
      const edge = document.querySelector('.character-tabs-shell').getBoundingClientRect().bottom;
      window.scrollTo({ top: scrollY + button.getBoundingClientRect().top - edge + 12, behavior: 'instant' });
      button.focus({ preventScroll: true });
    });
    assert.ok(await defense.evaluate(button => button.getBoundingClientRect().top >=
      document.querySelector('.character-tabs-shell').getBoundingClientRect().bottom));
    await scroll(1100);
    await names.nth(1).click();
    await position(0);
    await scroll(700);
    await names.first().click();
    await position(1100);
    assert.equal(await page.locator('.conditions-panel .sheet-disclosure-toggle').getAttribute('aria-expanded'), 'false');
    assert.equal(await page.locator('[data-audit="abilities"] .cost-toggle').getAttribute('aria-expanded'), 'true');
    for (const [index, selector, query] of [
      [1, '.resources-view__search input', 'solar'],
      [2, '.power-library-search input', 'água'],
      [3, '.reference-search input', 'dano'],
    ]) {
      await area(index);
      await page.fill(selector, query);
      let name;
      if (index === 2) {
        await page.locator('.power-library-result').first().click();
        name = await page.innerText('.power-library-preview h3');
        await page.locator('.power-library-results').evaluate(el => { el.scrollTop = 230; });
      }
      await area(0);
      await position(1100);
      await area(index);
      assert.equal(await page.inputValue(selector), query);
      if (index === 2) {
        assert.equal(await page.innerText('.power-library-preview h3'), name);
        assert.equal(await page.locator('.power-library-results').evaluate(el => el.scrollTop), 230);
      }
    }
    await area(0);
    await names.first().focus();
    await page.keyboard.press('Alt+ArrowRight');
    assert.deepEqual(await names.allTextContents(), ['Atlas', 'Aurora']);
    await names.first().press('Enter');
    await position(700);
    await page.locator('.menubar-character-badge').click();
    await page.locator('.roster-entry-actions button').first().click();
    await page.waitForSelector('.roster-group-menu :focus');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.roster-entry-actions button:focus');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.menubar-character-badge:focus');
    await page.locator('.power-new-btn').click();
    await page.locator('.power-library-button').first().click();
    assert.equal(await page.inputValue('.power-library-overlay input'), '');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.power-library-button:focus');
    await page.keyboard.press('Escape');
    await area(2);
    assert.equal(await page.inputValue('.power-library-search input'), 'água');
    await page.reload({ waitUntil: 'networkidle' });
    await area(2);
    assert.equal(await page.inputValue('.power-library-search input'), '');
    assert.deepEqual(errors, []);
    console.log(engine.name(), 'navigation and focus OK');
  } finally {
    await browser.close();
  }
}

(async () => {
  for (const engine of [chromium, firefox]) await check(engine);
})().catch(error => { console.error(error); process.exitCode = 1; });
