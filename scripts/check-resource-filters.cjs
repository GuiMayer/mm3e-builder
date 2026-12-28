// Run against local Vite using Playwright in a fresh browser context.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const url = process.argv[2] || 'http://localhost:5173';
assert.ok(['localhost', '127.0.0.1'].includes(new URL(url).hostname));

async function check() {
  const browser = await chromium.launch(process.env.CHROME_CHANNEL ? { channel: process.env.CHROME_CHANNEL } : {});
  try {
    const page = await browser.newPage({ locale: 'en', reducedMotion: 'reduce', viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(8000);
    await page.addInitScript(() => {
      localStorage.setItem('mm3e:feedback-introduction-seen', 'true');
      localStorage.setItem('mm3e:point-calculation-revision', '7');
    });
    const characters = page.waitForRequest(r => new URL(r.url()).pathname.endsWith('/src/store/charactersStore.ts'));
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.evaluate(async location => {
      const { useCharactersStore } = await import(location);
      const { createDefaultCharacter } = await import('/src/entities/characterDefaults.ts');
      const character = createDefaultCharacter({ characterId: crypto.randomUUID() });
      character.header.name = 'Helios';
      const tab = { id: crypto.randomUUID(), character, label: 'Helios', isDirty: false, lastModified: Date.now() };
      useCharactersStore.getState().loadTabs([tab], tab.id);
    }, (await characters).url());
    const search = page.locator('.resources-view__search input');
    const filters = page.locator('.resources-view__filter select');
    const notice = page.locator('.resources-view__saved');
    const save = async name => {
      await page.locator('.resource-editor > label input').first().fill(name);
      await page.locator('.resource-editor__actions button').last().click();
      await page.locator('.resource-editor').waitFor({ state: 'detached' });
    };
    const create = type => page.locator('.resources-view__new button').filter({ hasText: type }).click();
    await page.click('.resources-panel__create-trigger');
    await page.locator('.resources-panel__create-picker button').filter({ hasText: 'Vehicle' }).click();
    await save('Solar Cruiser');
    await search.fill('Solar');
    await filters.first().selectOption('vehicle');
    await create('Vehicle');
    await save('Solar Jet');
    assert.equal(await notice.count(), 0);
    await create('Headquarters');
    await save('Horizon Station');
    await notice.waitFor();
    assert.match(await notice.innerText(), /Horizon Station/);
    assert.equal(await search.inputValue(), 'Solar');
    assert.equal(await filters.first().inputValue(), 'vehicle');
    assert.equal(await page.locator('.resource-card').count(), 2);
    assert.ok(await notice.evaluate(el => el.scrollWidth <= el.clientWidth));
    if (process.env.RESOURCE_CAPTURE) await page.screenshot({ path: process.env.RESOURCE_CAPTURE });
    await notice.locator('.btn').click();
    await page.waitForSelector('.resource-card:focus');
    assert.equal(await page.innerText('.resource-card:focus h2'), 'Horizon Station');
    assert.equal(await search.inputValue(), '');
    assert.equal(await filters.first().inputValue(), 'all');
    assert.equal(await notice.count(), 0);

    await page.setViewportSize({ width: 1366, height: 768 });
    await filters.last().selectOption('device');
    await create('Vehicle');
    await save('Moon Rover');
    await notice.locator('.resources-view__dismiss').click();
    assert.equal(await filters.last().inputValue(), 'device');
    assert.equal(await notice.count(), 0);
    assert.deepEqual(errors, []);
    console.log('Resource filter checks passed.');
  } finally { await browser.close(); }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
