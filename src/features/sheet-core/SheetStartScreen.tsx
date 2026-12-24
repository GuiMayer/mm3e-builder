import { useId } from 'react';
import { FilePlus, LibraryBig, Undo2, Upload, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import './sheetStartScreen.css';

export interface SheetStartScreenProps {
  mode: 'first-access' | 'closed-tabs';
  savedCount: number;
  canUndoDelete: boolean;
  hydrated: boolean;
  creationError: string | null;
  onCreateBlank: () => void;
  onChooseArchetype: () => void;
  onImport: () => void;
  onOpenRoster: () => void;
  onUndoDelete: () => void;
}

export function SheetStartScreen({
  mode,
  savedCount,
  canUndoDelete,
  hydrated,
  creationError,
  onCreateBlank,
  onChooseArchetype,
  onImport,
  onOpenRoster,
  onUndoDelete,
}: SheetStartScreenProps) {
  const { t } = useTranslation();
  const headingId = useId();
  const isClosedTabs = mode === 'closed-tabs';

  return (
    <section className="panel sheet-start" aria-labelledby={headingId}>
      <header className="sheet-start-header">
        <h2 id={headingId} className="sheet-start-title">
          {t(isClosedTabs ? 'sheetStart.closedTabsTitle' : 'sheetStart.firstAccessTitle')}
        </h2>
        <p className="sheet-start-subtitle">
          {t(
            isClosedTabs ? 'sheetStart.closedTabsSubtitle' : 'sheetStart.firstAccessSubtitle',
            { count: savedCount },
          )}
        </p>
      </header>

      {isClosedTabs && (
        <>
          <button
            type="button"
            className="sheet-start-action sheet-start-action--wide sheet-start-primary-action"
            onClick={onOpenRoster}
          >
            <span className="sheet-start-icon" aria-hidden="true">
              <Users size={22} />
            </span>
            <span className="sheet-start-copy">
              <strong>{t('sheetStart.openSaved', { count: savedCount })}</strong>
              <small>{t('sheetStart.openSavedHelp')}</small>
            </span>
          </button>

          <div className="sheet-start-divider" role="presentation">
            <span>{t('sheetStart.orStartNew')}</span>
          </div>
        </>
      )}

      <div className="sheet-start-grid">
        <button
          type="button"
          className={`sheet-start-action ${isClosedTabs ? '' : 'sheet-start-primary-action'}`}
          disabled={!hydrated}
          onClick={onCreateBlank}
        >
          <span className="sheet-start-icon" aria-hidden="true">
            <FilePlus size={22} />
          </span>
          <span className="sheet-start-copy">
            <strong>{t('sheetStart.blank')}</strong>
            <small>{t('sheetStart.blankHelp')}</small>
          </span>
        </button>

        <button
          type="button"
          className="sheet-start-action"
          disabled={!hydrated}
          onClick={onChooseArchetype}
        >
          <span className="sheet-start-icon" aria-hidden="true">
            <LibraryBig size={22} />
          </span>
          <span className="sheet-start-copy">
            <strong>{t('sheetStart.archetype')}</strong>
            <small>{t('sheetStart.archetypeHelp')}</small>
          </span>
        </button>

        <button
          type="button"
          className="sheet-start-action"
          onClick={onImport}
        >
          <span className="sheet-start-icon" aria-hidden="true">
            <Upload size={22} />
          </span>
          <span className="sheet-start-copy">
            <strong>{t('sheetStart.import')}</strong>
            <small>{t('sheetStart.importHelp')}</small>
          </span>
        </button>
      </div>

      {creationError && (
        <p className="sheet-start-error" role="alert">
          {t(creationError)}
        </p>
      )}

      {!isClosedTabs && canUndoDelete && (
        <div className="sheet-start-undo">
          <button type="button" className="sheet-start-undo-btn" onClick={onUndoDelete}>
            <Undo2 size={15} aria-hidden="true" />
            <span>{t('sheetStart.undoDelete')}</span>
          </button>
        </div>
      )}
    </section>
  );
}
