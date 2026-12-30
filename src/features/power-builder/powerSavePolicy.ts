import type { ICharacterPower } from '../../entities/types';
import { validatePowerForSave } from '../../shared/lib/semanticValidation';
import { resolveModifierDefinition } from '../../shared/lib/rulesCatalog';

const STRUCTURAL_ARRAY_ERROR_KEYS = new Set([
  'diagnostic.directAlternate',
  'diagnostic.permanentArray',
]);

/** Keep the existing diagnostics intact; only source/structural failures block saving.
 * Applicability, conflicts and modifier caps are decisions for the player/GM.
 */
export function getBlockingPowerSaveIssues(
  power: ICharacterPower,
  rules: Parameters<typeof validatePowerForSave>[1],
  context: Parameters<typeof validatePowerForSave>[2],
) {
  const validModifierPaths = new Set<string>();
  const invalidModifierPaths = new Set<string>();
  const inspect = (component: ICharacterPower['components'][number], path: string) => {
    const effect = context.powerDefs.find(definition => definition.id === component.effectId);
    for (const modifier of component.modifiers) {
      const target = effect && resolveModifierDefinition(modifier, effect, context.modifierDefs).definition
        ? validModifierPaths : invalidModifierPaths;
      target.add(`${path}.modifiers.${modifier.modifierId}`);
    }
  };
  power.components.filter(component => component.effectId !== '').forEach((component, index) => inspect(component, `components.${index}`));
  power.alternateEffects.forEach((alternate, index) => alternate.components
    .filter(component => component.effectId !== '').forEach((component, componentIndex) => inspect(component, `alternateEffects.${index}.components.${componentIndex}`)));
  return validatePowerForSave(power, rules, context)
    .filter(issue => issue.severity === 'error'
      && (STRUCTURAL_ARRAY_ERROR_KEYS.has(issue.messageKey ?? '')
        || !validModifierPaths.has(issue.path)
        || invalidModifierPaths.has(issue.path)));
}
