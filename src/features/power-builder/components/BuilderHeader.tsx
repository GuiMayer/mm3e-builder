import { useTranslation } from 'react-i18next';
import type { ICharacterPower } from '../../../entities/types';
import { X, Save, Zap } from 'lucide-react';

interface Props {
  titleId: string;
  variableContext?: { name: string; budget: number; onApply?: (power: ICharacterPower) => boolean };
  hasEffect: boolean;
  totalCost: number;
  handleSave: (apply?: boolean) => Promise<void>;
  requestClose: () => Promise<void>;
}
export function BuilderHeader({
  titleId,
  variableContext,
  hasEffect,
  totalCost,
  handleSave,
  requestClose,
}: Props) {
  const { t } = useTranslation();

  return (
    <div className="builder-topbar">
      <h2 id={titleId} className="builder-topbar-title">
        <Zap size={18} />{' '}
        {variableContext
          ? t('variableReserve.editTitle', { name: variableContext.name })
          : t('builder.title')}
      </h2>
      <div className="builder-topbar-actions">
        <button
          className="builder-action-btn builder-save-btn"
          onClick={() => void handleSave()}
          disabled={!hasEffect}
        >
          <Save size={14} /> {t('builder.save')}
        </button>
        {variableContext?.onApply && (
          <button
            type="button"
            className="builder-action-btn builder-save-btn"
            onClick={() => void handleSave(true)}
            disabled={!hasEffect || totalCost > variableContext.budget}
          >
            {t('variableReserve.saveAndApply')}
          </button>
        )}
        {!hasEffect && <span className="builder-save-hint">{t('builder.selectEffectToSave')}</span>}
        <button className="builder-action-btn builder-close-btn" onClick={requestClose}>
          <X size={14} /> {t('builder.close')}
        </button>
      </div>
    </div>
  );
}
