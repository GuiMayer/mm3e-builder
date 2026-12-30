import { ModifierDefinitionNotice } from '../../shared/ui/ModifierDefinitionNotice';
import { formatPaletteModifierCost, modifierDefinitionVersion } from '../../shared/lib/modifierPresentation';
import { InfoDialog } from '../../shared/ui/InfoDialog';
import { memo, useCallback, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useDraggable } from '@dnd-kit/core';
import { MODIFIER_DEFS } from '../../entities/gameDataLoaders';
import { useLocalizedData } from '../../shared/hooks/useLocalizedData';
import { useAlphabeticalList } from '../../shared/hooks/useAlphabeticalList';
import { useValidModifiers } from './hooks/useValidModifiers';
import { Search, ArrowUpCircle, ArrowDownCircle, Zap, ChevronLeft, ChevronRight, Info, GripVertical, Pencil } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { IPowerEffect, IModifierDef } from '../../entities/types';

export type PaletteTab = 'extras' | 'flaws' | 'specific';

interface Props {
  filter: string;
  tab: PaletteTab;
  setActiveTab: (tab: PaletteTab) => void;
  scrollPositions: Map<string, number>;
  onFilterChange: (val: string) => void;
  selectedEffect?: IPowerEffect;
  rankRange?: boolean;
  onAddModifier: (modId: string, isPowerSpecific?: boolean) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  contextName?: string | null;   // badge shown when palette serves an AE component
  equipmentMode?: boolean;        // when true, hide 'removable' modifier
  onFocusPowerModifier?: (modifier: 'activation' | 'removable') => void;
  onFocusLinkedEffect?: () => void;
  onFocusAlternateEffects?: () => void;
}

function normalizeSearchText(value: string): string {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

function EffectPaletteComponent({
  filter, tab, setActiveTab, scrollPositions,
  onFilterChange,
  selectedEffect,
  rankRange = selectedEffect?.range === 'rank',
  onAddModifier,
  collapsed,
  onToggleCollapse,
  contextName,
  equipmentMode,
  onFocusPowerModifier,
  onFocusLinkedEffect,
  onFocusAlternateEffects,
}: Props) {
  const { t } = useTranslation();
  const modifierDefs = useLocalizedData(MODIFIER_DEFS) as IModifierDef[];
  const orderedModifiers = useAlphabeticalList(modifierDefs);
  const specificDefinitions = useMemo(() => selectedEffect
    ? [...(selectedEffect.extras ?? []), ...(selectedEffect.flaws ?? [])]
    : [], [selectedEffect]);
  const orderedSpecificModifiers = useAlphabeticalList(specificDefinitions);
  const activeTab = tab === 'specific' && !selectedEffect ? 'extras' : tab;
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = list.current;
    if (!el || collapsed) return;
    const key = activeTab === 'specific' ? selectedEffect?.id + ':specific' : activeTab;
    el.scrollTop = scrollPositions.get(key) ?? 0;
    const remember = () => scrollPositions.set(key, el.scrollTop);
    el.addEventListener('scroll', remember);
    return () => el.removeEventListener('scroll', remember);
  }, [activeTab, collapsed, selectedEffect?.id, filter, scrollPositions]);
  const [modalMod, setModalMod] = useState<IModifierDef | null>(null);
  const [announcement, setAnnouncement] = useState('');

  const handleAdd = useCallback((modId: string, isPowerSpecific?: boolean) => {
    onAddModifier(modId, isPowerSpecific);
    const source = isPowerSpecific ? orderedSpecificModifiers : orderedModifiers;
    const mod = source.find((m) => m.id === modId);
    if (mod) {
      setAnnouncement(t('palette.addedToEffect', { name: mod.name }));
    }
  }, [onAddModifier, orderedModifiers, orderedSpecificModifiers, t]);

  // Phase 4: Use valid modifiers hook to check power-specific availability
  const { powerSpecificModifiers } = useValidModifiers(selectedEffect, modifierDefs);
  const powerSpecificIds = new Set(powerSpecificModifiers.map((m) => m.id));

  const normalizedFilter = normalizeSearchText(filter.trim());

  const generalExtras = orderedModifiers.filter(
    (m) =>
      m.category === 'extra' &&
      // Arrays are edited in the dedicated Alternate Effects section, which
      // enforces their cap and Dynamic pricing. Do not add this flat modifier
      // directly to a component.
      m.id !== 'alternate_effect' &&
      m.id !== 'linked' &&
      !(rankRange && m.id === 'increased_range') &&
      (normalizeSearchText(m.name).includes(normalizedFilter) ||
        normalizeSearchText(m.description).includes(normalizedFilter))
  );
  const generalFlaws = orderedModifiers.filter(
    (m) =>
      m.category === 'flaw' &&
      // Power-wide flaws are edited in the dedicated top power controls.
      m.id !== 'activation' &&
      m.id !== 'removable' &&
      !(rankRange && m.id === 'reduced_range') &&
      (normalizeSearchText(m.name).includes(normalizedFilter) ||
        normalizeSearchText(m.description).includes(normalizedFilter))
  );

  // When searching in Extras/Flaws, guide users to the dedicated controls instead of showing an empty dead end.
  const powerWideMatches = (() => {
    if (!normalizedFilter || activeTab === 'specific') return [];
    const keywords: Record<'activation' | 'removable' | 'linked' | 'alternate_effect', string[]> = {
      activation: [
        'activation',
        'ativacao',
        'acao',
        'action',
        t('builder.activation'),
        t('builder.noActivation'),
      ],
      removable: [
        'removable',
        'removivel',
        'easily',
        'facilmente',
        'device',
        'dispositivo',
        t('builder.removable.label'),
        t('builder.removable.removable'),
        t('builder.removable.easily_removable'),
      ],
      linked: [
        'linked',
        'vinculado',
        'link',
        'efeito vinculado',
        t('builder.addLinkedEffect'),
      ],
      alternate_effect: [
        'alternate',
        'alternativo',
        'array',
        'ae',
        'arranjo',
        'efeito alternativo',
        t('builder.alternateEffects'),
      ],
    };
    return orderedModifiers.filter((m) => {
      if (
        m.id !== 'activation' &&
        m.id !== 'removable' &&
        m.id !== 'linked' &&
        m.id !== 'alternate_effect'
      ) return false;
      if (equipmentMode && m.id === 'removable') return false;
      const haystack = normalizeSearchText(
        [m.id, m.name, m.description, ...keywords[m.id]].join(' ')
      );
      return haystack.includes(normalizedFilter);
    });
  })();

  const specificMods = orderedSpecificModifiers.filter((modifier) =>
    normalizeSearchText(modifier.name).includes(normalizedFilter) ||
    normalizeSearchText(modifier.description).includes(normalizedFilter));

  const specificCount = specificMods.length;

  if (collapsed) {
    return (
      <aside className="palette palette--collapsed">
        <button className="palette-toggle-btn" onClick={onToggleCollapse} title={t('builder.expandPalette')}>
          <ChevronRight size={16} />
        </button>
        {contextName && (
          <span className="palette-collapsed-context" title={contextName}>
            {contextName}
          </span>
        )}
        <style>{`
          .palette--collapsed { width: 36px; min-width: 36px; align-items: center; padding-top: var(--s-sm); }
          .palette-toggle-btn {
            background: transparent; border: none; color: var(--c-text-muted);
            cursor: pointer; display: flex; padding: var(--s-xs);
            transition: color var(--t-fast);
          }
          .palette-toggle-btn:hover { color: var(--c-primary); }
          .palette-collapsed-context {
            writing-mode: vertical-rl;
            text-orientation: mixed;
            font-size: 0.65rem;
            color: var(--c-accent);
            opacity: 0.85;
            padding: var(--s-xs) 0;
            max-height: 120px;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
            cursor: default;
            margin-top: var(--s-xs);
          }
        `}</style>
      </aside>
    );
  }

  return (
    <aside className="palette">
      {/* Header with collapse button */}
      <div className="palette-header">
        <div className="palette-search">
          <Search size={14} className="palette-search-icon" />
          <input
            className="palette-search-input"
            value={filter}
            onChange={(e) => onFilterChange(e.target.value)}
            placeholder={t('palette.search')}
            aria-label={t('palette.search')}
          />
        </div>
        <button className="palette-toggle-btn" onClick={onToggleCollapse} title={t('builder.collapseAll')}>
          <ChevronLeft size={16} />
        </button>
      </div>
      {contextName && (
        <div className="palette-context-badge">
          <Pencil size={12} aria-hidden="true" /> {contextName}
        </div>
      )}

      <p className="palette-instructions">
        {selectedEffect ? <><span className="palette-desktop-help">{t('builder.dragHelp')}</span><span className="palette-mobile-help">{t('builder.tapHelp')}</span></> : t('builder.chooseEffectForModifiers')}
      </p>
      {/* Tabs */}
      <div className="palette-tabs">
        <button
          className={`palette-tab ${activeTab === 'extras' ? 'palette-tab--active palette-tab--extra' : ''}`}
          onClick={() => setActiveTab('extras')}
        >
          <ArrowUpCircle size={12} /> {t('palette.extras')} ({generalExtras.length})
        </button>
        <button
          className={`palette-tab ${activeTab === 'flaws' ? 'palette-tab--active palette-tab--flaw' : ''}`}
          onClick={() => setActiveTab('flaws')}
        >
          <ArrowDownCircle size={12} /> {t('palette.flaws')} ({generalFlaws.length})
        </button>
        <button
          className={`palette-tab ${activeTab === 'specific' ? 'palette-tab--active palette-tab--specific' : ''} ${!selectedEffect ? 'palette-tab--disabled' : ''}`}
          onClick={() => selectedEffect && setActiveTab('specific')}
          disabled={!selectedEffect}
          title={!selectedEffect ? t('palette.noSpecificEffect') : undefined}
        >
          <Zap size={12} /> {t('palette.specific')} ({specificCount})
        </button>
      </div>

      {/* List */}
      <div ref={list} className="palette-list-container">
        {powerWideMatches.map((mod) => {
          const isLinked = mod.id === 'linked';
          const isAlternate = mod.id === 'alternate_effect';
          const hintKey = isLinked
            ? 'palette.linkedHint'
            : isAlternate
            ? 'palette.alternateEffectHint'
            : 'palette.powerWideHint';
          const actionLabelKey = isLinked
            ? 'palette.goToLinkedControl'
            : isAlternate
            ? 'palette.goToAlternateControl'
            : 'palette.goToPowerControl';
          const onAction = isLinked
            ? onFocusLinkedEffect
            : isAlternate
            ? onFocusAlternateEffects
            : onFocusPowerModifier
            ? () => onFocusPowerModifier(mod.id as 'activation' | 'removable')
            : undefined;
          return (
            <div key={`power-wide-${mod.id}`} className="palette-power-redirect">
              <div className="palette-power-redirect-head">
                <strong>{mod.name}</strong>
                <button
                  type="button"
                  className="palette-item-info"
                  onClick={() => setModalMod(mod)}
                  title={t('builder.viewModifier')}
                  aria-label={t('builder.modifierDetails', { name: mod.name })}
                >
                  <Info size={12} />
                </button>
              </div>
              <p className="palette-power-redirect-text">{t(hintKey)}</p>
              {onAction && (
                <button
                  type="button"
                  className="palette-power-redirect-btn"
                  onClick={onAction}
                >
                  {t(actionLabelKey)}
                </button>
              )}
            </div>
          );
        })}
        {((activeTab === 'extras' && generalExtras.length === 0 && powerWideMatches.length === 0) || (activeTab === 'flaws' && generalFlaws.length === 0 && powerWideMatches.length === 0)) && (
          <p className="palette-empty">{t('palette.noResults')}</p>
        )}
        {activeTab === 'extras' &&
          generalExtras.map((mod) => (
            <DraggableModifier
              key={mod.id}
              mod={mod}
              isPowerSpecific={false}
              hasPowerSpecificVersion={powerSpecificIds.has(mod.id)}
              selectedEffect={selectedEffect}
              selectedEffectName={selectedEffect?.name}
              selectedEffectId={selectedEffect?.id}
              onAdd={handleAdd}
              onInfo={setModalMod}
            />
          ))}
        {activeTab === 'flaws' &&
          generalFlaws.map((mod) => (
            <DraggableModifier
              key={mod.id}
              mod={mod}
              isPowerSpecific={false}
              hasPowerSpecificVersion={powerSpecificIds.has(mod.id)}
              selectedEffect={selectedEffect}
              selectedEffectName={selectedEffect?.name}
              selectedEffectId={selectedEffect?.id}
              onAdd={handleAdd}
              onInfo={setModalMod}
            />
          ))}
        {activeTab === 'specific' && !selectedEffect && (
          <p className="palette-empty">{t('palette.noSpecificEffect')}</p>
        )}
        {activeTab === 'specific' &&
          selectedEffect &&
          specificMods.length === 0 && (
            <p className="palette-empty">{t('palette.noSpecificMods')}</p>
          )}
        {activeTab === 'specific' &&
          specificMods.map((mod) => (
            <DraggableModifier
              key={mod.id}
              mod={mod}
              isPowerSpecific={true}
              selectedEffect={selectedEffect}
              selectedEffectId={selectedEffect?.id}
              onAdd={handleAdd}
              onInfo={setModalMod}
            />
          ))}
      </div>

      <span className="sr-only" role="status" aria-live="polite">{announcement}</span>

      {/* Modifier detail modal */}
      {modalMod && (
        <InfoDialog
          isOpen={true}
          title={modalMod.name}
          onClose={() => setModalMod(null)}
        >
          <div className="mod-modal-content">
            <div className="mod-modal-meta">
              <span className={`mod-badge ${modalMod.category === 'flaw' ? 'mod-badge--flaw' : 'mod-badge--extra'}`}>
                {modalMod.category === 'extra' ? t('palette.extra') : t('palette.flaw')}
              </span>
              <span className="mod-badge mod-badge--cost">
                {formatPaletteModifierCost(modalMod, selectedEffect, t)}
              </span>
              {modalMod.maxRanks && (
                <span className="mod-badge mod-badge--max">{t('builder.maxRanksBadge', { max: modalMod.maxRanks })}</span>
              )}
            </div>
            <ModifierDefinitionNotice effectId={selectedEffect?.id} modifierId={modalMod.id} detailed />
            <p className="mod-modal-desc">{modalMod.longDescription || modalMod.description}</p>
            {modalMod.options && modalMod.options.length > 0 && (
              <div className="mod-modal-options">
                <h4>{t('builder.optionsHeading')}</h4>
                <ul>
                  {modalMod.options.map((opt) => (
                    <li key={opt.label}><strong>{opt.label}</strong>: {opt.notes}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </InfoDialog>
      )}

      <style>{`
        .palette {
          width: 270px; min-width: 270px; background: var(--c-surface);
          border-right: 1px solid var(--c-border);
          display: flex; flex-direction: column; overflow: hidden;
          transition: width var(--t-fast);
        }
        .palette .sr-only {
          position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
          overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
        }
        .palette-header {
          display: flex; align-items: center;
          border-bottom: 1px solid var(--c-border);
        }
        .palette-search {
          flex: 1; min-width: 0; display: flex; align-items: center; gap: var(--s-xs);
          padding: var(--s-sm) var(--s-md);
        }
        .palette-search-icon { color: var(--c-text-muted); flex-shrink: 0; }
        .palette-search-input {
          flex: 1; min-width: 0; width: 100%; background: transparent; border: none;
          color: var(--c-text); font-family: var(--f-body); font-size: 0.85rem;
        }
        .palette-search-input:focus { outline: none; }
        .palette-search-input::placeholder { color: var(--c-text-muted); }
        .palette-toggle-btn {
          background: transparent; border: none; color: var(--c-text-muted);
          cursor: pointer; display: flex; padding: var(--s-sm);
          transition: color var(--t-fast); flex-shrink: 0;
        }
        .palette-toggle-btn:hover { color: var(--c-primary); }
        .palette-context-badge {
          font-size: 0.7rem; font-weight: 600; padding: 4px var(--s-md);
          background: rgba(var(--c-warning-rgb, 245, 158, 11), 0.12); border-bottom: 1px solid rgba(var(--c-warning-rgb, 245, 158, 11), 0.3);
          color: var(--c-status-warning, #f59e0b); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }

        .palette-tabs {
          display: flex; border-bottom: 1px solid var(--c-border);
          flex-shrink: 0;
        }
        .palette-tab {
          flex: 1; display: flex; align-items: center; justify-content: center;
          gap: 4px; padding: 6px 4px; font-size: 0.7rem; font-weight: 600;
          background: transparent; border: none; cursor: pointer;
          color: var(--c-text-muted); transition: all var(--t-fast);
          text-align: center;
        }
        .palette-tab:hover { color: var(--c-text); background: var(--c-surface-elevated); }
        .palette-tab--active { border-bottom: 2px solid; }
        .palette-tab--active.palette-tab--extra { color: var(--c-success); border-color: var(--c-success); }
        .palette-tab--active.palette-tab--flaw { color: var(--c-error); border-color: var(--c-error); }
        .palette-tab--active.palette-tab--specific { color: var(--c-status-warning, #f59e0b); border-color: var(--c-status-warning, #f59e0b); }
        .palette-tab--disabled { opacity: 0.4; cursor: not-allowed; }
        .palette-tab:disabled { cursor: not-allowed; }

        .palette-list-container {
          flex: 1; overflow-y: auto; padding: var(--s-sm) var(--s-md);
          display: flex; flex-direction: column; gap: 4px;
        }
        .palette-empty {
          color: var(--c-text-muted); font-size: 0.82rem;
          font-style: italic; text-align: center; padding: var(--s-md);
        }
        .palette-power-redirect {
          display: flex; flex-direction: column; gap: 6px;
          padding: 10px 12px; border-radius: var(--r-md);
          background: var(--c-primary-muted);
          border: 1px solid var(--c-border-active, var(--c-primary));
          color: var(--c-text);
        }
        .palette-power-redirect-head {
          display: flex; align-items: center; justify-content: space-between; gap: 6px;
          font-size: 0.82rem;
        }
        .palette-power-redirect-text {
          margin: 0; font-size: 0.74rem; line-height: 1.4; color: var(--c-text-secondary);
        }
        .palette-power-redirect-btn {
          align-self: flex-start; border: 0; border-radius: var(--r-sm);
          background: var(--c-primary); color: var(--c-action-text, var(--c-text-inverse));
          font: 600 0.74rem var(--f-body); padding: 6px 10px; cursor: pointer;
        }
        .palette-power-redirect-btn:hover { filter: brightness(1.06); }
        .palette-power-redirect-btn:focus-visible { outline: 2px solid var(--c-text); outline-offset: 2px; }
        .mod-modal-content { display: flex; flex-direction: column; gap: var(--s-md); }
        .mod-modal-meta { display: flex; gap: var(--s-xs); flex-wrap: wrap; }
        .mod-badge {
          font-size: 0.7rem; font-weight: 700; padding: 2px 8px;
          border-radius: var(--r-full); text-transform: uppercase;
        }
        .mod-badge--extra { background: rgba(var(--c-success-rgb, 74, 222, 128), 0.2); color: var(--c-success); }
        .mod-badge--flaw { background: rgba(var(--c-error-rgb, 248, 113, 113), 0.2); color: var(--c-error); }
        .mod-badge--cost { background: var(--c-surface-elevated); color: var(--c-text-secondary); }
        .mod-badge--max { background: rgba(var(--c-warning-rgb, 245, 158, 11), 0.15); color: var(--c-status-warning, #f59e0b); }
        .mod-modal-desc { font-size: 0.88rem; line-height: 1.6; color: var(--c-text); }
        .mod-modal-options h4 { font-size: 0.78rem; font-weight: 700; color: var(--c-text-secondary); margin-bottom: var(--s-xs); }
        .mod-modal-options ul { margin: 0; padding-left: var(--s-md); display: flex; flex-direction: column; gap: 4px; }
        .mod-modal-options li { font-size: 0.82rem; color: var(--c-text-secondary); }

        /* Mobile optimizations for palette */
        @media (max-width: 768px), (max-width: 1099px) and (max-height: 540px) {
          .palette {
            width: 100%;
            min-width: 100%;
            border-right: none;
          }

          .palette-header {
            padding: 0;
          }

          .palette-search {
            padding: var(--s-md);
          }

          .palette-search-input {
            font-size: 1rem;
          }

          .palette-tabs {
            position: sticky;
            top: 0;
            background: var(--c-surface);
            z-index: 10;
          }

          .palette-tab {
            padding: var(--s-sm) var(--s-xs);
            font-size: 0.8rem;
            min-height: var(--touch-target-min);
          }

          .palette-list-container {
            padding: var(--s-md);
            gap: var(--s-sm);
          }

          .palette-context-badge {
            font-size: 0.8rem;
            padding: var(--s-sm) var(--s-md);
          }
        }

        .palette-item {
          display: flex; align-items: center; justify-content: space-between;
          padding: 5px 8px; border-radius: var(--r-sm);
          background: var(--c-surface-elevated); border: 1px solid var(--c-border);
          cursor: default; transition: border-color var(--t-fast), background-color var(--t-fast);
          font-size: 0.8rem; user-select: none; gap: 6px;
        }
        .palette-item:hover { border-color: var(--c-success); background: rgba(var(--c-success-rgb, 74, 222, 128), 0.08); }
        .palette-item--flaw:hover { border-color: var(--c-error); background: rgba(var(--c-error-rgb, 248, 113, 113), 0.08); }
        .palette-item--specific { border-color: rgba(var(--c-warning-rgb, 245, 158, 11), 0.3); }
        .palette-item--specific:hover { border-color: var(--c-status-warning, #f59e0b); background: rgba(var(--c-warning-rgb, 245, 158, 11), 0.08); }
        .palette-item--has-specific { border-left: 3px solid rgba(var(--c-warning-rgb, 245, 158, 11), 0.5); }
        .palette-item--dragging { opacity: 0.4; cursor: grabbing; }
        .palette-item-name { font-weight: 500; flex: 1; min-width: 0; white-space: normal; overflow-wrap: anywhere; line-height: 1.35; }
        .palette-item-specific-indicator {
          font-size: 0.7rem; color: var(--c-status-warning, #f59e0b); flex-shrink: 0;
          animation: pulse-glow 2s ease-in-out infinite;
        }
        @keyframes pulse-glow {
          0%, 100% { opacity: 0.6; }
          50% { opacity: 1; }
        }
        .palette-item-actions { display: flex; align-items: center; gap: 4px; flex-shrink: 0; }
        .palette-item-cost { font-size: 0.68rem; color: var(--c-text-muted); font-variant-numeric: tabular-nums; white-space: nowrap; display: block; margin-top: 2px; }
        .palette-item-info, .palette-item-add {
          background: transparent; border: none; cursor: pointer;
          color: var(--c-text-muted); display: flex; align-items: center;
          padding: 1px 3px; border-radius: 3px; transition: all var(--t-fast);
          font-size: 0.75rem; line-height: 1;
        }
        .palette-item-info:hover { color: var(--c-primary); background: var(--c-primary-muted); }
        .palette-item-add:hover { color: var(--c-success); background: rgba(var(--c-success-rgb, 74, 222, 128), 0.15); }

        /* Mobile optimizations */
        @media (max-width: 768px), (max-width: 1099px) and (max-height: 540px) {
          .palette-item {
            flex-direction: row;
            align-items: center;
            padding: var(--s-sm) var(--s-md);
            gap: var(--s-sm);
            min-height: var(--touch-target-min);
          }

          .palette-item-name {
            flex: 1;
            font-size: 0.9rem;
            white-space: normal;
            overflow: visible;
            text-overflow: unset;
            line-height: 1.3;
          }

          .palette-item-actions {
            gap: var(--s-xs);
            flex-shrink: 0;
            align-items: center;
          }

          .palette-item-cost {
            font-size: 0.75rem;
            padding: 2px 6px;
            background: var(--c-surface);
            border-radius: var(--r-xs);
          }

          .palette-item-info, .palette-item-add {
            min-width: var(--touch-target-min);
            min-height: var(--touch-target-min);
            padding: var(--s-xs);
            font-size: 0.85rem;
          }

          .palette-item-add {
            font-size: 1.1rem;
            font-weight: 600;
          }
        }

        .palette-mobile-help { display: none; }
        .palette-instructions { margin: 0; padding: var(--s-xs) var(--s-sm); font-size: 0.72rem; color: var(--c-text-muted); line-height: 1.4; }
        .palette-item-drag { display: flex; align-items: center; justify-content: center; flex-shrink: 0; border: 0; border-radius: var(--r-sm); background: transparent; color: var(--c-text-muted); cursor: grab; touch-action: none; min-width: 28px; min-height: 34px; }
        .palette-item-drag:active { cursor: grabbing; }
        .palette-item-info, .palette-item-add { min-width: 28px; min-height: 34px; justify-content: center; }
        .palette-item button:disabled { opacity: 0.4; cursor: not-allowed; }
        .palette-item button:focus-visible { outline: 2px solid var(--c-primary); outline-offset: 2px; }
        .palette-item { cursor: default; transition: border-color var(--t-fast), background-color var(--t-fast); }
        @media (max-width: 768px), (max-width: 1099px) and (max-height: 540px) {
          .palette-item { padding: var(--s-xs); gap: 4px; }
          .palette-item-drag, .palette-toggle-btn, .palette-desktop-help { display: none; }
          .palette-mobile-help { display: inline; }
          .palette-item-cost { font-size: 0.68rem; padding: 0; background: transparent; }
          .palette-item-info, .palette-item-add { min-width: 44px; min-height: 44px; }
        }
      `}</style>
    </aside>
  );
}

// ── Draggable Modifier Item ──
function DraggableModifierComponent({
  mod,
  isPowerSpecific,
  hasPowerSpecificVersion,
  selectedEffect,
  selectedEffectName,
  selectedEffectId,
  onAdd,
  onInfo,
}: {
  mod: IModifierDef;
  isPowerSpecific: boolean;
  hasPowerSpecificVersion?: boolean;
  selectedEffect?: IPowerEffect;
  selectedEffectName?: string;
  selectedEffectId?: string;
  onAdd: (id: string, isPowerSpecific?: boolean) => void;
  onInfo: (mod: IModifierDef) => void;
}) {
  const { t } = useTranslation();
  const itemId = useId();
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, isDragging } = useDraggable({
    id: `palette:${itemId}:${isPowerSpecific ? 'specific' : 'generic'}:${mod.id}`,
    disabled: !selectedEffectId,
    data: { kind: 'modifier', modifier: mod, isPowerSpecific, sourceEffectId: selectedEffectId },
  });

  const costLabel = formatPaletteModifierCost(mod, selectedEffect, t);

  const isExtra = mod.category === 'extra';
  const itemClass = isPowerSpecific
    ? 'palette-item palette-item--specific'
    : isExtra
    ? 'palette-item'
    : 'palette-item palette-item--flaw';

  // Phase 4: Show tooltip when power-specific version exists
  const version = isPowerSpecific ? modifierDefinitionVersion(selectedEffectId, mod.id) : undefined;
  const tooltipText = version ? `${mod.name}: ${t(`catalog.version.${version}`)}` : hasPowerSpecificVersion && selectedEffectName
    ? `${mod.name} - ${t('palette.specificAvailable')}`
    : `${mod.category === 'extra' ? t('palette.extra') : t('palette.flaw')}: ${mod.name}, ${costLabel}`;

  return (
    <div
      ref={setNodeRef}
      className={`${itemClass} ${isDragging ? 'palette-item--dragging' : ''} ${hasPowerSpecificVersion ? 'palette-item--has-specific' : ''}`}
      aria-label={tooltipText}
      title={version || hasPowerSpecificVersion ? tooltipText : undefined}
    >
      <button ref={setActivatorNodeRef} {...listeners} {...attributes} className="palette-item-drag"
        disabled={!selectedEffectId} aria-label={t('builder.dragModifier', { name: mod.name })} title={t('builder.dragHelp')}>
        <GripVertical size={16} />
      </button>
      <span className="palette-item-name">
        {mod.name}<ModifierDefinitionNotice effectId={selectedEffectId} modifierId={mod.id} />
        {hasPowerSpecificVersion && <span className="palette-item-specific-indicator" title={t('palette.specificAvailable')}><Zap size={12} aria-hidden="true" /></span>}
        <span className="palette-item-cost">{costLabel}</span>
      </span>
      <div className="palette-item-actions">
        <button
          className="palette-item-info"
          onClick={(e) => { e.stopPropagation(); onInfo(mod); }}
          title={t('builder.viewModifier')}
          aria-label={t('builder.modifierDetails', { name: mod.name })}
        >
          <Info size={11} />
        </button>
        <button
          className="palette-item-add"
          onClick={(e) => { e.stopPropagation(); onAdd(mod.id, isPowerSpecific); }}
          title={t('palette.clickToAdd')}
          aria-label={t('builder.addNamedModifier', { name: mod.name })}
          disabled={!selectedEffectId}
        >
          +
        </button>
      </div>


    </div>
  );
}

export const EffectPalette = memo(EffectPaletteComponent);
const DraggableModifier = memo(DraggableModifierComponent);
