import { AlertTriangle, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ICharacterPowerComponent, IModifierDef, IPowerEffect } from '../../../entities/types';
import { componentBaseAction, isAffectsOthersModifier, resolveModifierDefinition } from '../../../shared/lib/rulesCatalog';
import { ModifierDefinitionNotice } from '../../../shared/ui/ModifierDefinitionNotice';
import { modifierInstanceKey, removeComponentModifier, updateComponentModifier } from '../modifierInstances';
import type { ComponentEdit } from '../componentEditing';
import { ModifierParameterControls } from './ModifierParameterControls';

export interface ModifierEditorProps {
  allModDefs: IModifierDef[];
  genericModifierDefs: IModifierDef[];
  modifierIncompatibilities: Record<string, string[]>;
  onEditComponent: (id: string, edit: ComponentEdit, alternateId?: string) => void;
  costUnit?: 'PP' | 'EP';
}
interface Props extends ModifierEditorProps {
  comp: ICharacterPowerComponent;
  alternateId?: string;
  effectDef?: IPowerEffect;
  effectRanks: number;
}

export function AppliedModifiers(props: Props) {
  if (!props.effectDef) return null;
  return props.comp.modifiers.map((applied, index) => {
    const instanceKey = modifierInstanceKey(applied, index);
    return <AppliedModifier key={instanceKey} {...props} index={index} instanceKey={instanceKey} />;
  });
}

function AppliedModifier({
  comp,
  alternateId,
  effectDef,
  effectRanks,
  allModDefs,
  genericModifierDefs,
  modifierIncompatibilities,
  onEditComponent,
  costUnit,
  index,
  instanceKey,
}: Props & { index: number; instanceKey: string }) {
  const { t } = useTranslation();
  const applied = comp.modifiers[index];
  if (!effectDef) return null;
  const def = resolveModifierDefinition(applied, effectDef, genericModifierDefs).definition;
  if (!def) return null;
  const sameType = comp.modifiers.filter((modifier) => modifier.modifierId === applied.modifierId);
  const applicationNumber = sameType.length > 1 ? sameType.indexOf(applied) + 1 : undefined;
  const prefix = alternateId === undefined ? '' : alternateId + ':';
  const conflicts = modifierIncompatibilities[prefix + comp.id + ':' + applied.modifierId] ?? [];
  const hasIncompatibility = conflicts.length > 0;
  const change = (fields: Parameters<typeof updateComponentModifier>[2]) =>
    onEditComponent(comp.id, (row) => updateComponentModifier(row, instanceKey, fields), alternateId);
  const changeRanks = (ranks: number) => change({ ranks: Math.max(1, ranks) });
  const changeOption = (option: string) => change({ option });
  const changeOptions = (options: Record<string, boolean | number | string>) => change({ options });
  return (
    <div
      className={`applied-mod ${def.category === 'flaw' ? 'applied-mod--flaw' : ''} ${!alternateId && applied.isPowerSpecific ? 'applied-mod--specific' : ''} ${hasIncompatibility ? 'applied-mod--incompatible' : ''}`}
    >
      <span className="applied-mod-name">
        {def.name}
        <ModifierDefinitionNotice effectId={comp.effectId} modifierId={def.id} />
        {applicationNumber && <small className="applied-mod-instance-number"> #{applicationNumber}</small>}
      </span>
      <ModifierParameterControls
        applied={applied}
        definition={def}
        applicationNumber={applicationNumber}
        effectRanks={effectRanks}
        effectAction={componentBaseAction(effectDef, comp)}
        costUnit={costUnit}
        onRanksChange={(value) => changeRanks(value)}
        onOptionsChange={(options) => changeOptions(options)}
      />
      {def.options && def.options.length > 0 && (
        <>
          <select
            className="applied-mod-option"
            value={applied.option ?? ''}
            onChange={(e) => changeOption(e.target.value)}
            aria-label={`${def.name}: ${t('builder.optionsHeading')}`}
          >
            <option value="">{t('builder.selectOption')}</option>
            {def.options.map((opt) => (
              <option key={opt.label} value={opt.label}>
                {(opt as { label: string; displayLabel?: string }).displayLabel ?? opt.label}
              </option>
            ))}
          </select>
          {def.id === 'area' && applied.option === 'Perception' && (
            <label className="applied-mod-check">
              <input
                className="app-checkbox"
                type="checkbox"
                checked={applied.options?.alreadySenseDependent === true || applied.options?.includesSenseDependent === false}
                onChange={(e) => {
                  const rest = { ...applied.options };
                  delete rest.includesSenseDependent;
                  changeOptions({ ...rest, alreadySenseDependent: e.target.checked });
                }}
              />{' '}
              {t('builder.alreadySenseDependent')}
            </label>
          )}
        </>
      )}
      {def.id === 'affects_objects' && (
        <label className="applied-mod-checkbox">
          <input
            className="app-checkbox"
            type="checkbox"
            checked={applied.options?.affectsOnlyObjects === true}
            onChange={(e) =>
              changeOptions({
                ...applied.options,
                affectsOnlyObjects: e.target.checked,
              })
            }
          />
          {t('builder.affectsOnlyObjects')}
        </label>
      )}
      {isAffectsOthersModifier(def.id) && (
        <label className="applied-mod-checkbox">
          <input
            className="app-checkbox"
            type="checkbox"
            checked={applied.options?.affectsOnlyOthers === true}
            onChange={(e) =>
              changeOptions({
                ...applied.options,
                affectsOnlyOthers: e.target.checked,
              })
            }
          />
          {t('builder.affectsOnlyOthers')}
        </label>
      )}
      {def.id === 'attack_insubstantial' && (
        <label className="applied-mod-checkbox">
          <input
            className="app-checkbox"
            type="checkbox"
            checked={applied.options?.attackIncludesSelf === true}
            onChange={(e) =>
              changeOptions({
                ...applied.options,
                attackIncludesSelf: e.target.checked,
              })
            }
          />
          {t('builder.attackIncludesSelf')}
        </label>
      )}
      {(def.id === 'side_effect' || def.id === 'side_effect_luck') && (
        <label className="applied-mod-checkbox">
          <input
            className="app-checkbox"
            type="checkbox"
            checked={applied.options?.sideEffectAlways === true}
            onChange={(e) =>
              changeOptions({
                ...applied.options,
                sideEffectAlways: e.target.checked,
              })
            }
          />
          {t('builder.sideEffectAlways')}
        </label>
      )}
      {def.id === 'alternate_resistance' && (
        <select
          className="applied-mod-subtype"
          value={(applied.options?.alternateResistanceCost as string) ?? 'equal'}
          onChange={(e) =>
            changeOptions({
              ...applied.options,
              alternateResistanceCost: e.target.value,
            })
          }
          aria-label={`${def.name}: ${t('builder.alternateResistanceEqual')}`}
        >
          <option value="equal">{t('builder.alternateResistanceEqual')}</option>
          <option value="advantageous">{t('builder.alternateResistanceAdvantageous')}</option>
        </select>
      )}
      {(def.id === 'reaction' || def.id === 'triggered' || def.id === 'reaction_insubstantial') && (
        <input
          className="applied-mod-option"
          value={(applied.options?.trigger as string) ?? ''}
          onChange={(e) =>
            changeOptions({
              ...applied.options,
              trigger: e.target.value,
            })
          }
          placeholder={t('builder.triggerPlaceholder')}
          aria-label={t('builder.trigger')}
        />
      )}
      {hasIncompatibility && (
        <span
          className="applied-mod-incompatible-warning"
          title={`${t('builder.incompatibleWith')}: ${conflicts.map((id) => allModDefs.find((d) => d.id === id)?.name || id).join(', ')}`}
        >
          <AlertTriangle size={14} />
        </span>
      )}
      <button
        className="applied-mod-remove"
        aria-label={`${t('common.remove')}: ${def.name}${applicationNumber ? ` (#${applicationNumber})` : ''}`}
        onClick={() =>
          onEditComponent(comp.id, (row) => removeComponentModifier(row, instanceKey), alternateId)
        }
      >
        <X size={12} />
      </button>
    </div>
  );
}
