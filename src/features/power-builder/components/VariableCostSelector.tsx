import type { IVariableCostOption } from '../../../entities/types';
import type { TFunction } from 'i18next';

/* ================================================
   VariableCostSelector Component
   Allows selection of variable cost option for effects
   like Affliction, Illusion, Immunity, etc.
   ================================================ */

interface VariableCostSelectorProps {
  options: IVariableCostOption[];
  costType?: 'per_rank' | 'flat';
  selected: string | undefined;
  onChange: (optionName: string) => void;
  t: TFunction;
  name?: string;
  byRank?: boolean;
  onBuyRanks?: () => void;
}

export function VariableCostSelector({
  options,
  costType = 'per_rank',
  selected,
  onChange,
  t,
  name, byRank, onBuyRanks,
}: VariableCostSelectorProps) {
  return (
    <div className="variable-cost-selector">
      <label className="build-label">
        {t('builder.costOption')}
      </label>
      <div className="cost-options">
        {onBuyRanks && (
          <label className="cost-option-radio">
            <input className="app-radio" type="radio" name={name} checked={!!byRank} onChange={onBuyRanks} />
            <span className="cost-option-label">{t('builder.immunityByRank')}</span>
          </label>
        )}
        {options.map((opt) => (
          <label key={opt.name} className="cost-option-radio">
            <input
              className="app-radio"
              type="radio"
              name={name ?? 'variable-cost'}
              value={opt.name}
              checked={selected === opt.name}
              onChange={() => onChange(opt.name)}
            />
            <span className="cost-option-label">
              {opt.name}
            </span>
            <span className="cost-option-cost">
              {opt.cost} PP{costType === 'per_rank' ? '/rank' : ''}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
