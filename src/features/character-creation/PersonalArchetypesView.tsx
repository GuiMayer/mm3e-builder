import {usePackSource} from '../content-packs/usePackSource';
import { useState, useMemo, useEffect, useRef, Suspense, lazy } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Plus, Search, Pencil, Trash2, Copy, Download, LibraryBig } from 'lucide-react';
import { useAppDialog } from '../../shared/ui/appDialogContext';
import { NumberInput } from '../../shared/ui/NumberInput';
import { Modal } from '../../shared/ui/Modal';
import { useResourcesStore } from '../../store/resourcesStore';
import { useAppStore } from '../../store/appStore';
import { getActiveValidationRules } from '../../shared/lib/validationRules';
import { calculateCharacterPointSummary, budgetStatus } from '../../shared/lib/pointSummary';
import { createDefaultCharacter } from '../../entities/characterDefaults';
import { POWER_DEFS, MODIFIER_DEFS } from '../../entities/gameDataLoaders';
import { downloadBlob, sanitizeFileName } from '../../services/downloadHelper';
import { withImportedPortraits } from '../../services/portraitBundle';
import { preparePortrait } from '../../services/portraits/portraitImages';
import { createId } from '../../shared/lib/identity';
import { getDuplicateCharacterName } from '../../entities/characterOperations';
import { ArchetypePreview } from './ArchetypePreview';
import { commitCharacterCreation } from './commitCharacterCreation';
import { loadArchetypes, useArchetypes, writeArchetypes } from './archetypeStore';
import {
  standard,
  instantiatePersonal,
  serializeArchetypes,
  type PersonalArchetype,
} from './personalArchetypes';
import type { DraftSource } from './archetypeDraft';
import { animatePanel } from '../../shared/ui/panelMotion';
import './archetypes.css';

const Editor = lazy(() => import('./ArchetypeEditor'));
const summaryFor = ({ character, resources }: Pick<PersonalArchetype, 'character' | 'resources'>) =>
  calculateCharacterPointSummary(character, resources, POWER_DEFS, MODIFIER_DEFS);

export function PersonalArchetypesView({
  back,
  onCreated,
  detail,
  show,
  hydrated,
}: {
  back: () => void;
  onCreated: (id: string) => void;
  detail: boolean;
  show: (flag: boolean) => void;
  hydrated: boolean;
}) {
  const { t } = useTranslation();
  const dialog = useAppDialog();
  const { items, source } = useArchetypes();
  const [error, setError] = useState('');
  const [query, search] = useState('');
  const [level, filter] = useState('');
  const [selected, select] = useState('');
  const [editing, edit] = useState<DraftSource>();
  const [creating, create] = useState<PersonalArchetype>();
  const pane = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    loadArchetypes().then(
      () => {
        if (alive) setReady(true);
      },
      () => {
        if (alive) setError('arch.readError');
      },
    );
    return () => {
      alive = false;
    };
  }, []);
  const packs=usePackSource('hero',items,()=>{show(false);filter('');select('')})
  const shown=packs.values
  const entries = useMemo(() => shown.map((m) => ({ m, cost: summaryFor(m).totalSpent })), [shown]);
  const matches = entries.filter(
    ({ m }) =>
      (!level || String(m.character.header.powerLevel) === level) &&
      (m.name + ' ' + m.description).toLocaleLowerCase().includes(query.toLocaleLowerCase().trim()),
  );
  const model = (matches.find(({ m }) => m.id === selected) ?? matches[0])?.m;
  function open(m?: PersonalArchetype) {
    const resources = useResourcesStore.getState().resources;
    edit(
      m
        ? {
            ...m,
            resources: [...m.resources, ...resources.filter((r) => !m.resources.some((x) => x.id === r.id))],
          }
        : { character: createDefaultCharacter(), resources, description: '', included: standard },
    );
  }
  function focus(id: string, reset = false) {
    if (reset) {
      search('');
      filter('');
    }
    select(id);
    show(true);
    setError('');
    requestAnimationFrame(() => {
      const preview = pane.current?.querySelector<HTMLElement>('.power-library-preview');
      if (preview) {
        preview.scrollTop = 0;
        if (matchMedia('(max-width:700px)').matches) {
          animatePanel(preview, 'forward');
          preview.querySelector('button')?.focus();
        }
      }
    });
  }
  async function duplicate(m: PersonalArchetype) {
    const copy = {
      ...m,
      id: createId(),
      name: getDuplicateCharacterName(
        m.name,
        items.map((it) => it.name),
      ),
    };
    try {
      await writeArchetypes([copy, ...items], source);
      packs.personal();
      focus(copy.id, true);
    } catch {
      setError('arch.writeError');
    }
  }
  async function remove(m: PersonalArchetype) {
    if (
      !(await dialog.confirm({
        message: t('arch.delete', { name: m.name }),
        confirmLabel: t('common.delete'),
        danger: true,
      }))
    )
      return;
    try {
      await writeArchetypes(
        items.filter((it) => it.id !== m.id),
        source,
      );
      show(false);
    } catch {
      setError('arch.writeError');
    }
  }
  return (
    <>
      <div className="power-library-filters arch-filters">{packs.filter}
        <button aria-label={t('creation.startBack')} onClick={back}>
          <ArrowLeft size={16} />
          <span>{t('creation.startBack')}</span>
        </button>
        <label className="power-library-search">
          <Search size={16} />
          <input
            aria-label={t('creation.search')}
            placeholder={t('creation.search')}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select
          className="app-select"
          value={level}
          aria-label={t('header.powerLevel')}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">{t('arch.all')}</option>
          {[...new Set(shown.map((m) => m.character.header.powerLevel))]
            .sort((a, b) => a - b)
            .map((n) => (
              <option key={n} value={n}>
                {t('roster.plShort')} {n}
              </option>
            ))}
        </select>
        <button className="arch-add" title={t('arch.new')} aria-label={t('arch.new')} disabled={!ready} onClick={() => open()}>
          <Plus size={16} />
          <span>{t('arch.new')}</span>
        </button>
      </div>
      {error && (
        <p className="arch-error" role="alert">
          {t(error)}
        </p>
      )}
      <div ref={pane} className="power-library-workspace power-library-workspace--no-sidebar">
        <div className="power-library-results">
          {!matches.length && (
            <div className="arch-empty">
              <LibraryBig size={32} aria-hidden="true"/>
              <p>{t(!ready ? 'common.loading' : shown.length ? 'powerLibrary.noResults' : 'arch.empty')}</p>

            </div>
          )}
          {matches.map(({ m, cost }) => (
            <button
              key={m.id}
              className="power-library-result"
              aria-pressed={model === m}
              onClick={() => focus(m.id)}
            >
              <strong>{m.name}</strong>
              <small>
                {t('roster.plShort')} {m.character.header.powerLevel} · {cost} PP{packs.suffix(m)}
              </small>

            </button>
          ))}
        </div>
        <section className="power-library-preview">
          <button
            className="power-library-back"
            onClick={() => {
              show(false);
              requestAnimationFrame(() => {
                const list = pane.current?.querySelector('.power-library-results');
                animatePanel(list, 'back');
                list?.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus();
              });
            }}
          >
            <ArrowLeft size={16} />
            {t('powerLibrary.back')}
          </button>
          {model ? (
            <>
              <div className="arch-heading">
                <h3>{model.name}</h3>
                <button hidden={!!packs.origin(model)} disabled={!!packs.origin(model)} title={t('common.edit')} aria-label={t('arch.edit')} onClick={() => open(model)}>
                  <Pencil size={16} />
                </button>
                <button
                  title={t('personalLibrary.duplicate')}
                  aria-label={t('personalLibrary.duplicate')}
                  onClick={() => void duplicate(model)}
                >
                  <Copy size={16} />
                </button>
                <button
                  title={t('transfer.export')}
                  aria-label={t('transfer.export')}
                  onClick={() =>
                    void downloadBlob(
                      new Blob([serializeArchetypes([packs.original(model)])], { type: 'application/json' }),
                      sanitizeFileName(model.name) + '.archetype.json',
                    )
                  }
                >
                  <Download size={16} />
                </button>
                <button
                  disabled={!!packs.origin(model)} hidden={!!packs.origin(model)} title={t('common.delete')}
                  aria-label={t('common.delete')}
                  onClick={() => void remove(model)}
                >
                  <Trash2 size={16} />
                </button>
              </div>
              <p>{model.description}</p>
              <ArchetypePreview preview={{ ...model, summary: summaryFor(model) }} />
              {model.character.complications.map((c, i) => (
                <p key={i}>
                  {c.title} · {c.description}
                </p>
              ))}
              {model.character.notes && <p>{model.character.notes}</p>}
              <footer>
                <strong>
                  {t('roster.plShort')} {model.character.header.powerLevel} · {summaryFor(model).totalSpent}{' '}
                  PP
                </strong>
                <button className="power-library-apply" disabled={!hydrated} onClick={() => create(packs.original(model))}>
                  <Plus size={16} />
                  {t('creation.create')}
                </button>
              </footer>
            </>
          ) : (
            <div className="arch-empty">
              <LibraryBig size={32} />
              {t('arch.mine')}
            </div>
          )}
        </section>
      </div>
      {editing && (
        <Suspense fallback={null}>
          <Editor
            source={editing}
            exit={(id) => {
              edit(undefined);
              if (id) {packs.personal();focus(id, true);}
              else show(detail);
            }}
          />
        </Suspense>
      )}
      {creating && <CreateCopy model={creating} close={() => create(undefined)} onCreated={onCreated} />}
    </>
  );
}

function CreateCopy({
  model,
  close,
  onCreated,
}: {
  model: PersonalArchetype;
  close: () => void;
  onCreated: (id: string) => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState(model.name);
  const [level, setLevel] = useState(model.character.header.powerLevel);
  const [resources, setResources] = useState(true);
  const [rules, setRules] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const defaults = useAppStore((s) => s.validationRules);
  const data = useMemo(
    () => instantiatePersonal(model, name.trim(), level, resources, rules),
    [model, name, level, resources, rules],
  );
  const summary = summaryFor(data);
  const status = budgetStatus(summary, getActiveValidationRules(data.character.validationRules ?? defaults));
  async function commit() {
    setBusy(true);
    try {
      const photos = model.portrait
        ? [
            {
              characterId: data.character.characterId!,
              media: await preparePortrait(await (await fetch(model.portrait)).blob(), true),
            },
          ]
        : [];
      const id = await withImportedPortraits(photos, () => commitCharacterCreation(data));
      onCreated(id);
    } catch {
      setError(true);
      setBusy(false);
    }
  }
  return (
    <Modal isOpen compact title={t('creation.title')} onClose={close} dismissible={!busy}>
      <div className="arch-create">
        <label>
          {t('header.heroName')}
          <input className="app-input" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          {t('header.powerLevel')}
          <NumberInput min={1} value={level} onChange={(n) => setLevel(Math.max(1, n))} />
        </label>
        {!!model.resources.length && (
          <label>
            <input type="checkbox" checked={resources} onChange={(e) => setResources(e.target.checked)} />
            {t('arch.copyResources')}
          </label>
        )}
        {model.included.includes('rules') && (
          <label>
            <input type="checkbox" checked={rules} onChange={(e) => setRules(e.target.checked)} />
            {t('arch.copyRules')}
          </label>
        )}
        <strong className={status.isOverBudget ? 'arch-warning' : ''}>
          {summary.totalSpent} {status.isBudgetEnforced ? '/ ' + summary.totalAvailable : ''} PP
          {status.isOverBudget && ' · ' + t('audit.excess', { value: -summary.remaining })}
        </strong>
        {error && <p role="alert">{t('creation.storageError')}</p>}
        <button className="btn btn--primary" disabled={!name.trim() || busy} onClick={() => void commit()}>
          {t('creation.create')}
        </button>
      </div>
    </Modal>
  );
}
