// Run with node scripts/check-library-navigation.mjs after npm run build.
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync } from 'node:fs';
import { preview } from 'vite';
import { firefox } from 'playwright-core';

const themes = ['light-glass','dark-knight','light-print','dark-glass','dark-minimalist',
  'light-minimalist','dark-comic','light-comic','arc-reactor','cyberpunk','dark-retro',
  'light-retro','dark-high-contrast','light-high-contrast'];
const character = JSON.parse(readFileSync('docs/examples/Apollo.json', 'utf8')).character;
delete character.header.portraitUrl;
const browser = await firefox.launch();
const server = await preview({ preview: { host:'127.0.0.1', open:false } });
const output = process.env.LIBRARY_CAPTURES;
if (output) mkdirSync(output, { recursive:true });


async function check(theme) {
  const page = await browser.newPage({ locale:'en-US', reducedMotion:'reduce', viewport:{width:1440,height:960} });
  page.setDefaultTimeout(12000);
  await page.addInitScript(({theme, character}) => {
    const id = crypto.randomUUID();
    localStorage.setItem('mm3e:feedback-introduction-seen','1');
    localStorage.setItem('mm3e-app-preferences',JSON.stringify({state:{theme,analyticsEnabled:false},version:0}));
    localStorage.setItem('mm3e-draft-characters',JSON.stringify({version:1,activeCharacterId:id,
      savedAt:new Date().toISOString(),characters:[{id,character,label:'Apollo',lastModified:Date.now()}]}));
  },{theme,character});
  await page.goto(server.resolvedUrls.local[0]);
  const button = name => page.getByRole('button',{name,exact:true}).first();
  await button('Continue').click();
  await button('OK').click();
  const input = page.locator('.page-search input');
  const rows = page.locator('.power-library-result');
  const preview = page.locator('.power-library-preview');
  const resize = width => page.setViewportSize({width,height:width===1440?900:844});
  const shot = async name => {
    await page.evaluate(() => document.fonts.ready);
    if (output && theme === themes[0]) await page.screenshot({path:output+'/'+name+'.png',animations:'disabled'});
  };
  await button('Power library').click();
  await preview.locator('h3').waitFor();
  await resize(1440);
  await shot('library');
  await rows.nth(1).click();
  await input.fill('zzzzzzzzzzz');
  assert.equal(await rows.count(),0);
  assert.equal(await preview.locator('.power-library-apply').count(),0);
  await input.fill('Age Manipulation');
  await preview.getByRole('heading',{name:'Age Manipulation',exact:true}).waitFor();
  await input.fill('');
  await resize(390);
  await rows.first().waitFor();
  await shot('library-list');
  const age = rows.filter({hasText:'Age Manipulation'}).first();
  await age.scrollIntoViewIfNeeded();
  const results = page.locator('.power-library-results');
  const offset = await results.evaluate(el => el.scrollTop);
  await age.click();
  await preview.locator('h3').waitFor();
  assert.equal(await input.isVisible(),false);
  await shot('library-detail');
  for (const width of [320,390,430,768]) {
    await resize(width);
    const increment = preview.locator('.number-input-btn--increment').first();
    await increment.waitFor();
    assert.ok(await preview.evaluate(el => el.scrollWidth <= el.clientWidth+1), theme+' overflow '+width);
    await increment.click({trial:true});
    const overlap = await preview.locator('.power-library-apply').evaluate(el => {
      const a = el.getBoundingClientRect(), b = document.querySelector('.dice-toggle')?.getBoundingClientRect();
      return b && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
    });
    assert.ok(!overlap,theme+' dice overlap '+width);
  }
  await resize(390);
  await page.locator('.power-library-back').click();
  await rows.first().waitFor();
  assert.equal(await results.evaluate(el => el.scrollTop),offset);
  await button('References').click();
  const select = page.locator('.reference-select');
  await select.waitFor();
  await shot('reference-mobile');
  const cards = page.locator('.reference-card');
  await page.locator('.reference-expand').click();
  assert.equal(await cards.locator('.reference-card__toggle[aria-expanded=true]').count(),0);
  await page.locator('.reference-expand').click();
  assert.ok(await cards.locator('.reference-card__toggle[aria-expanded=true]').count()>0);
  await select.selectOption('combat');
  await input.fill('fatigued');
  await page.locator('.reference-toolbar').waitFor();
  await page.locator('.page-search button').click();
  assert.equal(await select.inputValue(),'combat');
  await cards.first().locator('.reference-card__favorite').click();
  await select.selectOption('favorites');
  assert.equal(await cards.count(),1);
  await cards.first().locator('.reference-card__favorite').click();
  assert.equal(await select.inputValue(),'quick');
  await resize(1440);
  await page.locator('.reference-nav').waitFor();
  await shot('reference');
  await page.close();
  console.log('Passed',theme);
}
try {
  for (const theme of themes) await check(theme);
} finally {
  await browser.close();
  await server.close();
}

