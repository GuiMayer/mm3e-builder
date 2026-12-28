import type { ICharacter, IResource } from '../../entities/types';
import { POWER_DEFS, MODIFIER_DEFS } from '../../entities/gameDataLoaders';
import { type PowerPricing, calculatePowerPricing, validateAECost } from '../../shared/lib/mathEngine';
import { getLinkedResourceCharges, isEmptyPowerResource } from '../../shared/lib/resourceCalculations';
import { getPricingStrengthContext } from '../../shared/lib/pricingStrength';
import type { CharacterPointSummary } from '../../shared/lib/pointSummary';
import type { PriceDetail } from './PowerPrice';

export function alternateWarnings(pp: CharacterPointSummary, enabled: boolean) {
  if (!enabled) return [];
  return pp.powerPricing.flatMap((price, index) =>
    price.alternateEffects.flatMap((ae, i) =>
      validateAECost(ae.total, price.mainCost).valid ? [] : [{ index, i, actual: ae.total, limit: price.mainCost }],
    ),
  );
}
export interface AlternateWarningItem {
  id: string;
  labelName: string;
  aeIndex: number;
  actual: number;
  limit: number;
  detail: PriceDetail;
}
export function allAlternateWarnings(
  c: ICharacter,
  resources: IResource[],
  pp: CharacterPointSummary,
  enabled: boolean,
): AlternateWarningItem[] {
  if (!enabled) return [];
  const items: AlternateWarningItem[] = [];
  const pushOversized = (
    idPrefix: unknown[],
    labelName: string,
    power: PriceDetail['power'],
    price: PowerPricing,
    unit: 'PP' | 'EP',
  ) => {
    price.alternateEffects.forEach((ae, i) => {
      if (validateAECost(ae.total, price.mainCost).valid) return;
      items.push({
        id: JSON.stringify(['alternate', ...idPrefix, power.id, power.alternateEffects[i].id]),
        labelName,
        aeIndex: i,
        actual: ae.total,
        limit: price.mainCost,
        detail: { power, price, unit },
      });
    });
  };
  c.powers.forEach((power, index) => {
    pushOversized([], power.name, power, pp.powerPricing[index], 'PP');
  });
  (c.equipment ?? []).forEach((power, index) => {
    pushOversized(['equipment'], power.name, power, pp.equipmentPricing[index], 'EP');
  });
  const strength = getPricingStrengthContext(c, resources);
  for (const { link, resource, unit } of getLinkedResourceCharges(c, resources)) {
    if (!('power' in resource)) continue;
    const price = calculatePowerPricing(resource.power, POWER_DEFS, MODIFIER_DEFS, strength);
    pushOversized(['resource', link.id, resource.id], resource.name || resource.power.name, resource.power, price, unit);
  }
  return items;
}
type Row = { name: string; amount: number; formula?: string; detail?: PriceDetail };
export function auditCosts(
  c: ICharacter,
  resources: IResource[],
  pp: CharacterPointSummary,
  t: (key: string) => string,
  skills: { id: string; name: string }[],
  advantages: { id: string; name: string }[],
) {
  const strength = getPricingStrengthContext(c, resources);
  const charges = getLinkedResourceCharges(c, resources);
  function linked(unit: 'PP' | 'EP'): Row[] {
    return charges
      .filter((item) => item.unit === unit)
      .map(({ resource, charged, total, link, alternate }) => ({
        name: resource.name || t('resources.unnamed'),
        amount: charged,
        formula: [
          link.isFree ? t('resources.free') : alternate ? t('audit.alternate') : '',
          total !== charged ? total + ' ' + unit + ' →' : '',
        ]
          .filter(Boolean)
          .join(' '),
        detail:
          'power' in resource && !isEmptyPowerResource(resource)
            ? {
                unit,
                power: resource.power,
                price: calculatePowerPricing(resource.power, POWER_DEFS, MODIFIER_DEFS, strength),
              }
            : undefined,
      }));
  }
  const groups: { key: string; total: number; rows: Row[]; note?: string }[] = [
    {
      key: 'summary.abilities',
      total: pp.abilitiesCost,
      rows: Object.entries(c.abilities).map(([key, value]) => {
        const absent = c.absentAbilities.some((a) => a === key);
        return {
          name: t(`abilities.${key}`),
          amount: absent ? -10 : value * 2,
          formula: absent ? t('excel.absent') : value + ' × 2',
        };
      }),
    },
    {
      key: 'summary.defenses',
      total: pp.defensesCost,
      rows: Object.entries(c.defenses).map(([key, value]) => ({
        name: t(`defenses.${key}`),
        amount: value,
        formula: value + ' × 1',
      })),
    },
    {
      key: 'summary.skills',
      total: pp.skillsCost,
      note: c.skills.reduce((sum, s) => sum + s.ranks, 0) + ' ÷ 2 → ' + pp.skillsCost + ' PP · ' + t('audit.round'),
      rows: c.skills.map((s) => ({
        name: [skills.find((d) => d.id === s.skillId)?.name ?? s.skillId, s.subtype].filter(Boolean).join(' · '),
        amount: s.ranks / 2,
        formula: s.ranks + ' ÷ 2',
      })),
    },
    {
      key: 'summary.advantages',
      total: pp.advantagesCost,
      rows: c.advantages.map((a) => ({
        name: [advantages.find((d) => d.id === a.advantageId)?.name ?? a.advantageId, a.subtype]
          .filter(Boolean)
          .join(' · '),
        amount: a.ranks,
        formula: a.ranks + ' × 1',
      })),
    },
    {
      key: 'summary.powers',
      total: pp.powersCost,
      rows: [
        ...c.powers.map((power, i) => ({
          name: power.name || t('powers.unnamed'),
          amount: pp.powerPricing[i].total,
          detail: { power, price: pp.powerPricing[i] },
        })),
        ...linked('PP'),
      ],
    },
    {
      key: 'resources.characterTitle',
      total: pp.totalEPUsed,
      note: t('audit.equipment'),
      rows: [
        ...(c.equipment ?? []).map((power, i) => ({
          name: power.name || t('powers.unnamed'),
          amount: pp.equipmentPricing[i].equipmentTotal,
          detail: { power, price: pp.equipmentPricing[i], unit: 'EP' as const },
        })),
        ...linked('EP'),
      ],
    },
  ];
  return groups;
}

export function priceExpression(price: PowerPricing, unit = 'PP') {
  const values = price.components.map(({ total, breakdown }) => {
    const rank = breakdown?.rankGroups[0];
    if (!rank || breakdown.rankGroups.length !== 1 || breakdown.flatCost) return String(total);
    return rank.isFractional
      ? '⌈' + rank.rankCount + ' ÷ ' + rank.ranksPerPP + '⌉'
      : rank.rankCount + ' × ' + rank.costPerRank;
  });
  if (price.arrayCost !== price.mainCost) values.push(String(price.arrayCost - price.mainCost));
  const expression = (values.join(' + ') || '0') + (price.activationDiscount ? ' − ' + price.activationDiscount : '');
  const adjusted = price.arrayCost - price.activationDiscount < 1 ? 'max(1, ' + expression + ')' : expression;
  if (unit === 'EP' || !price.removableDiscount) return adjusted;
  const result = adjusted + ' − ' + price.removableDiscount;
  return price.adjustedArrayCost - price.removableDiscount < 1 ? 'max(1, ' + result + ')' : result;
}
