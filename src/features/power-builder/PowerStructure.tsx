import { useEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ArrowLeftRight, ChevronRight, Layers, Link2, Plus, Zap } from 'lucide-react';
import type { ICharacterPower, ICharacterPowerComponent, IPowerEffect } from '../../entities/types';
import { calculateArrayCost, type PowerPricing } from '../../shared/lib/mathEngine';
import './powerStructure.css';


interface Props {
  power: ICharacterPower;
  effects: IPowerEffect[];
  pricing: PowerPricing;
  unit: string;
  variable: boolean;
  validations: { valid: boolean }[];
  selected: string;
  alternateId: string | null;
  remembered: Record<string, string>;
  onSelect: (componentId: string, alternateId: string | null) => void;
  onAdd: () => void;
  onAddAlternate: () => void;
  dynamicControl: ReactNode;
}

export function PowerStructure({ power, effects, pricing, unit, variable, validations,
  selected, alternateId, remembered, onSelect, onAdd, onAddAlternate, dynamicControl }: Props) {
  const { t } = useTranslation();
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    nav.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [selected, alternateId]);

  function describe(comp: ICharacterPowerComponent) {
    const def = effects.find(effect => effect.id === comp.effectId);
    return def ? def.name + ' ' + comp.ranks : comp.effectId || t('builder.selectEffect');
  }

  function branch(components: ICharacterPowerComponent[], costs: {total: number}[], parent: string | null) {
    return components.map((comp, index) => {
      const Icon = index && !comp.independentEffect && (!variable || parent) ? Link2 : Zap;
      const current = alternateId === parent && selected === comp.id;
      return <button type="button" key={comp.id} className="ps-row ps-component"
        aria-current={current || undefined} title={describe(comp)}
        onClick={() => onSelect(comp.id, parent)}>
        <Icon size={15} />
        <span className="ps-name">{describe(comp)}</span>
        <span className="ps-price">{comp.effectId ? costs[index]?.total + ' ' + unit : '—'}</span>
      </button>;
    });
  }

  return <nav className="power-structure" ref={nav} aria-label={t('builder.structure')}>
    <h3>{t('builder.structure')}</h3>
    <section className="ps-group">
      <h4><Link2 size={16} />{t(variable ? 'builder.component' : 'builder.baseEffects')}
        <span className="ps-price">{pricing.mainCost} {unit}</span></h4>
      {!variable && <p>{t(power.components.some(c => c.independentEffect) ? 'builder.structureMixed' : 'builder.structureLinked')}</p>}
      <div className={'ps-list' + (variable ? '' : ' ps-branch')}>
        {branch(power.components, pricing.components, null)}
      </div>
      <button type="button" className="ps-add" onClick={onAdd}><Plus size={14} />
        {t(variable ? 'builder.addComponent' : 'builder.addLinkedEffect')}</button>
      {dynamicControl}
    </section>
    <section className="ps-group ps-alternates">
      <h4><ArrowLeftRight size={16} />{t('builder.alternateEffects')}
        <span className="ps-price">+{pricing.arrayCost - pricing.mainCost} {unit}</span></h4>
      <p>{t('builder.structureAlternate')}</p>
      <div className="ps-list">
        {power.alternateEffects.map((ae, index) => {
          const open = alternateId === ae.id;
          const price = pricing.alternateEffects[index];
          const name = ae.name || 'AE ' + (index + 1);
          const summary = ae.components.map(describe).join(' + ');
          const invalid = validations[index]?.valid === false;
          const Icon = invalid ? AlertTriangle : Layers;
          return <div key={ae.id}>
            <button type="button" className={'ps-row ps-alternate' + (invalid ? ' ps-invalid' : '')}
              aria-expanded={ae.components.length > 1 ? open : undefined}
              aria-current={(open && ae.components.length <= 1) || undefined}
              title={name + ' · ' + summary}
              onClick={() => onSelect(ae.components.find(c => c.id === remembered[ae.id])?.id ?? ae.components[0]?.id ?? '', ae.id)}>
              <Icon size={15} />
              <span className="ps-name">{name}
                <small>{summary} · {price.total} {unit}</small>
              </span>
              <span className="ps-price">{ae.components.some(c => c.effectId)
                ? '+' + calculateArrayCost(0, 1, ae.dynamic ? 1 : 0) + ' ' + unit : '—'}</span>
              <ChevronRight size={14} />
            </button>
            {open && ae.components.length > 1 && <div className="ps-branch">
              {branch(ae.components, price.components, ae.id)}
            </div>}
          </div>;
        })}
      </div>
      <button type="button" className="ps-add" onClick={onAddAlternate}>
        <Plus size={14} />{t('builder.addAlternate')}</button>
    </section>
  </nav>;
}
