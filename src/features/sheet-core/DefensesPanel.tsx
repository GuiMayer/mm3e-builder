import { PlayValue } from './PlayValue';
import { useSectionCost } from './SectionCost';
import { InfoDialog } from '../../shared/ui/InfoDialog';
import { Tooltip } from '../../shared/ui/Tooltip';
import { memo, useState } from 'react';
import { useTraitValues } from '../../shared/hooks/useTraitValues';
import { circumstanceBonus } from '../../shared/lib/traitValues';
import { TraitModifiersControl } from '../trait-modifiers/TraitModifiersControl';
import { useCharacterActions } from '../../shared/hooks/useCharacterActions';
import { useTranslation } from 'react-i18next';
import { useDerivedDefenses } from '../../shared/hooks/useDerivedDefenses';
import { Info } from 'lucide-react';
import { NumberInput } from '../../shared/ui/NumberInput';
import { getEffectiveAbilityRank } from '../../shared/lib/abilityRanks';
import { MemoryRollButton } from '../dice-roller/RollChoices';
import { RollButton } from '../dice-roller/RollButton';

function DefensesPanelComponent({ cost }: { cost: number }) {
  const { t } = useTranslation();
  const costs = useSectionCost('defenses');
  const { original: character, character: effective, characterId } = useTraitValues();
  const { setDefense } = useCharacterActions();
  const abilities = effective.abilities;
  const absentAbilities = character.absentAbilities;
  const defenses = character.defenses;

  const { toughnessBonus, toughnessTotal, toughnessBreakdown, initiativeTotal, initiativeBreakdown, dodgeTotal, parryTotal, fortitudeTotal, willTotal } =
    useDerivedDefenses();

  const toughnessCheck = { kind: 'resistance' as const, key: 'toughness' };
  const toughnessManual = circumstanceBonus(character, { kind: 'defense', key: 'toughness' });
  const [detail, setDetail] = useState<null | 'toughness' | 'initiative'>(null);

  const agility = getEffectiveAbilityRank(abilities, absentAbilities, 'agl');
  const fighting = getEffectiveAbilityRank(abilities, absentAbilities, 'fgt');
  const stamina = getEffectiveAbilityRank(abilities, absentAbilities, 'sta');
  const awareness = getEffectiveAbilityRank(abilities, absentAbilities, 'awe');

  const purchasedRows = [
    { key: 'dodge'     as const, base: agility, baseLabel: 'AGL', total: dodgeTotal },
    { key: 'parry'     as const, base: fighting, baseLabel: 'FGT', total: parryTotal },
    { key: 'fortitude' as const, base: stamina, baseLabel: 'STA', total: fortitudeTotal },
    { key: 'will'      as const, base: awareness, baseLabel: 'AWE', total: willTotal },
  ];

  return (
    <section data-audit="defenses" className="panel">
      <div className="panel-header">
        <h2 className="panel-title">{t('defenses.title')}</h2>
        {costs.toggle(<>{cost} {t('common.pp')}</>)}
      </div>

      <div className="defenses-table">

        {/* Initiative — read-only derived row */}
        <div
          className="defense-row defense-row--initiative"
        >
          <div className="defense-heading">
            <div className="defense-label">
              <span className="defense-name">{t('defenses.initiative')}</span>
              <Tooltip content={initiativeBreakdown.join('\n')}><button type="button" className="defense-detail-btn" aria-label={t('defenses.initiative')} aria-haspopup="dialog" onClick={() => setDetail('initiative')}><Info size={14} /></button></Tooltip>
            </div>
          </div>
          <div className="defense-calculation">
          <span className="defense-base">AGL {agility}</span>
          <span className="defense-plus">+</span>
          <span className="defense-input defense-derived">{initiativeTotal - agility}</span>
          </div>
          <span className="sheet-check-result">
            <span className="defense-total"><PlayValue signed base={initiativeTotal} check={{ kind: 'initiative' }}>{initiativeTotal >= 0 ? `+${initiativeTotal}` : `${initiativeTotal}`}</PlayValue></span>
            <span className="sheet-roll-slot"><RollButton check={{ kind: 'initiative' }} bonus={initiativeTotal} label={t('defenses.initiative')} section={t('defenses.title')} breakdown={initiativeBreakdown} /></span>
            {costs.item('')}
          </span>
        </div>

        <div className="defense-divider" />

        {/* Purchased defense rows */}
        {purchasedRows.map((r) => {
          const play = { kind: 'resistance' as const, key: r.key };
          const activeAdjustment = circumstanceBonus(character, { kind: 'defense', key: r.key }, 'active-defense');
          const checkAdjustment = circumstanceBonus(character, { kind: 'defense', key: r.key });
          return (
          <div data-audit={'defense-'+r.key} key={r.key} className="defense-row">
            <div className="defense-heading">
              <span className="defense-name">{t(`defenses.${r.key}`)}</span>
              <TraitModifiersControl key={`${characterId}:${r.key}`} target={{ kind: 'defense', key: r.key }} />
            </div>
            <div className="defense-calculation">
            <span className="defense-base">{r.baseLabel} {r.base}</span>
            <span className="defense-plus">+</span>
            <NumberInput
              variant="medium"
              className="defense-input" aria-label={t(`defenses.${r.key}`)}
              value={defenses[r.key]}
              onChange={(value) => setDefense(r.key, Math.max(0, value))}
              min={0}
            />
            </div>
            <span className="sheet-check-result">
              <span className="defense-total">{r.total === null ? '—' : <PlayValue base={r.total} check={play} active={activeAdjustment} manual={checkAdjustment}>{r.total + activeAdjustment}</PlayValue>}</span>
              <span className="sheet-roll-slot">{r.total !== null && <MemoryRollButton advantages={effective.advantages} context={r.key === 'will' || r.key === 'fortitude' ? 'resistance' : undefined} bonus={r.total} manual={checkAdjustment} check={play} label={t(`defenses.${r.key}`)} section={t('defenses.title')} breakdown={[`${r.baseLabel} ${r.base}`, `${t('common.ranks')} ${effective.defenses[r.key]}`, ...(checkAdjustment ? [`${t('traits.circumstance')} ${checkAdjustment}`] : [])]} />}</span>
              {costs.item(defenses[r.key])}
            </span>
          </div>
          );
        })}

        {/* Toughness — read-only, derived, with breakdown tooltip */}
        <div
          data-audit="defense-toughness"
          className="defense-row defense-row--readonly defense-row--toughness"
        >
          <div className="defense-heading">
            <div className="defense-label">
              <span className="defense-name">{t('defenses.toughness')}</span>
              <Tooltip content={['STA ' + stamina, ...toughnessBreakdown, '= ' + toughnessTotal].join('\n')}><button type="button" className="defense-detail-btn" aria-label={t('defenses.toughnessBreakdown')} aria-haspopup="dialog" onClick={() => setDetail('toughness')}><Info size={14} /></button></Tooltip>
            </div>
            <TraitModifiersControl key={`${characterId}:toughness`} target={{ kind: 'defense', key: 'toughness' }} />
          </div>
          <div className="defense-calculation">
          <span className="defense-base">STA {stamina}</span>
          <span className="defense-plus">+</span>
          <span className="defense-input defense-derived">{toughnessBonus}</span>
          </div>
          <span className="sheet-check-result">
            <span className="defense-total"><PlayValue base={toughnessTotal} check={toughnessCheck} manual={toughnessManual}>{toughnessTotal}</PlayValue></span>
            <span className="sheet-roll-slot"><RollButton bonus={toughnessTotal} check={toughnessCheck} manual={toughnessManual} label={t('defenses.toughness')} section={t('defenses.title')} breakdown={[`STA ${stamina}`, ...toughnessBreakdown]} /></span>
            {costs.item('')}
          </span>
        </div>

      </div>

      {detail && <InfoDialog isOpen title={t(detail === 'initiative' ? 'defenses.initiative' : 'defenses.toughnessBreakdown')} onClose={() => setDetail(null)}>
        {(detail === 'initiative' ? initiativeBreakdown : ['STA ' + stamina, ...toughnessBreakdown, '= ' + toughnessTotal]).map((line, index) => <p key={index}>{line}</p>)}
      </InfoDialog>}

      <style>{`
        .defenses-table { display: flex; flex-direction: column; gap: var(--s-xs); }
        .defense-detail-btn{display:inline-flex;align-items:center;justify-content:center;padding:6px;min-width:32px;min-height:32px;background:transparent;border:0;color:var(--c-text-muted);cursor:pointer;}

        .defense-row {
          position: relative;
          display: grid; grid-template-columns: minmax(120px,1fr) auto auto; align-items: center; gap: var(--s-md);
          background: var(--c-surface-elevated); border: 1px solid var(--c-border);
          border-radius: var(--r-sm); padding: var(--s-sm) var(--s-md);
        }
        .defense-label { display: flex; align-items: center; gap: var(--s-xs); min-width: 0; }
        .defense-calculation {
          display: grid;
          grid-template-columns: 60px 14px 116px;
          align-items: center;
          gap: var(--s-sm);
          min-width: 0;
        }
        .defense-row > .sheet-check-result { gap: var(--s-md); }
        .defense-row > .sheet-check-result > .cost-slot[aria-hidden='true'] { margin-left: calc(var(--s-md) * -1); }
        .defense-heading { display: flex; align-items: center; gap: var(--s-sm); min-width: 0; }
        .defense-detail-btn { flex-shrink: 0; }
        .defense-calculation > .number-input-wrapper { flex-shrink: 0; width: 100%; min-width: 0; }
        .defense-calculation > .number-input-wrapper .defense-input { flex: 1; min-width: 0; width: 0; }
        .defense-row--readonly { cursor: default; }
        .defense-row--toughness:hover { border-color: var(--c-border-active); opacity: 1; }
        .defense-row--initiative {
          opacity: 1;
          cursor: default;
          border-style: dashed;
        }
        .defense-row--initiative:hover { border-color: var(--c-border-active); }

        .defense-divider {
          height: 1px;
          background: var(--c-border);
          margin: var(--s-xs) 0;
          opacity: 0.4;
        }

        .defense-name { font-weight: 600; font-size: 0.85rem; min-width: 0; overflow-wrap: anywhere; }
        .defense-base {
          font-size: 0.78rem; color: var(--c-text-secondary);
          width: 100%; min-width: 0; text-align: right;
          white-space: nowrap; font-variant-numeric: tabular-nums;
        }
        .defense-plus { color: var(--c-text-muted); text-align: center; }

        .defense-input {
          width: 50px; text-align: center;
          background: var(--c-bg); border: 1px solid var(--c-border);
          border-radius: var(--r-sm); color: var(--c-text);
          font-family: var(--f-body); font-size: 0.9rem; padding: var(--s-xs);
        }
        .defense-input:focus { outline: none; border-color: var(--c-primary); }

        .defense-derived {
          background: transparent;
          border-color: transparent;
          color: var(--c-text-muted);
          font-style: italic;
          font-size: 0.85rem;
          pointer-events: none;
          width: 100%;
          text-align: center;
          font-variant-numeric: tabular-nums;
        }

        .defense-total {
          display: inline-flex;
          justify-content: flex-end;
          font-weight: 700; font-size: 0.95rem;
          color: var(--c-primary); min-width: 78px;
          text-align: right;
          font-variant-numeric: tabular-nums;
        }

        /* Mobile responsive layout */
        @media (max-width: 768px) {
          .defense-detail-btn { min-width: 44px; min-height: 44px; }
          .defense-row {
            grid-template-columns: minmax(0,1fr) auto;
            gap: var(--s-xs);
          }
          .defense-calculation { display: flex; flex-wrap: nowrap; gap: var(--s-xs); }
          .defense-row > .sheet-check-result { gap: var(--s-sm); }
          .defense-row > .sheet-check-result > .cost-slot[aria-hidden='true'] { margin-left: calc(var(--s-sm) * -1); }
          .defense-total { min-width: 40px; }
          .defense-heading { grid-column: 1 / -1; justify-content: space-between; }
          .defense-name {
            min-width: 80px;
          }
          .defense-base {
            width: auto;
            min-width: 48px;
          }
          .defense-derived {
            width: 110px;
          }
          .defense-input {
            width: 60px;
          }
        }
        @media (max-width: 380px) {
          .defense-row { grid-template-columns: minmax(0,1fr); }
          .defense-row>.sheet-check-result { justify-self: end; }
        }
      `}</style>
    </section>
  );
}

export const DefensesPanel = memo(DefensesPanelComponent);
