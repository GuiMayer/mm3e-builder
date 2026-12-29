// Run after npm run build. Install the test browser with npx playwright-core install firefox.
import { firefox } from 'playwright-core';
import { preview } from 'vite';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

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
const character = JSON.parse(readFileSync('docs/examples/Apollo.json', 'utf8')).character;
const browser = await firefox.launch();
const server = await preview({ preview: { host: '127.0.0.1', open: false } });
const baseline = new Map();
const url = server.resolvedUrls.local[0];

async function checkBuilderEditing(page) {
  const descriptor = page.locator('.build-descriptor-add input');
  await descriptor.fill('Layout test');
  await descriptor.press('Enter');
  assert.equal(await descriptor.inputValue(), '');
  assert.ok(await descriptor.evaluate((input) => input === document.activeElement));
  await page.locator('.build-descriptor-tag').filter({ hasText: 'Layout test' })
    .locator('.build-descriptor-tag-remove').click();

  const modifiers = page.locator('.build-dropzone:visible .applied-mod-name');
  const original = await modifiers.allTextContents();
  assert.ok(original.length > 0, 'main modifiers belong inside the drop target');
  await page.locator('.ps-alternate').first().click();
  await page.locator('.build-dropzone:visible').waitFor();
  const alternate = await modifiers.allTextContents();
  await page.locator('.palette-item-add:visible:enabled').first().click();
  assert.equal(await modifiers.count(), alternate.length + 1);
  const base = page.locator('.ps-component').first();
  await base.click();
  assert.deepEqual(await modifiers.allTextContents(), original);
  await page.locator('.ps-alternate').first().click();
  await page.locator('.build-dropzone:visible .applied-mod-remove').last().click();
  assert.deepEqual(await modifiers.allTextContents(), alternate);
  await base.click();
}

async function checkNavigationAndBuilder(page, width, height, measure) {
  const menu = page.locator('.menubar');
  const toggle = page.locator('.character-tabs-collapse-toggle');
  const bar = page.locator('.character-tabs-collapse');
  const badge = page.locator('.menubar-character-badge');
  assert.equal(
    await badge.evaluate((el) => getComputedStyle(el).justifySelf),
    width > 768 ? 'center' : 'end',
  );
  await page.evaluate(() => window.scrollTo({ top: 450, behavior: 'instant' }));
  await page.waitForFunction(() => window.scrollY > 0);
  const header = await menu.boundingBox();
  assert.equal(header.y, 0, 'menu must stay visible while scrolling');
  const tabs = await measure('.character-tabs-shell');
  assert.equal(tabs[1], Math.round(header.height), 'tabs must stick directly below the menu');
  await toggle.click();
  // The collapsed shell retains the transparent bottom border of the tab strip.
  assert.ok(await bar.evaluate((el) => el.offsetHeight <= 1 && getComputedStyle(el).opacity === '0'));
  assert.ok(await bar.evaluate((el) => el.inert));
  await toggle.click();
  assert.equal((await measure('.character-tabs-shell'))[3], tabs[3], 'tabs must reopen at the same height');

  await page.locator('.power-card-actions .power-action-btn:not(.power-action-btn--danger)').first().click();
  await page.locator('.builder-overlay').waitFor();
  assert.deepEqual(await measure('.builder-overlay'), [0, 0, width, height]);
  const ranks = page.locator('.number-input-field.build-input:visible').first();
  await ranks.waitFor();
  assert.equal(
    await ranks.evaluate((el) => getComputedStyle(el).paddingTop),
    width > 768 ? '8px' : '10px',
    'rank controls must retain the builder spacing',
  );
  if (width > 768) {
    const mod = page.locator('.number-input-field.applied-mod-ranks:visible').first();
    await mod.waitFor();
    assert.equal(
      await mod.evaluate((el) => getComputedStyle(el).paddingTop),
      '1px',
      'compact modifier ranks',
    );
  }
  if (width === 1440) await checkBuilderEditing(page);
  await page.locator('.builder-close-btn').click();
  await page.locator('.builder-overlay').waitFor({ state: 'detached' });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
}

async function check(theme, width, height) {
  const page = await browser.newPage({
    viewport: { width, height },
    locale: 'en-US',
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(15000);
  try {
    await page.addInitScript(
      ({ theme, character }) => {
        localStorage.setItem('mm3e:feedback-introduction-seen', '1');
        const id = crypto.randomUUID();
        localStorage.setItem(
          'mm3e-app-preferences',
          JSON.stringify({ state: { theme, analyticsEnabled: false }, version: 0 }),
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
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.locator('.hero-name-input').first().waitFor();
    await page.getByRole('button', { name: 'OK', exact: true }).click();
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), theme);
    const layout = [];
    const measure = async (selector) => {
      const box = await page.locator(selector).first().boundingBox();
      assert.ok(box, selector);
      return [box.x, box.y, box.width, box.height].map(Math.round);
    };
    await checkNavigationAndBuilder(page, width, height, measure);
    const sheet = await measure('.app-main');
    layout.push([sheet[0], sheet[2]]);
    for (const [tab, selector] of [
      ['Resources', '.resources-view'],
      ['Power library', '.power-library-embedded'],
      ['References', '.reference-grid'],
    ]) {
      const trigger = page.locator('.menubar-tabs-trigger');
      if (await trigger.isVisible()) await trigger.click();
      await page.getByRole('button', { name: tab, exact: true }).first().click();
      await page.locator(selector).waitFor();
      await page.evaluate(() => document.fonts.ready);
      const main = await measure('.app-main');
      assert.deepEqual([main[0], main[2]], layout[0], tab + ' page bounds');
      const title = await measure('.page-header h1'),
        search = await measure('.page-search');
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
        0,
        tab + ' overflow',
      );
      assert.equal(search[3], 44, tab + ' search height');
      if (layout.length > 1) assert.deepEqual(title.slice(0, 2), layout[1].slice(0, 2), tab + ' alignment');
      layout.push([title[0], title[1], title[3]], search);
      if (tab === 'Power library') {
        for (let i = 0; i < 3; i++) {
          await page.locator('.personal-library-tabs button').nth(i).click();
          await page.locator('.power-library-workspace').waitFor();
          if (i === 0) {
            const scroll = await page.locator('.power-library-results').evaluate((el) => {
              el.scrollTop = 100;
              return [el.scrollTop, window.scrollY];
            });
            assert.ok(scroll[0] > 0 && scroll[1] === 0, 'results should scroll independently');
          }
          const space = await measure('.power-library-workspace');
          assert.ok(space[3] >= 219, 'workspace inaccessible');
          assert.equal(
            await page.evaluate(() => document.documentElement.scrollHeight - innerHeight),
            0,
            'extra page scroll ' + i,
          );
          layout.push(space);
        }
      }
      const input = page.locator('.page-search input');
      await input.fill('test');
      await page.locator('.page-search button').click();
      assert.equal(await input.inputValue(), '');
      assert.ok(await input.evaluate((el) => el === document.activeElement));
    }
    const key = width + 'x' + height;
    if (!baseline.has(key)) baseline.set(key, layout);
    assert.deepEqual(layout, baseline.get(key), theme + ' ' + key);
    console.log('Passed', theme, key);
  } finally {
    await page.close();
  }
}
try {
  for (const [width, height] of [
    [1440, 900],
    [1366, 768],
    [390, 844],
    [2560, 1080],
    [1280, 720],
    [768, 1024],
    [320, 768],
  ]) {
    await check(themes[0], width, height);
    if (width === 1366 || width === 390)
      for (let i = 1; i < themes.length; i += 3)
        await Promise.all(themes.slice(i, i + 3).map((theme) => check(theme, width, height)));
  }
} finally {
  await browser.close();
  await server.close();
}
