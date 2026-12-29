import { firefox } from 'playwright-core';
import { preview } from 'vite';
import assert from 'node:assert/strict';

const server = await preview({ preview: { host: '127.0.0.1', port: 47941, strictPort: true } });
const browser = await firefox.launch();
try {
  for (const locale of ['en', 'pt-BR']) {
    const page = await browser.newPage({ locale });
    const external = [];
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.hostname !== '127.0.0.1') {
        external.push(url.hostname);
        await route.abort();
      } else await route.continue();
    });
    await page.addInitScript(lang => {
      localStorage.setItem('mm3e-language', lang);
      localStorage.setItem('mm3e:feedback-introduction-seen', '1');
      localStorage.setItem('mm3e-app-preferences', JSON.stringify({ state: { analyticsEnabled: false }, version: 0 }));
    }, locale);
    await page.goto(server.resolvedUrls.local[0], { waitUntil: 'networkidle' });
    const result = await page.evaluate(async () => {
      const text = 'Ação, Constituição e Português';
      await Promise.all([document.fonts.load('400 16px "Inter Variable"', text), document.fonts.load('700 16px "Outfit Variable"', text)]);
      return { body: document.fonts.check('400 16px "Inter Variable"', text), heading: document.fonts.check('700 16px "Outfit Variable"', text), faces: [...document.fonts].filter(face => face.status === 'loaded').map(face => face.family) };
    });
    assert.ok(result.body && result.heading);
    assert.ok(result.faces.includes('Inter Variable') && result.faces.includes('Outfit Variable'));
    assert.deepEqual(external, [], 'initial load must not request third-party fonts or services when analytics is disabled');
    console.log(`Passed local fonts (${locale})`);
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
