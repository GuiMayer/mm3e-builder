// Optional Playwright check against a local Vite server (see check-view-session.cjs).
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const url = process.argv[2] || 'http://localhost:5173';
assert.ok(['localhost', '127.0.0.1'].includes(new URL(url).hostname));

async function check() {
  const browser = await chromium.launch(process.env.CHROME_CHANNEL ? { channel: process.env.CHROME_CHANNEL } : {});
  try {
    const page = await browser.newPage({ locale: 'pt-BR', reducedMotion: 'reduce', viewport: { width: 1280, height: 720 } });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      localStorage.setItem('mm3e:feedback-introduction-seen', 'true');
      localStorage.setItem('mm3e:point-calculation-revision', '7');
      localStorage.setItem('mm3e-app-preferences', JSON.stringify({ state: { language: 'pt-BR' }, version: 0 }));
    });
    const storeURL = page.waitForRequest(r => new URL(r.url()).pathname.endsWith('/src/store/charactersStore.ts'));
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.evaluate(async module => {
      const { useCharactersStore } = await import(module);
      const { createDefaultCharacter } = await import('/src/entities/characterDefaults.ts');
      const { emptyData, makeDownload } = await import('/src/services/dataTransfer.ts');
      const names = ['Atlas', 'Selene', 'Orion', 'Aurora', 'Vega', 'Nimbus', 'Helios', 'Eclipse', 'Luna', 'Sol'];
      const tabs = Array.from({ length: 30 }, (_, i) => {
        const label = i < 20 ? 'Patrulha ' + (i + 1) : names[i - 20];
        const character = createDefaultCharacter({ characterId: crypto.randomUUID() });
        character.header.name = label;
        return { character, label, id: crypto.randomUUID(), isDirty: false, lastModified: Date.now() };
      });
      useCharactersStore.getState().loadTabs(tabs, tabs[0].id);
      const incoming = structuredClone(tabs);
      for (const tab of incoming) tab.character.notes = 'Imported changes';
      const file = await makeDownload({ ...emptyData(), tabs: incoming, activeId: incoming[0].id }, false, 'pt-BR');
      const input = document.querySelector('input[accept*="jsonl"]');
      const files = new DataTransfer();
      files.items.add(new File([file.blob], 'Patrulha.zip'));
      input.files = files.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }, (await storeURL).url());
    const rows = page.locator('.tx-conflicts label select');
    const button = page.locator('.tx-actions .btn-primary');
    const count = page.locator('.tx-total strong');
    await rows.last().waitFor();
    assert.equal(await rows.count(), 30);
    for (let i = 0; i < 30; i++) {
      if (i !== 25 && i !== 29) await rows.nth(i).selectOption(i % 2 ? 'keep' : 'copy');
    }
    for (const [index, width, height] of [[25, 1280, 720], [29, 360, 740]]) {
      await page.setViewportSize({ width, height });
      await page.locator('.tx-scroll').evaluate(el => { el.scrollTop = 0; });
      await button.click();
      const current = rows.nth(index);
      assert.ok(await current.evaluate(el => document.activeElement === el));
      await page.waitForFunction(() => {
        const rect = document.activeElement.getBoundingClientRect();
        const scroll = document.querySelector('.tx-scroll').getBoundingClientRect();
        return rect.top >= scroll.top && rect.bottom <= scroll.bottom;
      });
      assert.match(await count.innerText(), index === 25 ? /2\D+30/ : /1\D+30/);
      if (index === 25 && process.env.TRANSFER_CAPTURE) {
        await page.evaluate(() => document.fonts.ready);
        await page.locator('.tx .modal-content').screenshot({ path: process.env.TRANSFER_CAPTURE });
      }
      await current.selectOption('keep');
    }
    assert.match(await count.innerText(), /0\D+30/);
    assert.equal(await rows.first().inputValue(), 'copy');
    assert.equal(await rows.nth(1).inputValue(), 'keep');
    assert.deepEqual(errors, []);
    console.log('Transfer conflict navigation passed on desktop and mobile.');
  } finally { await browser.close(); }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
