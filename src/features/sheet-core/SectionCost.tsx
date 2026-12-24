import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';

export function useSectionCost() {
  const [expanded, setExpanded] = useState(false);
  const { t, i18n } = useTranslation();
  return {
    toggle: (children: ReactNode, warning = false) => (
      <button
        type="button"
        aria-expanded={expanded}
        title={t('audit.toggle')}
        className={'panel-cost cost-toggle' + (warning ? ' panel-cost--error' : '')}
        onClick={() => setExpanded(!expanded)}
      >
        {children}
        <ChevronDown size={14} />
      </button>
    ),
    item: (value: number | string) => (
      <span className="cost-slot" aria-hidden={!expanded}>
        <span>{typeof value === 'number' ? value.toLocaleString(i18n.language) + ' PP' : value}</span>
      </span>
    ),
  };
}
