import { PowerPointReview } from './PowerPointReview';
import { CharacterPortrait } from '../portraits/CharacterPortrait';
import { memo, useId } from 'react';
import { useCharacterDetailsPreference } from '../../shared/hooks/useCharacterDetailsPreference';
import { useShallow } from 'zustand/react/shallow';

import { useCharacterSelector } from '../../shared/hooks/useActiveCharacter';
import { useCharacterActions } from '../../shared/hooks/useCharacterActions';
import { MapPin, Shield, Star, ChevronRight, Lock, Globe } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NumberInput } from '../../shared/ui/NumberInput';

function HeaderPanelComponent({review, count}:{review:(tab:"overview"|"costs")=>void;count:number}) {
  const { t } = useTranslation();
  const fieldId = useId();
  const character = useCharacterSelector(useShallow((value) => ({ header: value.header, characterId: value.characterId })));
  const { updateHeader } = useCharacterActions();
  const header = character.header;
  const identityIsPublic = header.identityType === 'public';
  const [detailsOpen, toggleDetails] = useCharacterDetailsPreference(character.characterId);

  return (
    <section className="header-panel">
      <div className="hero-overview">
        <CharacterPortrait />
        <div className="hero-summary">
          {/* Hero Identity Section */}
          <div className="hero-identity">
            <div className="hero-fields">
              <div className="hero-name-field">
                <input
                  className="hero-name-input"
                  aria-label={t('header.heroName')}
                  value={header.name}
                  onChange={(e) => updateHeader({ name: e.target.value })}
                  placeholder={t('header.heroName')}
                />
              </div>
              <div className="hero-meta-row">
                <div className="hero-meta-field">
                  <label htmlFor={`${fieldId}-player`}>{t('header.player')}</label>
                  <input
                    id={`${fieldId}-player`}
                    value={header.player}
                    onChange={(e) => updateHeader({ player: e.target.value })}
                    placeholder={t('header.player')}
                  />
                </div>
                {/* F-03: Identity + Secret/Public toggle */}
                <div className="hero-meta-field hero-meta-field--identity">
                  <label htmlFor={`${fieldId}-identity`}>{t('header.identity')}</label>
                  <div className="hero-identity-row">
                    <input
                      id={`${fieldId}-identity`}
                      value={header.identity}
                      onChange={(e) => updateHeader({ identity: e.target.value })}
                      placeholder={t('header.identity')}
                    />
                    <button
                      type="button"
                      role="switch"
                      aria-label={`${t('header.identity')} · ${t('header.identityType.public')}`}
                      aria-checked={identityIsPublic}
                      className="identity-type-toggle"
                      title={t('header.identityTypeHint')}
                      onClick={() => updateHeader({ identityType: identityIsPublic ? 'secret' : 'public' })}
                    >
                      <span className="identity-type-option" aria-hidden="true">
                        <Lock size={12} /> {t('header.identityType.secret')}
                      </span>
                      <span className="identity-type-option" aria-hidden="true">
                        <Globe size={12} /> {t('header.identityType.public')}
                      </span>
                    </button>
                  </div>
                </div>
                <div className="hero-meta-field">
                  <label htmlFor={`${fieldId}-base`}><MapPin size={12} /> {t('header.base')}</label>
                  <input
                    id={`${fieldId}-base`}
                    value={header.base}
                    onChange={(e) => updateHeader({ base: e.target.value })}
                    placeholder={t('header.base')}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Stats Row */}
          <div className="hero-stats-layout">
          <div className="hero-stats-row">
            <div className="hero-stat-card hero-stat-card--pl">
              <Shield size={16} />
              <div className="hero-stat-info">
                <span className="hero-stat-label">{t('header.powerLevel')}</span>
                <NumberInput
                  variant="compact"
                  className="hero-stat-input"
                  aria-label={t('header.powerLevel')}
                  value={header.powerLevel}
                  onChange={(value) => updateHeader({ powerLevel: Math.max(1, value) })}
                  min={1}
                />
              </div>
            </div>
            <div className="hero-stat-card hero-stat-card--hp">
              <Star size={16} />
              <div className="hero-stat-info">
                <span className="hero-stat-label">{t('header.heroPoints')}</span>
                <NumberInput
                  variant="compact"
                  className="hero-stat-input"
                  aria-label={t('header.heroPoints')}
                  value={header.heroPoints}
                  onChange={(value) => updateHeader({ heroPoints: Math.max(0, value) })}
                  min={0}
                />
              </div>
            </div>
          </div>
          <PowerPointReview warnings={count} onReview={() => review('overview')} />
          </div>

          {/* F-07: Character Details accordion */}
          <div className="char-details-accordion">
            <button
              className="char-details-toggle"
              onClick={toggleDetails}
              aria-expanded={detailsOpen}
            >
              <ChevronRight size={14} className="char-details-chevron" aria-hidden="true" />
              {t('header.characterDetails')}
              {/* Show a subtle indicator when any field is filled */}
              {(header.gender || header.age || header.height || header.weight ||
                header.eyes || header.hair || header.groupAffiliation ||
                header.series || header.gameMaster) && (
                <span className="char-details-filled-dot" title={t('header.characterDetailsFilled')} />
              )}
            </button>

            <div
              className="char-details-collapse"
              data-open={detailsOpen ? 'true' : 'false'}
              aria-hidden={!detailsOpen}
              inert={!detailsOpen}
            >
              <div className="char-details-collapse-inner">
                <div className="char-details-body">
                <div className="char-details-grid">
                  <div className="hero-meta-field">
                    <label>{t('header.gender')}</label>
                    <input
                      value={header.gender ?? ''}
                      onChange={(e) => updateHeader({ gender: e.target.value || undefined })}
                      placeholder="—"
                    />
                  </div>
                  <div className="hero-meta-field">
                    <label>{t('header.age')}</label>
                    <input
                      value={header.age ?? ''}
                      onChange={(e) => updateHeader({ age: e.target.value || undefined })}
                      placeholder="—"
                    />
                  </div>
                  <div className="hero-meta-field">
                    <label>{t('header.height')}</label>
                    <input
                      value={header.height ?? ''}
                      onChange={(e) => updateHeader({ height: e.target.value || undefined })}
                      placeholder="—"
                    />
                  </div>
                  <div className="hero-meta-field">
                    <label>{t('header.weight')}</label>
                    <input
                      value={header.weight ?? ''}
                      onChange={(e) => updateHeader({ weight: e.target.value || undefined })}
                      placeholder="—"
                    />
                  </div>
                  <div className="hero-meta-field">
                    <label>{t('header.eyes')}</label>
                    <input
                      value={header.eyes ?? ''}
                      onChange={(e) => updateHeader({ eyes: e.target.value || undefined })}
                      placeholder="—"
                    />
                  </div>
                  <div className="hero-meta-field">
                    <label>{t('header.hair')}</label>
                    <input
                      value={header.hair ?? ''}
                      onChange={(e) => updateHeader({ hair: e.target.value || undefined })}
                      placeholder="—"
                    />
                  </div>
                </div>
                <div className="char-details-grid char-details-grid--wide">
                  <div className="hero-meta-field">
                    <label>{t('header.groupAffiliation')}</label>
                    <input
                      value={header.groupAffiliation ?? ''}
                      onChange={(e) => updateHeader({ groupAffiliation: e.target.value || undefined })}
                      placeholder="—"
                    />
                  </div>
                  <div className="hero-meta-field">
                    <label>{t('header.series')}</label>
                    <input
                      value={header.series ?? ''}
                      onChange={(e) => updateHeader({ series: e.target.value || undefined })}
                      placeholder="—"
                    />
                  </div>
                  <div className="hero-meta-field">
                    <label>{t('header.gameMaster')}</label>
                    <input
                      value={header.gameMaster ?? ''}
                      onChange={(e) => updateHeader({ gameMaster: e.target.value || undefined })}
                      placeholder="—"
                    />
                  </div>
                </div>
              </div>
              </div>
            </div>
          </div>

        </div>
      </div>

      <style>{`
        .header-panel {
          background: var(--c-surface);
          border: 1px solid var(--c-border);
          border-radius: var(--r-lg);
          padding: var(--s-lg);
          display: flex;
          flex-direction: column;
          gap: var(--s-lg);
          animation: fadeIn 0.3s ease;
        }

        .hero-overview {
          display: grid;
          grid-template-columns: auto minmax(0, 1fr);
          gap: var(--s-lg);
          align-items: stretch;
        }
        .hero-summary { display: flex; flex-direction: column; gap: var(--s-md); min-width: 0; }

        .hero-identity {
          display: flex;
          gap: var(--s-lg);
          align-items: flex-start;
        }

        .hero-fields { flex: 1; display: flex; flex-direction: column; gap: var(--s-md); }

        .hero-name-input {
          width: 100%;
          background: transparent;
          border: none;
          border-bottom: 2px solid var(--c-border);
          color: var(--c-text);
          font-family: var(--f-heading);
          font-size: 1.5rem;
          font-weight: 800;
          padding: var(--s-xs) 0;
          transition: border-color var(--t-fast);
        }
        .hero-name-input:focus {
          outline: none;
          border-color: var(--c-primary);
        }
        .hero-name-input::placeholder {
          color: var(--c-text-muted);
          font-weight: 400;
        }

        .hero-meta-row {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
          gap: var(--s-md);
        }

        /* F-03: Identity field gets wider to fit toggle */
        .hero-meta-field--identity {
          grid-column: span 2;
        }
        @media (max-width: 600px) {
          .hero-meta-field--identity { grid-column: span 1; }
        }

        /* F-03: Identity row = input + toggle side by side */
        .hero-identity-row {
          display: flex;
          gap: var(--s-sm);
          align-items: center;
          flex-wrap: wrap;
        }
        .hero-identity-row input {
          flex: 1;
          min-width: 100px;
        }
        .identity-type-toggle {
          display: inline-flex;
          align-items: stretch;
          flex-shrink: 0;
          min-height: 32px;
          padding: 0;
          border: 1px solid var(--c-border);
          border-radius: var(--r-md);
          background: var(--c-bg);
          font: 400 .7rem var(--f-body);
          cursor: pointer;
          color: var(--c-text-secondary);
          white-space: nowrap;
        }
        .identity-type-toggle:hover { color: var(--c-text); }
        .identity-type-toggle:focus-visible { outline: 2px solid var(--c-primary); outline-offset: 2px; }
        .identity-type-option {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 4px;
          min-height: 30px;
          padding: 2px 9px;
          border: 1px solid transparent;
          border-radius: var(--r-md);
          transition: background var(--t-fast), border-color var(--t-fast), color var(--t-fast);
        }
        .identity-type-toggle[aria-checked="false"] .identity-type-option:first-child,
        .identity-type-toggle[aria-checked="true"] .identity-type-option:last-child {
          position: relative;
          z-index: 1;
          margin: -1px;
          border-color: var(--c-primary);
          background: var(--c-primary-muted);
          color: var(--c-text);
          font-weight: 600;
        }
        @media (pointer: coarse) {
          .identity-type-toggle { min-height: var(--touch-target-min); }
        }

        .hero-meta-field {
          display: flex;
          flex-direction: column;
          gap: var(--s-xs);
        }
        .hero-meta-field label {
          font-size: 0.7rem;
          font-weight: 600;
          color: var(--c-text-muted);
          text-transform: uppercase;
          letter-spacing: 0.05em;
          display: flex;
          align-items: center;
          gap: 4px;
        }
        .hero-meta-field input {
          background: var(--c-surface-elevated);
          border: 1px solid var(--c-border);
          border-radius: var(--r-sm);
          padding: var(--s-sm) var(--s-md);
          color: var(--c-text);
          font-family: var(--f-body);
          font-size: 0.85rem;
          transition: border-color var(--t-fast);
        }
        .hero-meta-field input:focus {
          outline: none;
          border-color: var(--c-primary);
          box-shadow: 0 0 0 2px var(--c-primary-muted);
        }

        .hero-stats-layout {
          display: flex;
          align-items: stretch;
          flex-wrap: wrap;
          gap: var(--s-sm);
        }
        .hero-stats-layout > .pp-review { width: 235px; max-width: 100%; }
        .hero-stats-row {
          display: grid;
          grid-template-columns: max-content max-content;
          justify-content: start;
          gap: var(--s-sm);
        }

        .hero-stat-card {
          display: flex;
          align-items: center;
          gap: var(--s-sm);
          padding: 8px 10px;
          min-width: 0;
          background: var(--c-surface-elevated);
          border: 1px solid var(--c-border);
          border-radius: 8px;
          transition: all var(--t-fast);
        }
        .hero-stat-card:hover {
          border-color: var(--c-border-active);
          box-shadow: 0 0 12px rgba(var(--c-primary-rgb), 0.1);
        }

        .hero-stat-card--pl { color: var(--c-primary); }
        .hero-stat-card--hp { color: var(--c-accent); }

        .hero-stat-info {
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .hero-stat-label {
          line-height: 1.2;
          font-size: 0.65rem;
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          color: var(--c-text-muted);
        }
        .hero-stat-input {
          line-height: 1.2;
          width: 48px;
          background: var(--c-bg);
          border: 1px solid var(--c-border);
          border-radius: var(--r-sm);
          padding: var(--s-xs) var(--s-sm);
          color: var(--c-text);
          font-family: var(--f-heading);
          font-size: 1.05rem;
          font-weight: 800;
          text-align: center;
        }
        .hero-stat-input:focus {
          outline: none;
          border-color: var(--c-primary);
        }

        /* ── F-07: Character Details accordion ── */
        .char-details-accordion {
          border-top: 1px solid var(--c-border);
          padding-top: var(--s-sm);
        }
        .char-details-toggle {
          display: flex;
          align-items: center;
          gap: var(--s-xs);
          background: transparent;
          border: none;
          cursor: pointer;
          color: var(--c-text-muted);
          font-family: var(--f-body);
          font-size: 0.72rem;
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          padding: var(--s-xs) 0;
          transition: color var(--t-fast);
        }
        .char-details-toggle:hover { color: var(--c-text); }
        .char-details-filled-dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: var(--c-primary);
          flex-shrink: 0;
        }
        .char-details-chevron {
          flex-shrink: 0;
          transition: transform 220ms cubic-bezier(.22, .8, .25, 1);
        }
        .char-details-toggle[aria-expanded="true"] .char-details-chevron {
          transform: rotate(90deg);
        }
        .char-details-collapse {
          display: grid;
          grid-template-rows: 0fr;
          opacity: 0;
          visibility: hidden;
          transition: grid-template-rows 240ms cubic-bezier(.22, .8, .25, 1), opacity 180ms ease, visibility 0s linear 240ms;
        }
        .char-details-collapse[data-open="true"] {
          grid-template-rows: 1fr;
          opacity: 1;
          visibility: visible;
          transition: grid-template-rows 240ms cubic-bezier(.22, .8, .25, 1), opacity 200ms ease 40ms, visibility 0s linear 0s;
        }
        .char-details-collapse-inner {
          min-height: 0;
          overflow: hidden;
        }
        .char-details-body {
          display: flex;
          flex-direction: column;
          gap: var(--s-md);
          padding-top: var(--s-md);
        }
        .char-details-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
          gap: var(--s-md);
        }
        .char-details-grid--wide {
          grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
        }

        @media (max-width: 1050px) {
          .hero-stats-row { grid-template-columns: repeat(2, minmax(0, 1fr)); }
          .hero-stat-card--pl > svg, .hero-stat-card--hp > svg { display: none; }
        }

        @media (max-width: 560px) {
          .hero-stats-layout > .pp-review { width: 100%; }
          .hero-stats-row { width: 100%; }
          .hero-stats-row { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
        @media (max-width: 360px) {
          .hero-stats-row { grid-template-columns: minmax(0, 1fr); }
        }

        /* Mobile responsive layout */
        @media (max-width: 768px) {
          .hero-overview { grid-template-columns: minmax(0, 1fr); gap: var(--s-md); }
          .hero-stat-card { padding: 8px; gap: 4px; }
          .hero-stat-card--pl > svg, .hero-stat-card--hp > svg { display: none; }
          .hero-stat-label { font-size: 0.6rem; }
          .hero-identity {
            flex-direction: column;
            gap: var(--s-md);
          }
          .hero-fields {
            width: 100%;
          }
          .char-details-grid {
            grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
          }
          .char-details-grid--wide {
            grid-template-columns: 1fr;
          }
        }
        /* Keep the counters grouped on their own row on wide screens. */
        @media (min-width: 1150px) {
          .header-panel { padding: 18px 20px 12px; }
          .hero-overview { gap: 16px; }
          .hero-summary { gap: 12px; }
          .hero-fields { gap: 10px; min-width: 0; }
          .hero-name-input { border-bottom-width: 1px; line-height: 1.2; padding: 4px 0 6px; }
          .hero-meta-row { grid-template-columns: minmax(0, 1fr) minmax(0, 1.8fr) minmax(0, 1.15fr); gap: 10px; max-width: 44rem; }
          .hero-meta-row .hero-meta-field { min-width: 0; gap: 4px; }
          .hero-meta-row .hero-meta-field--identity { grid-column: auto; }
          .hero-meta-row label, .hero-stat-label { color: var(--c-text-secondary); letter-spacing: 0; text-transform: none; font-size: .75rem; }
          .hero-meta-row input { width: 100%; min-width: 0; min-height: 32px; padding: 4px 8px; }
          .hero-identity-row { gap: 6px; }
          .hero-identity-row input { flex-basis: 7rem; }
          .hero-stats-row {
            display: grid;
            grid-template-columns: minmax(120px, max-content) minmax(120px, max-content);
            gap: var(--s-sm);
            padding: 0;
            border: 0;
            background: transparent;
          }
          .hero-stat-card { padding: 8px 12px; border: 1px solid var(--c-border); border-radius: 8px; background: var(--c-surface-elevated); }
          .hero-stat-card:hover { border-color: var(--c-border-active); box-shadow: none; }

          .hero-stat-card > svg { display: none; }
          .hero-stat-info { width: 100%; gap: 6px; }
          .hero-stat-input { width: 2.2rem; min-width: 0; flex: 1; font-size: .95rem; }
          .hero-stat-card .number-input-wrapper { display: flex; width: 100%; }
          .hero-stat-card .number-input-btn { width: 24px; min-height: 26px; flex-shrink: 0; }
          .char-details-accordion { padding-top: 4px; }
        }
      `}</style>
    </section>
  );
}

export const HeaderPanel = memo(HeaderPanelComponent);
