import { useContext, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import type { PlayCheck } from '../../shared/lib/playConditions';
import { PlayContext, usePlayCheck } from './playContext';
import { Modal } from '../../shared/ui/Modal';

export function PlayValue({ base, check, children, signed, active = 0, manual = 0 }: {
  base: number; check: PlayCheck; children: ReactNode; signed?: boolean; active?: number; manual?: number;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { effects } = useContext(PlayContext);
  const result = usePlayCheck(base, check);
  if (!result.reasons.length) return children;
  const format = (n: number) => signed && n >= 0 ? '+' + n : String(n);
  const reasons = result.reasons.map(id => t(`conditions.${id}`)).join(' · ');
  const isActive = check.key === 'dodge' || check.key === 'parry';
  const activeTotal = effects.activeDefense(base) + active;
  const prior = base + (isActive ? active : manual);
  const checkOnly = isActive && prior === activeTotal;
  const value = isActive ? activeTotal : result.value + manual;
  const label = checkOnly ? t('play.check') + ': ' + format(result.value + manual) : format(prior) + ' → ' + format(value);
  return <>
    <button type="button" className="play-value" title={reasons} aria-label={label + ' · ' + reasons}
      onClick={event => { event.stopPropagation(); setOpen(true); }}>
      {!checkOnly && <span>{format(prior)} →</span>} {format(value)}
    </button>
    {open && createPortal(<Modal isOpen compact title={t('conditions.title')} onClose={() => setOpen(false)}>
      <div className="play-explanation">
        <p>{t('play.before')} <b>{format(base)}</b></p>
        <p>{reasons} <b>{result.value - base}</b></p>
        {isActive && <p>{t('play.activeDefense')} <b>{format(activeTotal)}</b></p>}
        {!!manual && <p>{t('traits.circumstance')} <b>{manual}</b></p>}
        <p>{t('play.check')} <b>{format(result.value + manual)}</b></p>
      </div>
    </Modal>, document.body)}
  </>;
}
