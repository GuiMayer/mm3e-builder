import { useTranslation } from 'react-i18next';
import type { Dispatch, SetStateAction, ReactNode } from 'react';
import type { ICharacterPower, IPowerEffect } from '../../../entities/types';
import { CircleCheck, AlertTriangle, ChevronUp } from 'lucide-react';
import type { usePowerCostCalculation } from '../hooks/usePowerCostCalculation';
import { ModifierDrawerFAB } from './ModifierDrawerFAB';
interface Props {
  power: ICharacterPower;
  powerDefs: IPowerEffect[];
  costs: ReturnType<typeof usePowerCostCalculation>;
  costUnit: 'PP' | 'EP';
  showCost: boolean;
  setShowCost: Dispatch<SetStateAction<boolean>>;
  hasWarnings: boolean;
  isMobile: boolean;
  isHQEffect: boolean;
  structured: boolean;
  hasEffect: boolean;
  equipmentMode?: boolean;
  saveError?: string | null;
  variable: boolean;
  fabContextLabel?: string;
  onOpenModifiers: () => void;
  children: ReactNode;
}
export function BuilderFooter({
  power,
  powerDefs,
  costs,
  costUnit,
  showCost,
  setShowCost,
  hasWarnings,
  isMobile,
  isHQEffect,
  structured,
  hasEffect,
  equipmentMode,
  saveError,
  variable,
  fabContextLabel,
  onOpenModifiers,
  children,
}: Props) {
  const { t } = useTranslation();
  const {
    componentCosts,
    mainCost,
    totalCost,
    equipmentEPCost,
    aeCosts,
    aeValidations,
    arrayCost,
    activationDiscount,
    removableDiscount,
  } = costs;
  return (
    <div className="builder-footer" data-expanded={showCost || undefined}>
      {isMobile && saveError && (
        <div role="alert" className="pl-violation-banner">
          {t(saveError)}
        </div>
      )}
      {isMobile && (
        <div className="mobile-cost-bar">
          <button
            type="button"
            aria-expanded={showCost}
            className="mobile-price"
            onClick={() => setShowCost((prev) => !prev)}
          >
            <span>
              {isHQEffect ? t('resources.hq.budgetLabel') : t('builder.total')}
              <strong>
                {hasEffect ? (equipmentMode ? equipmentEPCost : totalCost) + ' ' + costUnit : '—'}
              </strong>
            </span>
            {hasWarnings && <AlertTriangle size={16} color="var(--c-warning)" />}
            <ChevronUp size={16} />
          </button>
          <ModifierDrawerFAB onClick={onOpenModifiers} contextLabel={fabContextLabel} />
        </div>
      )}
      <div className="builder-cost-details">
        <div className="cost-breakdown">
          {structured && hasEffect && (
            <>
              <span className="cost-comp-item">
                {t('builder.baseEffect')}{' '}
                <b>
                  {componentCosts[0]?.total} {costUnit}
                </b>
              </span>
              {componentCosts.length > 1 && (
                <span className="cost-comp-item">
                  {t(variable ? 'builder.component' : 'builder.addLinkedEffect')}
                  <b>
                    {mainCost - componentCosts[0].total} {costUnit}
                  </b>
                </span>
              )}
            </>
          )}
          {!structured &&
            power.components.map((comp, idx) => {
              const effectDef = powerDefs.find((d) => d.id === comp.effectId);
              const costInfo = componentCosts[idx];
              if (!effectDef || !costInfo.breakdown) return null;
              return (
                <span key={comp.id} className="cost-comp-item">
                  <span className="cost-comp-name">{effectDef.name}</span>
                  <span className="cost-comp-val">
                    {costInfo.total} {costUnit}
                  </span>
                </span>
              );
            })}
          {!structured &&
            power.alternateEffects.map((ae, aeIdx) => {
              const cost = aeCosts[aeIdx] ?? 0;
              const valid = aeValidations[aeIdx]?.valid ?? true;
              if (!ae.components.some((c) => c.effectId)) return null;
              return (
                <span key={ae.id} className="cost-comp-item">
                  <span className="cost-comp-name">↪ {ae.name || 'AE'}</span>
                  <span className={`cost-comp-val ${valid ? '' : 'cost-comp-val--invalid'}`}>
                    {cost} {costUnit}{' '}
                    {valid ? (
                      <CircleCheck size={13} aria-hidden="true" />
                    ) : (
                      <AlertTriangle size={13} aria-hidden="true" />
                    )}
                  </span>
                </span>
              );
            })}
          {power.alternateEffects.length > 0 && (
            <span className="cost-comp-item">
              <span className="cost-comp-name">{t('builder.arrayCost')}</span>
              <span className="cost-comp-val">
                {arrayCost - mainCost} {costUnit}
              </span>
            </span>
          )}
          {activationDiscount > 0 && (
            <span className="cost-comp-item">
              <span className="cost-comp-name">{t('builder.activation')}</span>
              <span className="cost-comp-val">
                −{activationDiscount} {costUnit}
              </span>
            </span>
          )}
        </div>
        <div className="cost-total">
          {!equipmentMode && removableDiscount > 0 && (
            <span className="cost-removable-line">
              {t(`builder.removable.${power.removable ?? 'none'}`)} −{removableDiscount} PP
            </span>
          )}
          <span className="cost-total-label">
            {isHQEffect
              ? t('resources.hq.budgetLabel')
              : equipmentMode
                ? t('builder.totalEP')
                : t('builder.total') + ':'}
          </span>
          <span className="cost-total-value">
            {hasEffect ? (equipmentMode ? equipmentEPCost : totalCost) + ' ' + costUnit : '—'}
          </span>
        </div>
        {children}
      </div>
    </div>
  );
}
