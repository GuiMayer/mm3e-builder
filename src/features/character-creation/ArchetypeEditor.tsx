import { lazy, Suspense, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Layers, Undo2, Redo2, Check, PanelLeft, X, BookOpen } from 'lucide-react';
import { SheetScope } from '../../store/sheetScope';
import { useDialogFocus } from '../../shared/hooks/useDialogFocus';
import { AppDialogProvider } from '../../shared/ui/AppDialog';
import { useAppDialog } from '../../shared/ui/appDialogContext';
import { useActiveCharacter } from '../../shared/hooks/useActiveCharacter';
import { useCharacterActions } from '../../shared/hooks/useCharacterActions';
import { ViewContext } from '../../shared/hooks/viewSession';
import { SheetView } from '../sheet-core/SheetView';
import { PowerPointReview } from '../sheet-core/PowerPointReview';
import { NumberInput } from '../../shared/ui/NumberInput';
import { RuleEditor } from '../../shared/ui/RuleEditor';
import { createArchetypeDraft, type DraftSource } from './archetypeDraft';
import { makeModel, sections, physical, type Section } from './personalArchetypes';
import { useArchetypes, writeArchetypes } from './archetypeStore';
import { preparePortrait } from '../../services/portraits/portraitImages';
import { getPortrait } from '../../services/storage/portraitStorage';
import { createId } from '../../shared/lib/identity';
import type { IResource, ResourceType } from '../../entities/types';
import type { ResourceEditTarget } from '../../shared/lib/resourcePowers';
import './archetypes.css';

const ResourceDraft = lazy(() => import('./ArchetypeResource'));
const label = (key: Section) =>
  (
    ({
      identity:'header.identity',
      physical: 'arch.physical',
      portrait: 'portrait.title',
      attacks: 'creation.attacks',
      rules: 'menu.validationRules',
    }) as Partial<Record<Section, string>>
  )[key] ?? key + '.title';
function readImage(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
interface Props {
  saveToPack?:(model: ReturnType<typeof makeModel>)=>Promise<void>;
  source: DraftSource;
  exit: (saved?: string) => void;
}
export default function ArchetypeEditor({ source, exit,saveToPack }: Props) {
  const [session] = useState(() => createArchetypeDraft(source));
  return createPortal(
    <SheetScope.Provider value={session.stores}>
      <ViewContext.Provider value={null}>
        <AppDialogProvider>
          <Editor saveToPack={saveToPack} session={session} source={source} exit={exit} />
        </AppDialogProvider>
      </ViewContext.Provider>
    </SheetScope.Provider>,
    document.body,
  );
}
function Editor({ source, exit, saveToPack, session }: Props & { session: ReturnType<typeof createArchetypeDraft> }) {
  const { t } = useTranslation();
  const dialog = useAppDialog();
  const [library] = useState(() => useArchetypes.getState());
  const { character } = useActiveCharacter();
  const { updateHeader, setResourceLinks } = useCharacterActions();
  const { current, past, future } = session.useHistory();
  const { included, description, portrait } = current;
  const [resource, setResource] = useState<ResourceEditTarget | ResourceType>();
  const [drawer, setDrawer] = useState(false);
  useEffect(() => {
    const wide = window.matchMedia('(min-width: 1200px)');
    const reset = () => {
      if (wide.matches) setDrawer(false);
    };
    wide.addEventListener('change', reset);
    return () => wide.removeEventListener('change', reset);
  }, []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const side = useRef<HTMLElement>(null);
  const title = useId();
  const [active, setActive] = useState<Section>();
  const trigger = useRef<HTMLButtonElement>(null);
  function hideDrawer() {
    setDrawer(false);
    requestAnimationFrame(() => trigger.current?.focus());
  }
  const close = async () => {
    if (drawer) {
      hideDrawer();
      return;
    }
    if (
      !busy &&
      (current === session.initial ||
        (await dialog.confirm({
          message: t('arch.discard'),
          confirmLabel: t('arch.discardAction'),
          danger: true,
        })))
    )
      exit();
  };
  const drawerBoundary = useRef<HTMLElement>(null);
  useEffect(() => {
    drawerBoundary.current = drawer ? side.current : null;
  }, [drawer]);
  useDialogFocus(root, true, () => void close(), true, drawerBoundary);
  async function save() {
    if (busy || !character.header.name.trim()) return;
    setBusy(true);
    try {
      const model = makeModel(current, included, description, source.id, portrait);
      if(saveToPack) await saveToPack(model);else await writeArchetypes([model, ...library.items.filter((item) => item.id !== model.id)], library.source);
      exit(model.id);
    } catch {
      setError(t('arch.writeError'));
      setBusy(false);
    }
  }
  async function toggle(key: Section) {
    const removing = included.includes(key);
    let image = portrait;
    if (
      !removing &&
      key === 'portrait' &&
      !image &&
      !current.character.header.portraitUrl &&
      source.character.characterId
    ) {
      setBusy(true);
      try {
        const media = await getPortrait(source.character.characterId);
        if (media) image = await readImage(media.image);
      } catch {
        setError(t('portrait.copyError'));
        return;
      } finally {
        setBusy(false);
      }
    }
    session.change({
      included: removing ? included.filter((k) => k !== key) : [...included, key],
      portrait: image,
    });
  }
  function jump(key: Section) {
    setDrawer(false);
    const node = scroller.current?.querySelector<HTMLElement>('[data-arch-section="' + key + '"]');
    node?.scrollIntoView({
      block: 'start',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
    requestAnimationFrame(() => node?.focus({ preventScroll: true }));
  }
  function track() {
    const box = scroller.current!;
    const top = box.getBoundingClientRect().top + 60;
    const nodes = Array.from(box.querySelectorAll<HTMLElement>('[data-arch-section]'));
    const visible = nodes.find((el) => el.getBoundingClientRect().bottom > top);
    setActive(visible?.dataset.archSection as Section);
  }
  function savedResource(r: IResource, isNew: boolean) {
    const store = session.stores.resources.getState();
    if (isNew) {
      store.addResource(r);
      setResourceLinks([
        ...(character.resourceLinks ?? []),
        { id: createId(), resourceId: r.id, isFree: false },
      ]);
    } else store.updateResource(r);
    setResource(undefined);
  }
  return (
    <div
      className="modal-overlay arch-overlay"
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) void close();
      }}
    >
      <div
        className="arch-layout"
        role="dialog"
        aria-labelledby={title}
        aria-modal="true"
        tabIndex={-1}
        ref={root}
        data-history-shortcuts-disabled
        onKeyDown={(e) => {
          if (
            (e.ctrlKey || e.metaKey) &&
            ['z', 'y'].includes(e.key.toLowerCase()) &&
            !(e.target as HTMLElement).closest(
              'input,textarea,[contenteditable],.builder-overlay,.modal-content',
            )
          ) {
            e.preventDefault();
            e.stopPropagation();
            session.move(e.key.toLowerCase() === 'z' && !e.shiftKey);
          }
        }}
      >
        {drawer && <div className="arch-shade" onClick={hideDrawer} />}
        <aside ref={side} className="arch-inclusion" data-open={drawer} aria-label={t('arch.include')}>
          <div className="arch-heading">
            <Layers size={17} />
            <strong>{t('arch.include')}</strong>
            <button className="arch-compact" aria-label={t('builder.close')} onClick={hideDrawer}>
              <X size={18} />
            </button>
          </div>
          {sections.filter(k=>k!=='identity'||source.included.includes(k)).map((key) => (
            <div
              key={key}
              className="arch-option"
              data-active={active === key}
              data-on={included.includes(key)}
            >
              <input
                type="checkbox"
                className="app-checkbox"
                checked={included.includes(key)}
                aria-label={t(label(key))}
                disabled={busy}
                onChange={() => void toggle(key)}
              />
              <button
                type="button"
                onClick={() => (included.includes(key) ? jump(key) : void toggle(key))}
                disabled={busy}
              >
                {t(label(key))}
              </button>
            </div>
          ))}
        </aside>
        <div className="arch-sheet" inert={drawer}>
          <header className="arch-heading">
            <button
              ref={trigger}
              className="arch-compact"
              aria-label={t('arch.include')}
              onClick={() => {
                setDrawer(true);
                requestAnimationFrame(() => side.current?.querySelector('button')?.focus());
              }}
            >
              <PanelLeft size={19} />
            </button>
            <BookOpen size={18} />
            <h2 id={title}>{t(source.id ? 'arch.edit' : 'arch.new')}</h2>
            <button
              aria-label={t('menu.undo')}
              title={t('menu.undo')}
              disabled={!past.length || busy}
              onClick={() => session.move(true)}
            >
              <Undo2 size={16} />
            </button>
            <button
              aria-label={t('menu.redo')}
              title={t('menu.redo')}
              disabled={!future.length || busy}
              onClick={() => session.move(false)}
            >
              <Redo2 size={16} />
            </button>
            <button aria-label={t('common.cancel')} onClick={() => void close()}>
              <X size={16} />
              <span>{t('common.cancel')}</span>
            </button>
            <button
              className="arch-primary"
              disabled={busy || !character.header.name.trim()}
              onClick={() => void save()}
            >
              <Check size={16} />
              {t('common.save')}
            </button>
          </header>
          {error && (
            <p role="alert" className="arch-error">
              {error}
            </p>
          )}
          <div ref={scroller} className="arch-scroll" onScroll={track}>
            <SheetView
              editor={{
                included,
                header: (review, count) => (
                  <div className="arch-intro">
                    <div className="arch-title">
                      <input
                        className="hero-name-input"
                        maxLength={200}
                        aria-label={t('arch.name')}
                        placeholder={t('arch.name')}
                        value={character.header.name}
                        onChange={(e) => updateHeader({ name: e.target.value })}
                      />
                      <textarea
                        rows={2}
                        maxLength={4000}
                        aria-label={t('personalLibrary.description')}
                        placeholder={t('arch.description')}
                        value={description}
                        onChange={(e) => session.change({ description: e.target.value }, false)}
                      />
                    </div>
                    <div className="arch-stats">
                      <div>
                        <small>{t('header.powerLevel')}</small>
                        <NumberInput
                          min={1}
                          variant="compact"
                          value={character.header.powerLevel}
                          aria-label={t('header.powerLevel')}
                          onChange={(powerLevel) => updateHeader({ powerLevel: Math.max(1, powerLevel) })}
                        />
                      </div>
                      <PowerPointReview warnings={count} onReview={review} />
                    </div>
                  </div>
                ),
                extras: (
                  <>
                    {included.includes('identity')&&<div tabIndex={-1} data-arch-section="identity" className="panel arch-physical"><label>{t('header.identity')}<input className="app-input" value={character.header.identity} onChange={e=>updateHeader({identity:e.target.value})}/></label></div>}
                    {included.includes('physical') && (
                      <div tabIndex={-1} data-arch-section="physical" className="panel arch-physical">
                        {physical.map((k) => (
                          <label key={k}>
                            {t(`header.${k}`)}
                            <input
                              className="app-input"
                              value={character.header[k] ?? ''}
                              onChange={(e) => updateHeader({ [k]: e.target.value })}
                            />
                          </label>
                        ))}
                      </div>
                    )}
                    {included.includes('portrait') && (
                      <div tabIndex={-1} data-arch-section="portrait" className="panel arch-photo">
                        {(portrait || character.header.portraitUrl) && (
                          <img
                            src={portrait || character.header.portraitUrl}
                            alt=""
                            referrerPolicy="no-referrer"
                          />
                        )}
                        <label>
                          {t('portrait.title')}
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            onChange={async (e) => {
                              const f = e.target.files?.[0];
                              if (!f) return;
                              setBusy(true);
                              try {
                                const media = await preparePortrait(f);
                                session.change({
                                  portrait: await readImage(media.image),
                                  character: {
                                    ...current.character,
                                    header: { ...current.character.header, portraitUrl: undefined },
                                  },
                                });
                              } catch {
                                setError(t('portrait.invalidImage'));
                              } finally {
                                setBusy(false);
                              }
                            }}
                          />
                        </label>
                      </div>
                    )}
                    {included.includes('rules') && (
                      <section tabIndex={-1} data-arch-section="rules" className="panel cfg-quick-body">
                        <RuleEditor tabId={session.id} />
                      </section>
                    )}
                  </>
                ),
              }}
              onCreateResource={setResource}
              onEditResource={setResource}
            />
          </div>
        </div>
        {resource && (
          <Suspense fallback={null}>
            <ResourceDraft target={resource} close={() => setResource(undefined)} save={savedResource} />
          </Suspense>
        )}
      </div>
    </div>
  );
}
