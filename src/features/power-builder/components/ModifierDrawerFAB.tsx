import { useTranslation } from 'react-i18next';
import { SlidersHorizontal } from 'lucide-react';

interface Props {
  onClick: () => void;
  contextLabel?: string;
}

/** Mobile palette action stays in the footer, clear of editable fields. */
export function ModifierDrawerFAB({ onClick, contextLabel }: Props) {
  const { t } = useTranslation();
  return (
    <button
      className="modifier-fab"
      onClick={onClick}
      aria-label={t('builder.openModifierPalette')}
      title={contextLabel ? t('builder.addModifiersTo', { name: contextLabel }) : t('builder.addModifier')}
    >
      <SlidersHorizontal size={16} /> {t('builder.modifierPanel')}
      <style>{`
        .modifier-fab {
          flex: 1; gap: 8px; min-height: 44px; border-radius: var(--r-md); font-size: .85rem; font-weight: 600;
          background: var(--c-primary); color: var(--c-action-text, var(--c-text-inverse)); border: none;
          cursor: pointer; display: flex; align-items: center; justify-content: center;
          transition: background-color var(--t-fast);
        }
        .modifier-fab:hover { background: var(--c-primary-hover, var(--c-primary)); }
        .modifier-fab:focus-visible { outline: 2px solid var(--c-primary); outline-offset: 2px; }
        @media (min-width: 1100px), (min-width: 769px) and (min-height: 541px) { .modifier-fab { display: none; } }
      `}</style>
    </button>
  );
}
