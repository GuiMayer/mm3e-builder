// Run against a local Vite server with Playwright (see check-view-session.cjs).
const { chromium, firefox } = require('playwright');
const engine = process.env.FIREFOX ? firefox : chromium;
const mobile = !!process.env.MOBILE;
const theme = process.env.THEME || 'dark-glass';
const directory = process.env.RECORD;
const viewport = mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 };
const assert = require('node:assert/strict');
const url = process.argv[2] || 'http://localhost:5173';
assert.ok(['localhost', '127.0.0.1'].includes(new URL(url).hostname));

async function check() {
  const browser = await engine.launch(
    engine === chromium && process.env.CHROME_CHANNEL ? { channel: process.env.CHROME_CHANNEL } : {},
  );
  try {
    const page = await browser.newPage({
      viewport,
      recordVideo: directory ? { dir: directory, size: viewport } : undefined,
      locale: 'pt-BR',
      reducedMotion: 'no-preference',
    });
    page.setDefaultTimeout(5000);
    await page.addInitScript((theme) => {
      if (!localStorage.getItem('mm3e-app-preferences')) {
        localStorage.setItem(
          'mm3e-app-preferences',
          JSON.stringify({ state: { language: 'pt-BR', theme }, version: 0 }),
        );
      }
      localStorage.setItem('mm3e:feedback-introduction-seen', 'true');
      localStorage.setItem('mm3e:point-calculation-revision', '7');
      window.motionLog = [];
      new MutationObserver((records) => {
        for (const record of records)
          for (const el of record.addedNodes) {
            if (el instanceof HTMLElement && el.hasAttribute('data-dialog-exit')) {
              window.motionLog.push({
                inert: el.inert,
                replacement: !!document.querySelector('[role=dialog]'),
                panel: el.innerText.slice(0, 30),
              });
            }
          }
      }).observe(document.body || document, { subtree: true, childList: true });
    }, theme);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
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
    const wait = (ms) => page.waitForTimeout(ms);
    const click = (selector) => page.locator(selector).first().click();
    const escape = () => page.keyboard.press('Escape');
    const exits = () => page.evaluate(() => window.motionLog);
    const settings = async () => {
      if (mobile) {
        await click('.menubar-hamburger');
        await wait(550);
        await click('.mobile-drawer-item:has(.lucide-settings)');
      } else await click('.menubar button:has(.lucide-settings)');
      await wait(600);
    };
    if (!directory && !mobile && theme === 'dark-knight') {
      await settings();
      await click('button[data-page=appearance]');
      const chunk = /CustomThemeEditor\.tsx/;
      await page.route(chunk, (route) => route.abort());
      await click('.cfg-themes + button');
      await page.locator('.modal-overlay [role=dialog]').waitFor();
      await escape();
      await wait(400);
      assert.ok(await page.evaluate(() => !!document.activeElement.closest('.desktop-settings')));
      await escape();
      await wait(400);
      await page.unroute(chunk);
      await page.reload({ waitUntil: 'networkidle' });
    }
    await settings();
    assert.equal(await page.locator('.desktop-settings').count(), 1);
    await page.evaluate(() => {
      window.settingsMotion = [];
      document.querySelector('.cfg-body').addEventListener('animationstart', (event) => {
        if (event.animationName === 'cfg-enter')
          window.settingsMotion.push(event.target.closest('nav') ? 'menu' : 'page');
      });
    });
    if (mobile) {
      await click('button[data-page=language]');
      await click('.cfg-back');
    }
    await click('button[data-page=appearance]');
    await wait(500);
    const transitions = await page.evaluate(() => window.settingsMotion);
    assert.ok(transitions.includes('page'));
    if (mobile) assert.ok(transitions.includes('menu'));
    await click('.cfg-themes + button');
    await page.locator('.theme-editor [role=dialog]').waitFor();
    await wait(700);
    assert.ok(
      (await exits()).some((x) => x.inert && x.replacement),
      JSON.stringify(await exits()),
    );
    assert.ok(await page.evaluate(() => !!document.activeElement.closest('.theme-editor')));
    await escape();
    await wait(550);
    await click('.menubar-character-badge');
    await wait(600);
    await click('[data-rules][aria-label*="Aurora"]');
    await wait(650);
    await escape();
    await wait(500);
    assert.ok(await page.evaluate(() => !!document.activeElement.closest('.roster-modal')));
    await escape();
    await wait(600);
    console.log(theme, 'exits:', (await exits()).length, errors);
    assert.ok((await exits()).length >= (mobile ? 5 : 4));
    assert.equal(await page.locator('[role=dialog],[data-dialog-exit]').count(), 0);
    assert.equal(await page.evaluate(() => document.body.style.overflow), '');
    assert.deepEqual(errors, []);
    if (directory) {
      const video = page.video();
      await page.close();
      await video.saveAs(directory + '/' + theme + (mobile ? '-mobile' : '') + '.webm');
    } else {
      if (!mobile) {
        await click('.menubar button:has(.lucide-settings)');
        await escape();
        await escape();
        await wait(400);
        assert.equal(await page.locator('[role=dialog],[data-dialog-exit]').count(), 0);
        assert.equal(await page.evaluate(() => document.body.style.overflow), '');
      }
      await page.emulateMedia({ reducedMotion: 'reduce' });
      const before = (await exits()).length;
      await settings();
      await escape();
      await wait(80);
      assert.equal((await exits()).length, before);
    }
  } finally {
    await browser.close();
  }
}
check().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
