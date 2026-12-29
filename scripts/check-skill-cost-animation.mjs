// Run after npm run build. Verifies the actual CSS transition in Firefox.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { firefox } from 'playwright-core';
import { preview } from 'vite';

const character = JSON.parse(readFileSync('docs/examples/Apollo.json', 'utf8')).character;
delete character.header.portraitUrl;
character.skills[0].ranks = 7; // Include fractional PP alongside whole costs.
const server = await preview({ preview: { host: '127.0.0.1', port: 47945, strictPort: true } });
const browser = await firefox.launch();
try {
  for (const width of [1024, 1440]) {
    const page = await browser.newPage({ viewport: { width, height: 900 }, reducedMotion: 'no-preference', locale: 'en-US' });
    await page.addInitScript(character => {
      const id = 'animation-test';
      localStorage.setItem('mm3e:feedback-introduction-seen', '1');
      localStorage.setItem('mm3e-app-preferences', JSON.stringify({ state: { analyticsEnabled: false }, version: 0 }));
      localStorage.setItem('mm3e-draft-characters', JSON.stringify({ version: 1, activeCharacterId: id, characters: [{ id, character, label: character.header.name, lastModified: 0 }] }));
    }, character);
    await page.goto(server.resolvedUrls.local[0]);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await page.getByRole('button', { name: 'OK', exact: true }).click();
    await page.locator('[role="dialog"]').first().waitFor({ state: 'hidden' });
    await page.evaluate(() => document.fonts.ready);
    await page.locator('.skill-row').first().scrollIntoViewIfNeeded();
    await page.waitForFunction(() => !document.querySelector('[inert] .skill-row') && !document.getAnimations().some(a => a.playState === 'running' && a.effect.getTiming().iterations !== Infinity));
    const samples = await page.evaluate(async () => {
      const sections = ['skills', 'advantages'].map(name => {
        const section = document.querySelector('[data-audit="' + name + '"]');
        const slot = section.querySelector('.cost-slot');
        return { slot, toggle: section.querySelector('.cost-toggle') };
      });
      const inputs = document.querySelector('.skill-check-inputs');
      const measure = () => sections.map(({ slot }) => {
        const label = slot.firstElementChild;
        const range = document.createRange();
        range.selectNodeContents(label);
        return {
          space: slot.getBoundingClientRect().width,
          clip: label.getBoundingClientRect().width,
          textX: range.getBoundingClientRect().x,
          nextSpace: document.querySelectorAll('.skill-row .cost-slot')[1].getBoundingClientRect().width,
          opacity: Number(getComputedStyle(slot).opacity),
          x: inputs.getBoundingClientRect().x,
        };
      });
      const frames = [];
      for (const expanded of [true, false]) {
        const start = measure();
        for (const { toggle } of sections) toggle.click();
        await new Promise(resolve => requestAnimationFrame(resolve));
        if (sections.some(({ toggle }) => toggle.getAttribute('aria-expanded') !== String(expanded))) throw Error('Toggle failed');
        const animations = sections.flatMap(({ toggle }) =>
          [...toggle.closest('section').querySelectorAll('.cost-slot')].flatMap(slot => slot.getAnimations()));
        for (const animation of animations) animation.pause();
        const sequence = [start];
        for (let ms = 0; ms <= 220; ms += 20) {
          for (const animation of animations) animation.currentTime = ms;
          sequence.push(measure());
        }
        for (const animation of animations) animation.finish();
        await new Promise(resolve => requestAnimationFrame(resolve));
        sequence.push(measure());
        frames.push(sequence);
      }
      return frames;
    });
    const [opening, closing] = samples;
    const [skillMax, advantageMax] = opening.at(-1).map(item => item.space);
    assert.ok(skillMax > 0 && advantageMax > 0);
    assert.equal(closing.at(-1)[0].space, 0);
    for (const frames of samples) {
      const direction = frames === opening ? 1 : -1;
      let previous = frames[0][0];
      for (const [skill, advantage] of frames) {
        assert.ok(Math.abs(skill.space / skillMax - advantage.space / advantageMax) < 0.01,
          'Skills should follow the same timing as Advantages');
        assert.ok(Math.abs(skill.opacity - advantage.opacity) < 0.01);
        assert.ok(Math.abs(skill.clip - skill.space) < 0.1, 'label should follow the available space');
        assert.ok(Math.abs(skill.nextSpace - skill.space) < 0.1, 'fractional costs should stay aligned');
        assert.ok((skill.x - previous.x) * direction <= 0.1, 'controls must not reverse direction');
        assert.ok((skill.textX - previous.textX) * direction <= 0.1, 'label must not jump back');
        previous = skill;
      }
    }
    const slot = page.locator('.skill-row .cost-slot').first();
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await slot.evaluate(el => getComputedStyle(el).transitionDuration), '0s');
    await page.close();
    console.log(`Passed skill cost animation (${width}px)`);
  }
} finally {
  await browser.close();
  await server.close();
}
