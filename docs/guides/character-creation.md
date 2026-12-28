# Character creation

## Flow

The New character button opens a dialog with a clean character sheet and Start with an archetype. The clean character sheet uses the application's default values. Draft import, duplication, and retrieval maintain their own flows.

The catalog offers the 15 archetypes from the Deluxe Hero’s Handbook, pages 35–49, with PL 10 and a published budget of 150 PP. It follows the Powers Library standard: bilingual search without distinction of accents, ordering by displayed name, list and preview on desktop, navigation between list and details on mobile.

Hero Name receives the name of the archetype in the active language when confirming creation. There is no additional field for name in this step. Once created, the name can be edited in the character sheet; changing the language does not rename characters.

The preview presents costs calculated by category, base and effective abilities, defenses, attacks, skills, advantages, powers and resources. Choices required by the archetype must be completed before committing. Optional variants are in a collapsible section. Identity, history and complications remain editable on the character sheet, without invented information.

Open compositions, such as the Energy Controller and Mystic alternate effects, can be assembled in the Builder or selected from the library and reviewed in the Builder. Each choice respects your budget; allows linked effects, without internal arrays or additional Removable. Sense Purchases require structured setup. The Mimic and Shapeshifter Variable pools maintain their budgets and descriptions; their shapes are configured manually.

## Creation and persistence

Factories in `src/data/archetypes/` produce new characters and resources. Each creation generates independent IDs for characters, powers, components, modifiers, alternatives, resources and bonds. The preview remains in memory; returning or canceling does not save characters or resources.

`features/character-creation/commitCharacterCreation.ts` validates the package before saving, waits for the initial recovery of drafts and coordinates character and resource stores. Persistence failures restore the previous state and durable data. If the browser also prevents recovery, the interface informs you of the need to export the character sheets that are still open before reloading.

The Library target dialog's New character shortcut uses this flow. Canceling preserves the pending power; Completing opens the power in the Builder of the new character sheet, for review before saving.

## Calculations and compatibility

Costs come from the canonical engine, with no overwritten prices to reach 150 PP. The schema remains 2.3.0. No migration or automatic changes to existing character sheets are performed. Additional associations are optional and explicit, using the `fieldValues` register already supported by the format:

- `enhancedAdvantageId` and `enhancedAdvantageSubtype`: identify an advantage granted by Improved Trait. Their effective values appear on the character sheet and in the PDF, but are not recorded as purchased perks. The shopping edition uses the original character sheet; concessions are changed in the original power.
- `enhancedScope: lifting`: Strength limited to lifting weights does not increase overall Strength, damage, or the base used to price attack extras.
- `enhancedExtraId: impervious` and `enhancedExtraTarget: toughness`: associate Impenetrable with Resistance, without adding Resistance again.
- `attackSkill`: associates the component with a combat skill specialization. The Builder allows you to review this association. Without the field, the existing behavior of matching by power name remains.

Legacy Enhanced Trait without explicit association continues with manual application. Usage, alternatives, and bindings determine which grants are active. Combat Armor maintains its common systems in both branches of the array.

Throwing attacks registered as manual effects include a note to review their bonus and damage after changing Strength or attack bonuses. Starting vehicles use the current resource engine and option equipment budget.

## Editorial differences

Differences between published values and calculated prices are indicated in the preview, preserving the characteristics of the recipe:

| Archetype | Difference |
| --- | --- |
| Inventor | The 21 PP shield receives a 5 PP Removable discount, resulting in 149 PP total instead of the printed 150. |
| Psychic | Published defense purchases amount to 27 PP, although the printed subtotal is 26; the calculated total is 151 PP. |
| GM of Weapons | 7 PP Talents with Easily Removable are discounted by 4 PP and cost 3 PP instead of 5. The total depends on the talents chosen. |

## Validation

Tests cover the 15 archetypes, choices and variants, pricing by category, derived values, ID independence, export/import with resources, PDF HTML and recovery after storage failures. The build and tests do not depend on `docs/sources/`, local material ignored by Git.
