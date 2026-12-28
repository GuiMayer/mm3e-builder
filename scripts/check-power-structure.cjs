// Optional Playwright regression against a local Vite dev server (see check-view-session.cjs).
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const url = process.argv[2] || 'http://localhost:5173';
assert.ok(['localhost', '127.0.0.1'].includes(new URL(url).hostname));

async function check() {
  const browser = await chromium.launch(process.env.CHROME_CHANNEL ? { channel: process.env.CHROME_CHANNEL } : {});
  try {
    const page = await browser.newPage({ locale: 'en', reducedMotion: 'reduce', viewport: { width: 1600, height: 900 } });
    page.setDefaultTimeout(7000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      localStorage.setItem('mm3e:feedback-introduction-seen', 'true');
      localStorage.setItem('mm3e:point-calculation-revision', '7');
    });
    const storeURL = page.waitForRequest(r => new URL(r.url()).pathname.endsWith('/src/store/charactersStore.ts'));
    await page.goto(url, { waitUntil: 'networkidle' });
    const themes = await page.evaluate(async storeURL => {
      const { useCharactersStore } = await import(storeURL);
      const { createDefaultCharacter } = await import('/src/entities/characterDefaults.ts');
      const { PRESET_THEMES } = await import('/src/features/themes/themeModel.ts');
      const id = () => crypto.randomUUID();
      const component = (effectId, ranks, ranged = false) => ({
        id: id(), effectId, ranks, fieldValues: effectId === 'weaken' ? { targetTrait: 'Toughness', resistance: 'fortitude' }
          : effectId === 'damage' ? { damageBasis: 'effect-only' } : {},
        modifiers: ranged ? [{ modifierId: 'increased_range', ranks: 1, options: {} }] : [],
      });
      const alt = (name, ...components) => ({ id: id(), name, components, dynamic: false, notes: '' });
      const character = createDefaultCharacter({ characterId: id() });
      Object.assign(character.header, { name: 'Helios', powerLevel: 10 });
      Object.assign(character.abilities, { str: 4, sta: 5, agl: 3, dex: 2, fgt: 5, int: 2, awe: 4, pre: 2 });
      character.powers = [{
        id: id(), name: 'Solar Pulse', descriptors: ['Light', 'Solar'],
        notes: 'A burst of sunlight that burns the target and weakens its armor.',
        components: [component('damage', 8, true), component('weaken', 6, true), component('affliction', 6, true), component('move-object', 4)],
        alternateEffects: [
          alt('Solar Glide', component('flight', 8)),
          alt('Blinding Flare', component('affliction', 8, true), component('damage', 8, true)),
          alt('Corona Shield', component('protection', 10)),
          alt('Photon Shift', component('teleport', 8)),
          alt('Solar Sight', component('senses', 6)),
        ],
      }];
      const tab = { character, id: id(), label: 'Helios', isDirty: false, lastModified: Date.now() };
      useCharactersStore.getState().loadTabs([tab], tab.id);
      return [...PRESET_THEMES.map(t => t.id), 'retro'];
    }, (await storeURL).url());
    await page.locator('.power-card-actions .power-action-btn').first().click();
    await page.waitForSelector('.power-structure');
    const descriptorInput = page.locator('.build-descriptor-add input');
    await descriptorInput.fill('Arcane');
    await descriptorInput.press('Enter');
    assert.equal(await descriptorInput.inputValue(), '');
    assert.equal(await page.locator('.build-descriptor-tag-select').filter({ hasText: 'Arcane' }).count(), 1);
    await descriptorInput.fill('arcane');
    await descriptorInput.press('Enter');
    assert.equal(await descriptorInput.inputValue(), 'arcane');
    assert.equal(await page.locator('.build-descriptor-tag-select').count(), 3);
    await descriptorInput.fill('');
    await descriptorInput.press('Enter');
    assert.equal(await page.locator('.build-descriptor-tag-select').count(), 3);
    await page.locator('.build-descriptor-tag').filter({ hasText: 'Arcane' }).locator('.build-descriptor-tag-remove').click();
    await page.evaluate(() => document.fonts.ready);
    await page.setViewportSize({ width: 390, height: 844 });
    const rail = page.locator('.rail-strip button:not(.rail-add)');
    const shot = async name => {
      if (process.env.BUILDER_CAPTURES) await page.screenshot({ path: process.env.BUILDER_CAPTURES + '/pb-' + name + '.png' });
    };
    await rail.first().waitFor();
    let layout;
    for (const theme of ['dark-minimalist', ...themes]) {
      const positions = await page.evaluate(async theme => {
        const { applyTheme } = await import('/src/features/themes/applyTheme.ts');
        const { createCustomTheme } = await import('/src/features/themes/themeModel.ts');
        applyTheme(document.documentElement, theme === 'retro' ? 'custom' : theme, { ...createCustomTheme('dark-knight'), style: 'retro' });
        await new Promise(requestAnimationFrame);
        return [...document.querySelectorAll('.rail-strip button,.builder-workspace,.mobile-fold,.component-card,.ecb-input,.mobile-cost-bar,.modifier-fab')].map(el => {
          const { x, y, width, height } = el.getBoundingClientRect();
          return [x, y, width, height, getComputedStyle(el).padding];
        });
      }, theme);
      layout ??= positions;
      assert.deepEqual(positions, layout, theme);
      if (theme === 'dark-minimalist' || theme === 'light-glass') await shot(theme);
    }
    await page.evaluate(async () => (await import('/src/features/themes/applyTheme.ts')).applyTheme(document.documentElement,'dark-minimalist',null));
    assert.equal(await rail.count(), 4);
    await rail.nth(1).click();
    assert.equal(await page.inputValue('.builder-workspace .ecb-input'), 'Weaken');
    await page.click('.modifier-fab');
    await page.waitForSelector('.mobile-drawer .palette');
    await shot('mods');
    const tabs = page.locator('.palette-tab');
    await tabs.nth(1).click();
    await page.fill('.palette-search-input', 'Limit');
    await page.click('.mobile-drawer-close');
    await page.click('.modifier-fab');
    assert.match(await page.innerText('.palette-tab--active'), /Flaws/);
    assert.equal(await page.inputValue('.palette-search-input'), 'Limit');
    await page.fill('.palette-search-input', '');
    await page.locator('.palette-list-container').evaluate(el => { el.scrollTop = 160; });
    await page.waitForFunction(() => document.querySelector('.palette-list-container').scrollTop === 160);
    await page.click('.mobile-drawer-close');
    await page.click('.modifier-fab');
    assert.equal(await page.locator('.palette-list-container').evaluate(el => el.scrollTop), 160);
    await tabs.first().click();
    await page.click('.mobile-drawer-close');
    await page.click('.rail-structure');
    await page.waitForSelector('.ps-alternate');
    await shot('structure');
    await page.locator('.ps-alternate').nth(1).click();
    assert.equal(await rail.count(), 2);
    await rail.last().click();
    assert.equal(await page.inputValue('.builder-workspace .ecb-input'), 'Damage');
    await shot('alternate');
    await page.click('.rail-structure');
    await page.locator('.ps-component').first().click();
    await page.click('.rail-structure');
    await page.locator('.ps-alternate').nth(1).click();
    assert.equal(await page.inputValue('.builder-workspace .ecb-input'), 'Damage');
    await page.setViewportSize({ width: 844, height: 390 });
    await rail.first().waitFor();
    assert.equal(await page.locator('.builder-workspace .ecb-input').count(), 1);
    await shot('landscape');
    await page.setViewportSize({ width: 390, height: 390 });
    await page.click('.mobile-price');
    await page.focus('.ae-card-name');
    await page.waitForSelector('.mobile-price[aria-expanded=false]');
    assert.ok(await page.locator('.builder-workspace').evaluate(el => el.clientHeight > 150));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.click('.ae-remove-btn');
    await shot('undo');
    await page.locator('.builder-undo button').first().click();
    assert.equal(await page.inputValue('.ae-card-name'), 'Blinding Flare');
    assert.equal(await page.inputValue('.builder-workspace .ecb-input'), 'Damage');
    assert.equal(await page.locator('.ae-comp-card .applied-mod').count(), 1);
    await page.click('.rail-add');
    assert.equal(await rail.count(), 3);
    await page.click('.ae-comp-card .component-remove');
    assert.equal(await rail.count(), 2);
    await page.click('.rail-structure');
    await page.locator('.ps-component').first().click();
    await page.click('.mobile-price');
    await page.waitForSelector('.budget-preview');
    await shot('cost');
    await page.click('.mobile-price');
    await page.setViewportSize({ width: 320, height: 680 });
    await page.click('.mobile-fold:first-child summary');
    await descriptorInput.fill('Arcane');
    await descriptorInput.press('Enter');
    assert.equal(await descriptorInput.inputValue(), '');
    await page.locator('.build-descriptor-tag').filter({ hasText: 'Arcane' }).locator('.build-descriptor-tag-remove').click();
    await page.click('.mobile-fold:first-child summary');
    await page.click('.modifier-fab');
    await page.locator('.mobile-drawer .palette-item-add').first().click();
    if (await page.locator('.mobile-drawer-close').isVisible()) await page.click('.mobile-drawer-close');
    assert.equal(await page.locator('.component-card .applied-mod').count(), 2);
    await page.locator('.component-card .applied-mod-remove').last().click();
    assert.equal(await page.locator('.component-card .applied-mod').count(), 1);
    assert.ok(await page.locator('.builder-workspace').evaluate(el => el.scrollWidth <= el.clientWidth), 'Narrow workspace overflow');
    await page.click('.rail-add');
    assert.equal(await rail.count(), 5);
    await page.click('.component-remove');
    assert.equal(await rail.count(), 4);
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.waitForSelector('.power-structure');
    await page.evaluate(() => Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => {}))));
    for (const [width, height] of [[1600, 900], [2560, 963]]) {
      await page.setViewportSize({ width, height });
      let reference;
      for (const theme of themes) {
        const boxes = await page.evaluate(async theme => {
          const { applyTheme } = await import('/src/features/themes/applyTheme.ts');
          const { createCustomTheme } = await import('/src/features/themes/themeModel.ts');
          const retro = { ...createCustomTheme('dark-knight'), style: 'retro' };
          applyTheme(document.documentElement, theme === 'retro' ? 'custom' : theme, retro);
          await new Promise(requestAnimationFrame);
          return [...document.querySelectorAll('.builder-topbar,.builder-palette-desktop,.builder-workspace,.builder-meta,.component-card,.power-structure,.ps-row,.ps-add,.builder-footer,.build-input,.build-dropzone,.ecb-input')].map(el => {
            const { x, y, width, height } = el.getBoundingClientRect();
            return [el.className, x, y, width, height, getComputedStyle(el).padding];
          });
        }, theme);
        reference ??= boxes;
        assert.deepEqual(boxes, reference, theme + ' changed builder geometry');
        if (theme === 'dark-minimalist' && process.env.BUILDER_CAPTURES) {
          await page.screenshot({ path: process.env.BUILDER_CAPTURES + '/builder-' + width + '.png' });
        }
      }
    }
    const base = page.locator('.ps-group:first-of-type .ps-row');
    const alternates = page.locator('.ps-alternate');
    const editor = page.locator('.builder-workspace .ecb-input');
    const checkActions = async () => {
      assert.ok(await page.locator('.power-structure').evaluate(nav => {
        const bounds = nav.getBoundingClientRect();
        return [...nav.querySelectorAll('.ps-add')].every(button => {
          const { top, bottom, left } = button.getBoundingClientRect();
          return top >= bounds.top && bottom <= bounds.bottom && button.contains(document.elementFromPoint(left + 8, top + 8));
        });
      }), 'Both add actions must be visible');
    };
    assert.equal(await base.count(), 4);
    assert.equal(await alternates.count(), 5);
    assert.equal(await page.innerText('.cost-total-value'), '53 PP');
    await base.nth(1).click();
    assert.equal(await editor.inputValue(), 'Weaken');
    await alternates.nth(1).click();
    const nested = page.locator('.ps-alternates .ps-component');
    assert.equal(await nested.count(), 2);
    await nested.last().click();
    assert.equal(await editor.inputValue(), 'Damage');
    if (process.env.BUILDER_CAPTURES) {
      await page.evaluate(async () => {
        const { applyTheme } = await import('/src/features/themes/applyTheme.ts');
        applyTheme(document.documentElement, 'dark-minimalist', null);
      });
      await page.screenshot({ path: process.env.BUILDER_CAPTURES + '/builder-alternate.png' });
    }
    await page.locator('.palette-item-add').first().click();
    assert.equal(await page.locator('.ae-comp-card .applied-mod').count(), 2);
    await base.first().click();
    assert.equal(await page.locator('.component-card .applied-mod').count(), 1);
    await alternates.nth(1).click();
    await nested.last().click();
    assert.equal(await page.locator('.ae-comp-card .applied-mod').count(), 2);
    await page.locator('.ae-comp-card .component-remove').click();
    assert.equal(await editor.inputValue(), 'Affliction');
    await page.fill('.ae-card-name', 'Radiant Flare');
    await shot('desktop-undo');
    await page.locator('.builder-undo button').first().click();
    assert.equal(await page.inputValue('.ae-card-name'), 'Radiant Flare');
    assert.equal(await editor.inputValue(), 'Damage');
    assert.equal(await page.locator('.ae-comp-card .applied-mod').count(), 2);
    await page.locator('.ae-comp-card .component-remove').click();
    await page.locator('.ae-dynamic-label input').check();
    assert.match(await alternates.nth(1).innerText(), /\+2 PP/);
    await page.locator('.power-structure .app-checkbox').check();
    assert.equal(await page.innerText('.cost-total-value'), '55 PP');
    await page.locator('.ae-card-body button.btn').last().click();
    assert.equal(await nested.count(), 2);
    assert.equal(await editor.inputValue(), '');
    await page.locator('.ps-add').first().click();
    assert.equal(await base.count(), 5);
    assert.equal(await editor.inputValue(), '');
    await page.locator('.component-remove').click();
    assert.equal(await editor.inputValue(), 'Damage');
    await page.locator('.builder-workspace .power-library-button').first().click();
    await page.waitForSelector('.power-library-overlay');
    await page.keyboard.press('Escape');
    await page.waitForSelector('.power-library-overlay', { state: 'hidden' });
    for (const [width, height] of [[1600,900],[1366,768],[1100,720]]) {
      await page.setViewportSize({ width, height });
      await checkActions();
      await page.locator('.ps-alternates .ps-add').click();
      assert.equal(await editor.inputValue(), '');
      await checkActions();
    }
    await page.locator('.ae-remove-btn').click();
    assert.equal(await editor.inputValue(), 'Damage');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForSelector('.power-structure', { state: 'detached' });
    await rail.first().waitFor();
    assert.equal(await page.locator('.component-card').count(), 1);
    await page.click('.rail-structure');
    assert.equal(await page.locator('.ps-alternate').count(), 7);
    await page.click('.mobile-drawer-close');
    const actions = page.locator('.app-dialog__actions button');
    await page.click('.builder-close-btn');
    await actions.first().waitFor();
    await shot('discard');
    await actions.first().click();
    await page.keyboard.press('Escape');
    await actions.last().click();
    await page.waitForSelector('.builder-overlay', { state: 'detached' });
    await page.click('.power-new-btn');
    assert.equal(await page.innerText('.mobile-price strong'), '—');
    await page.fill('.builder-workspace .ecb-input', 'Damage');
    await page.locator('.ecb-item-name').first().click();
    await page.click('.rail-structure');
    await page.click('.ps-alternates .ps-add');
    await page.fill('.ae-card-name', 'Solar Echo');
    assert.equal(await page.innerText('.mobile-price strong'), '1 PP');
    await page.click('.builder-save-btn');
    await actions.first().waitFor();
    await shot('incomplete');
    await actions.first().click();
    assert.equal(await page.inputValue('.ae-card-name'), 'Solar Echo');
    await page.click('.builder-save-btn');
    await actions.last().click();
    await page.waitForSelector('.builder-overlay', { state: 'detached' });
    await page.locator('.power-card-actions .power-action-btn:not(.power-action-btn--danger)').last().click();
    await page.click('.rail-structure');
    assert.equal(await page.locator('.ps-alternate').count(), 0);
    assert.deepEqual(errors, []);
    console.log('Power structure navigation and theme checks passed.');
  } finally { await browser.close(); }
}
check().catch(error => { console.error(error); process.exitCode = 1; });
