import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Library, Package, Layers, ChevronDown } from 'lucide-react';
import { useInstalled } from './store';
import { packSources } from './packSources';
import './packSource.css';
export function usePackSource<K extends 'power' | 'resource' | 'hero'>(
  kind: K,
  local: Parameters<typeof packSources<K>>[1],
  onChange?: () => void,
) {
  const { items } = useInstalled();
  const { t } = useTranslation();
  const [id, set] = useState('');
  const { choices, pack, all, origins, originals, values } = useMemo(
    () => packSources(kind, local, items, id),
    [kind, local, items, id],
  );
  const Icon = all ? Layers : pack ? Package : Library;
  const title = all ? t('pack.all') : (pack?.name ?? t('pack.personal'));
  return {
    values,
    personal: () => set(''),
    origin: (item: { id: string }) => origins.get(item.id),
    original: (item: (typeof local)[number]) => originals.get(item.id) ?? item,
    suffix: (item: { id: string }) =>
      all ? ' · ' + (origins.get(item.id)?.name ?? t('pack.shortPersonal')) : '',
    filter: choices.length ? (
      <span className="pack-origin" title={title}>
        <Icon size={15} aria-hidden="true" style={{ color: pack?.color }} />
        <span>{title}</span>
        {!all && !pack && <span className="pack-short">{t('pack.shortPersonal')}</span>}
        <ChevronDown size={14} aria-hidden="true" />
        <select
          className="cp-source"
          aria-label={t('pack.origin')}
          value={all ? 'all' : (pack?.id ?? '')}
          onChange={(e) => {
            set(e.target.value);
            onChange?.();
          }}
        >
          <option value="all">{t('pack.all')}</option>
          <option value="">{t('pack.personal')}</option>
          {choices.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {p.version}
            </option>
          ))}
        </select>
      </span>
    ) : null,
  };
}
