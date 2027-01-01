import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '../../shared/ui/Button';
import { Modal } from '../../shared/ui/Modal';
import { usePlayCheck } from '../sheet-core/playContext';
import type { PlayCheck } from '../../shared/lib/playConditions';
import { useTranslation } from 'react-i18next';
import { useCharactersStore } from '../../store/charactersStore';
import { useRollSession } from './rollSessionStore';
import { D20Icon } from './D20Icon';

interface Props {
  bonus: number;
  check?: PlayCheck;
  manual?: number;
  warning?: string;
  label: string;
  section: string;
  detail?: string;
  breakdown?: string[];
  routine?: boolean;
  showLabel?: boolean;
  onRoll?: () => void;
}

export function RollButton({ warning, bonus: base, check, manual = 0, label, section, detail, breakdown, routine = false, showLabel = false, onRoll }: Props) {
  const { t } = useTranslation();
  const [confirmOwner, confirm] = useState<string>();
  const owner = useCharactersStore(state => state.activeCharacterId);
  const { value, reasons, blocked, blockReason } = usePlayCheck(base, check);
  const bonus = value + manual;
  const condition = reasons.map(id => t(`conditions.${id}`)).join(' · ');
  const blockedTitle = blockReason === 'debilitatedFgt' ? t('conditions.debilitated') : t('conditions.stunned');
  const blockedBody = blockReason === 'debilitatedFgt' ? t('play.debilitatedCloseAttack') : t('conditions.summary.stunned');
  const hasCharacter = useCharactersStore(state => state.tabs.some(tab => tab.id === state.activeCharacterId));
  const signedBonus = bonus < 0 ? `− ${Math.abs(bonus)}` : `+ ${bonus}`;
  const description = [t(routine ? 'dice.routineNamed' : 'dice.rollNamed', { name: label, bonus: signedBonus }), warning, blocked ? blockedTitle : undefined].filter(Boolean).join(' · ');
  function roll() {
      const state = useCharactersStore.getState();
      const tab = state.tabs.find(value => value.id === state.activeCharacterId);
      if (!tab || tab.id !== owner) return;
      useRollSession.getState().roll({ bonus, mode: routine ? 'routine' : 'd20', source: {
        characterId: tab.id, characterName: tab.character.header.name || t('tabs.unnamed'), section, label, detail, breakdown: condition ? [...(breakdown ?? []), condition + " " + (value - base)] : breakdown,
      } });
      onRoll?.();
  }
  return <><button type="button" data-action-warning={blocked || undefined} className={`roll-button${showLabel ? ' roll-button--label' : ''}`} disabled={!hasCharacter || !Number.isSafeInteger(bonus) || !Number.isSafeInteger(bonus + 20)} title={description} aria-label={description}
    onClick={event => {
      event.stopPropagation();
      if (blocked && owner) confirm(owner);
      else roll();
    }}>
    {routine ? <span className="roll-routine-icon">10</span> : <D20Icon size={20} />}
    {showLabel && <span>{label}{warning && <small className="roll-training-warning"> · {warning}</small>}</span>}
  </button>
  {blocked && owner && confirmOwner === owner && createPortal(
    <Modal isOpen compact title={blockedTitle} onClose={() => confirm(undefined)}>
      <p>{blockedBody}</p>
      <div className="play-confirm">
        <Button variant="secondary" size="md" onClick={() => confirm(undefined)}>{t('common.cancel')}</Button>
        <Button variant="primary" size="md" onClick={() => { confirm(undefined); roll(); }}>{t('play.anyway')}</Button>
      </div>
    </Modal>, document.body)}
  </>;
}
