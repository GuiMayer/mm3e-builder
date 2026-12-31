import { Plus, X } from 'lucide-react';
import type { ISenseTraitPurchase } from '../../../entities/types';
import { useTranslation } from 'react-i18next';
import { SENSE_TRAITS, SENSE_TYPES, changeSenseScope, rapidSpeed, senseScope, senseTotal, updatedSenseRanks, validSenseCost } from '../../../data/senseTraits';
import { NumberInput } from '../../../shared/ui/NumberInput';

interface Props { storedRanks: number; traits: ISenseTraitPurchase[]; onChange: (traits: ISenseTraitPurchase[], ranks: number) => void; }
export function SenseTraitsEditor({ traits, storedRanks, onChange: commit }: Props) {
  const { t } = useTranslation();
  const total = senseTotal(traits);
  const onChange = (next: ISenseTraitPurchase[]) => commit(next, updatedSenseRanks(traits, storedRanks, next));
  const update = (index: number, updateValue: Partial<ISenseTraitPurchase>) => onChange(traits.map((trait, i) => i === index ? { ...trait, ...updateValue } : trait));
  return <div className="configurable-fields"><div className="build-section-header"><label className="build-label">Sense traits — {total} ranks</label><button type="button" className="build-add-comp-btn" onClick={() => onChange([...traits, { id: 'direction_sense', ranks: 1 }])}><Plus size={12} /> Add trait</button></div>
    {traits.length > 0 && total !== storedRanks && (
      <button type="button" className="build-add-comp-btn" onClick={() => commit(traits, total)}>
        {t('builder.senses.recalculate', { storedRanks, total })}
      </button>
    )}
    {traits.map((trait, index) => { const definition = SENSE_TRAITS.find((item) => item.id === trait.id) ?? SENSE_TRAITS[0]; return <div className="build-row" key={`${trait.id}-${index}`}><select className="build-select build-select--sm" value={trait.id} onChange={(e) => { const next = SENSE_TRAITS.find((item) => item.id === e.target.value)!; update(index, { id: next.id, ranks: next.minRanks, senseType: undefined, scope: undefined, detail: undefined }); }}>{SENSE_TRAITS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</select>
      {definition.requiresSense && <select className="build-select build-select--sm" value={trait.senseType ?? ''} onChange={(e) => update(index, { senseType: e.target.value })}><option value="">Sense…</option>{SENSE_TYPES.map((type) => <option key={type}>{type}</option>)}</select>}
      {definition.supportsScope && (
        <select className="build-select build-select--sm" value={senseScope(trait)}
          onChange={e => update(index, changeSenseScope(trait, e.target.value as 'sense' | 'type'))}>
          <option value="sense">{t('builder.senses.single')}</option>
          <option value="type">{t('builder.senses.type')}</option>
        </select>
      )}
      {trait.id === 'rapid' ? (
        <label>{t('builder.senses.speed')}
          <NumberInput variant="small" className="build-input build-input--small" value={rapidSpeed(trait)}
            min={1} max={definition.maxRanks}
            onChange={speed => update(index, { ranks: speed * (senseScope(trait) === 'type' ? 2 : 1) })} />
        </label>
      ) : trait.id === 'counters_concealment' ? (
        <select className="build-select build-select--sm" value={trait.ranks}
          onChange={e => update(index, { ranks: Number(e.target.value) })}>
          {!validSenseCost(trait) && <option disabled value={trait.ranks}>{trait.ranks}</option>}
          <option value={2}>{t('builder.senses.descriptor')}</option>
          <option value={5}>{t('builder.senses.all')}</option>
        </select>
      ) : !definition.supportsScope && definition.maxRanks > definition.minRanks && (
        <NumberInput variant="small" className="build-input build-input--small" value={trait.ranks}
          min={definition.minRanks} max={definition.maxRanks} onChange={ranks => update(index, { ranks })} />
      )}
      {definition.supportsScope && !validSenseCost(trait) && (
        <button type="button" className="build-add-comp-btn" onClick={() => update(index, changeSenseScope(trait, senseScope(trait)))}>
          {t('builder.senses.recalculate', { storedRanks: trait.ranks, total: changeSenseScope(trait, senseScope(trait)).ranks })}
        </button>
      )}
      {definition.requiresDetail && !(trait.id === 'counters_concealment' && trait.ranks === 5) && <input className="build-input build-input--sm" value={trait.detail ?? ''} placeholder="Detail…" onChange={(e) => update(index, { detail: e.target.value })} />}
      <button type="button" className="applied-mod-remove" onClick={() => onChange(traits.filter((_, i) => i !== index))}><X size={12} /></button></div>; })}
  </div>;
}
