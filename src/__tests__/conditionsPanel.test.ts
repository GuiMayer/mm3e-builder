import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { CONDITIONS } from '../data/conditions';
import en from '../locales/en/translation.json';
import pt from '../locales/pt-BR/translation.json';
import { ConditionsPanel } from '../features/sheet-core/ConditionsPanel';

const activeConditions = vi.hoisted(() => new Set<string>());
vi.mock('../store/sessionStore', () => ({ useSessionStore: () => ({ activeConditions }) }));

async function render(ids: string[], lng = 'pt-BR') {
  activeConditions.clear();
  ids.forEach((id) => activeConditions.add(id));
  const i18n = createInstance();
  await i18n.init({
    lng,
    resources: { en: { translation: en }, 'pt-BR': { translation: pt } },
    keySeparator: false,
  });
  return renderToStaticMarkup(createElement(I18nextProvider, { i18n }, createElement(ConditionsPanel)));
}

describe('Session conditions', () => {
  it('does not count Normal or unknown IDs, and hides the picker and clear button at rest', async () => {
    const html = await render(['normal', 'unknown']);
    expect(html).toContain('Normal');
    expect(html).toContain('Adicionar condição');
    expect(html).not.toMatch(/<article|condition-results|conditions-clear-btn/);
  });
  it('keeps selection order and distinguishes conditions with the same translated name', async () => {
    const html = await render(['paralyzed', 'stunned']);
    expect(html).toContain('2 ativas');
    expect(html).toContain('Remover Paralisado (Combinada)');
    expect(html).toContain('Remover Paralisado (Básica)');
    expect(html.indexOf('Combinada')).toBeLessThan(html.indexOf('Básica'));
  });
  it.each([
    ['dazed', 'stunned'], ['compelled', 'controlled'], ['hindered', 'immobile'],
    ['vulnerable', 'defenseless'], ['dazed', 'incapacitated'],
  ])('retains %s while superseded by %s', async (lower, higher) => {
    const html = await render([lower, higher], 'en');
    expect(html).toContain('Superseded by');
    const summary = (en as Record<string, string>)[`conditions.summary.${lower}`];
    expect(html).not.toContain(summary);
    expect(await render([lower], 'en')).toContain(summary);
  });

  it('summarizes a combined condition without activating its components', async () => {
    const html = await render(['staggered']);
    expect(html).toContain('1 ativa');
    expect(html).toContain('Atordoado + Impedido');
    expect(html.match(/<article/g)).toHaveLength(1);
  });
  it.each(['en', 'pt-BR'])(
    'provides localized summaries and full rules for all 28 conditions in %s',
    async (lng) => {
      const ids = CONDITIONS.map((c) => c.id).filter((id) => id !== 'normal');
      const html = await render(ids, lng);
      expect(html.match(/<article/g)).toHaveLength(28);
      expect(html).not.toContain('conditions.');
      const messages: Record<string, string> = lng === 'en' ? en : pt;
      for (const id of ids) {
        expect(messages[`conditions.summary.${id}`]).toBeTruthy();
        expect(messages[`conditions.desc.${id}`]).toBeTruthy();
      }
    },
  );
});
