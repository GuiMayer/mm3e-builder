import 'fake-indexeddb/auto';
import { packSources } from '../features/content-packs/packSources';
import { describe, expect, it, vi } from 'vitest';
import {
  blank,
  key,
  installedSchema,
  encodePack,
  readPack,
  nextExport,
  merge,
  diff,
  owned,
  type Pack,
} from '../features/content-packs/model';
import { writePacks, clearPacks, loadPacks, usePacks } from '../features/content-packs/store';
import { createPersonalModel, instantiatePersonalModel } from '../features/power-library/personalPowerModel';
import { component, power } from '../data/archetypes/model';
import { makeModel, standard, instantiatePersonal } from '../features/character-creation/personalArchetypes';
import { makeResource } from '../features/resources/resourceDefaults';
import { createDefaultCharacter } from '../entities/characterDefaults';
import { encodeTransfer, decodeTransfer, emptyData } from '../services/dataTransfer';
import { readPreferences } from '../services/transferPreferences';
import { createId } from '../shared/lib/identity';

function sample() {
  const p = blank();
  p.pack.name = 'Olimpo';
  const model = createPersonalModel(
    power(
      'Solar',
      [component('damage', 8), component('weaken', 4)],
      [power('Nova', [component('damage', 2)])],
    ),
  );
  const vehicle = makeResource('vehicle', 10);
  const character = createDefaultCharacter();
  character.header.name = 'Apollo';
  character.notes = 'private';
  character.resourceLinks = [{ resourceId: vehicle.id, id: createId(), isFree: false }];
  const npc = makeModel({ character, resources: [vehicle] }, standard, '');
  p.pack.items = [
    { kind: 'power', value: model },
    { kind: 'npc', value: npc },
    { kind: 'resource', value: vehicle },
  ];
  return p;
}
function rename(pack: Pack, name: string) {
  const next = structuredClone(pack);
  next.items[0].value.name = name;
  return next;
}
describe('Content packs', () => {
  it('keeps local and pack copies separate in All, even with identical IDs', () => {
    const p = sample(),
      q = structuredClone(p);
    q.pack.id = createId();
    const local = p.pack.items[2];
    if (local.kind !== 'resource') throw Error('fixture');
    const all = packSources('resource', [local.value], [p, q], 'all');
    expect(new Set(all.values.map((r) => r.id)).size).toBe(3);
    expect(all.origins.has(local.value.id)).toBe(false);
    expect(all.origins.get(all.values[2].id)).toBe(q.pack);
    expect(all.originals.get(all.values[1].id)).toBe(local.value);
    expect(packSources('resource', [local.value], [p, q], q.pack.id).values).toHaveLength(1);
  });
  it('includes NPCs and powers and drops disabled packs from every source', () => {
    const p = sample(),
      disabled = { ...sample(), enabled: false };
    expect(packSources('hero', [], [p, disabled], 'all').values).toHaveLength(1);
    expect(packSources('power', [], [p, disabled], 'all').values).toHaveLength(1);
    expect(packSources('resource', [], [disabled], disabled.pack.id).values).toEqual([]);
  });
  it('round trips a locked distribution with embedded independent dependencies', async () => {
    const p = sample();
    const pack = await readPack(await encodePack(p.pack));
    const installed = merge(undefined, pack, {}).result;
    expect(installed.locked).toBe(true);
    expect(installed.owned).toBe(false);
    expect(JSON.stringify(pack)).not.toContain('private');
    const [a, b] = pack.items;
    if (a.kind !== 'power' || b.kind !== 'npc') throw Error();
    const copy = instantiatePersonalModel(a.value);
    expect(copy.id).not.toBe(a.value.power.id);
    expect(copy.alternateEffects).toHaveLength(1);
    const npc = instantiatePersonal(b.value);
    expect(npc.resources[0].id).not.toBe(b.value.resources[0].id);
    expect(npc.character.resourceLinks?.[0].resourceId).toBe(npc.resources[0].id);
  });
  it('increments only changed exports and respects explicit versions', () => {
    const { pack } = sample();
    const p = { ...owned(pack), pack, base: pack };
    expect(nextExport(p).version).toBe('1.0.0');
    const changed = rename(pack, 'Other');
    expect(nextExport({ ...p, pack: changed }).version).toBe('1.0.1');
    expect(nextExport({ ...p, pack: { ...changed, version: '2.0.0' } }).version).toBe('2.0.0');
  });
  it('preserves local edits and flags concurrent edits or remote removal', () => {
    const { pack } = sample(),
      local = { ...merge(undefined, pack, {}).result, pack: rename(pack, 'Mine'), enabled: false };
    expect(merge(local, pack, {}).result.pack).toEqual(local.pack);
    const incoming = rename(pack, 'New');
    const id = key(pack.items[0]);
    expect(diff(local, incoming)[0].conflict).toBe(true);
    expect(() => merge(local, incoming, {})).toThrow();
    expect(merge(local, incoming, { [id]: 'local' }).result.pack).toEqual(local.pack);
    expect(merge(local, incoming, { [id]: 'incoming' }).result.pack).toEqual(incoming);
    const deleted = { ...incoming, items: incoming.items.slice(1) };
    const { result, copies } = merge(local, deleted, { [id]: 'copy' });
    expect(copies[0].value.name).toBe('Mine');
    expect(result.enabled).toBe(false);
    expect(result.pack.items).toHaveLength(2);
    expect(diff(result, deleted).some((r) => r.changed)).toBe(false);
  });
  it('rejects corrupt archives and duplicate identities', async () => {
    const p = sample();
    await expect(readPack(new Blob(['bad']))).rejects.toThrow();
    expect(() => installedSchema.parse([p, p])).toThrow();
    p.pack.items.push(p.pack.items[0]);
    await expect(encodePack(p.pack)).rejects.toThrow();
  });
  it('rejects stale writes and rolls back', async () => {
    await clearPacks();
    const undo = await writePacks([sample()], null);
    await expect(writePacks([], null)).rejects.toThrow();
    await loadPacks();
    expect(usePacks.getState().items).toHaveLength(1);
    await undo();
    expect(usePacks.getState().items).toEqual([]);
  });
  it('preserves administrative state only in complete backups', () => {
    vi.stubGlobal('localStorage', { getItem: () => null });
    try {
      const p = sample();
      const data = { ...emptyData(), preferences: readPreferences() };
      const backup = decodeTransfer(
        encodeTransfer({ ...data, packs: [{ ...p, enabled: false, base: p.pack }] }, true),
      );
      expect(backup.packs?.[0].enabled).toBe(false);
      expect(backup.packs?.[0].base?.name).toBe('Olimpo');
      expect(decodeTransfer(encodeTransfer(data, true)).packs).toBeUndefined();
      expect(decodeTransfer(encodeTransfer({ ...data, packs: [p] }, false)).packs).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
