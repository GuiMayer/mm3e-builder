// Run with node scripts/check-resource-library.mjs after npm run build.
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
const output = process.env.RESOURCE_CAPTURES;
if (output) mkdirSync(output, { recursive:true });
const baseline = new Map();

async function check(theme) {
  const page = await browser.newPage({ locale:'en-US', reducedMotion:'reduce', viewport:{width:1440,height:960} });
  page.setDefaultTimeout(6000);
  await page.addInitScript(({theme, character}) => {
    const uuid = () => crypto.randomUUID();
    const power = (name,effectId,ranks) => ({
      name, id:uuid(), notes:'', alternateEffects:[],
      components:[{id:uuid(),effectId,ranks,modifiers:[]}],
    });
    const features = names => names.map(name => ({id:uuid(),name,ranks:1}));
    const items = [
      {type:'vehicle', name:'Aegis Interceptor', size:'huge', strength:8, toughness:11, defense:-2, speed:0,
        notes:'Long-range rescue aircraft with a crew of two and space for six passengers.',
        features:features(['Autopilot','Navigation system','Alarm','Fire extinguisher','Remote control']),
        movement:power('Twin turbines','flight',6),
        systems:[power('Pulse cannon','damage',6),power('Rescue winch','move-object',4),power('Radar','senses',3)]},
      {type:'headquarters',name:'Olympus Station',size:'huge',toughness:10,powerLevel:10,
        notes:'Orbital headquarters with a hangar, medical facilities and a transit gate to Earth.',
        features:features(['Laboratory','Workshop','Infirmary','Hangar','Dock','Living space','Security system','Power system']),
        effects:[power('Perimeter shield','protection',8),power('Transit gate','teleport',6),power('Sensor network','remote-sensing',5)]},
      ...[
        ['Cluster Missile Shoulder Mounts','damage',6],
        ['Multi-sense headset','senses',5],
        ['Personal Force Field Projector','protection',5],
        ['Self-destruct Device','damage',4],
        ['Tech-jumping Legguards','leaping',2],
        ['Thermal Goggles','senses',1],
        ['Unnamed resource','damage',4],
      ].map(([name,effect,ranks]) => ({name,type:'gear',costMode:'equipment',power:power(name,effect,ranks)})),
    ].map(item => ({id:uuid(),notes:'',createdAt:'old',updatedAt:'old',...item}));
    items[1].effectSettings = {[items[1].effects[0].id]:{kind:'defense-system',target:'resource'}};
    character.resourceLinks = items.slice(0,2).map(item => ({id:uuid(),resourceId:item.id,isFree:false}));
    const id = uuid();
    localStorage.setItem('mm3e-resource-library',JSON.stringify({version:2,items}));
    localStorage.setItem('mm3e:feedback-introduction-seen','1');
    localStorage.setItem('mm3e-app-preferences',JSON.stringify({state:{theme,analyticsEnabled:false},version:0}));
    localStorage.setItem('mm3e-draft-characters',JSON.stringify({version:1,activeCharacterId:id,
      savedAt:new Date().toISOString(),characters:[{id,character,label:'Apollo',lastModified:Date.now()}]}));
  },{theme,character});
  await page.goto(server.resolvedUrls.local[0]);
  const button = name => page.getByRole('button',{name,exact:true}).first();
  await button('Continue').click();
  await button('OK').click();
  await button('Resources').click();
  const rows = page.locator('.resource-list button');
  const hq = rows.filter({hasText:'Olympus Station'});
  const card = page.locator('.resource-card');
  await hq.waitFor();
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), theme);
  assert.equal(await rows.count(),9);
  async function capture(name,selectors) {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    const layout = await page.evaluate(selectors => {
      const result = [document.documentElement.scrollWidth - innerWidth];
      for (const selector of selectors) {
        const {x,y,width,height} = document.querySelector(selector).getBoundingClientRect();
        result.push(...[x,y,width,height].map(Math.round));
      }
      return result;
    },selectors);
    assert.equal(layout[0],0,name);
    if (!baseline.has(name)) baseline.set(name,layout);
    assert.deepEqual(layout,baseline.get(name),theme+' '+name+' '+layout+' vs '+baseline.get(name));
    if (output && theme === themes[0]) {
      // Fit the full mobile page so the fixed dice control appears at the bottom.
      const viewport = page.viewportSize();
      if (viewport.width === 390) {
        const height = await page.evaluate(() => document.documentElement.scrollHeight);
        await page.setViewportSize({width:390,height});
      }
      await page.screenshot({path:output+'/'+name+'.png',animations:'disabled',fullPage:true});
      await page.setViewportSize(viewport);
    }
  }
  const desktop = ['.resource-list','.resource-card','.resource-stats','.resource-card footer'];
  await capture('vehicle',desktop);
  await hq.click();
  assert.equal(await card.locator('.resource-card__system').count(),3);
  await capture('desktop',desktop);
  await page.locator('.resource-price').click();
  assert.ok(await page.locator('.resource-card__cost-details').isVisible());
  await page.locator('.resource-price').click();
  if (theme === themes[0]) {
    await card.locator('summary').first().click();
    await card.locator('select').nth(1).selectOption('occupants');
    assert.match(await card.locator('summary').first().innerText(), /occupants/i);
    await card.locator('summary').first().click();
    await card.locator('.resource-more').click();
    await page.locator('.resource-choices .btn--danger').click();
    await page.getByText('Resource in use',{exact:true}).first().waitFor();
    await button('OK').click();
    assert.equal(await rows.count(),9);
    await button('Edit resource').click();
    await page.locator('.resource-editor__actions .btn--ghost').click();
    await page.locator('.resource-editor').waitFor({state:'hidden'});
    await card.locator('.resource-power__edit').first().click();
    await page.locator('.builder-close-btn').click();
    await page.locator('.builder-overlay').waitFor({state:'hidden'});
  }
  await page.setViewportSize({width:390,height:844});
  await page.locator('.resource-back').click();
  await capture('mobile',['.resource-list','.resource-list button']);
  await hq.click();
  await card.waitFor();
  await capture('mobile-hq',['.resource-card','.resource-stats','.resource-card footer']);
  await page.locator('.resource-back').click();
  await rows.first().click();
  await capture('mobile-vehicle',['.resource-card','.resource-stats']);
  await page.locator('.resource-back').click();
  await page.locator('.resource-filter-toggle').click();
  await page.locator('select.resources-view__filter').selectOption('used');
  assert.equal(await rows.count(),2);
  await page.locator('.page-search input').fill('hangar');
  await rows.first().filter({hasText:'Olympus Station'}).waitFor();
  await hq.click();
  await page.locator('.resource-back').click();
  assert.equal(await page.locator('.page-search input').inputValue(),'hangar');
  await page.locator('.resources-view__results button').click();
  await rows.nth(8).waitFor();
  await page.locator('.resource-sort select').selectOption('cost');
  const costs = (await rows.locator('b').allTextContents()).map(value => parseInt(value,10));
  assert.deepEqual(costs,[...costs].sort((a,b) => b-a));
  await page.setViewportSize({width:320,height:768});
  await rows.first().click();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),320);
  await page.locator('.resource-back').click();
  await page.locator('.resources-view .page-header button').click();
  await page.locator('.resource-choices').waitFor();
  assert.equal(await page.locator('.resource-choices button').count(),5);
  await page.close();
  console.log('Passed',theme);
}
try {
  for (const theme of themes) await check(theme);
} finally {
  await browser.close();
  await server.close();
}

