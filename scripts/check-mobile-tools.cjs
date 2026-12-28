// Run against a local Vite server. Set CAPTURE_DIR to keep screenshots.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const url = process.argv[2] || 'http://localhost:5173';
assert.ok(['localhost', '127.0.0.1'].includes(new URL(url).hostname));

async function check() {
  const browser = await chromium.launch(process.env.CHROME_CHANNEL ? { channel: process.env.CHROME_CHANNEL } : {});
  try {
    const page = await browser.newPage({ locale: 'pt-BR', reducedMotion: 'reduce', hasTouch: true, viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      localStorage.setItem('mm3e:feedback-introduction-seen', 'true');
      localStorage.setItem('mm3e:point-calculation-revision', '7');
      localStorage.setItem('mm3e-app-preferences', JSON.stringify({ state: { language: 'pt-BR' }, version: 0 }));
    });
    page.setDefaultTimeout(10000);
    const store = page.waitForRequest(r => new URL(r.url()).pathname.endsWith('/src/store/charactersStore.ts'));
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.evaluate(async storeURL => {
      const { useCharactersStore } = await import(storeURL);
      const { createDefaultCharacter } = await import('/src/entities/characterDefaults.ts');
      const character = createDefaultCharacter({ characterId: crypto.randomUUID() });
      character.header.name = 'Helios — Guardião da Cidade Solar e Defensor de Nova Alexandria';
      character.abilities.str = 6;
      character.abilities.sta = 5;
      const tab = { character, id: crypto.randomUUID(), label: character.header.name, lastModified: Date.now(), isDirty: false };
      useCharactersStore.getState().loadTabs([tab], tab.id);
    }, (await store).url());
    const shot = async name => {
      if (process.env.CAPTURE_DIR) await page.screenshot({ path: process.env.CAPTURE_DIR + '/1302-' + name + '.png' });
    };
    const resize = async (width, height) => {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    };
    const reachable = async selector => {
      assert.ok(await page.locator(selector).evaluate(button => {
        const { left, top, right, bottom } = button.getBoundingClientRect();
        return left >= 0 && right <= innerWidth && top >= 0 && bottom <= innerHeight &&
          button.contains(document.elementFromPoint((left + right) / 2, (top + bottom) / 2));
      }), selector + ' unreachable at ' + page.viewportSize().width);
    };
    await page.waitForSelector('.sheet');
    await page.tap('.dice-toggle');
    await page.fill('.dice-manual input', '6');
    for (let n = 0; n < 3; n++) await page.tap('.dice-manual button');
    await page.tap('.dice-footer-toggle');
    for (const [w, h] of [[568, 320], [667, 375], [844, 390], [390, 844]]) {
      await resize(w, h);
      await reachable('.dice-panel-header button');
      await reachable('.dice-manual button');
      assert.ok(await page.locator('.dice-history').evaluate(el => el.clientHeight >= 96));
      assert.equal(await page.locator('.dice-result').count(), 3);
      if (w === 667 || w === 844) await shot('dice-' + w);
      await page.tap('.dice-panel-header button');
      await page.waitForSelector('.dice-toggle');
      if (w !== 390) await page.tap('.dice-toggle');
    }
    await page.tap('.menubar-hamburger');
    await page.locator('.mobile-drawer-item').filter({ hasText: /PDF/ }).tap();
    await page.waitForSelector('.pdf-document-scroll[aria-busy=false] canvas');
    await page.waitForSelector('.pdf-preview-btn--primary:enabled');
    await page.waitForSelector('.toast', {state:'hidden', timeout:8000});
    for (const [w, h] of [[390, 844], [320, 620], [667, 375], [844, 390], [768, 1024], [1366, 768]]) {
      await resize(w, h);
      await reachable('.pdf-preview-close-btn');
      if (w < 1024) await reachable('.pdf-preview-customize-btn');
      await reachable('.pdf-preview-btn--primary');
      await reachable('.pdf-preview-btn--secondary');
      assert.ok(await page.locator('.pdf-preview-modal').evaluate(el => el.scrollWidth <= el.clientWidth));
      assert.match(await page.innerText('.pdf-preview-subtitle'), /Nova Alexandria/);
      if (w < 1024) {
        await page.waitForFunction(() => {
          const paper = document.querySelector('.pdf-document-paper');
          return paper && paper.clientWidth <= paper.parentElement.clientWidth;
        });
      }
      if (w === 390 || w === 320 || w === 844) await shot('pdf-' + w);
    }
    await resize(390,844);
    const zoom = page.locator('.pdf-document-zoom-field input');
    await zoom.fill('125');
    await zoom.press('Enter');
    await resize(667, 375);
    assert.equal(await zoom.inputValue(), '125');
    await resize(390, 844);
    await page.tap('.pdf-preview-customize-btn');
    await page.waitForSelector('.pdf-preview-sidebar.mobile-open');
    await page.locator('.pdf-preview-drawer-backdrop').tap({position:{x:20,y:10}});
    await page.tap('.pdf-preview-close-btn');
    await page.waitForSelector('.pdf-preview-modal',{state:'detached'});
    assert.deepEqual(errors, []);
    console.log('Dice and PDF mobile controls passed.');
  } finally { await browser.close(); }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
