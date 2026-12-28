import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown, ChevronRight, Layers, Link2, Plus, Zap } from 'lucide-react';
import type { ICharacterPowerComponent, IPowerEffect } from '../../../entities/types';
import './mobilePower.css';

interface Props {
  components: ICharacterPowerComponent[];
  effects: IPowerEffect[];
  selected: string;
  branch: string;
  count: number;
  variable: boolean;
  openStructure: () => void;
  select: (id: string) => void;
  add: () => void;
}

export function MobilePowerRail({ components, effects, selected, branch, count, variable, openStructure, select, add }: Props) {
  const { t } = useTranslation();
  const strip = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = strip.current;
    if (!el) return;
    function fade() {
      if (!el) return;
      el.classList.toggle('more-left', el.scrollLeft > 1);
      el.classList.toggle('more-right', el.scrollLeft + el.clientWidth < el.scrollWidth - 1);
    }
    const active = el.querySelector<HTMLElement>('[aria-current]');
    if (active) el.scrollTo({ left: active.offsetLeft - (el.clientWidth - active.offsetWidth) / 2,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    const observer = new ResizeObserver(fade);
    observer.observe(el);
    for (const child of el.children) observer.observe(child);
    el.addEventListener('scroll', fade);
    fade();
    return () => { observer.disconnect(); el.removeEventListener('scroll', fade); };
  }, [selected, components.length]);

  return <div className="mobile-power-rail">
    <button type="button" className="rail-structure" onClick={openStructure} aria-haspopup="dialog"
      aria-label={t('builder.structure') + ' · ' + branch + ' · ' + t('builder.mobileAlternates', { count })}>
      <Layers size={16} /><strong>{branch}</strong><ChevronDown size={14} />
      <span>{t('builder.mobileAlternates', { count })}</span><ChevronRight size={15} />
    </button>
    <div className="rail-row">
      <div className="rail-strip" ref={strip}>
      {components.map((component, index) => {
        const Icon = index && !variable ? Link2 : Zap;
        const effect = effects.find(def => def.id === component.effectId);
        return <button key={component.id} type="button" onClick={() => select(component.id)}
          aria-current={selected === component.id || undefined}>
          <Icon size={14} /><span>{effect ? effect.name + ' ' + component.ranks : component.effectId || t('builder.selectEffect')}</span>
        </button>;
      })}
      </div>
      <button type="button" className="rail-add" onClick={add}
        aria-label={t(variable ? 'builder.addComponent' : 'builder.addLinkedEffect')}><Plus size={18} /></button>
    </div>
  </div>;
}

export function MobileFold({ mobile, label, children }: { mobile: boolean; label: ReactNode; children: ReactNode }) {
  if (!mobile) return children;
  return <details className="mobile-fold">
    <summary>{label}<ChevronDown size={16} /></summary>
    {children}
  </details>;
}
