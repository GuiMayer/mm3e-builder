// Run after npm run build with Playwright Firefox installed.
import { firefox } from 'playwright-core';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { preview } from 'vite';
const server = await preview({ preview: { port: 4287, host: '127.0.0.1', open: false } });
const b = await firefox.launch(),
  p = await b.newPage({ viewport: { width: 1600, height: 900 }, locale: 'en-US' });
p.setDefaultTimeout(6500);
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
const click = async (name) => p.getByRole('button', { name, exact: true }).last().click();
try {
  await p.addInitScript(
    (character) => {
      delete character.header.portraitUrl;
      localStorage.setItem('mm3e:feedback-introduction-seen', '1');
      const id = crypto.randomUUID();
      localStorage.setItem(
        'mm3e-app-preferences',
        JSON.stringify({ state: { theme: 'dark-knight', analyticsEnabled: false }, version: 0 }),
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
    JSON.parse(fs.readFileSync('docs/examples/Apollo.json', 'utf8')).character,
  );
  await p.goto(server.resolvedUrls.local[0]);
  await click('Continue');
  await click('OK');
  await p.waitForTimeout(600);
  await p.locator('.menubar-character-badge').first().click();
  await p.locator('.roster-entry-actions [aria-haspopup="menu"]').first().click();
  await p.getByText('Save as archetype', { exact: true }).click();
  await p.locator('.arch-title input').fill('Solar Archer');
  await p.locator('.arch-title textarea').fill('Ranged attacks, sunlight and healing.');
  await p.locator('.arch-title textarea').blur();
  await p.mouse.move(5, 5);
  const sheet = p.locator('.arch-sheet');
  const panel = p.locator('.arch-inclusion');
  assert.ok(
    (await panel.boundingBox()).x + (await panel.boundingBox()).width < (await sheet.boundingBox()).x,
  );
  await sheet.locator('.power-action-btn').first().click();
  await p.locator('.builder-overlay').waitFor();
  await p.keyboard.press('Escape');
  await p.locator('.builder-overlay').waitFor({ state: 'hidden' });
  const cancel = sheet.locator('[aria-label="Cancel"]');
  await cancel.click();
  await p.locator('.app-dialog').getByRole('button', { name: 'Cancel' }).click();
  assert.equal(await p.locator('.arch-title input').inputValue(), 'Solar Archer');
  await cancel.click();
  await click('Discard');
  await sheet.waitFor({ state: 'hidden' });
  assert.equal(await p.locator('.hero-name-input').first().inputValue(), 'Apollo');
  await p.locator('.roster-entry-actions [aria-haspopup="menu"]').first().click();
  await p.getByText('Save as archetype', { exact: true }).click();
  await p.locator('.arch-title input').fill('Solar Archer');
  const powers = p.locator('.arch-option').filter({ hasText: 'Powers' }).locator('input');
  await powers.click();
  assert.equal(await sheet.locator('.power-action-btn').count(), 0);
  await p.locator('.arch-heading [aria-label="Undo"]').click();
  await sheet.locator('.power-action-btn').first().waitFor();
  await p.setViewportSize({ width: 390, height: 844 });
  await click('Included data');
  await panel.waitFor();
  assert.ok(await sheet.evaluate((el) => el.inert));
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.waitForFunction(() => !document.querySelector('.arch-sheet')?.inert);
  await p.locator('.arch-primary').click();
  await sheet.waitFor({ state: 'hidden' });
  await p.locator('.roster-header-actions button').first().click();
  await p.locator('.power-library-result').first().waitFor();
  await p.locator('.power-library-apply').last().click();
  await p.locator('.arch-create button.btn').click();
  await p.locator('.arch-create').waitFor({ state: 'hidden' });
  await p.waitForFunction(() => document.querySelector('.hero-name-input')?.value === 'Solar Archer');
  assert.deepEqual(errors, []);
  console.log('Archetype editor and creation flow passed');
} catch (error) {
  console.log(errors, (await p.locator('body').innerText()).slice(-450));
  throw error;
} finally {
  await b.close();
  server.httpServer.close();
}
