import type { IConfigurableField } from '../../../entities/types';
import type { TFunction } from 'i18next';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import './configurableFields.css';

/* ================================================
   ConfigurableFieldSelector Component
   Renders UI controls for configurable power fields
   (resistance type, sense medium, descriptor, etc.)
   ================================================ */

interface ConfigurableFieldSelectorProps {
  fields: IConfigurableField[];
  values: Record<string, string | string[]>;
  onChange: (fieldId: string, value: string | string[]) => void;
  t: TFunction;
}

export function ConfigurableFieldSelector({
  fields,
  values,
  onChange,
  t,
}: ConfigurableFieldSelectorProps) {
  const { i18n } = useTranslation();
  const instanceId = useId();
  const language = i18n.resolvedLanguage ?? i18n.language;

  if (!fields || fields.length === 0) {
    return null;
  }

  return (
    <div className="configurable-fields compact-field-group">
      {fields.map((field) => {
        const id = `${instanceId}-${field.id}`;
        const multiple = field.control === 'multi-select' || field.control === 'multiselect';
        const selectedOption = field.control === 'dropdown'
          ? field.options?.find(option => option.value === values[field.id])
          : undefined;
        const description = selectedOption?.i18n?.[language]?.description ?? selectedOption?.description;
        return (
        <div key={field.id} className="configurable-field" data-field={field.id}>
          <label className="build-label" id={`${id}-label`} htmlFor={multiple ? undefined : id}>
            {field.i18n?.[language]?.label ?? field.label}
            {field.required && <span className="required-indicator"> *</span>}
          </label>

          {field.control === 'dropdown' && (
            <select
              id={id}
              aria-describedby={description ? `${id}-description` : undefined}
              value={(values[field.id] as string) || ''}
              onChange={(e) => onChange(field.id, e.target.value)}
              className="app-select field-dropdown"
            >
              <option value="">
                {t('builder.selectOption')}
              </option>
              {field.options?.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.i18n?.[language]?.label ?? opt.label}
                </option>
              ))}
            </select>
          )}

          {field.control === 'text' && (
            <input
              id={id}
              type="text"
              value={(values[field.id] as string) || ''}
              onChange={(e) => onChange(field.id, e.target.value)}
              placeholder={field.placeholder}
              className="app-input field-text-input"
            />
          )}

          {multiple && (
            <div className="field-multiselect" role="group" aria-labelledby={`${id}-label`}>
              {field.options?.map((opt) => {
                const selectedValues = (values[field.id] as string[]) || [];
                const isChecked = selectedValues.includes(opt.value);

                return (
                  <label key={opt.value} className="multiselect-option">
                    <input
                      className="app-checkbox"
                      type="checkbox"
                      checked={isChecked}
                      onChange={(e) => {
                        const newValues = e.target.checked
                          ? [...selectedValues, opt.value]
                          : selectedValues.filter((v) => v !== opt.value);
                        onChange(field.id, newValues);
                      }}
                    />
                    <span className="option-label">
                      {opt.i18n?.[language]?.label ?? opt.label}
                    </span>
                    {opt.description && (
                      <span className="field-description">
                        {opt.i18n?.[language]?.description ?? opt.description}
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          )}

          {description && <div id={`${id}-description`} className="field-description">{description}</div>}
        </div>
        );
      })}
    </div>
  );
}
