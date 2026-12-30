// Run after npm run build. Install the test browser with npx playwright-core install firefox.
import { firefox } from 'playwright-core';
import { preview } from 'vite';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const character = JSON.parse(readFileSync('docs/examples/Apollo.json', 'utf8')).character;
const browser = await firefox.launch();
const server = await preview({ preview: { host: '127.0.0.1', open: false } });

const url = server.resolvedUrls.local[0];

const out = process.env.PACK_SHOTS;
const baseline = new Map();
const errors = [];
async function check(theme) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 970 },
    locale: 'pt-BR',
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(18000);
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await page.addInitScript(
      ({ theme, character }) => {
        delete character.header.portraitUrl;
        localStorage.setItem('mm3e:feedback-introduction-seen', '1');
        const id = crypto.randomUUID();
        localStorage.setItem(
          'mm3e-app-preferences',
          JSON.stringify({ state: { theme, language: 'pt-BR', analyticsEnabled: false }, version: 0 }),
        );
        localStorage.setItem(
          'mm3e-draft-characters',
          JSON.stringify({
            version: 1,
            activeCharacterId: id,
            savedAt: new Date().toISOString(),
            characters: [{ id, character, label: 'Apollo', lastModified: Date.now() }],
          }),
        );
      },
      { theme, character },
    );
    await page.goto(url);
    await page.getByRole('button', { name: /^(Continue|Continuar)$/, exact: true }).click();
    await page.locator('.hero-name-input').first().waitFor();
    await page.getByRole('button', { name: 'OK', exact: true }).click();
    await page.evaluate(() => document.fonts.ready);

    // A fixed tab bar must hide sheet content, even with minimalist styling.
    await page.setViewportSize({ width: 564, height: 878 });
    const nav = page.locator('.app-root > .menubar-tabs');
    await nav.waitFor();
    await page.mouse.move(1, 1);
    await page.evaluate(() => document.fonts.ready);
    const surface = await nav.evaluate((el) => {
      const css = getComputedStyle(el);
      return [document.documentElement.dataset.theme, css.backgroundColor, css.opacity];
    });
    assert.equal(surface[0], theme);
    assert.match(surface[1], /^rgb\(/, theme + ' needs an opaque navigation surface');
    assert.equal(surface[2], '1');
    const before = await nav.screenshot();
    await page.evaluate(() => window.scrollTo({ top: 360, behavior: 'instant' }));
    await page.waitForFunction(() => window.scrollY >= 360);
    assert.ok(before.equals(await nav.screenshot()), theme + ' navigation changed after scrolling');
    if (out) {
      await page.screenshot({ path: out + '/nav-' + theme + '.png' });
      await nav.screenshot({ path: out + '/bar-' + theme + '.png' });
    }
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.locator('.menubar-hamburger').click();
    const drawer = page.locator('.mobile-drawer');
    await drawer.waitFor();
    if (theme.endsWith('-glass')) {
      assert.match(await drawer.evaluate((el) => getComputedStyle(el).backgroundColor), /^rgb\(/, theme);
    }
    await drawer.locator('.mobile-drawer-content > button.mobile-drawer-item').click();
    const settings = page.locator('.desktop-settings');
    await settings.waitFor();
    await drawer.waitFor({ state: 'hidden' });
    if (theme.endsWith('-glass')) {
      assert.match(await settings.evaluate((el) => getComputedStyle(el).backgroundColor), /^rgb\(/, theme);
    }
    await page.keyboard.press('Escape');
    await settings.waitFor({ state: 'hidden' });
    await page.setViewportSize({ width: 1440, height: 970 });
    await page.locator('.menubar .menubar-tabs').waitFor();

    const cp = page.locator('.cp-view');
    await page.locator('.menubar-tab').filter({ hasText: 'Pacotes' }).first().click();
    await cp.waitFor();
    const click = async (name) => page.getByRole('button', { name, exact: true }).last().click();
    const form = page.locator('.cp-form');
    const shot = async (name) => {
      if (!out || !['dark-knight', 'light-glass'].includes(theme)) return;
      await page.mouse.move(1, 1);
      await page.waitForTimeout(350);
      await page.screenshot({ path: out + '/packs-' + theme + '-' + name + '.png' });
    };
    async function create(name, i) {
      await click('Novo pacote');
      await form.locator('input').nth(0).fill(name);
      await form.locator('input').nth(1).fill('Gui Mayer');
      await form.locator('input').nth(3).fill('Heróis, criaturas e artefatos da mitologia grega.');
      await form.locator('.cp-actions button').nth(i).click();
      await form.locator('.cp-main').click();
      await form.waitFor({ state: 'hidden' });
    }
    await cp.locator('.cp-welcome').waitFor();
    assert.equal(await page.locator('.menubar-character-badge').count(), 0);
    await shot('empty');
    await create('Atlântida', 3);
    await create('Sentinelas', 2);
    await create('Olimpo', 0);
    await click('Adicionar');
    await form.locator('input[type=checkbox]').first().waitFor();
    const checkDialog = async () =>
      assert.ok(
        await form.evaluate((el) =>
          [el, el.parentElement, el.closest('[role=dialog]')].every(
            (node) => node.scrollWidth <= node.clientWidth,
          ),
        ),
      );
    await checkDialog();
    await shot('add');
    if (theme === 'light-glass') {
      await page.setViewportSize({ width: 390, height: 844 });
      await checkDialog();
      await shot('mobile-add');
      await page.setViewportSize({ width: 1440, height: 970 });
    }
    for (const c of await form.locator('input[type=checkbox]').all()) await c.check();
    await form.locator('.cp-main').click();
    await form.waitFor({ state: 'hidden' });
    const row = page.locator('.cp-row').filter({ hasText: 'Solar Arrow' }).first();
    await shot('list');
    await row.click();
    assert.equal(await cp.locator('article[data-open=true]').count(), 1);
    const geometry = async (size) => {
      const rect = await cp.evaluate((el) =>
        ['.cp-grid', '.cp-work', '.cp-bar', '.cp-row'].map((sel) => {
          const box = el.querySelector(sel).getBoundingClientRect();
          return [Math.round(box.width), Math.round(box.height)];
        }),
      );
      if (!baseline.has(size)) baseline.set(size, rect);
      if (JSON.stringify(rect) !== JSON.stringify(baseline.get(size)))
        errors.push([theme, size, rect, baseline.get(size)]);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        true,
      );
    };
    await geometry('desktop');
    await shot('desktop');
    await page.setViewportSize({ width: 390, height: 1180 });
    // Wait for the responsive app shell to finish its resize before measuring.
    await page.waitForFunction(() => {
      const view = document.querySelector('.cp-view');
      return view && view.clientWidth === window.innerWidth - 24;
    });
    await geometry('mobile');
    await shot('mobile');
    await page.locator('.cp-back').click();
    await shot('library');
    await page.locator('.cp-card').first().click();
    await page.setViewportSize({ width: 1440, height: 970 });
    if (!['dark-knight', 'light-glass'].includes(theme)) {
      console.log('Layout passed', theme);
      return;
    }
    const download = page.waitForEvent('download');
    await page.locator('.cp-export').click();
    const path = await (await download).path();
    if (!path) throw Error('Missing download');
    await page.locator('.cp-view [role=status]').waitFor();
    await page.locator('.cp-top input[type=file]').setInputFiles(path);
    await form.waitFor();
    assert.match(await form.innerText(), /cópia independente/);
    await page.keyboard.press('Escape');
    await form.waitFor({ state: 'hidden' });
    await click('Gerenciar pacote');
    await form.locator('button').last().click();
    await page.locator('.app-dialog__actions button').last().click();
    await page.locator('.cp-card').filter({ hasText: 'Olimpo' }).waitFor({ state: 'hidden' });
    await page.locator('.cp-top input[type=file]').setInputFiles(path);
    await form.locator('.cp-main').click();
    await form.waitFor({ state: 'hidden' });
    await row.click();
    assert.equal(await cp.locator('.cp-inspect .cp-main').count(), 0);
    await shot('locked');
    await page.locator('.menubar-tab').filter({ hasText: 'Biblioteca' }).first().click();
    await page.locator('.library-help').click();
    await page.locator('.app-dialog').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('.personal-library-tabs button').last().click();
    await page.locator('.cp-source').first().selectOption('all');
    await page.locator('.power-library-result').filter({ hasText: 'Solar Arrow' }).first().waitFor();
    if (theme === 'light-glass') {
      for (const width of [1440, 390, 320]) {
        await page.setViewportSize({ width, height: 844 });
        const tabs = page.locator('.menubar-tab');
        if (width < 769) await page.locator('.app-root > .menubar-tabs').waitFor();
        const dice = page.locator('.dice-toggle');
        const start = await dice.boundingBox();
        for (const [index, selector] of [
          '.hero-name-input',
          '.resources-view',
          '.personal-library',
          '.cp-view',
          '.references-view',
        ].entries()) {
          await tabs.nth(index).click();
          await page.locator(selector).first().waitFor();
          assert.equal(await page.locator('.menubar-character-badge').count(), index === 0 ? 1 : 0);
          assert.deepEqual(await dice.boundingBox(), start);
          if (width < 769) {
            const bar = await page.locator('.menubar-tabs').boundingBox();
            assert.equal(bar.y + bar.height, 844);
            assert.ok(start.y + start.height < bar.y);
            assert.ok(
              await tabs.evaluateAll((nodes) =>
                nodes.every(
                  (el) =>
                    el.scrollWidth <= el.clientWidth &&
                    el.clientHeight >= 44 &&
                    el.querySelector('svg').clientWidth > 0,
                ),
              ),
            );
            if (width === 390) await shot('tab-' + index);
          }
        }
      }
    }
    console.log('passed', theme);
  } catch (e) {
    console.log(e.message, (await page.locator('body').innerText()).slice(-480), errors);
    throw e;
  } finally {
    await page.close();
  }
}
const themes = [
  'dark-knight',
  'light-print',
  'dark-glass',
  'light-glass',
  'dark-minimalist',
  'light-minimalist',
  'dark-comic',
  'light-comic',
  'arc-reactor',
  'cyberpunk',
  'dark-retro',
  'light-retro',
  'dark-high-contrast',
  'light-high-contrast',
];
try {
  for (let i = 0; i < themes.length; i += 2) await Promise.all(themes.slice(i, i + 2).map(check));
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.httpServer.close();
}
