import { createInstance } from 'i18next';
import { describe, expect, it } from 'vitest';
import { CharacterFileSchema } from '../entities/schemas';
import { createDefaultCharacter } from '../entities/characterDefaults';
import en from '../locales/en/translation.json';
import pt from '../locales/pt-BR/translation.json';
import { importCharacterJSON } from '../services/character-file/importCharacter';
import { renderHeaderSection } from '../services/pdf/components/HeaderSection';
import { createDerivedId } from '../shared/lib/identity';

function asFile(value: unknown): File {
  return { text: async () => JSON.stringify(value) } as File;
}

const oldSheet = {
  schemaVersion: '1.0.0', exportedAt: '2026-04-02T14:00:00Z',
  character: {
    header: { name: 'Legacy hero', player: 'A', identity: '', base: '', powerLevel: 10, heroPoints: 1 },
    abilities: { str: 0, sta: 0, agl: 0, dex: 0, fgt: 0, int: 0, awe: 0, pre: 0 },
    absentAbilities: [], defenses: { dodge: 0, parry: 0, fortitude: 0, will: 0 },
    skills: [], advantages: [], powers: [], complications: [],
  },
};

describe('dependency update regressions', () => {
  it('imports old sheets and retains defaults and migration identifiers', async () => {
    const character = await importCharacterJSON(asFile(oldSheet));
    expect(character.header.name).toBe('Legacy hero');
    expect(character.equipmentNotes).toBe('');
    expect(character.equipment).toEqual([]);
    expect(createDerivedId('resource', 'character:item:0')).toBe('48c374a6-0ff5-50db-ab30-b1d051f217af');
  });

  it('rejects an invalid array in an imported sheet without accepting partial data', () => {
    const character = createDefaultCharacter();
    const invalid = { ...oldSheet, character: { ...character, skills: Array.from({ length: 2000 }, () => ({ skillId: 'acrobatics', ranks: 'invalid' })) } };
    const result = CharacterFileSchema.safeParse(invalid);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0].path).toEqual(['character', 'skills', 0, 'ranks']);
  });

  it('switches languages with plural forms and preserves the English fallback', async () => {
    const instance = createInstance();
    await instance.init({ lng: 'en', fallbackLng: 'en', resources: { en: { translation: { ...en, fallbackOnly: 'English fallback' } }, 'pt-BR': { translation: pt } } });
    expect(instance.t('ref119.failure', { count: 2 })).toBe('2 degrees of failure');
    await instance.changeLanguage('pt-BR');
    expect(instance.t('ref119.failure', { count: 2 })).toBe('2 graus de falha');
    expect(instance.t('fallbackOnly')).toBe('English fallback');
  });

  it('escapes character text in PDF markup', () => {
    const character = createDefaultCharacter();
    character.header.name = '<img src=x onerror="alert(1)">';
    character.header.player = 'Alice & Bob';
    const html = renderHeaderSection({ character, powerPointsData: { abilitiesCost: 0, defensesCost: 0, skillsCost: 0, advantagesCost: 0, powersCost: 0, totalAvailable: 150, totalSpent: 0, remaining: 150, ppEarned: 0 } });
    expect(html).not.toContain('<img src=x');
    expect(html).toContain('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
    expect(html).toContain('Alice &amp; Bob');
  });
});
