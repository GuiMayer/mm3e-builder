import { ModifierDropzone } from './ModifierDropzone';
import { useTranslation } from 'react-i18next';
import type { IAppliedModifier, ICharacter, ICharacterPowerComponent, IPowerEffect } from '../../../entities/types';
import { Info, X } from 'lucide-react';
import { MobileFold } from './MobilePowerRail';
import type { usePowerCostCalculation } from '../hooks/usePowerCostCalculation';
import { AppliedModifiers, type ModifierEditorProps } from './AppliedModifiers';
import {
  getCharacterStrength,
  getComponentEffectRanks,
  getFixedPackageRanks,
} from '../../../shared/lib/componentRanks';
import { PowerLibraryButton } from '../../power-library/PowerLibraryButton';
import type { PowerLibraryTarget } from '../../power-library/types';
import { EffectCombobox } from '../../../shared/ui/EffectCombobox';
import { NumberInput } from '../../../shared/ui/NumberInput';
import { EnhancedTargetEditor } from './EnhancedTargetEditor';
import { VariableCostSelector } from './VariableCostSelector';
import { ConfigurableFieldSelector } from './ConfigurableFieldSelector';
import { AttackSkillEditor } from './AttackSkillEditor';
import { AfflictionConditionsEditor } from './AfflictionConditionsEditor';
import { SenseTraitsEditor } from './SenseTraitsEditor';
import { EffectReference } from './EffectReference';

interface Props {
  comp: ICharacterPowerComponent;
  idx: number;
  attackProfiles: ReturnType<typeof usePowerCostCalculation>['attackProfiles'];
  costInfo: ReturnType<typeof usePowerCostCalculation>['componentCosts'][number];
  costUnit: 'PP' | 'EP';
  character: ICharacter;
  powerDefs: IPowerEffect[];
  modifierEditor: ModifierEditorProps;
  isActive: boolean;
  isMobile: boolean;
  activeId: string | null;
  reviewAssociation: boolean;
  hasAlternates: boolean;
  canRemove: boolean;
  variable: boolean;
  setLibraryTarget: (target: PowerLibraryTarget) => void;
  setEffectModalPower: (effect: IPowerEffect) => void;
  onSelect: () => void;
  onRemove: () => void;
  onUpdate: (fields: Partial<ICharacterPowerComponent>) => void;
}

function clampModifierAffectedRanks(
  modifiers: IAppliedModifier[],
  nextRanks: number,
): IAppliedModifier[] {
  let changed = false;
  const updated = modifiers.map((modifier) => {
    const optionAffected =
      modifier.options?.affectedRanks !== undefined &&
      Number(modifier.options.affectedRanks) >= nextRanks;
    const directAffected =
      modifier.affectedRanks !== undefined && modifier.affectedRanks >= nextRanks;
    if (!optionAffected && !directAffected) return modifier;
    changed = true;
    const next: IAppliedModifier = { ...modifier };
    if (directAffected) delete next.affectedRanks;
    if (optionAffected && modifier.options) {
      const rest = { ...modifier.options };
      delete rest.affectedRanks;
      next.options = rest;
    }
    return next;
  });
  return changed ? updated : modifiers;
}

export function MainEffectCard({
  comp,
  idx,
  costInfo,
  attackProfiles,
  costUnit,
  character,
  powerDefs,
  modifierEditor,
  isActive,
  isMobile,
  activeId,
  reviewAssociation,
  hasAlternates,
  canRemove,
  variable,
  setLibraryTarget,
  setEffectModalPower,
  onSelect,
  onRemove,
  onUpdate,
}: Props) {
  const { t } = useTranslation();
  const effectDef = powerDefs.find((d) => d.id === comp.effectId);
  const packageRanks = getFixedPackageRanks(effectDef, comp.variableCostOption);
  return (
    <div className={`component-card ${isActive ? 'component-card--active' : ''}`} onClick={() => onSelect()}>
      {/* Component header */}
      <div className="component-header">
        <span className="component-label">
          {idx === 0
            ? hasAlternates
              ? t('builder.baseEffect')
              : t('builder.mainEffect')
            : t(comp.independentEffect ? 'builder.independentEffect' : 'builder.linkedComponent', { n: idx + 1 })}
        </span>
        <PowerLibraryButton
          targetLabel={idx === 0 ? t('builder.baseEffect') : t(comp.independentEffect ? 'builder.independentEffect' : 'builder.linkedComponent', { n: idx + 1 })}
          label={
            variable && idx === 0
              ? t('variableReserve.library')
              : isMobile
                ? t('nav.powerLibraryCompact')
                : undefined
          }
          onClick={() => setLibraryTarget({ kind: 'component', componentId: comp.id })}
        />
        {costInfo.total > 0 && (
          <span className="component-cost">
            {costInfo.total} {costUnit}
          </span>
        )}
        {canRemove && (
          <button
            className="component-remove"
            onClick={(e) => {
              e.stopPropagation();
              onRemove();
            }}
            title={t('builder.removeComponent')}
          >
            <X size={12} />
          </button>
        )}
      </div>

      <div className={`build-effect-layout ${effectDef ? 'build-effect-layout--with-reference' : ''}`}>
        <div className="build-effect-controls">
          {/* Effect selector with search */}
          <div className="build-row build-effect-selector-row" style={{ alignItems: 'flex-end' }}>
            <div className="build-section build-section--flex">
              <EffectCombobox
                value={comp.effectId}
                onChange={(effectId) =>
                  onUpdate({
                    effectId,
                    immunityByRank: undefined,
                    independentEffect: undefined,
                    ranks: 1,
                    variableCostOption: undefined,
                    enhancedTarget: undefined,
                    fieldValues: {},
                    senseTraits: effectId === 'senses' ? [] : undefined,
                  })
                }
                allEffects={powerDefs}
                t={t}
                onInfo={(e) => setEffectModalPower(e)}
              />
            </div>
            <div className="build-section">
              <label className="build-label">{t('builder.ranks')}</label>
              <NumberInput
                variant="small"
                className="build-input build-input--small"
                aria-label={t('builder.ranks')}
                value={packageRanks ?? comp.ranks}
                onChange={(value) => {
                  const nextRanks = Math.max(1, value);
                  onUpdate({
                    ranks: nextRanks,
                    modifiers: clampModifierAffectedRanks(comp.modifiers, nextRanks),
                  });
                }}
                onClick={(e) => e.stopPropagation()}
                min={1}
                disabled={(effectDef?.variableCost?.costType === 'flat' && !(comp.effectId === 'immunity' && comp.immunityByRank && !comp.variableCostOption)) || (comp.effectId === 'senses' && !!comp.senseTraits?.length)}
              />
            </div>
          </div>

          {comp.effectId === 'enhanced-trait' && (
            <EnhancedTargetEditor
              reviewAssociation={reviewAssociation}
              component={comp}
              character={character}
              onChange={(update) => onUpdate(update)}
            />
          )}
          {effectDef?.variableCost && comp.effectId !== 'enhanced-trait' && (
            <div onClick={(e) => e.stopPropagation()}>
              <VariableCostSelector
                options={effectDef.variableCost.options}
                costType={effectDef.variableCost.costType}
                selected={comp.variableCostOption}
                byRank={comp.immunityByRank && !comp.variableCostOption}
                onBuyRanks={comp.effectId === 'immunity' ? () => onUpdate({ immunityByRank: true, variableCostOption: undefined, ranks: packageRanks ?? Math.max(1, comp.ranks) }) : undefined}
                onChange={(optionName) =>
                  onUpdate({
                    variableCostOption: optionName,
                    ...(effectDef.variableCost?.costType === 'flat' ? { ranks: 1, immunityByRank: undefined } : {}),
                  })
                }
                t={t}
                name={`variable-cost-${comp.id}`}
              />
            </div>
          )}

          {effectDef?.configurableFields && effectDef.configurableFields.length > 0 && (
            <div onClick={(e) => e.stopPropagation()}>
              <ConfigurableFieldSelector
                fields={effectDef.configurableFields}
                values={comp.fieldValues || {}}
                onChange={(fieldId, value) =>
                  onUpdate({
                    fieldValues: { ...(comp.fieldValues || {}), [fieldId]: value },
                  })
                }
                t={t}
              />
            </div>
          )}
          <AttackSkillEditor
            component={comp}
            character={character}
            profiles={attackProfiles}
            onChange={(fieldValues) => onUpdate({ fieldValues })}
          />
          {comp.effectId === 'affliction' && (
            <AfflictionConditionsEditor
              component={comp}
              onChange={(fieldValues) => onUpdate({ fieldValues })}
            />
          )}
          {comp.effectId === 'senses' && comp.senseTraits !== undefined && (
            <SenseTraitsEditor
              traits={comp.senseTraits} storedRanks={comp.ranks}
              onChange={(senseTraits, nextRanks) => {
                onUpdate({
                  senseTraits,
                  ranks: nextRanks,
                  modifiers: clampModifierAffectedRanks(comp.modifiers, Math.max(1, nextRanks)),
                });
              }}
            />
          )}

          {/* Modifier dropzone */}
          <div className="build-section" onClick={(e) => e.stopPropagation()}>
            <label className="build-label">
              {t(isMobile ? 'builder.modifierPanel' : 'builder.modifiers')}
            </label>

            <ModifierDropzone
              componentId={comp.id}
              effectId={comp.effectId}
              label={effectDef?.name ?? t('builder.mainEffect')}
            >
              {comp.modifiers.length === 0 && !activeId && (
                <span className="dropzone-placeholder">
                  {t(comp.effectId ? 'builder.dropHere' : 'builder.chooseEffectForModifiers')}
                </span>
              )}
              <AppliedModifiers
                comp={comp}
                effectDef={effectDef}
                effectRanks={Math.max(
                  1,
                  packageRanks ?? getComponentEffectRanks(comp, getCharacterStrength(character)),
                )}
                {...modifierEditor}
                costUnit={costUnit}
              />
            </ModifierDropzone>
          </div>

          {/* Cost breakdown for this component */}
          {costInfo.breakdown && costInfo.total > 0 && (
            <div className="component-breakdown">
              {costInfo.breakdown.rankGroups.map((group, groupIndex) => (
                <span
                  key={`${group.fromRank}-${group.toRank}`}
                  className={group.isFractional ? 'fractional-cost-line' : undefined}
                >
                  {effectDef?.variableCost?.costType === 'flat'
                    ? `${costInfo.breakdown?.selectedVariableCost ?? effectDef?.name ?? comp.effectId}: `
                    : `R${group.fromRank}${group.toRank > group.fromRank ? `–${group.toRank}` : ''}: `}
                  {group.isFractional ? (
                    <>
                      <span className="fractional-cost-badge">
                        1 {costUnit} / {group.ranksPerPP} {t('common.ranks')}
                      </span>{' '}
                      × {group.rankCount} = {group.subtotal} {costUnit}
                    </>
                  ) : (
                    <>
                      {group.costPerRank} {costUnit}/{t('common.rank')} × {group.rankCount} = {group.subtotal} {costUnit}
                    </>
                  )}
                  {groupIndex < costInfo.breakdown!.rankGroups.length - 1 ? ' + ' : ''}
                </span>
              ))}
              {costInfo.breakdown.flatCost !== 0 && (
                <span>
                  {costInfo.breakdown.rankGroups.length > 0 ? ' + ' : ''}
                  {costInfo.breakdown.flatCost} {t('common.flat')}
                </span>
              )}
              {(costInfo.breakdown.rankGroups.length !== 1 ||
                costInfo.breakdown.flatCost !== 0 ||
                costInfo.breakdown.total !== costInfo.breakdown.rankCost) && (
                <span>
                  {' = '}
                  <strong>
                    {costInfo.breakdown.total} {costUnit}
                  </strong>
                </span>
              )}
            </div>
          )}
        </div>
        {effectDef && (
          <MobileFold
            mobile={isMobile}
            label={
              <>
                <Info size={15} />
                {t('builder.effectReference')}
              </>
            }
          >
            <EffectReference effect={effectDef} component={comp} t={t} />
          </MobileFold>
        )}
      </div>
    </div>
  );
}
