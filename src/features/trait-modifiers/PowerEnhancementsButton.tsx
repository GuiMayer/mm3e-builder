import { getPowerSources, powerBranches } from '../../shared/lib/powerUsage';
import { personalRanks } from '../../shared/lib/strengthContributions';
import { PowerUsageControls } from './PowerUsageControls';
import { useSheetStores, useSheetResources } from '../../store/sheetScope';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle } from 'lucide-react';
import { useTraitValues } from '../../shared/hooks/useTraitValues';
import { getTraitSourceEntries } from '../../shared/lib/traitSources';
import { Modal } from '../../shared/ui/Modal';
import { TraitSourceList } from './TraitSourceList';
import { PowerReferenceDialog, type PowerReferenceTarget } from '../sheet-core/PowerReferenceDialog';
import './traitModifiers.css';

export function PowerEnhancementsButton({ sourceKey, onEdit }: { sourceKey: string; onEdit: () => void }) {
  const { t } = useTranslation();
  const { original, warnings } = useTraitValues();
  const resources = useSheetResources(store => store.resources);
  const [reference, setReference] = useState<PowerReferenceTarget | null>(null);
  const [open, setOpen] = useState(false);
  const entries = getTraitSourceEntries(original, resources).filter(item => item.source.key === sourceKey);
  const scope = useSheetStores();
  if (!entries.length) {
    if (scope.draft) return null;
    const source = getPowerSources(original, resources).find(item => item.key === sourceKey);
    if (!source) return null;
    const branches = powerBranches(source.power);
    const dynamic = branches.some(branch => branch.dynamic);
    const sizeForm = branches.some(branch => branch.components.some(component =>
      (component.effectId === 'growth' || component.effectId === 'shrinking') && personalRanks(component) > 0));
    if (!dynamic && !sizeForm) return null;
    if (!dynamic && branches.length === 1 && source.personal) {
      return <PowerUsageControls source={source} toggleOnly />;
    }
    const label = t(dynamic ? 'traits.allocate' : 'traits.sizeForm');
    const title = `${label} · ${source.name}`;
    return <>
      <button type="button" className="power-enhancements-button" onClick={() => setOpen(true)}
        aria-haspopup="dialog" aria-label={title}>{label}</button>
      <Modal isOpen={open} onClose={() => setOpen(false)} title={title} compact>
        <div className="trait-adjustments">
          <PowerUsageControls source={source} enabledLabel={t('variableReserve.sourceEnabled')} showAllocation />
        </div>
      </Modal>
    </>;
  }
  const needsReview = entries.some(item => ['unbound', 'invalid', 'absent'].includes(item.status)) || warnings.some(warning => warning.params?.name === entries[0].source.name && (warning.key !== 'traits.missingTarget' || entries.some(item => item.status === 'unbound')));
  return <><button type="button" className="power-enhancements-button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={`${t('traits.enhancements')} · ${entries[0].source.name}`} title={needsReview ? t('traits.reviewSource') : undefined}>{t('traits.enhancements')}{needsReview && <AlertTriangle size={14} aria-hidden="true" />}</button>
    <Modal isOpen={open && !reference} onClose={() => setOpen(false)} title={`${t('traits.enhancements')} · ${entries[0].source.name}`} compact>
      <div className="trait-adjustments"><TraitSourceList entries={entries} onReference={source => setReference({ kind: 'power', power: source.power })} onEdit={() => { setOpen(false); onEdit(); }} /></div>
    </Modal>{reference && <PowerReferenceDialog target={reference} onClose={() => setReference(null)} />}</>;
}
