// Run against local Vite with Playwright and a fresh, isolated browser context.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const url = process.argv[2] || 'http://localhost:5173';
assert.ok(['localhost', '127.0.0.1'].includes(new URL(url).hostname));

async function check() {
  const browser = await chromium.launch(process.env.CHROME_CHANNEL ? { channel: process.env.CHROME_CHANNEL } : {});
  try {
    const page = await browser.newPage({ locale: 'en', reducedMotion: 'reduce', viewport: { width: 360, height: 740 } });
    page.setDefaultTimeout(7000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      localStorage.setItem('mm3e:feedback-introduction-seen', 'true');
      localStorage.setItem('mm3e:point-calculation-revision', '7');
    });
    const store = page.waitForRequest(r => new URL(r.url()).pathname.endsWith('/src/store/resourcesStore.ts'));
    const characters = page.waitForRequest(r => new URL(r.url()).pathname.endsWith('/src/store/charactersStore.ts'));
    await page.goto(url, { waitUntil: 'networkidle' });
    const storeURL = (await store).url();
    await page.evaluate(async location => {
      const { useCharactersStore } = await import(location);
      const { createDefaultCharacter } = await import('/src/entities/characterDefaults.ts');
      const character = createDefaultCharacter({ characterId: crypto.randomUUID() });
      const tab = { id: crypto.randomUUID(), character, label: 'Demo', isDirty: false, lastModified: Date.now() };
      useCharactersStore.getState().loadTabs([tab], tab.id);
    }, (await characters).url());
    const editor = page.locator('.resource-editor');
    const dialog = page.locator('.app-dialog__actions button');
    const name = editor.locator('> label input').first();
    const feature = editor.locator('.resource-feature__row input').first();
    const vehicle = page.locator('.resource-card').filter({ hasText: 'Sun Cruiser' });
    const edit = vehicle.getByRole('button', { name: 'Edit', exact: true });

    await page.click('.resources-panel__create-trigger');
    await page.locator('.resources-panel__create-picker button').filter({ hasText: 'Vehicle' }).click();
    await name.fill('Sun Cruiser');
    await editor.locator('textarea').fill('In orbit');
    await editor.locator('.resource-features button').click();
    await feature.fill('Radar');
    for (const dismiss of [
      () => page.keyboard.press('Escape'),
      () => page.click('.resource-editor-dialog .modal-close'),
      () => page.click('.resource-editor-dialog .modal-overlay', { position: { x: 2, y: 2 } }),
      () => editor.getByRole('button', { name: 'Cancel' }).click(),
    ]) {
      await dismiss();
      await dialog.first().click();
      assert.equal(await name.inputValue(), 'Sun Cruiser');
      assert.equal(await editor.locator('textarea').inputValue(), 'In orbit');
      assert.equal(await feature.inputValue(), 'Radar');
    }
    await editor.getByRole('button', { name: 'Save' }).click();
    await vehicle.waitFor();
    await page.setViewportSize({ width: 1366, height: 768 });
    await edit.click();
    await feature.fill('Sonar');
    await page.keyboard.press('Escape');
    await dialog.first().waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await feature.inputValue(), 'Sonar');
    await editor.getByRole('button', { name: 'Cancel' }).click();
    await dialog.last().click();
    await edit.click();
    assert.equal(await feature.inputValue(), 'Radar');
    await name.fill('Temporary');
    await name.fill('Sun Cruiser');
    await page.keyboard.press('Escape');
    await editor.waitFor({ state: 'detached' });
    assert.equal(await dialog.count(), 0);

    await page.evaluate(async location => {
      const { useResourcesStore } = await import(location);
      const state = useResourcesStore.getState();
      const saved = state.resources.find(r => r.name === 'Sun Cruiser');
      state.updateResource({ ...saved, speed: 4, movementReviewRequired: true });
    }, storeURL);
    const review = page.locator('.resource-review');
    await review.locator('select').selectOption('flight');
    await review.locator('.resource-review__actions button').first().click();
    await dialog.first().click();
    assert.equal(await review.locator('select').inputValue(), 'flight');
    await review.locator('.resource-review__actions button').last().click();
    await review.waitFor({ state: 'detached' });
    assert.equal(await dialog.count(), 0);
    assert.deepEqual(errors, []);
    console.log('Resource dismissal and review checks passed.');
  } finally { await browser.close(); }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
