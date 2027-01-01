import type { ICharacterAdvantage, IAdvantageDef } from '../../../entities/types';

export function fmtAdvantage(adv: ICharacterAdvantage, def: IAdvantageDef | undefined): string {
  const name = def?.name ?? adv.advantageId;
  const subtype = adv.subtype ? ` (${adv.subtype})` : '';
  if (adv.ranks > 1) return `${name}${subtype} ${adv.ranks}`;
  return `${name}${subtype}`;
}
