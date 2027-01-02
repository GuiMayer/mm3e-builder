import type { ICharacter, IResource } from '../../entities/types';
import { POWER_DEFS } from '../../entities/gameDataLoaders';
import { deriveCharacterDefenses } from './derivedDefenses';
import { getPowerSources, powerBranches, resolvePowerUsage } from './powerUsage';
import { validateDefenseCap } from './validation';

// Evaluate self-defense against Toughness in the same branch. An alternate
// Protection effect cannot be used simultaneously with a static Deflect.
export function deflectLimits(character: ICharacter, resources: IResource[] = [], pl = character.header.powerLevel, onlyPower?: string) {
  type Result = NonNullable<ReturnType<typeof validateDefenseCap>> & { id: string; name: string; target: string };
  const results: Result[] = [];
  for (const source of getPowerSources(character, resources)) {
    if (onlyPower && source.power.id !== onlyPower) continue;
    const usage = character.powerUsage?.[source.key];
    if (!(usage?.recipient ? usage.recipient === 'character' : source.personal)) continue;
    const branches = powerBranches(source.power);
    const active = usage?.variable || usage?.allocations ? resolvePowerUsage(source, usage).components : [];
    const variants = [...branches, { id: 'active', components: active, name: source.name }];
    for (const branch of variants) {
      for (const component of branch.components) {
        if (component.effectId !== 'deflect' || component.ranks <= 0) continue;
        if (branch.id === 'active' && !usage?.allocations && branches.some(b => b.components.includes(component))) continue;
        const context = branch.id === 'active' ? character : {
          ...character, powerUsage: { ...character.powerUsage, [source.key]: {
            ...usage, enabled: true, branchId: branch.id, allocations: undefined,
          } },
        };
        const { toughnessTotal } = deriveCharacterDefenses(context, POWER_DEFS, resources);
        const check = validateDefenseCap(component.ranks, toughnessTotal, pl, 'validation.deflectToughness', ['Deflect', 'Toughness']);
        if (!check) continue;
        const id = source.key + ':' + component.id;
        const previous = results.findIndex(item => item.id === id);
        if (previous >= 0) {
          // One warning per effect, using the most restrictive of purchased and active mixes.
          const prior = results[previous];
          const margin = (terms: number[], limit: number) => limit - terms.reduce((sum, term) => sum + term, 0);
          if (margin(prior.terms, prior.limit) <= margin(check.terms, check.limit)) continue;
          results.splice(previous, 1);
        }
        results.push({ ...check, id, name: branch.name || source.name, target: source.resource ? 'resources' : 'power-' + source.power.id });
      }
    }
  }
  return results;
}
