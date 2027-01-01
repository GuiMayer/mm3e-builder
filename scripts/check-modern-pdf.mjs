// npm run test:pdf (install Firefox with npx playwright-core install firefox).
// Pass --chrome to run against an installed copy of Chrome.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium, firefox } from 'playwright-core';
import { createServer } from 'vite';

const apollo = JSON.parse(readFileSync('docs/examples/Apollo.json', 'utf8')).character;
const browser = process.argv.includes('--chrome') ? await chromium.launch({ channel: 'chrome' }) : await firefox.launch();
const server = await createServer({ server: { host: '127.0.0.1', open: false }, logLevel: 'error' });
try {
  await server.listen();
  const page = await browser.newPage();
  // Use an empty, same-origin page. No character store or external portraits.
  await page.route('**/pdf-test', route => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.goto(server.resolvedUrls.local[0] + 'pdf-test');
  const result = await page.evaluate(async character => {
    const { generateCharacterPDF } = await import('/src/services/pdf/pdfGenerator.ts');
    const { DEFAULT_CUSTOMIZATION } = await import('/src/services/pdf/types.ts');
    const { POWER_DEFS, MODIFIER_DEFS, SKILL_DEFS, ADVANTAGE_DEFS } = await import('/src/entities/gameDataLoaders.ts');
    const { paginateHtmlForPdf } = await import('/src/services/pdf/pdfPagination.ts');
    const { PDF_CONTENT_WIDTH_PX, PDF_CONTENT_HEIGHT_PX } = await import('/src/services/pdf/pdfGeometry.ts');
    const indexed = defs => Object.fromEntries(defs.map(def => [def.id, def]));
    async function layout(sheet, options) {
      const { html, success, error } = await generateCharacterPDF({
        character: sheet, powerDefs: POWER_DEFS, modifierDefs: MODIFIER_DEFS,
        skillDefs: indexed(SKILL_DEFS), advantageDefs: indexed(ADVANTAGE_DEFS),
        customization: { ...DEFAULT_CUSTOMIZATION, ...options },
      });
      if (!success) throw new Error(error);
      return paginateHtmlForPdf(html, PDF_CONTENT_WIDTH_PX, PDF_CONTENT_HEIGHT_PX, true);
    }
    const worksheet = await layout(character, { contentMode: 'worksheet', fontSize: 'large',
      fontFamily: 'Noto Serif', layoutMode: 'compact' });
    const power = { ...character.powers[0], name: 'Long power',
      notes: Array.from({ length: 220 }, (_, i) => 'MARK' + i + ' ' + 'text '.repeat(12)).join('\n') };
    const large = await layout({ ...character, powers: [power], notes: '→ ∞' }, {});
    const pages = [...large.querySelectorAll('.pdf-page')];
    return {
      worksheetPages: worksheet.querySelectorAll('.pdf-page').length,
      columns: [...worksheet.querySelectorAll('.pdf-columns')].map(row => row.children.length),
      headings: [...worksheet.querySelectorAll('.skills-grid')].map(grid => grid.firstElementChild.className),
      costs: large.querySelectorAll('.power-entry .power-cost').length,
      headers: pages.map(p => p.querySelectorAll('.power-entry .power-header').length),
      continuations: large.querySelectorAll('.power-entry .pdf-continuation').length,
      notes: large.textContent.match(/MARK\d+/g),
      alternates: large.querySelectorAll('.power-alternate').length,
      symbols: large.querySelectorAll('span[style*="Sheet Symbols"]').length,
      withinBounds: pages.every(p => Number(p.dataset.contentHeight) <= PDF_CONTENT_HEIGHT_PX + 0.5),
    };
  }, apollo);
  assert.equal(result.worksheetPages, 2);
  assert.deepEqual(result.columns, [2, 1]);
  assert.deepEqual(result.headings, ['pdf-list-heading', 'pdf-list-heading']);
  assert.equal(result.costs, 1);
  assert.ok(result.headers.every(n => n <= 1));
  assert.ok(result.continuations > 0);
  assert.deepEqual(result.notes, Array.from({ length: 220 }, (_, i) => 'MARK' + i));
  assert.equal(result.alternates, apollo.powers[0].alternateEffects.length);
  assert.equal(result.symbols, 2);
  assert.ok(result.withinBounds);
  console.log('Modern PDF layout checks passed in ' + browser.browserType().name());
} finally {
  await browser.close();
  await server.close();
}
