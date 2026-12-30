import { useId, useState, type Dispatch, type RefObject, type SetStateAction } from 'react';
import { useTranslation } from 'react-i18next';
import { HelpCircle, Pencil, X } from 'lucide-react';
import type { ICharacterPower, IModifierDef } from '../../../entities/types';
import { MODIFIER_DEFS } from '../../../entities/gameDataLoaders';
import { useLocalizedData } from '../../../shared/hooks/useLocalizedData';
import { Button } from '../../../shared/ui/Button';
import { InfoDialog } from '../../../shared/ui/InfoDialog';
import { MobileFold } from './MobilePowerRail';
import type { useDescriptors } from '../hooks/useDescriptors';

type GlobalModifierId = 'activation' | 'removable';

interface Props {
  power: ICharacterPower;
  setPower: Dispatch<SetStateAction<ICharacterPower>>;
  descriptorEditor: ReturnType<typeof useDescriptors>;
  costUnit: 'PP' | 'EP';
  equipmentMode?: boolean;
  removableDiscount: number;
  adjustedArrayCost: number;
  isMobile: boolean;
  activationSelectRef?: RefObject<HTMLSelectElement | null>;
  removableSelectRef?: RefObject<HTMLSelectElement | null>;
  highlightedGlobal?: GlobalModifierId | null;
}

export function BuilderMetadata({
  power,
  setPower,
  descriptorEditor,
  costUnit,
  equipmentMode,
  removableDiscount,
  adjustedArrayCost,
  isMobile,
  activationSelectRef,
  removableSelectRef,
  highlightedGlobal,
}: Props) {
  const { t } = useTranslation();
  const powerNameId = useId();
  const descriptorsId = useId();
  const modifierDefs = useLocalizedData(MODIFIER_DEFS) as IModifierDef[];
  const [infoMod, setInfoMod] = useState<IModifierDef | null>(null);
  const {
    descriptors,
    selectedDescriptorIndex,
    selectDescriptor,
    removeDescriptor,
    descriptorInputRef,
    descriptorInput,
    setDescriptorInput,
    applyCurrentDescriptor,
    canApplyDescriptor,
  } = descriptorEditor;

  const openInfo = (id: GlobalModifierId) => {
    const def = modifierDefs.find((item) => item.id === id) ?? null;
    if (def) setInfoMod(def);
  };

  const handleActivationChange = (value: string) => {
    setPower((current) => ({
      ...current,
      activation: value === 'move' || value === 'standard' ? value : undefined,
    }));
  };

  const handleRemovableChange = (value: string) => {
    setPower((current) => ({
      ...current,
      removable: value === 'removable' || value === 'easily_removable' ? value : 'none',
    }));
  };

  const activationValue = power.activation ?? '';
  const removableValue =
    power.removable === 'removable' || power.removable === 'easily_removable'
      ? power.removable
      : 'none';

  const effectiveRemovableDiscount = Math.max(
    0,
    adjustedArrayCost - Math.max(1, adjustedArrayCost - removableDiscount),
  );

  const discountPill =
    !equipmentMode && effectiveRemovableDiscount > 0 ? (
      <span className="build-removable-discount">
        −{effectiveRemovableDiscount} PP {t('builder.removable.from')} {adjustedArrayCost} PP
      </span>
    ) : null;

  const activationInfoLabel = t('builder.powerModifierInfo', { name: t('builder.activation') });
  const removableInfoLabel = t('builder.powerModifierInfo', { name: t('builder.removable.label') });

  return (
    <>
      <MobileFold
        mobile={isMobile}
        label={
          <>
            <Pencil size={15} />
            <span>
              {power.name || t('builder.powerName')}
              <small>
                {descriptors.length > 0 ? descriptors.join(' · ') : t('builder.descriptors')}
              </small>
            </span>
          </>
        }
      >
        <div className="builder-meta">
          {/* Left column: Power Name + desktop Power Modifiers */}
          <div className="builder-meta-primary">
            <div className="build-section">
              <label className="build-label" htmlFor={powerNameId}>{t('builder.powerName')}</label>
              <div className="build-name-row">
                <input
                  id={powerNameId}
                  className="build-input"
                  value={power.name}
                  onChange={(e) => setPower((p) => ({ ...p, name: e.target.value }))}
                  placeholder={t('builder.powerNamePlaceholder')}
                />
              </div>
            </div>

            {!isMobile && (
              <div className="build-section">
                <span className="build-label">{t('builder.powerModifiers')}</span>
                <div
                  className={`build-power-modifiers-row${equipmentMode ? ' build-power-modifiers-row--single' : ''}`}
                >
                  <div
                    className={`build-global-select-wrap${highlightedGlobal === 'activation' ? ' build-global-highlight' : ''}`}
                  >
                    <select
                      ref={activationSelectRef}
                      className="build-input build-input--small"
                      value={activationValue}
                      onChange={(e) => handleActivationChange(e.target.value)}
                      aria-label={t('builder.activation')}
                    >
                      <option value="">
                        {t('builder.activation')}: {t('builder.noActivation')}
                      </option>
                      <option value="move">
                        {t('rulesInfo.action.move')} (−1 {costUnit})
                      </option>
                      <option value="standard">
                        {t('rulesInfo.action.standard')} (−2 {costUnit})
                      </option>
                    </select>
                    <button
                      type="button"
                      className="build-global-info-btn"
                      onClick={() => openInfo('activation')}
                      aria-label={activationInfoLabel}
                      title={activationInfoLabel}
                    >
                      <HelpCircle size={14} aria-hidden="true" />
                    </button>
                  </div>
                  {!equipmentMode && (
                    <div
                      className={`build-global-select-wrap${highlightedGlobal === 'removable' ? ' build-global-highlight' : ''}`}
                    >
                      <select
                        ref={removableSelectRef}
                        className="build-input build-input--small"
                        value={removableValue}
                        onChange={(e) => handleRemovableChange(e.target.value)}
                        aria-label={t('builder.removable.label')}
                      >
                        <option value="none">
                          {t('builder.removable.label')}: {t('builder.removable.none')}
                        </option>
                        <option value="removable">{t('builder.removable.optionRemovable')}</option>
                        <option value="easily_removable">
                          {t('builder.removable.optionEasilyRemovable')}
                        </option>
                      </select>
                      <button
                        type="button"
                        className="build-global-info-btn"
                        onClick={() => openInfo('removable')}
                        aria-label={removableInfoLabel}
                        title={removableInfoLabel}
                      >
                        <HelpCircle size={14} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
                {discountPill}
              </div>
            )}
          </div>

          {/* Power Descriptors */}
          <div className="build-section">
            <label className="build-label" htmlFor={descriptorsId}>{t('builder.descriptors')}</label>
            <div className="build-descriptor-tags">
              {descriptors.map((desc, idx) => (
                <div
                  key={`${desc}-${idx}`}
                  className={`build-descriptor-tag${selectedDescriptorIndex === idx ? ' build-descriptor-tag--selected' : ''}`}
                >
                  <button
                    type="button"
                    className="build-descriptor-tag-select"
                    onClick={() => selectDescriptor(idx)}
                    aria-pressed={selectedDescriptorIndex === idx}
                  >
                    {desc}
                  </button>
                  <button
                    type="button"
                    className="build-descriptor-tag-remove"
                    onClick={() => removeDescriptor(idx)}
                    title={t('builder.removeDescriptor')}
                    aria-label={`${t('builder.removeDescriptor')}: ${desc}`}
                  >
                    <X size={10} />
                  </button>
                </div>
              ))}
              <div className="build-descriptor-add">
                <input
                  id={descriptorsId}
                  ref={descriptorInputRef}
                  className="build-input"
                  value={descriptorInput}
                  onChange={(e) => setDescriptorInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                      e.preventDefault();
                      applyCurrentDescriptor();
                    }
                  }}
                  placeholder={t('builder.descriptorsPlaceholder')}
                  aria-label={t('builder.descriptors')}
                />
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={applyCurrentDescriptor}
                  disabled={!canApplyDescriptor}
                >
                  {selectedDescriptorIndex === null ? t('common.add') : t('common.edit')}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </MobileFold>

      {/* Mobile M1: always-visible power-wide flaw controls outside the fold */}
      {isMobile && (
        <div className="mobile-power-globals">
          <div
            className={`mobile-power-globals-grid${equipmentMode ? ' mobile-power-globals-grid--single' : ''}`}
          >
            <div
              className={`mobile-power-globals-field${highlightedGlobal === 'activation' ? ' build-global-highlight' : ''}`}
            >
              <div className="mobile-power-globals-label">
                <label htmlFor="mobile-power-activation">{t('builder.activation')}</label>
                <button
                  type="button"
                  className="build-global-info-btn"
                  onClick={() => openInfo('activation')}
                  aria-label={activationInfoLabel}
                  title={activationInfoLabel}
                >
                  <HelpCircle size={13} aria-hidden="true" />
                </button>
              </div>
              <select
                id="mobile-power-activation"
                ref={activationSelectRef}
                className="build-input"
                value={activationValue}
                onChange={(e) => handleActivationChange(e.target.value)}
              >
                <option value="">{t('builder.noActivation')}</option>
                <option value="move">
                  {t('rulesInfo.action.move')} (−1 {costUnit})
                </option>
                <option value="standard">
                  {t('rulesInfo.action.standard')} (−2 {costUnit})
                </option>
              </select>
            </div>
            {!equipmentMode && (
              <div
                className={`mobile-power-globals-field${highlightedGlobal === 'removable' ? ' build-global-highlight' : ''}`}
              >
                <div className="mobile-power-globals-label">
                  <label htmlFor="mobile-power-removable">{t('builder.removable.label')}</label>
                  <button
                    type="button"
                    className="build-global-info-btn"
                    onClick={() => openInfo('removable')}
                    aria-label={removableInfoLabel}
                    title={removableInfoLabel}
                  >
                    <HelpCircle size={13} aria-hidden="true" />
                  </button>
                </div>
                <select
                  id="mobile-power-removable"
                  ref={removableSelectRef}
                  className="build-input"
                  value={removableValue}
                  onChange={(e) => handleRemovableChange(e.target.value)}
                >
                  <option value="none">{t('builder.removable.none')}</option>
                  <option value="removable">{t('builder.removable.optionRemovableShort')}</option>
                  <option value="easily_removable">
                    {t('builder.removable.optionEasilyRemovableShort')}
                  </option>
                </select>
              </div>
            )}
          </div>
          {discountPill}
        </div>
      )}

      {infoMod && (
        <InfoDialog isOpen={true} title={infoMod.name} onClose={() => setInfoMod(null)}>
          <div className="build-global-mod-modal">
            <div className="build-global-mod-meta">
              <span className="build-global-mod-badge build-global-mod-badge--flaw">{t('palette.flaw')}</span>
              <span className="build-global-mod-badge">
                {infoMod.id === 'removable'
                  ? t('builder.removable.perFiveCost')
                  : infoMod.id === 'activation'
                    ? `−1 / −2 ${costUnit}`
                    : `${infoMod.costValue} ${costUnit}`}
              </span>
            </div>
            <p className="build-global-mod-desc">{infoMod.longDescription || infoMod.description}</p>
          </div>
        </InfoDialog>
      )}
    </>
  );
}
