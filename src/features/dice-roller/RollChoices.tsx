import { useId, useRef, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import type { ICharacterAdvantage } from '../../entities/types';
import { memoryBonus, memoryChoices } from '../../shared/lib/skillEligibility';
import { D20Icon } from './D20Icon';
import { RollButton } from './RollButton';

export function RollChoices({ choices, name }: { choices: ComponentProps<typeof RollButton>[]; name: string }) {
  const { t } = useTranslation();
  const id = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  if (!choices.length) return null;
  if (choices.length === 1) return <RollButton {...choices[0]} />;
  return <><button ref={triggerRef} type="button" className="roll-button" popoverTarget={id} aria-label={t('dice.choose', { name })} title={t('dice.choose', { name })}><D20Icon /></button><div ref={listRef} id={id} popover="auto" className="roll-choices-list" aria-label={t('dice.choose', { name })}><strong>{t('dice.choose', { name })}</strong>{choices.map((choice, index) => <RollButton key={index} {...choice} showLabel onRoll={() => { listRef.current?.hidePopover(); triggerRef.current?.focus(); }} />)}</div></>;
}

type MemoryProps = ComponentProps<typeof RollButton> & {
  advantages: ICharacterAdvantage[];
  context?: 'expertise' | 'int' | 'resistance';
};

// Add the circumstance after the normal check calculation, only for this roll.
export function MemoryRollButton({ context, advantages, ...base }: MemoryProps) {
  const { t } = useTranslation();
  const options = memoryChoices(advantages, context);
  if (!options.length) return <RollButton {...base} />;
  const normal = { ...base, label: base.label + ' · ' + t('memory.normal') };
  const choices = options.map(key => {
    const bonus = memoryBonus(key);
    const purpose = t(`memory.${key}`);
    return {
      ...base, label: base.label + ' · ' + purpose, warning: undefined,
      manual: (base.manual ?? 0) + bonus,
      breakdown: [...(base.breakdown ?? []), purpose],
    };
  });
  return <RollChoices name={base.label} choices={[normal, ...choices]} />;
}
