import { z } from 'zod';
import type { IResource } from '../../entities/types';
import { ResourceSchema } from '../../services/storage/resourceLibraryStorage';
import {
  parseArchetypes,
  serializeArchetypes,
  type PersonalArchetype,
} from '../character-creation/personalArchetypes';
import {
  parsePersonalLibrary,
  serializePersonalLibrary,
  type PersonalPowerModel,
} from '../power-library/personalPowerModel';
import { createId } from '../../shared/lib/identity';
import { validateImportedReferences } from '../../services/character-file/validateImportedReferences';

export type Entry =
  | { kind: 'power'; value: PersonalPowerModel }
  | { kind: 'resource'; value: IResource }
  | { kind: 'hero' | 'npc'; value: PersonalArchetype };
export const kinds = ['hero', 'npc', 'power', 'resource'] as const;
export const icons = ['temple', 'city', 'shield', 'sea', 'skull', 'orbit'] as const;
export const version = /^(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/;
const item = z.object({ kind: z.enum(kinds), value: z.unknown() }).transform(({ kind, value }): Entry => {
  if (kind === 'power')
    return { kind, value: parsePersonalLibrary(serializePersonalLibrary([value as PersonalPowerModel]))[0] };
  if (kind === 'resource') {
    const r = ResourceSchema.parse(value) as IResource;
    validateImportedReferences([], [r]);
    return { kind, value: r };
  }
  return { kind, value: parseArchetypes(serializeArchetypes([value as PersonalArchetype]))[0] };
});
const schema = z
  .object({
    id: z.string().uuid(),
    name: z.string().trim().min(1).max(120),
    author: z.string().max(120),
    description: z.string().max(3000),
    version: z.string().regex(version),
    icon: z.enum(icons),
    color: z.string().regex(/^#[a-f0-9]{6}$/i),
    items: z.array(item).max(1000),
  })
  .refine((p) => new Set(p.items.map(key)).size === p.items.length);
export type Pack = z.output<typeof schema>;
export const installedSchema = z
  .array(
    z
      .object({
        pack: schema,
        base: schema.optional(),
        owned: z.boolean(),
        locked: z.boolean(),
        enabled: z.boolean(),
      })
      .refine((x) => (!x.base || x.base.id === x.pack.id) && (x.owned || !!x.base)),
  )
  .max(250)
  .refine((xs) => new Set(xs.map((x) => x.pack.id)).size === xs.length);
export type Installed = z.output<typeof installedSchema>[number];
export function key(e: Entry) {
  return e.kind + ':' + e.value.id;
}
export function owned(p: Pack): Installed {
  return { pack: structuredClone({ ...p, id: createId() }), enabled: true, owned: true, locked: false };
}
export function blank() {
  return owned({
    id: '',
    name: '',
    author: '',
    version: '1.0.0',
    description: '',
    color: '#aaa4ff',
    icon: 'temple',
    items: [],
  });
}
export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export function nextExport({ pack, base }: Installed) {
  if (!base || pack.version !== base.version || same(pack, base)) return pack;
  const [a, b, c] = pack.version.split('.');
  return schema.parse({ ...pack, version: [a, b, Number(c) + 1].join('.') });
}
export type Decision = 'local' | 'incoming' | 'copy';
export function diff(local: Installed | undefined, incoming: Pack) {
  const index = (p?: Pack) => new Map(p?.items.map((e) => [key(e), e]));
  const a = index(local?.base),
    b = index(local?.pack),
    c = index(incoming);
  return [...new Set([...c.keys(), ...b.keys(), ...a.keys()])].map((id) => {
    const original = a.get(id),
      current = b.get(id),
      next = c.get(id);
    const changed = !same(original, next),
      edited = !same(original, current);
    return {
      id,
      current,
      next,
      original,
      changed,
      edited,
      conflict: changed && edited && !same(current, next),
    };
  });
}
export function merge(local: Installed | undefined, incoming: Pack, choices: Record<string, Decision>) {
  const copies: Entry[] = [],
    items: Entry[] = [];
  for (const row of diff(local, incoming)) {
    const decision = row.conflict ? choices[row.id] : row.edited && !row.changed ? 'local' : 'incoming';
    if (!decision) throw Error('conflict');
    if (decision === 'copy' && row.current) copies.push(row.current);
    const e = decision === 'local' ? row.current : row.next;
    if (e) items.push(e);
  }
  const result: Installed = {
    pack: { ...incoming, items },
    base: incoming,
    enabled: local?.enabled ?? true,
    locked: local?.locked ?? true,
    owned: false,
  };
  return { result, copies };
}
const manifest = z.object({ format: z.literal('mm3e-content-pack'), schema: z.literal(1), pack: schema });
const limit = 20 * 1024 * 1024;
export async function encodePack(pack: Pack) {
  const { zipSync, strToU8 } = await import('fflate');
  const raw = strToU8(JSON.stringify(manifest.parse({ format: 'mm3e-content-pack', schema: 1, pack })));
  if (raw.length > limit) throw Error('size');
  return new Blob([new Uint8Array(zipSync({ 'manifest.json': raw }, { level: 6 }))], {
    type: 'application/zip',
  });
}
export async function readPack(file: Blob) {
  if (file.size > limit + 65536) throw Error('size');
  const { unzipSync, strFromU8 } = await import('fflate');
  let count = 0;
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (e) => {
      if (++count !== 1 || e.name !== 'manifest.json' || e.originalSize > limit || !e.originalSize)
        throw Error('invalid');
      return true;
    },
  });
  return manifest.parse(JSON.parse(strFromU8(files['manifest.json']))).pack;
}
