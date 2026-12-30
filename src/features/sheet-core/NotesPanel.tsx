import { useViewState } from '../../shared/hooks/viewSession';
import { memo, useId } from 'react';
import { useShallow } from 'zustand/react/shallow';

import { useCharacterSelector } from '../../shared/hooks/useActiveCharacter';
import { useCharacterActions } from '../../shared/hooks/useCharacterActions';
import { useTranslation } from 'react-i18next';
import { ChevronRight } from 'lucide-react';
import './sheetDisclosure.css';

/**
 * F-14: Background & Notes panel
 * Collapsible free-text textarea at the bottom of the character sheet.
 */
function NotesPanelComponent() {
  const { t } = useTranslation();
  const character = useCharacterSelector(useShallow((value) => ({ notes: value.notes })));
  const { setNotes } = useCharacterActions();
  const notes = character.notes ?? '';
  const [open, setOpen] = useViewState('notes', false);
  const bodyId = useId();
  const titleId = `${bodyId}-title`;
  const countId = `${bodyId}-count`;

  return (
    <section data-landmark="notes" className="panel notes-panel">
      <div className={`panel-header sheet-disclosure-header${open ? '' : ' sheet-disclosure-header--collapsed'}`}>
        <h2 className="panel-title">
          <button
            type="button"
            className="sheet-disclosure-toggle"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            aria-controls={bodyId}
            aria-labelledby={titleId}
            aria-describedby={notes && !open ? countId : undefined}
          >
            <span className="sheet-disclosure-title" id={titleId}>
              {t('notes.title')}
            </span>
            {notes && !open && (
              <span className="sheet-disclosure-status" id={countId}>{t('notes.charCount', { count: notes.length })}</span>
            )}
            {/* The same icon rotates with aria-expanded in both states. */}
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        </h2>
      </div>

      <div id={bodyId} className="sheet-disclosure-body" inert={!open}>
        <div>
          <textarea
            className="notes-textarea"
            aria-labelledby={titleId}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder={t('notes.placeholder')}
            rows={6}
          />
          {notes.length > 0 && (
            <div className="notes-footer">
              {t('notes.charCount', { count: notes.length })}
            </div>
          )}
        </div>
      </div>

      <style>{`
        .notes-textarea {
          width: 100%;
          background: var(--c-bg);
          border: 1px solid var(--c-border);
          border-radius: var(--r-md);
          padding: var(--s-md);
          color: var(--c-text);
          font-family: var(--f-body);
          font-size: 0.875rem;
          line-height: 1.6;
          resize: vertical;
          min-height: 120px;
          transition: border-color var(--t-fast);
          box-sizing: border-box;
        }
        .notes-textarea:focus {
          outline: none;
          border-color: var(--c-primary);
          box-shadow: 0 0 0 2px rgba(var(--c-primary-rgb, 99 102 241), 0.1);
        }
        .notes-textarea::placeholder { color: var(--c-text-muted); }
        .notes-footer {
          text-align: right;
          font-size: 0.7rem;
          color: var(--c-text-muted);
          margin-top: var(--s-xs);
        }
      `}</style>
    </section>
  );
}

export const NotesPanel = memo(NotesPanelComponent);
