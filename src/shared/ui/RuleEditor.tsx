import { useSheetCharacters, useSheetStores } from '../../store/sheetScope';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, CircleHelp, Dices, Gauge, RotateCcw, SlidersHorizontal, Zap } from 'lucide-react';
import { useAppStore } from '../../store/appStore';
import { DEFAULT_VALIDATION_RULES, getActiveValidationRules } from '../lib/validationRules';
import type { IValidationRules } from '../../entities/types';
import { Modal } from './Modal';

import { enabled, keys, ruleDifferences, sections, type Key } from '../lib/ruleGroups';

const icons = { limits: Gauge, powers: Zap, skills: Dices };

export function RuleEditor({ tabId }: { tabId: string | null }) {
  const scope = useSheetStores();
  const { t } = useTranslation();
  const uid = useId();
  const [help, setHelp] = useState<Key>();
  const tab = useSheetCharacters((s) => s.tabs.find((item) => item.id === tabId));
  const defaults = useAppStore((s) => s.validationRules);
  if (tabId !== null && !tab) return null;
  const rules = getActiveValidationRules(tab?.character.validationRules ?? defaults);
  const name = tab?.character.header.name || tab?.label;
  const diff = ruleDifferences(tab?.character.validationRules, defaults);
  const reset = tab ? getActiveValidationRules(defaults) : DEFAULT_VALIDATION_RULES;
  function apply(next: IValidationRules) {
    if (tabId !== null) scope.characters.getState().updateCharacter(tabId, { validationRules: next });
    else useAppStore.getState().setValidationRules(next);
  }
  return (
    <>
      <div className="cfg-summary">
        <SlidersHorizontal size={18} />
        <div>
          <b>{tab ? t('cfg.for', { name }) : t('cfg.defaults')}</b>
          <small>
            {tab
              ? diff.length
                ? t('cfg.changed', { list: diff.map((k) => t(`cfg.${k}`)).join(', ') })
                : t('cfg.same')
              : t('cfg.future')}
          </small>
        </div>
        <span>
          {t('menu.settings.activeRules', {
            active: keys.filter((key) => enabled(rules, key)).length,
            total: keys.length,
          })}
        </span>
      </div>
      {sections.map(({ title, keys: group }) => {
        const Icon = icons[title];
        return (
          <section key={title} className="cfg-group">
            <h3>
              <Icon size={16} />
              {t(`cfg.${title}`)}
            </h3>
            {group.map((key) => {
              const checked = enabled(rules, key);
              const label = t(`cfg.${key}`);
              return (
                <div key={key}>
                  <div className="cfg-rule">
                    <label htmlFor={uid + key}>{label}</label>
                    <button
                      type="button"
                      aria-label={t('cfg.help', { label })}
                      aria-expanded={help === key}
                      onClick={() => setHelp(help === key ? undefined : key)}
                    >
                      <CircleHelp size={15} />
                    </button>
                    <label className="desktop-settings__toggle">
                      <input
                        id={uid + key}
                        type="checkbox"
                        role="switch"
                        checked={checked}
                        onChange={() =>
                          apply({
                            ...rules,
                            [key]: !checked,
                            ...(key === 'enforceAbsentAbilityRestrictions'
                              ? { enforceSkillAbilityRequirements: !checked }
                              : {}),
                          })
                        }
                      />
                    </label>
                  </div>
                  {help === key && <p className="cfg-hint">{t(`cfg.hint.${key}`)}</p>}
                </div>
              );
            })}
          </section>
        );
      })}
      <footer className="cfg-footer">
        <Check size={14} />
        {t('cfg.auto')}
        <button
          type="button"
          disabled={Object.keys(reset).every(
            (key) => reset[key as keyof IValidationRules] === rules[key as keyof IValidationRules],
          )}
          onClick={() => apply({ ...reset })}
        >
          <RotateCcw size={15} />
          {t('cfg.reset')}
        </button>
      </footer>
    </>
  );
}

export function SheetRulesDialog({ tabId, close }: { tabId: string; close: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="cfg-quick">
      <Modal isOpen compact onClose={close} title={t('menu.validationRules')}>
        <div className="cfg-quick-body">
          <RuleEditor tabId={tabId} />
        </div>
      </Modal>
    </div>
  );
}
