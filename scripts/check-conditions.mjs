// Run after npm run build. Install the test browser with npx playwright-core install firefox.
import { firefox } from 'playwright-core';
import { preview } from 'vite';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const themes = [
  'dark-knight',
  'light-print',
  'dark-glass',
  'light-glass',
  'dark-minimalist',
  'light-minimalist',
  'dark-comic',
  'light-comic',
  'arc-reactor',
  'cyberpunk',
  'dark-retro',
  'light-retro',
  'dark-high-contrast',
  'light-high-contrast',
];
const character = JSON.parse(readFileSync('docs/examples/Apollo.json', 'utf8')).character;
const browser = await firefox.launch();
const server = await preview({ preview: { host: '127.0.0.1', open: false } });
const baseline = new Map();
const url = server.resolvedUrls.local[0];

const out = process.env.CONDITION_SHOTS;
const errors = [];
async function checkDisclosure(page, panel) {
  const trigger = panel.locator('.sheet-disclosure-toggle');
  const body = panel.locator('.sheet-disclosure-body');
  const initiallyOpen = (await trigger.getAttribute('aria-expanded')) === 'true';
  for (const motion of ['no-preference', 'reduce']) {
    await page.emulateMedia({ reducedMotion: motion });
    for (const open of [!initiallyOpen, initiallyOpen]) {
      const result = await body.evaluate(async (element) => {
        const start = element.getBoundingClientRect().height;
        element.closest('section').querySelector('.sheet-disclosure-toggle').click();
        await new Promise(requestAnimationFrame);
        const transitions = element.getAnimations();
        const grid = transitions.find((t) => t.transitionProperty === 'grid-template-rows');
        let middle;
        if (grid) {
          grid.pause();
          grid.currentTime = grid.effect.getTiming().duration * 0.4;
          middle = element.getBoundingClientRect().height;
          grid.play();
        }
        await Promise.all(transitions.map((t) => t.finished));
        return { start, middle, end: element.getBoundingClientRect().height, inert: element.inert };
      });
      assert.equal(result.inert, !open);
      assert.equal(result.end > 0, open, JSON.stringify(result));
      if (motion === 'reduce') assert.equal(result.middle, undefined);
      else
        assert.ok(
          result.middle > 0 && result.middle < Math.max(result.start, result.end),
          JSON.stringify(result),
        );
    }
  }
}

async function check(theme) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 970 },
    locale: 'pt-BR',
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(15000);
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await page.addInitScript(
      ({ theme, character }) => {
        delete character.header.portraitUrl;
        localStorage.setItem('mm3e:feedback-introduction-seen', '1');
        const id = crypto.randomUUID();
        localStorage.setItem(
          'mm3e-app-preferences',
          JSON.stringify({ state: { theme, language: 'pt-BR', analyticsEnabled: false }, version: 0 }),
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
      { theme, character },
    );
    await page.goto(url);
    await page.getByRole('button', { name: /^(Continue|Continuar)$/, exact: true }).click();
    await page.locator('.hero-name-input').first().waitFor();
    await page.getByRole('button', { name: 'OK', exact: true }).click();
    await page.evaluate(() => document.fonts.ready);

    const section = page.locator('.conditions-panel');
    const trigger = section.locator('.condition-trigger');
    const options = section.locator('.condition-add');
    const cards = section.locator('article');
    const input = section.locator('input');
    const counter = section.locator('.sheet-disclosure-status');
    const tab = section.locator('.condition-tabs button');
    await section.waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), theme);
    assert.equal(await counter.textContent(), 'Normal');
    await trigger.click();
    assert.equal(await options.count(), 28);
    await tab.nth(1).click();
    assert.equal(await options.count(), 15);
    await tab.nth(2).click();
    assert.equal(await options.count(), 13);
    await tab.first().click();
    await input.fill('paralisado');
    assert.equal(await options.count(), 2);
    await input.fill('imovel');
    assert.equal(await options.count(), 1);
    for (const name of ['Prejudicado', 'Vulnerável', 'Oscilante']) {
      await input.fill(name);
      await options.first().click();
    }
    assert.equal(await cards.count(), 3);
    assert.equal(await counter.textContent(), '3 ativas');
    await input.fill('');
    assert.equal(await options.count(), 25);
    await trigger.click();
    const shot = async (name) => {
      if (!out || !['dark-knight', 'light-glass'].includes(theme)) return;
      const viewport = page.viewportSize();
      if (viewport.width < 700) await page.setViewportSize({ ...viewport, height: 1350 });
      await page.mouse.move(0, 0);
      await section.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await page.evaluate(() => document.fonts.ready);
      await section.screenshot({ path: out + '/' + theme + '-' + name + '.png', animations: 'disabled' });
      if (viewport.width < 700) await page.setViewportSize(viewport);
    };
    for (const width of [1440, 390, 320]) {
      await page.setViewportSize({ width, height: width === 1440 ? 970 : 844 });
      const stacked = await page.evaluate(() => {
        const defenses = document.querySelector('section:has([data-audit="defense-dodge"])')?.getBoundingClientRect();
        const skills = document.querySelector('section:has([data-audit^="skill-"])')?.getBoundingClientRect();
        return Boolean(defenses && skills && defenses.bottom <= skills.top + 1);
      });
      assert.equal(stacked, true, theme + ' ' + width + ' defenses and skills must stay stacked');
      await shot(width + '-summary');
      await trigger.click();
      await shot(width + '-picker');
      const layout = await section.evaluate((el) => {
        const rect = (s) => el.querySelector(s).getBoundingClientRect();
        const cols = (s) => getComputedStyle(el.querySelector(s)).gridTemplateColumns.split(' ').length;
        return [
          cols('.condition-cards'),
          cols('.condition-results'),
          rect('.condition-tools').height,
          rect('.condition-trigger').height,
          rect('.condition-trigger').width,
          [...el.querySelectorAll('button,article,.condition-option,.condition-tools,.condition-actions')]
            .filter((n) => n.scrollWidth > n.clientWidth + 1)
            .map((n) => n.innerText),
        ];
      });
      assert.equal(layout[0], width === 1440 ? 3 : 1);
      assert.deepEqual(layout.at(-1), [], theme + ' ' + width);
      if (!baseline.has(width)) baseline.set(width, layout);
      assert.deepEqual(layout, baseline.get(width), theme + ' ' + width);
      await trigger.click();
    }
    await cards.last().locator('button').first().click();
    assert.match(await page.locator('.condition-rule').innerText(), /Atordoado \+ Impedido/);
    await page.keyboard.press('Escape');
    await page.locator('.condition-rule').waitFor({ state: 'hidden' });
    await cards.last().locator('.condition-remove').click();
    assert.equal(await cards.count(), 2);
    await section.locator('.sheet-disclosure-toggle').click();
    assert.equal(await counter.textContent(), '2 ativas');
    assert.equal(await trigger.isVisible(), false);
    await section.locator('.sheet-disclosure-toggle').click();
    if (theme === 'light-glass') {
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: 844 });
        await section.locator('.scope-choice button').first().click();
        const editor = page.locator('.scope-editor');
        await editor.getByText('Uma perícia', { exact: true }).click();
        await editor.locator('select').selectOption({ label: 'Percepção' });
        const apply = editor.locator('.btn--primary');
        await apply.click({ timeout: 4000 });
        await editor.waitFor({ state: 'hidden' });
        const perception = page.locator('[data-audit^="skill-perception"] .play-value');
        assert.match(await perception.textContent(), /11.*9/);
        assert.equal(await page.locator('[data-audit^="skill-treatment"] .play-value').count(), 0);
        assert.match(await page.locator('[data-audit="defense-dodge"] .play-value').textContent(), /10.*5/);
        await section.locator('.condition-auto').click();
        assert.equal(await perception.count(), 0);
        await section.locator('.condition-auto').click();
        assert.equal(await perception.count(), 1);
        await checkDisclosure(page, section);
        const notes = page.locator('.notes-panel');
        await checkDisclosure(page, notes);
        const toggle = notes.locator('.sheet-disclosure-toggle');
        const textarea = notes.locator('textarea');
        await toggle.click();
        await textarea.fill('Notes ' + width);
        await toggle.click();
        await textarea.waitFor({ state: 'hidden' });
        await toggle.click();
        await textarea.waitFor();
        assert.equal(await textarea.inputValue(), 'Notes ' + width);
        await toggle.click();
        await textarea.waitFor({ state: 'hidden' });
      }
    }
    await section.locator('.conditions-clear-btn').click();
    assert.equal(await counter.textContent(), 'Normal');
    assert.equal(await cards.count(), 0);
    console.log('Passed', theme);
  } finally {
    await page.close();
  }
}
try {
  for (let i = 0; i < themes.length; i += 2) await Promise.all(themes.slice(i, i + 2).map(check));
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.httpServer.close();
}
