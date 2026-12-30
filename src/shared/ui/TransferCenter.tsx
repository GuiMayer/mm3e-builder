import {loadPacks} from '../../features/content-packs/store';
import { loadArchetypes } from '../../features/character-creation/archetypeStore';
import { useState, useMemo, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ChevronDown,
  Download,
  Upload,
  Info,
  LockKeyhole,
  Users,
  Boxes,
  Image,
  Settings2,
  BookOpen,
  AlertTriangle,
  Check,
  Search,
  Archive,
  type LucideIcon,
} from 'lucide-react';
import { Modal } from './Modal';
import { useAppDialog } from './appDialogContext';
import { captureLocal, checkLibraries, commitTransfer } from '../../services/transferStorage';
import {
  extension,
  linkedIds,
  makeDownload,
  mergeData,
  missingLinks,
  subset,
  type DataSet,
  type Decisions,
  type Transfer,
  type Selection,
  type Choice,
} from '../../services/dataTransfer';
import { downloadBlob } from '../../services/downloadHelper';
import { I18nError } from '../../services/character-file/errors';
import { collectLocalPortraits } from '../../services/portraitBundle';
import { readPreferences } from '../../services/transferPreferences';
import { useCharactersStore } from '../../store/charactersStore';
import { resolveOpenCharacter, useTabSessionStore } from '../../features/sheet-core/tabSessionStore';
import './transfer.css';

export type Preset = 'current' | 'custom' | 'full' | 'resources' | 'models';
export type Request = { preset: Preset } | { incoming: Transfer; name: string; samePhotos: Set<string> };
type Item = { id: string; name: string; hint?: string; type?: string; locked?: boolean };
type GroupKey = 'archetypes' | 'tabs' | 'resources' | 'models' | 'preferences';
function Group({
  icon: Icon,
  title,
  items,
  selected,
  change,
  locked,
  extra,
  initial = false,
}: {
  icon: LucideIcon;
  title: string;
  items: Item[];
  selected: string[];
  change: (ids: string[]) => void;
  locked?: boolean;
  extra?: string;
  initial?: boolean;
}) {
  const { t } = useTranslation();
  const [open, toggle] = useState(initial);
  const [query, search] = useState('');
  const [type, filter] = useState('');
  const ids = items.map((i) => i.id);
  const count = items.filter((i) => locked || i.locked || selected.includes(i.id)).length;
  const all = count === items.length && count > 0;
  const types = [...new Set(items.flatMap((i) => (i.type ? [i.type] : [])))];
  const shown = items.filter(
    (i) => (!type || type === i.type) && i.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
  );
  const update = (keys: string[], add: boolean) =>
    change(add ? [...new Set([...selected, ...keys])] : selected.filter((id) => !keys.includes(id)));
  return (
    <div className={'tx-group' + (open ? ' expanded' : '')}>
      <div className="tx-row">
        {locked ? (
          <LockKeyhole size={16} aria-label={t('transfer.required')} />
        ) : (
          <input
            aria-label={title}
            type="checkbox"
            disabled={!items.length}
            checked={all}
            ref={(el) => {
              if (el) el.indeterminate = count > 0 && !all;
            }}
            onChange={() => update(ids, !all)}
          />
        )}
        <button disabled={!items.length} aria-expanded={open} onClick={() => toggle(!open)}>
          <Icon size={17} />
          <strong>{title}</strong>
          <small>{locked ? count : count + ' / ' + items.length}</small>
          <ChevronDown className="tx-chevron" size={16} />
        </button>
      </div>
      {open && items.length > 0 && (
        <div className="tx-items">
          {extra && <p>{extra}</p>}
          {(items.length > 5 || types.length > 1) && (
            <div className="tx-search">
              <Search size={15} />
              <input
                type="search"
                aria-label={t('transfer.search')}
                placeholder={t('transfer.search')}
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              {types.length > 1 && (
                <select
                  aria-label={t('resources.filterLabel')}
                  value={type}
                  onChange={(e) => filter(e.target.value)}
                >
                  <option value="">{t('resources.allTypes')}</option>
                  {types.map((v) => (
                    <option key={v} value={v}>
                      {t(`resources.type.${v}`)}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
          {(query || type) && !locked && shown.length > 0 && (
            <button
              className="tx-filter"
              onClick={() =>
                update(
                  shown.map((i) => i.id),
                  !shown.every((i) => selected.includes(i.id)),
                )
              }
            >
              {t(shown.every((i) => selected.includes(i.id)) ? 'transfer.unselect' : 'transfer.select')}
            </button>
          )}
          <div className="tx-list">
            {shown.map((i) => (
              <label key={i.id}>
                {locked ? (
                  <Check size={15} />
                ) : (
                  <input
                    type="checkbox"
                    checked={!!i.locked || selected.includes(i.id)}
                    disabled={i.locked}
                    onChange={(e) => update([i.id], e.target.checked)}
                  />
                )}
                <span>{i.name}</span>
                <small>{i.hint}</small>
              </label>
            ))}
            {!shown.length && <p>{t('transfer.noResults')}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
function defaults(data: DataSet, preset: Preset, importing = false): Selection {
  const all = preset === 'full' || (preset === 'custom' && importing);
  const tabs = data.tabs.filter((t) => all || (preset === 'current' && data.activeId === t.id));
  const required = linkedIds(tabs);
  return {
    tabs: tabs.map((t) => t.id),
    resources: data.resources
      .filter((r) => preset === 'resources' || (all && !required.has(r.id)))
      .map((r) => r.id),
    archetypes: all ? data.archetypes?.map(m=>m.id) ?? [] : [],
    models: all || preset === 'models' ? data.models.map((m) => m.id) : [],
    preferences:
      preset === 'full' || (importing && !data.tabs.length && !data.models.length && !data.resources.length)
        ? Object.keys(data.preferences)
        : [],
    portraits: true,
  };
}
type CenterProps = { request: Request; close: () => void; onRestore?: () => void };
export default function TransferCenter(props: CenterProps) {
  const [state,set]=useState<'pending'|'ready'|'failed'>('pending');
  useEffect(()=>{
    let active=true;
    Promise.all([loadPacks(),loadArchetypes()]).then(()=>{if(active)set('ready');},()=>{if(active)set('failed');});
    return ()=>{active=false;};
  },[]);
  if(state==='pending') return null;
  return <LoadedTransferCenter {...props} unavailable={state==='failed'}/>;
}
function LoadedTransferCenter({ request, close, onRestore, unavailable }: CenterProps & {unavailable:boolean}) {
  const { t, i18n } = useTranslation();
  const tr = (key: string) => t(`transfer.${key}`);
  const dialog = useAppDialog();
  const hiddenTabIds = useTabSessionStore((s) => s.hiddenTabIds);
  const [snapshot] = useState(captureLocal);
  const incoming = 'incoming' in request ? request.incoming : null;
  const [source, setSource] = useState<DataSet>(()=>unavailable ? {...(incoming ?? snapshot.base),archetypes:undefined} : incoming ?? snapshot.base);
  const hasOpenCurrent = resolveOpenCharacter(source.tabs, source.activeId, hiddenTabIds).hasOpenCharacter;
  const [preset, setPreset] = useState<Preset>('preset' in request ? request.preset : 'custom');
  const [selection, setSelection] = useState(() => defaults(source, preset, !!incoming));
  const [loading, setLoading] = useState(!incoming);
  const [failedTabs, setFailures] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [choices, setChoices] = useState<Decisions>({});
  const [restore, setRestore] = useState(false);
  const [confirm, ask] = useState(false);
  useEffect(() => {
    if (incoming) return;
    let disposed = false;
    const data = unavailable ? {...snapshot.base,archetypes:undefined} : snapshot.base;
    const failed: string[] = [];
    void Promise.all(
      data.tabs.map(async (tab) => {
        try {
          return await collectLocalPortraits([tab.character]);
        } catch {
          failed.push(tab.id);
          return [];
        }
      }),
    )
      .then((images) => {
        if (disposed) return;
        let preferences: DataSet['preferences'] = {};
        try {
          preferences = readPreferences();
        } catch {
          setError('transfer.stale');
        }
        const loaded = {
          ...data,
          preferences,
          portraits: [...new Map(images.flat().map((p) => [p.characterId, p])).values()],
        };
        setSource(loaded);
        setFailures(failed);
        setSelection(defaults(loaded, 'preset' in request ? request.preset : 'current'));
        setLoading(false);
      })
      .catch(() => {
        if (!disposed) {
          setLoading(false);
          setError('transfer.stale');
        }
      });
    return () => {
      disposed = true;
    };
  }, [incoming, snapshot, request, unavailable]);
  const selected = useMemo(() => subset(source, selection), [source, selection]);
  const plan = useMemo(
    () =>
      incoming && !restore
        ? mergeData(
            snapshot.base,
            selected,
            choices,
            'samePhotos' in request ? request.samePhotos : undefined,
          )
        : null,
    [incoming, restore, snapshot, selected, choices, request],
  );
  const failures = selected.tabs
    .filter((t) => failedTabs.includes(t.id))
    .map((t) => t.character.header.name || t.label);
  const required = linkedIds(selected.tabs);
  const used = linkedIds(source.tabs);
  const missing = missingLinks(selected).filter(
    (id) => !incoming || restore || !snapshot.base.resources.some((r) => r.id === id),
  );
  const full = preset === 'full';
  const format = extension(selected, full).toUpperCase();
  const prefs = Object.keys(source.preferences);
  const neededPortraits = source.portraits.filter((p) =>
    selected.tabs.some((t) => t.character.characterId === p.characterId),
  );
  const summary = [
    ['tabs', selected.tabs.length],
    ['resources', selected.resources.length],
    ['models', selected.models.length],
    ['archetypes', selected.archetypes?.length ?? 0],
    ['images', selected.portraits.length],
    ['preferences', Object.keys(selected.preferences).length],
  ]
    .filter(([, n]) => n)
    .map(([k, n]) => t(`transfer.total.${k}`, { count: Number(n) }))
    .join(' · ');
  function choose(p: Preset) {
    setChoices({});
    setPreset(p);
    if (p !== 'custom' || incoming) setSelection(defaults(source, p, !!incoming));
    setRestore(false);
    ask(false);
    setError('');
  }
  function edit(change: Partial<Selection>) {
    setSelection({ ...selection, ...change });
    setPreset('custom');
    setRestore(false);
    ask(false);
    setError('');
  }
  const group = (key: GroupKey) => ({
    selected: selection[key] ?? [],
    change: (ids: string[]) => edit({ [key]: ids }),
  });
  function resourceItems(filter: (id: string) => boolean) {
    return source.resources
      .filter((r) => filter(r.id))
      .map((r) => {
        const owners = selected.tabs.filter((tab) =>
          tab.character.resourceLinks?.some((l) => l.resourceId === r.id),
        );
        return {
          id: r.id,
          name: r.name || tr('unnamed'),
          type: r.type,
          hint: owners.length
            ? owners.map((o) => o.character.header.name || o.label).join(', ')
            : t(`resources.type.${r.type}`),
        };
      });
  }
  const linked = resourceItems((id) => required.has(id));
  const free = resourceItems((id) => !used.has(id));
  const others = resourceItems((id) => used.has(id) && !required.has(id));
  const destructive = restore || plan?.conflicts.some((c) => choices[c.key] === 'replace');
  const unresolved = plan?.conflicts.filter((c) => !choices[c.key]).length ?? 0;
  async function submit() {
    if (busy) return;
    if (destructive && !confirm) {
      ask(true);
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (incoming) {
        const scope = restore ? incoming : selected;
        const reload = await commitTransfer(
          snapshot,
          plan?.data ?? incoming,
          scope,
          restore ? (incoming.kind === 'full' ? 'full' : 'legacy') : 'merge',
        );
        close();
        if (restore && !reload) {
          useTabSessionStore.getState().showAllTabs();
          onRestore?.();
        }
        if (reload) window.location.reload();
        else {
          if (!restore) {
            const beforeById = new Map(snapshot.base.tabs.map((tab) => [tab.id, tab.character]));
            const changedIds = useCharactersStore
              .getState()
              .tabs
              .filter((tab) => beforeById.get(tab.id) !== tab.character)
              .map((tab) => tab.id);
            if (changedIds.length > 0) {
              useTabSessionStore.getState().showTabs(changedIds);
              if (!hasOpenCurrent) {
                useCharactersStore.getState().setActiveCharacter(changedIds[0]);
              }
            }
          }
          await dialog.alert({ message: tr('done') });
        }
      } else {
        const state = useCharactersStore.getState();
        if (full && (!state.isDraftHydrated || state.draftLoadError || !source.preferences.theme))
          throw new I18nError('transfer.stale');
        snapshot.check();
        checkLibraries(
          full || !!selected.models.length,
          full || !!selected.resources.length,
          full ? 'write' : 'export-partial',
        );
        const file = await makeDownload(full?{...selected,packs:source.packs}:selected, full, i18n.language);
        if (await downloadBlob(file.blob, file.name)) close();
      }
    } catch (e) {
      setError(e instanceof I18nError ? e.i18nKey : incoming ? 'transfer.importError' : 'bundle.exportError');
    } finally {
      setBusy(false);
    }
  }
  const modes = ['current', 'custom', 'full'] as const;
  const Icon = incoming ? Upload : full ? Archive : Download;
  return (
    <div className="tx">
      <Modal compact isOpen dismissible={!busy} onClose={close} title={tr(incoming ? 'import' : 'export')}>
        {loading ? (
          <p role="status">{tr('loading')}</p>
        ) : (
          <>
            {incoming ? (
              <div className="tx-file">
                <Archive size={17} />
                <strong>{'name' in request && request.name}</strong>
                <small>{incoming.date && new Date(incoming.date).toLocaleDateString(i18n.language)}</small>
              </div>
            ) : (
              <div className="tx-modes" data-active={preset === 'current' ? '0' : full ? '2' : '1'}>
                <span className="tx-modes-indicator" aria-hidden="true" />
                {modes.map((mode) => (
                  <button
                    key={mode}
                    aria-pressed={mode === preset || (mode === 'custom' && !full && preset !== 'current')}
                    disabled={mode === 'current' && !hasOpenCurrent}
                    onClick={() => choose(mode)}
                  >
                    {tr(mode)}
                  </button>
                ))}
              </div>
            )}
            <div className="tx-scroll">
              {incoming && incoming.kind !== 'partial' && (
                <div className="tx-method">
                  <label>
                    <input type="radio" checked={!restore} onChange={() => choose('custom')} />
                    {tr('merge')}
                  </label>
                  <label>
                    <input
                      type="radio"
                      checked={restore}
                      onChange={() => {
                        choose('full');
                        setRestore(true);
                      }}
                    />
                    {tr(incoming.kind === 'full' ? 'restore' : 'legacy')}
                  </label>
                </div>
              )}
              <div className="tx-groups">
                {!!source.tabs.length && (
                  <Group
                    icon={Users}
                    title={tr('tabs')}
                    items={source.tabs.map((tab) => ({
                      id: tab.id,
                      name: tab.character.header.name || tab.label,
                      hint:
                        (tab.id === source.activeId ? tr('active') + ' · ' : '') +
                        tr('pl') +
                        ' ' +
                        tab.character.header.powerLevel,
                    }))}
                    {...group('tabs')}
                  />
                )}
                {!!linked.length && (
                  <Group
                    locked
                    icon={Boxes}
                    title={tr('linked')}
                    items={linked}
                    {...group('resources')}
                    extra={tr('linkedHint')}
                  />
                )}
                {!!free.length && (
                  <Group icon={Boxes} title={tr('free')} items={free} {...group('resources')} />
                )}
                {!!others.length && (
                  <Group icon={Boxes} title={tr('others')} items={others} {...group('resources')} />
                )}
                {(!!neededPortraits.length || !!failures.length) && (
                  <label className="tx-row tx-photo">
                    <input
                      type="checkbox"
                      checked={selection.portraits}
                      onChange={(e) => edit({ portraits: e.target.checked })}
                    />
                    <Image size={17} />
                    <strong>{tr('images')}</strong>
                    <small>{neededPortraits.length}</small>
                  </label>
                )}
                {!!source.archetypes?.length && <Group icon={Users} title={tr('archetypes')}
                  items={source.archetypes.map(m=>({id:m.id,name:m.name}))} {...group('archetypes')}/>}
                {!!source.models.length && (
                  <Group
                    icon={BookOpen}
                    title={tr('models')}
                    items={source.models.map((m) => ({ id: m.id, name: m.name }))}
                    {...group('models')}
                  />
                )}
                {!!prefs.length && (
                  <Group
                    icon={Settings2}
                    title={tr('preferences')}
                    extra={tr('prefHint')}
                    items={prefs.map((id) => ({
                      id,
                      name: tr(id),
                      hint:
                        (id === 'palette' && !source.preferences.palette) ||
                        (id === 'history' && !source.preferences.history?.length) ||
                        (id === 'characterGroups' && !source.preferences.characterGroups?.length)
                          ? tr('none')
                          : undefined,
                      locked: id === 'palette' && selected.preferences.theme === 'custom',
                    }))}
                    {...group('preferences')}
                  />
                )}
              </div>
              {full && !confirm && (
                <p className="tx-note">
                  <Info size={16} />
                  {tr(restore ? (incoming?.kind === 'legacy' ? 'legacyHint' : 'restoreHint') : 'fullHint')}
                </p>
              )}
              {!incoming && !full && !!selected.tabs.length && (
                <p className="tx-note">
                  <Info size={16} />
                  {tr('privacy')}
                </p>
              )}
              {!incoming && !full && !!selected.preferences.characterGroups?.length && (
                <p className="tx-note">
                  <Info size={16} />
                  {tr(selected.tabs.length ? 'selectedGroups' : 'emptyGroups')}
                </p>
              )}
              {incoming && Object.keys(selected.preferences).length > 0 && !restore && (
                <p className="tx-note">
                  <Info size={16} />
                  {tr('reload')}
                </p>
              )}
              {!!plan?.conflicts.length && (
                <section className="tx-conflicts">
                  <strong>
                    {tr('conflicts')} ({plan.conflicts.length})
                  </strong>
                  {plan.conflicts.length > 1 && (
                    <select
                      aria-label={tr('applyAll')}
                      value=""
                      onChange={(e) => {
                        setChoices(
                          Object.fromEntries(plan.conflicts.map((c) => [c.key, e.target.value as Choice])),
                        );
                        ask(false);
                      }}
                    >
                      <option disabled value="">
                        {tr('applyAll')}
                      </option>
                      {['keep', 'copy', 'replace'].map((k) => (
                        <option key={k} value={k}>
                          {tr(k)}
                        </option>
                      ))}
                    </select>
                  )}
                  {plan.conflicts.map((c) => (
                    <label key={c.key}>
                      <span>
                        <small>{tr(c.category)}</small>
                        {c.name}
                      </span>
                      <select
                        data-pending={!choices[c.key] || undefined}
                        value={choices[c.key] ?? ''}
                        onChange={(e) => {
                          setChoices({ ...choices, [c.key]: e.target.value as Choice });
                          ask(false);
                        }}
                      >
                        <option disabled value="">
                          {tr('choose')}
                        </option>
                        {['keep', 'copy', 'replace'].map((k) => (
                          <option key={k} value={k}>
                            {tr(k)}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </section>
              )}
            </div>
            <div className="tx-footer">
              {!!failures.length && (
                <p role="alert">
                  {tr('failedImages')} {failures.join(', ')}
                </p>
              )}
              {!!missing.length && (
                <p role="alert">
                  {tr('missing')}{' '}
                  {selected.tabs
                    .filter((tab) => tab.character.resourceLinks?.some((l) => missing.includes(l.resourceId)))
                    .map((t) => t.label)
                    .join(', ')}
                </p>
              )}
              {unavailable && <p role="alert">{t('arch.readError')}</p>}
              {error && <p role="alert">{t(error)}</p>}
              {confirm && (
                <p role="alert">
                  <AlertTriangle size={16} />
                  {tr(restore ? (incoming?.kind === 'legacy' ? 'legacyHint' : 'restoreHint') : 'replaceHint')}
                </p>
              )}
              <div className="tx-total" aria-live="polite">
                <span>{summary || tr('empty')}</span>
                {plan && plan.conflicts.length > 1 && (
                  <strong>{t('transfer.pending', { remaining: unresolved, total: plan.conflicts.length })}</strong>
                )}
                {!incoming && <b>{format}</b>}
              </div>
              <div className="tx-actions">
                <button
                  className="btn btn-secondary"
                  disabled={busy}
                  onClick={confirm ? () => ask(false) : close}
                >
                  {t('common.cancel')}
                </button>
                <button
                  className={'btn btn-primary' + (confirm ? ' tx-danger' : '')}
                  disabled={
                    busy ||
                    !summary ||
                    !!missing.length ||
                    (!!failures.length && selection.portraits) ||
                    (full && unavailable && (!incoming || !!incoming.archetypes || !!incoming.packs)) || (full && !incoming && !source.preferences.theme)
                  }
                  onClick={(e) => {
                    if (unresolved) {
                      const next = e.currentTarget
                        .closest('.tx')
                        ?.querySelector<HTMLSelectElement>('.tx-conflicts select[data-pending]');
                      next?.focus({ preventScroll: true });
                      next?.scrollIntoView({ block: 'center', inline: 'nearest' });
                      return;
                    }
                    void submit();
                  }}
                >
                  {unresolved ? <AlertTriangle size={16} /> : <Icon size={16} />}
                  {unresolved
                    ? tr('conflicts')
                    : busy
                      ? tr('loading')
                      : confirm
                        ? tr('confirm')
                        : tr(
                            incoming
                              ? restore
                                ? 'restoreAction'
                                : 'importAction'
                              : full
                                ? 'backup'
                                : 'exportAction',
                          )}
                </button>
              </div>
            </div>
          </>
        )}
      </Modal>
    </div>
  );
}
