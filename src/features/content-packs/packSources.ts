import type { Entry, Installed, Pack } from './model';

type Kind = 'power' | 'resource' | 'hero';
type Value<K extends Kind> = Extract<Entry, { kind: K extends 'hero' ? 'hero' | 'npc' : K }>['value'];

export function packSources<K extends Kind>(
  kind: K,
  local: Value<K>[],
  items: Installed[],
  requested: string,
) {
  const relevant = (e: Entry) => e.kind === kind || (kind === 'hero' && e.kind === 'npc');
  const choices = items.filter((x) => x.enabled && x.pack.items.some(relevant)).map((x) => x.pack);
  const pack = choices.find((p) => p.id === requested);
  const all = !!choices.length && requested === 'all';
  const origins = new Map<string, Pack>();
  const originals = new Map<string, Value<K>>();
  if (!pack && !all) return { choices, pack, all, origins, originals, values: local };
  const values: Value<K>[] = all ? [...local] : [];
  const used = new Set(local.map((x) => x.id));
  for (const p of pack ? [pack] : choices) {
    for (const entry of p.items.filter(relevant)) {
      // UI-only keys keep independent copies of the same item distinct.
      let id = JSON.stringify([p.id, entry.kind, entry.value.id]);
      while (used.has(id)) id = ':' + id;
      used.add(id);
      origins.set(id, p);
      originals.set(id, entry.value as Value<K>);
      values.push({ ...entry.value, id } as Value<K>);
    }
  }
  return { choices, pack, all, origins, originals, values };
}
