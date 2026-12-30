import { useTranslation } from 'react-i18next';
import type { ICharacterPower } from '../../entities/types';
import { calcModifierCost, getPerRankModifierCost } from '../../shared/lib/mathEngine';
import { getAffectedRanks } from '../../shared/lib/componentRanks';
import { formatModifierOptionDetails } from '../../shared/lib/modifierPresentation';
import { createPDFLabels } from '../../services/pdf/pdfMessages';
import { buildPowerReferences } from './powerReference';
import { POWER_DEFS, MODIFIER_DEFS } from '../../entities/gameDataLoaders';

import type { PowerPricing, PricedPowerComponent } from '../../shared/lib/mathEngine';
import { Modal } from '../../shared/ui/Modal';

export type PriceDetail = { power: ICharacterPower; price: PowerPricing; unit?: 'PP' | 'EP' };

import { priceExpression } from './auditCosts';
export function PowerPrice({
  power,
  price,
  unit = 'PP',
  onClose,
  onEdit,
}: PriceDetail & { onClose: () => void; onEdit?: () => void }) {
  const { t, i18n } = useTranslation();
  const labels = createPDFLabels(i18n.language);

  function components(items: PricedPowerComponent[], source = power.components) {
    const refs = buildPowerReferences(source, POWER_DEFS, MODIFIER_DEFS, i18n.language);
    return items.map(({ componentId, effectId, breakdown: b, total }, index) => {
      const ref = refs[index];
      return (
        <div key={componentId} className="audit-component">
          <div className="audit-line">
            <strong>{ref.definition?.name ?? effectId}</strong>
            <b>
              {total} {unit}
            </b>
          </div>
          {b && (
            <>
              <small>
                {t('builder.base')} {b.base}
              </small>
              {ref.modifiers.map(({ applied, definition, baseAction }, j) => {
                if (!definition) return <small key={j}> · {applied.modifierId} (?)</small>;
                const perRank = definition.costType === 'per_rank';
                const value = perRank
                  ? getPerRankModifierCost(applied, definition, baseAction ?? ref.definition?.action)
                  : calcModifierCost(applied, definition);
                const affected = perRank && getAffectedRanks(applied);
                const details = [
                  applied.option ? labels(applied.option) : '',
                  ...formatModifierOptionDetails(applied, definition, i18n.language, labels),
                ].filter(Boolean);
                return (
                  <small key={j}>
                    {' '}
                    · {definition.name}
                    {details.length > 0 ? ` (${details.join(', ')})` : ''} {value >= 0 ? '+' : ''}
                    {value}
                    {perRank ? '/' + t('common.rank') : ''}
                    {affected ? ' (R1–' + affected + ')' : ''}
                  </small>
                );
              })}

              {b.rankGroups.map((r, i) => (
                <div key={i} className="audit-line">
                  <span>
                    R{r.fromRank}
                    {r.toRank !== r.fromRank ? '–' + r.toRank : ''}
                  </span>
                  <span>
                    {r.isFractional
                      ? '⌈' + r.rankCount + ' ÷ ' + r.ranksPerPP + '⌉'
                      : r.rankCount + ' × ' + r.costPerRank}{' '}
                    = {r.subtotal} {unit}
                  </span>
                </div>
              ))}
              {b.flatCost !== 0 && (
                <div className="audit-line">
                  {t('audit.flat')}
                  <span>
                    {b.flatCost > 0 ? '+' : ''}
                    {b.flatCost} {unit}
                  </span>
                </div>
              )}
              {b.rankCost + b.flatCost < 1 && <small>{t('audit.minimum')}</small>}
            </>
          )}
        </div>
      );
    });
  }
  return (
    <div className="sheet-audit price-dialog">
      <Modal isOpen compact title={power.name || t('powers.unnamed')} onClose={onClose}>
        <h3>{t('builder.mainEffect')}</h3>
        {components(price.components)}
        {power.baseDynamic && (
          <div className="audit-line">
            {t('rulesInfo.dynamic')}
            <b>+1 {unit}</b>
          </div>
        )}
        {price.alternateEffects.map((ae, i) => (
          <details key={ae.alternateEffectId}>
            <summary tabIndex={0}>
              {power.alternateEffects[i].name || t('audit.alternate')}{' '}
              {power.alternateEffects[i].dynamic && ' · ' + t('rulesInfo.dynamic')}
              <b>
                +{power.alternateEffects[i].dynamic ? 2 : 1} {unit}
              </b>
            </summary>
            <p>
              {t('audit.built')} · {ae.total} {unit}
            </p>
            {components(ae.components, power.alternateEffects[i].components)}
          </details>
        ))}
        {price.activationDiscount > 0 && (
          <div className="audit-line">
            {t('builder.activation')}
            <b>
              −{price.activationDiscount} {unit}
            </b>
          </div>
        )}
        {unit === 'PP' && price.removableDiscount > 0 && (
          <div className="audit-line">
            {t(`resources.removable.${power.removable}`)}
            <b>−{price.removableDiscount} PP</b>
          </div>
        )}
        {unit === 'PP' && price.removableDiscount > 0 && (
          <small>
            ⌈{price.adjustedArrayCost} ÷ 5⌉ × {power.removable === 'easily_removable' ? 2 : 1} ={' '}
            {price.removableDiscount} PP
          </small>
        )}
        <div className="audit-total audit-line">
          <span>{priceExpression(price, unit)} =</span>
          <strong>
            {unit === 'EP' ? price.equipmentTotal : price.total} {unit}
          </strong>
        </div>
        {onEdit && (
          <button type="button" className="audit-action" onClick={onEdit}>
            {t('common.edit')}
          </button>
        )}
      </Modal>
    </div>
  );
}
