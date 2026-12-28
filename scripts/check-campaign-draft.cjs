// Run against a local Vite server with Playwright (see check-view-session.cjs).
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const url = process.argv[2] || 'http://localhost:5173';
assert.ok(['localhost', '127.0.0.1'].includes(new URL(url).hostname));

async function check() {
  const browser = await chromium.launch(process.env.CHROME_CHANNEL ? { channel: process.env.CHROME_CHANNEL } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'en', reducedMotion: 'reduce', hasTouch: true, isMobile: true });
    page.setDefaultTimeout(5000);
    await page.addInitScript(() => {
      localStorage.setItem('mm3e:feedback-introduction-seen', 'true');
      localStorage.setItem('mm3e:point-calculation-revision', '7');
    });
    const store = page.waitForRequest(r => new URL(r.url()).pathname.endsWith('/src/store/charactersStore.ts'));
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.evaluate(async storeURL => {
      const { useCharactersStore } = await import(storeURL);
      const { createDefaultCharacter } = await import('/src/entities/characterDefaults.ts');
      const id = () => crypto.randomUUID();
      const character = createDefaultCharacter({
        characterId: id(), campaignMode: true,
        ppLog: Array.from({ length: 100 }, (_, i) => ({
          id: id(), date: '2026-12-01', amount: 2, kind: 'award', session: 'Session ' + (i + 1),
          note: i ? 'Patrol ' + (i + 1) : 'Rescued the crew of the Aurora.',
        })),
      });
      character.header.name = 'Helios';
      const tab = { character, id: id(), label: 'Helios', isDirty: false, lastModified: Date.now() };
      useCharactersStore.getState().loadTabs([tab], tab.id);
    }, (await store).url());
    const register = page.locator('.campaign-body > .campaign-toolbar .btn-primary');
    const entries = page.locator('.campaign-entry');
    const edit = row => row.locator('.campaign-entry-actions button').first();
    const note = page.locator('.campaign-form textarea');
    const dialog = page.locator('.app-dialog__actions button');
    const heading = page.locator('.campaign-form h3');
    const checkFocus = async target => {
      await page.waitForFunction(el => {
        const rect = el.getBoundingClientRect();
        return document.activeElement === el && rect.top >= 0 && rect.bottom <= innerHeight
          && el.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2));
      }, await target.elementHandle());
    };
    await page.click('.campaign-toggle');
    await register.tap();
    await checkFocus(heading);
    await note.fill('Unfinished session');
    await register.tap();
    await checkFocus(heading);
    assert.equal(await note.inputValue(), 'Unfinished session');
    await edit(entries.last()).tap();
    await dialog.first().tap();
    await checkFocus(heading);
    assert.equal(await note.inputValue(), 'Unfinished session');
    await page.click('.campaign-form .btn-secondary');
    await checkFocus(register);
    await edit(entries.last()).tap();
    await checkFocus(heading);
    assert.equal(await note.inputValue(), 'Rescued the crew of the Aurora.');
    if (process.env.CAMPAIGN_CAPTURE) await page.screenshot({ path: process.env.CAMPAIGN_CAPTURE });
    await note.fill('Unsaved update');
    await edit(entries.last()).tap();
    await checkFocus(heading);
    assert.equal(await note.inputValue(), 'Unsaved update');
    await edit(entries.first()).tap();
    await dialog.first().tap();
    await checkFocus(heading);
    assert.equal(await note.inputValue(), 'Unsaved update');
    await edit(entries.first()).tap();
    await dialog.last().tap();
    await checkFocus(heading);
    assert.equal(await note.inputValue(), 'Patrol 100');
    await page.click('.campaign-form .btn-secondary');
    await checkFocus(edit(entries.first()));
    await page.setViewportSize({ width: 1440, height: 900 });
    await edit(entries.last()).click();
    await checkFocus(heading);
    await note.fill('Saved update');
    await page.click('.campaign-form button[type=submit]');
    await checkFocus(edit(entries.last()));
    assert.match(await entries.last().innerText(), /Saved update/);
    assert.equal(await entries.count(), 100);
    console.log('Campaign draft and focus checks passed.');
  } finally { await browser.close(); }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
