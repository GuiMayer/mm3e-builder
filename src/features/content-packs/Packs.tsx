import { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Package,
  Plus,
  Upload,
  Download,
  Ellipsis,
  ChevronRight,
  ChevronLeft,
  Lock,
  Search,
  Pencil,
  Copy,
  Trash2,
  Landmark,
  Building2,
  Shield,
  Waves,
  Skull,
  Orbit,
  User,
  Users,
  Zap,
  Box,
} from 'lucide-react';
import { useSlidingSelection } from '../../shared/ui/useSlidingSelection';
import { Modal } from '../../shared/ui/Modal';
import { useAppDialog } from '../../shared/ui/appDialogContext';
import { createId } from '../../shared/lib/identity';
import { useCharactersStore } from '../../store/charactersStore';
import { useResourcesStore } from '../../store/resourcesStore';
import { usePersonalLibraryStore } from '../power-library/personalLibraryStore';
import {
  createPersonalModel,
  duplicatePersonalModel,
  updateModelComposition,
} from '../power-library/personalPowerModel';
import { useArchetypes, loadArchetypes, writeArchetypes } from '../character-creation/archetypeStore';
import { standard, makeModel } from '../character-creation/personalArchetypes';
import { createDefaultCharacter } from '../../entities/characterDefaults';
import { createArchetypeDraft } from '../character-creation/archetypeDraft';
import { SheetScope } from '../../store/sheetScope';
import { duplicateResource } from '../../shared/lib/resourceDuplication';
import { getResourceCost } from '../../shared/lib/resourceCalculations';
import { getResourcePowers, type ResourceEditTarget } from '../../shared/lib/resourcePowers';
import { calculatePowerPricing } from '../../shared/lib/mathEngine';
import { calculateCharacterPointSummary } from '../../shared/lib/pointSummary';
import { POWER_DEFS, MODIFIER_DEFS } from '../../entities/gameDataLoaders';
import { downloadBlob, sanitizeFileName } from '../../services/downloadHelper';
import { useInstalled, usePacks, writePacks } from './store';
import {
  blank,
  owned,
  version,
  icons,
  kinds,
  key,
  diff,
  merge,
  encodePack,
  readPack,
  nextExport,
  same,
  type Entry,
  type Installed,
  type Pack,
  type Decision,
} from './model';
import type { ResourceType } from '../../entities/types';
import './packs.css';
const Editor = lazy(() => import('../character-creation/ArchetypeEditor'));
const Resource = lazy(() => import('../character-creation/ArchetypeResource'));
const Builder = lazy(() =>
  import('../power-builder/PowerBuilderOverlay').then((m) => ({ default: m.PowerBuilderOverlay })),
);
const Model = lazy(() =>
  import('../power-library/PersonalModelEditor').then((m) => ({ default: m.PersonalModelEditor })),
);
const symbols = {
  temple: Landmark,
  city: Building2,
  shield: Shield,
  sea: Waves,
  skull: Skull,
  orbit: Orbit,
  hero: User,
  npc: Users,
  power: Zap,
  resource: Box,
};
const colors = ['#aaa4ff', '#63cebe', '#f7ad74', '#74aeff', '#ea9ab9', '#acd87e'];
const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
function badge(p: Pack) {
  const Icon = symbols[p.icon];
  return (
    <span className="cp-icon" style={{ color: p.color }}>
      <Icon size={22} />
    </span>
  );
}
function stats(e: Entry, pl: string) {
  if (e.kind === 'power')
    return calculatePowerPricing(e.value.power, POWER_DEFS, MODIFIER_DEFS, 0).total + ' PP';
  if (e.kind === 'resource') {
    const { total, unit } = getResourceCost(e.value);
    return total + ' ' + unit;
  }
  return (
    pl +
    ' ' +
    e.value.character.header.powerLevel +
    ' · ' +
    calculateCharacterPointSummary(e.value.character, e.value.resources, POWER_DEFS, MODIFIER_DEFS)
      .totalSpent +
    ' PP'
  );
}
function clone(e: Entry): Entry {
  if (e.kind === 'power') return { kind: e.kind, value: duplicatePersonalModel(e.value) };
  if (e.kind === 'resource') return { kind: e.kind, value: duplicateResource(e.value, e.value.name) };
  return { kind: e.kind, value: { ...structuredClone(e.value), id: createId() } };
}
type Edit = { kind: Entry['kind']; original?: Entry; target?: ResourceEditTarget | ResourceType };
function EditDialog({
  edit,
  save,
  close,
}: {
  edit: Edit;
  save: (e: Entry) => Promise<void>;
  close: () => void;
}) {
  const { original: e, kind } = edit;
  const [model, setModel] = useState(e?.kind === 'power' ? structuredClone(e.value) : undefined);
  const [compose, setCompose] = useState(!model);
  const [session] = useState(() =>
    kind === 'resource'
      ? createArchetypeDraft({
          character: createDefaultCharacter(),
          description: '',
          included: standard,
          resources: e?.kind === 'resource' ? [e.value] : [],
        })
      : undefined,
  );
  if (session && edit.target)
    return (
      <SheetScope.Provider value={session.stores}>
        <Resource
          target={edit.target}
          close={close}
          save={(value) => void save({ kind: 'resource', value })}
        />
      </SheetScope.Provider>
    );
  if (kind === 'hero' || kind === 'npc')
    return (
      <Editor
        source={
          e && (e.kind === 'hero' || e.kind === 'npc')
            ? e.value
            : {
                character: createDefaultCharacter(),
                resources: useResourcesStore.getState().resources,
                included: kind === 'npc' ? [...standard, 'identity', 'physical', 'complications'] : standard,
                description: '',
              }
        }
        saveToPack={(value) => save({ kind, value })}
        exit={close}
      />
    );
  if (compose || !model)
    return (
      <Builder
        templateMode
        existingPower={model?.power}
        isNewPower={!model}
        onClose={() => (model ? setCompose(false) : close())}
        onSave={(power) => {
          setModel(model ? updateModelComposition(model, power) : createPersonalModel(power));
          setCompose(false);
        }}
      />
    );
  return (
    <Model
      model={model}
      onChange={setModel}
      onComposition={() => setCompose(true)}
      onSave={() =>
        void save({
          kind: 'power',
          value: {
            ...model,
            updatedAt: new Date().toISOString(),
            power: { ...model.power, name: model.name },
          },
        })
      }
      onClose={close}
      error={null}
    />
  );
}

function PowerSummary({ model }: { model: ReturnType<typeof createPersonalModel> }) {
  const { t, i18n } = useTranslation();
  const power = model.power;
  const price = calculatePowerPricing(power, POWER_DEFS, MODIFIER_DEFS, 0);
  const loc = (d: (typeof POWER_DEFS)[number] | (typeof MODIFIER_DEFS)[number] | undefined) =>
    d?.i18n?.[i18n.language]?.name ?? d?.name;
  return (
    <div className="cp-pricing">
      {model.description && <p>{model.description}</p>}
      {power.components.map((c, i) => {
        const effect = POWER_DEFS.find((d) => d.id === c.effectId);
        const mods = c.modifiers.map(
          (m) =>
            loc(
              [...(effect?.extras ?? []), ...(effect?.flaws ?? []), ...MODIFIER_DEFS].find(
                (d) => d.id === m.modifierId,
              ),
            ) ?? m.modifierId,
        );
        return (
          <div key={c.id}>
            <strong>
              {loc(effect) ?? c.effectId} {c.ranks}
            </strong>
            <small>{mods.join(' · ')}</small>
            <b>{price.components[i].total} PP</b>
          </div>
        );
      })}
      {!!power.alternateEffects.length && (
        <div>
          <strong>{t('rulesInfo.alternate')}</strong>
          <small>{power.alternateEffects.map((a) => a.name).join(' · ')}</small>
          <b>+{price.arrayCost - price.mainCost} PP</b>
        </div>
      )}
      <div>
        <strong>{t('resources.totalCost')}</strong>
        <small>{power.descriptors?.join(' · ')}</small>
        <b>{price.total} PP</b>
      </div>
      {power.notes && <p>{power.notes}</p>}
    </div>
  );
}
export default function Packs() {
  const { t } = useTranslation(),
    dialog = useAppDialog();
  const l = (s: string) => t(`pack.${s}`);
  const { items, source, file, failed } = useInstalled();
  const [selected, select] = useState(''),
    [detail, setDetail] = useState(false),
    [q, search] = useState(''),
    [term, filter] = useState(''),
    [expanded, expand] = useState(''),
    [category, group] = useState('all');
  const [modal, open] = useState(''),
    [draft, setDraft] = useState(blank),
    [editing, edit] = useState<Edit>(),
    [incoming, review] = useState<Pack>(),
    [choices, decide] = useState<Record<string, Decision>>({}),
    [busy, setBusy] = useState(false),
    [msg, message] = useState('');
  const [options, setOptions] = useState<{ name: string; kind: Entry['kind']; get: () => Entry }[]>([]),
    [checks, check] = useState<number[]>([]),
    [query, find] = useState(''),
    [replace, setReplace] = useState<Entry>();
  const input = useRef<HTMLInputElement>(null),
    slider = useSlidingSelection<HTMLDivElement>(category + items.length);
  const current = items.find((x) => x.pack.id === selected) ?? items[0];
  const p = current?.pack,
    locked = current?.locked;
  const previous = items.find((x) => x.pack.id === incoming?.id);
  const changes = incoming ? diff(previous, incoming).filter((x) => x.changed || x.edited) : [];
  const dirty = p ? diff(current, p).filter((row) => row.edited) : [];
  const list = useRef<HTMLDivElement>(null);
  function pick(id: string) {
    select(id);
    setDetail(true);
    filter('');
    group('all');
    expand('');
    list.current?.scrollTo(0, 0);
  }
  function close() {
    open('');
    review(undefined);
    edit(undefined);
  }
  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    message('');
    try {
      await task();
    } catch {
      await dialog.alert({ message: l('error') });
    } finally {
      setBusy(false);
    }
  }
  async function write(x: Installed, extra: Installed[] = []) {
    await writePacks([x, ...extra, ...items.filter((a) => a.pack.id !== x.pack.id)], source);
    select(x.pack.id);
    close();
  }
  async function saveEntries(entries: Entry[]) {
    if (locked) throw Error();
    await write({ ...current, pack: { ...p, items: entries } });
  }
  function importFile(f: File) {
    void run(async () => {
      const data = await readPack(f);
      review(data);
      decide({});
      open('review');
    });
  }
  useEffect(() => {
    if (file && source !== undefined) {
      usePacks.setState({ file: undefined });
      importFile(file);
    }
  }, [file, source]); // eslint-disable-line react-hooks/exhaustive-deps
  async function exportPack() {
    const pack = current.owned ? nextExport(current) : current.pack;
    if (
      await downloadBlob(
        await encodePack(pack),
        sanitizeFileName(pack.name) + '-v' + pack.version + '.mm3epack.zip',
      )
    ) {
      if (current.owned) await write({ ...current, pack, base: pack });
      message(l('exported') + ' ' + pack.version);
    }
  }
  async function personal(e: Entry) {
    const x = clone(e);
    if (x.kind === 'power') {
      if (!usePersonalLibraryStore.getState().put(x.value)) throw Error();
    } else if (x.kind === 'resource') {
      if (!useResourcesStore.getState().addResource(x.value)) throw Error();
    } else {
      await loadArchetypes();
      const a = useArchetypes.getState();
      await writeArchetypes([x.value, ...a.items], a.source);
    }
    message(l('copied'));
  }
  async function add(target?: Entry) {
    await loadArchetypes();
    const resources = useResourcesStore.getState().resources;
    const tabs = useCharactersStore.getState().tabs;
    const opts: typeof options = [];
    function option(kind: Entry['kind'], name: string, get: () => Entry) {
      if (!target || kind === target.kind) opts.push({ kind, name, get });
    }
    for (const value of useArchetypes.getState().items)
      option('hero', value.name, () => clone({ kind: 'hero', value }));
    for (const { character } of tabs) {
      option('npc', character.header.name || t('tabs.unnamed'), () => ({
        kind: 'npc',
        value: makeModel(
          {
            character: {
              ...character,
              header: { ...character.header, name: character.header.name || t('tabs.unnamed') },
            },
            resources,
          },
          [...standard, 'physical', 'complications', 'identity'],
          '',
        ),
      }));
      for (const power of character.powers)
        option('power', power.name + ' · ' + character.header.name, () => ({
          kind: 'power',
          value: createPersonalModel(power),
        }));
    }
    for (const value of usePersonalLibraryStore.getState().models)
      option('power', value.name, () => clone({ kind: 'power', value }));
    for (const value of resources) option('resource', value.name, () => clone({ kind: 'resource', value }));
    setOptions(opts);
    check([]);
    find('');
    setReplace(target);
    open('add');
  }
  function begin(x: Edit) {
    open('');
    edit(x);
  }
  function manage(x: Installed) {
    setDraft(x);
    open('meta');
  }
  const matches =
    p?.items.filter(
      (e) => (category === 'all' || category === e.kind) && norm(e.value.name).includes(norm(term)),
    ) ?? [];
  function inspect(e: Entry) {
    const r = e.kind === 'resource' ? e.value : null;
    return (
      <div className="cp-inspect">
        {e.kind === 'power' ? (
          <>
            <PowerSummary model={e.value} />
          </>
        ) : e.kind === 'hero' || e.kind === 'npc' ? (
          <>
            <p>
              {e.kind === 'npc' && e.value.character.header.identity} {e.value.description}
            </p>
            <div className="cp-facts">
              {Object.entries(e.value.character.abilities).map(([k, v]) => (
                <span key={k}>
                  {k.toUpperCase()} <b>{String(v)}</b>
                </span>
              ))}
            </div>
            <p>{[...e.value.character.powers, ...e.value.resources].map((v) => v.name).join(' · ')}</p>
          </>
        ) : null}
        {r && (
          <>
            <p>
              {t(`resources.type.${r.type}`)} · {r.notes}
            </p>
            <div className="cp-facts">
              {getResourcePowers(r).map(({ power, target }) => (
                <button
                  key={power.id}
                  disabled={locked}
                  onClick={() => begin({ kind: 'resource', original: e, target })}
                >
                  {power.name || l('power')} <Pencil size={13} />
                </button>
              ))}
              {!locked && (r.type === 'vehicle' || r.type === 'headquarters') && (
                <button
                  onClick={() =>
                    begin({
                      kind: 'resource',
                      original: e,
                      target: {
                        resourceId: r.id,
                        kind: r.type === 'vehicle' ? 'system' : 'headquarters-effect',
                      },
                    })
                  }
                >
                  + {l('power')}
                </button>
              )}
            </div>
          </>
        )}
        <div className="cp-actions">
          {!locked && (
            <>
              <button
                title={t('common.remove')}
                aria-label={t('common.remove')}
                onClick={() =>
                  run(async () => {
                    if (
                      await dialog.confirm({ message: l('remove') + ' ' + e.value.name + '?', danger: true })
                    )
                      await saveEntries(p.items.filter((v) => v !== e));
                  })
                }
              >
                <Trash2 />
              </button>
              <button title={l('replace')} aria-label={l('replace')} onClick={() => run(() => add(e))}>
                {l('replace')}
              </button>
              <button
                title={l('duplicate')}
                aria-label={l('duplicate')}
                onClick={() => run(() => saveEntries([...p.items, clone(e)]))}
              >
                <Copy />
              </button>
              <button
                className="cp-main"
                onClick={() =>
                  begin({
                    kind: e.kind,
                    original: e,
                    target: r ? { resourceId: r.id, kind: 'traits' } : undefined,
                  })
                }
              >
                <Pencil />
                {l('edit')}
              </button>
            </>
          )}
          <button onClick={() => run(() => personal(e))}>{l('copy')}</button>
        </div>
      </div>
    );
  }
  const collectionActions = (
    <div className="cp-collection">
      <button disabled={busy || source === undefined} onClick={() => input.current?.click()}>
        <Upload />
        {l('import')}
      </button>
      <button className="cp-main" disabled={busy || source === undefined} onClick={() => manage(blank())}>
        <Plus />
        {l('newPack')}
      </button>
    </div>
  );
  return (
    <>
      <div className="cp-view">
        <header className="cp-top">
          <Package />
          <h1>{l('title')}</h1>
          <input
            hidden
            ref={input}
            type="file"
            accept=".zip,.mm3epack"
            onChange={(ev) => {
              const f = ev.target.files?.[0];
              ev.target.value = '';
              if (f) importFile(f);
            }}
          />
        </header>
        {failed && <p role="alert">{l('error')}</p>}
        {msg && (
          <button role="status" onClick={() => message('')}>
            {msg} ×
          </button>
        )}
        {!items.length ? (
          !failed &&
          source !== undefined && (
            <section className="panel cp-welcome">
              <div className="cp-emblem">
                <Package size={36} />
              </div>
              <h2>{l('empty')}</h2>
              <p>{l('intro')}</p>
              {collectionActions}
            </section>
          )
        ) : (
          <div className="cp-grid" data-detail={detail && !!p}>
            <aside className="panel">
              {collectionActions}
              <label>
                <Search />
                <input
                  type="search"
                  placeholder={l('search')}
                  aria-label={l('search')}
                  value={q}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              {[true, false].map((m) => {
                const rows = items.filter(
                  (x) => x.owned === m && norm(x.pack.name + ' ' + x.pack.author).includes(norm(q)),
                );
                return (
                  !!rows.length && (
                    <div key={String(m)}>
                      <h3>{l(m ? 'mine' : 'imported')}</h3>
                      {rows.map(({ pack: a, locked, enabled }) => (
                        <button
                          className="cp-card"
                          key={a.id}
                          style={{ borderLeftColor: a.color }}
                          aria-pressed={a === p}
                          onClick={() => pick(a.id)}
                        >
                          {badge(a)}
                          <span>
                            {a.name}
                            <small>
                              v{a.version} · {a.items.length} {l('items')}
                            </small>
                          </span>
                          {!enabled && <small>{l('inactive')}</small>}
                          {locked ? <Lock aria-label={l('locked')} /> : a === p ? <ChevronRight /> : null}
                        </button>
                      ))}
                    </div>
                  )
                );
              })}
              {q && !items.some((x) => norm(x.pack.name + ' ' + x.pack.author).includes(norm(q))) && (
                <p>{l('noItems')}</p>
              )}
            </aside>
            {p && (
              <section className="panel cp-work">
                <div
                  className="cp-cover"
                  style={{ background: 'linear-gradient(105deg,' + p.color + '16,transparent)' }}
                >
                  <button className="cp-back" onClick={() => setDetail(false)}>
                    <ChevronLeft />
                    {l('back')}
                  </button>
                  <div className="cp-top">
                    {badge(p)}
                    <div>
                      <h2>{p.name}</h2>
                      <small>
                        {p.author} · v{p.version} · {p.items.length} {l('items')}
                      </small>
                    </div>
                    <span className="cp-state">{l(current.enabled ? 'active' : 'inactive')}</span>
                    <div className="cp-actions">
                      {!locked && (
                        <button className="cp-main" onClick={() => run(() => add())}>
                          <Plus />
                          {l('add')}
                        </button>
                      )}
                      <button
                        className={locked ? 'cp-main cp-export' : 'cp-export'}
                        disabled={busy}
                        onClick={() => run(exportPack)}
                      >
                        <Download />
                        {l('export')}
                      </button>
                      <button aria-label={l('manage')} onClick={() => open('manage')}>
                        <Ellipsis />
                      </button>
                    </div>
                  </div>
                  <p>
                    {p.description}{' '}
                    {dirty.length > 0 && (
                      <button className="cp-dirty" onClick={() => open('changes')}>
                        {dirty.length} {l('changes')}
                      </button>
                    )}
                  </p>
                </div>
                <div className="cp-bar">
                  <label>
                    <Search />
                    <input
                      type="search"
                      value={term}
                      placeholder={l('find')}
                      aria-label={l('find')}
                      onChange={(e) => filter(e.target.value)}
                    />
                  </label>
                  <div className="sliding-selection" ref={slider}>
                    {['all', ...kinds].map((k) => (
                      <button
                        key={k}
                        aria-pressed={category === k}
                        onClick={() => {
                          group(k);
                          list.current?.scrollTo(0, 0);
                        }}
                      >
                        {l(k === 'all' ? k : k === 'hero' ? 'heroes' : k + 's')}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="cp-list" ref={list}>
                  {matches.map((e) => {
                    const Icon = symbols[e.kind],
                      id = key(e),
                      on = id === expanded;
                    return (
                      <article key={id} data-open={on}>
                        <button className="cp-row" aria-expanded={on} onClick={() => expand(on ? '' : id)}>
                          <ChevronRight />
                          <Icon />
                          <strong>{e.value.name || t('tabs.unnamed')}</strong>
                          <small>{l(e.kind)}</small>
                          <small>{stats(e, t('roster.plShort'))}</small>
                          <span>
                            {dirty.some((x) => x.id === id) && (
                              <em>{l(current.base?.items.some((v) => key(v) === id) ? 'changed' : 'new')}</em>
                            )}
                          </span>
                        </button>
                        {on && inspect(e)}
                      </article>
                    );
                  })}
                  {!matches.length && <p>{l('noItems')}</p>}
                </div>
              </section>
            )}
          </div>
        )}
      </div>{' '}
      <Modal isOpen={!!modal} compact title={l(modal || 'title')} onClose={close}>
        <div className="cp-form" data-mode={modal}>
          {modal === 'meta' && (
            <>
              {(['name', 'author', 'version', 'description'] as const).map((field) => (
                <label key={field}>
                  {l(field)}
                  <input
                    className="app-input"
                    maxLength={field === 'description' ? 3000 : 120}
                    value={draft.pack[field]}
                    onChange={(e) => setDraft({ ...draft, pack: { ...draft.pack, [field]: e.target.value } })}
                  />
                </label>
              ))}
              <div className="cp-actions">
                {icons.map((icon, i) => {
                  const Icon = symbols[icon];
                  return (
                    <button
                      key={icon}
                      aria-label={icon}
                      aria-pressed={draft.pack.icon === icon}
                      style={{ color: colors[i] }}
                      onClick={() => setDraft({ ...draft, pack: { ...draft.pack, icon, color: colors[i] } })}
                    >
                      <Icon />
                    </button>
                  );
                })}
              </div>
              <button
                className="cp-main"
                disabled={busy || !draft.pack.name.trim() || !version.test(draft.pack.version)}
                onClick={() =>
                  run(async () => {
                    await write(draft);
                    pick(draft.pack.id);
                    search('');
                  })
                }
              >
                {t('common.save')}
              </button>
            </>
          )}
          {modal === 'manage' && (
            <>
              {current.owned ? (
                <button onClick={() => manage(current)}>{l('meta')}</button>
              ) : (
                <>
                  <button
                    onClick={() => {
                      close();
                      input.current?.click();
                    }}
                  >
                    {l('update')}
                  </button>
                  <button onClick={() => run(() => write({ ...current, locked: !locked }))}>
                    {l(locked ? 'unlock' : 'lock')}
                  </button>
                </>
              )}
              <button onClick={() => run(() => write({ ...current, enabled: !current.enabled }))}>
                {l(current.enabled ? 'disable' : 'enable')}
              </button>
              <button onClick={() => manage(owned({ ...p, name: (p.name + ' (2)').slice(0, 120) }))}>
                {l('fork')}
              </button>
              <button
                onClick={() =>
                  run(async () => {
                    if (await dialog.confirm({ message: l('remove') + ' ' + p.name + '?', danger: true })) {
                      await writePacks(
                        items.filter((x) => x !== current),
                        source,
                      );
                      close();
                      setDetail(false);
                    }
                  })
                }
              >
                {t('common.delete')}
              </button>
            </>
          )}
          {modal === 'changes' &&
            dirty.map((r) => (
              <p key={r.id}>
                {l(!r.original ? 'new' : !r.current ? 'removed' : 'changed')} ·{' '}
                {(r.current ?? r.original)?.value.name}
              </p>
            ))}
          {modal === 'add' && (
            <>
              {!replace && (
                <div className="cp-actions">
                  {kinds.map((kind) => {
                    const Icon = symbols[kind];
                    return (
                      <button
                        key={kind}
                        onClick={() => (kind === 'resource' ? open('resource') : begin({ kind }))}
                      >
                        <Icon /> {l(kind)} <Plus />
                      </button>
                    );
                  })}
                </div>
              )}
              <p>{l('hint')}</p>
              <input
                className="app-input"
                placeholder={l('find')}
                value={query}
                onChange={(e) => find(e.target.value)}
              />
              <div className="cp-options">
                {options.map(
                  (o, i) =>
                    norm(o.name).includes(norm(query)) && (
                      <label key={i}>
                        <input
                          type={replace ? 'radio' : 'checkbox'}
                          checked={checks.includes(i)}
                          onChange={(e) =>
                            check(
                              replace
                                ? [i]
                                : e.target.checked
                                  ? [...checks, i]
                                  : checks.filter((j) => j !== i),
                            )
                          }
                        />
                        <span>{o.name || t('tabs.unnamed')}</span>
                        <small>{l(o.kind)}</small>
                      </label>
                    ),
                )}
              </div>
              <button
                className="cp-main"
                disabled={!checks.length || busy}
                onClick={() =>
                  run(async () => {
                    const additions = checks.map((i) => options[i].get());
                    if (replace) additions[0].value.id = replace.value.id;
                    await saveEntries(
                      replace
                        ? p.items.map((e) => (e === replace ? additions[0] : e))
                        : [...p.items, ...additions],
                    );
                    filter('');
                    group('all');
                  })
                }
              >
                {l(replace ? 'replace' : 'add')} ({checks.length})
              </button>
            </>
          )}
          {modal === 'resource' &&
            (['gadget', 'gear', 'vehicle', 'headquarters', 'custom'] as const).map((target) => (
              <button key={target} onClick={() => begin({ kind: 'resource', target })}>
                {t(`resources.type.${target}`)}
              </button>
            ))}
          {incoming && (
            <>
              <h2>{incoming.name}</h2>
              <p>
                {incoming.author} · {previous && previous.pack.version + ' → '}
                {incoming.version}
              </p>
              <p>{incoming.description}</p>
              {previous && (
                <p>
                  {l(
                    previous.owned
                      ? 'collision'
                      : same(previous.base, incoming)
                        ? 'identical'
                        : previous.pack.version === incoming.version
                          ? 'diverged'
                          : previous.pack.version.localeCompare(incoming.version, 'en', {
                                numeric: true,
                              }) > 0
                            ? 'older'
                            : 'update',
                  )}
                </p>
              )}
              <div className="cp-options">
                {changes.map((r) => (
                  <div key={r.id}>
                    <p>
                      {(r.next ?? r.current ?? r.original)?.value.name} ·{' '}
                      {l(
                        r.conflict
                          ? 'conflict'
                          : !r.changed
                            ? 'local'
                            : !r.original
                              ? 'new'
                              : !r.next
                                ? 'removed'
                                : 'changed',
                      )}
                    </p>
                    {r.conflict && (
                      <>
                        <small>
                          {[r.current, r.next]
                            .map((e) =>
                              e ? e.value.name + ' · ' + stats(e, t('roster.plShort')) : l('removed'),
                            )
                            .join(' → ')}
                        </small>
                        <select
                          className="app-select"
                          value={choices[r.id] ?? ''}
                          onChange={(e) => decide({ ...choices, [r.id]: e.target.value as Decision })}
                        >
                          <option value="">{l('resolve')}</option>
                          <option value="local">{l('keep')}</option>
                          <option value="incoming">{l('accept')}</option>
                          {r.current && <option value="copy">{l('keepCopy')}</option>}
                        </select>
                      </>
                    )}
                  </div>
                ))}
              </div>
              {!previous && <p>{l('installHint')}</p>}
              {previous?.owned ? (
                <button
                  onClick={() => {
                    review(undefined);
                    manage(owned(incoming));
                  }}
                >
                  {l('fork')}
                </button>
              ) : (
                <button
                  className="cp-main"
                  disabled={busy || changes.some((r) => r.conflict && !choices[r.id])}
                  onClick={() =>
                    run(async () => {
                      const { result, copies } = merge(previous, incoming, choices);
                      await write(
                        result,
                        copies.length
                          ? [
                              owned({
                                ...incoming,
                                name: (incoming.name + ' · ' + l('local')).slice(0, 120),
                                items: copies,
                              }),
                            ]
                          : [],
                      );
                      pick(result.pack.id);
                    })
                  }
                >
                  {l(previous ? 'apply' : 'install')}
                </button>
              )}
            </>
          )}
        </div>
      </Modal>
      {editing && (
        <Suspense fallback={null}>
          <EditDialog
            edit={editing}
            close={close}
            save={async (e) => {
              const original = editing.original;
              if (original) e.value.id = original.value.id;
              try {
                await saveEntries(original ? p.items.map((x) => (x === original ? e : x)) : [...p.items, e]);
              } catch (error) {
                if (e.kind === 'npc' || e.kind === 'hero') throw error;
                await dialog.alert({ message: l('error') });
                return;
              }
              group('all');
              filter('');
              expand(key(e));
            }}
          />
        </Suspense>
      )}
    </>
  );
}
