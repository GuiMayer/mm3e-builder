import { useTranslation } from 'react-i18next';
import type { Dispatch, SetStateAction } from 'react';
import type { ICharacterPower } from '../../../entities/types';
import { Pencil, X, Shield } from 'lucide-react';
import { Button } from '../../../shared/ui/Button';
import { MobileFold } from './MobilePowerRail';
import type { useDescriptors } from '../hooks/useDescriptors';
interface Props {
  power: ICharacterPower;
  setPower: Dispatch<SetStateAction<ICharacterPower>>;
  descriptorEditor: ReturnType<typeof useDescriptors>;
  costUnit: 'PP' | 'EP';
  equipmentMode?: boolean;
  removableDiscount: number;
  mainCost: number;
  isMobile: boolean;
}
export function BuilderMetadata({
  power,
  setPower,
  descriptorEditor,
  costUnit,
  equipmentMode,
  removableDiscount,
  mainCost,
  isMobile,
}: Props) {
  const { t } = useTranslation();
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
  return (
    <MobileFold
      mobile={isMobile}
      label={
        <>
          <Pencil size={15} />
          <span>
            {power.name || t('builder.powerName')}
            <small>
              {[
                ...descriptors,
                power.activation
                  ? t(power.activation === 'move' ? 'rulesInfo.action.move' : 'rulesInfo.action.standard')
                  : t('builder.activation') + ': ' + t('builder.noActivation'),
              ].join(' · ')}
            </small>
          </span>
        </>
      }
    >
      <div className="builder-meta">
        {/* Power Name + Removable badge */}
        <div className="build-section">
          <label className="build-label">{t('builder.powerName')}</label>
          <div className="build-name-row">
            <input
              className="build-input"
              value={power.name}
              onChange={(e) => setPower((p) => ({ ...p, name: e.target.value }))}
              placeholder={t('builder.powerNamePlaceholder')}
            />
            <select
              className="build-input build-input--small"
              value={power.activation ?? ''}
              onChange={(e) =>
                setPower((current) => ({
                  ...current,
                  activation:
                    e.target.value === 'move' || e.target.value === 'standard' ? e.target.value : undefined,
                }))
              }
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
            {!equipmentMode &&
              (power.removable === 'removable' || power.removable === 'easily_removable') && (
                <span
                  className="build-removable-badge"
                  title={t(`builder.removable.${power.removable}_hint`)}
                  onClick={() => {
                    // Click cycles: removable → easily_removable → none
                    setPower((p) => ({
                      ...p,
                      removable: p.removable === 'removable' ? 'easily_removable' : 'none',
                    }));
                  }}
                >
                  <Shield size={12} />
                  {t(`builder.removable.${power.removable}`)}
                  <button
                    className="build-removable-badge-remove"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPower((p) => ({ ...p, removable: 'none' }));
                    }}
                    title={t('builder.removable.remove')}
                  >
                    <X size={10} />
                  </button>
                </span>
              )}
          </div>
          {!equipmentMode && removableDiscount > 0 && (
            <span className="build-removable-discount">
              −{removableDiscount} PP {t('builder.removable.from')} {mainCost} PP
            </span>
          )}
        </div>

        {/* Power Descriptors */}
        <div className="build-section">
          <label className="build-label">{t('builder.descriptors')}</label>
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
  );
}
