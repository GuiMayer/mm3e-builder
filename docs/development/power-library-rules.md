# Library rules and compatibility

Power Profiles recipes and example powers from the Deluxe Hero’s Handbook (local sources in `docs/sources/`) use normal effects and modifiers, with prices calculated by [shared rules](REGRAS_CALCULO_MM3E.md). Mechanical composition is the input. The printed price is an editorial reference, never an override of the calculation.

## Recipe authorship

- Recipes from different books coexist, even when they have similar names. The `book` catalog field identifies the Handbook; its absence keeps Power Profiles as the source. The source appears in the preview and notes, without adding fields to the character sheet's JSON or requiring migration.
- The Handbook provides 21 example powers in 22 entries, including the two fixed Invisibility purchases. Alternative Form does not define effects or a closed cost: it remains as a reference, without inventing a purchase or price.
- Free catalog fields are mandatory choices and accompany the notes applied. Policies like `chooseEnhancedTrait` are discarded upon instantiation; the chosen trait and modifiers are normal fields of the effect.

- Scalable effects start at rank 1. Fixed purchases that define a role maintain necessary ranks, such as immunities, forms, and senses.
- Components can scale independently. Full purchases of Penetrant or Corporeal Affect follow the rank chosen in the preview; After applying, they are editable normal purchases, with no living link to the recipe.
- Partial modifiers indicate their affected ranks. Two distinct Limited conditions can be independent applications, without aggregating or discarding inputs.
- Paired senses and defenses are independent purchases. Do not move discounts between components to force a total; respect the rounding of each purchase.
- A rank zero component can represent fixed extras over an existing ability, without purchasing the base effect again. Do not add fictitious Feature or manual price to adjust the result.
- Extra Improved records a budget for improvements over an existing ability, depending on the option of 1, 2 or 3 PP per rank. Does not automatically modify the target.
- Global settings, such as Activation and Removable, belong to the entire power. Increased Damage Duration for Concentration is an extra; it is not the Concentration flaw applied to sustained effects.
- Conditions, triggers, and restrictions without a structured field accompany the notes. The application copies data to the draft and requires normal Builder saving.

## Summon: Multiple Minions

The Deluxe Hero's Handbook defines +2 per Summon rank for each purchase that doubles the number of minions. `multiple_minions_ranked` represents this rule with `per_rank`, cost 2 and repeatable progression. The legacy `multiple_minions` tag remains fixed-price to preserve existing character sheets. Do not replace it automatically.

Animal Summoning (Power Profiles, p. 18) uses five purchases, Summon 3, Broad Type, Horde, and Self-Powered, totaling 42 PP for the normal engine. Self-Powered is a flaw specific to Summon (p. 181), −1 per rank: agents arrive using their own speed. The recipe does not create the character sheet of the summoned creature.

## Specific options and legacy settings

| Effect | Contract |
| --- | --- |
| Environment | Visibility, displacement, cold and heat options represent 1/2 cost intensities per rank. Old options preserve names and costs. |
| Movement | Portal +2 per rank belongs to the effect itself; does not release Teleport-specific extras on other effects. |
| Affliction | Variable Conditions (+2, or +1 for a rank) and Merge with Target (+1) remain specific. |
| Healing | `persistent_flat` charges +1 flat; Legacy `persistent` maintains price per rank. Source (−1) and Additional Effect (+1) are specific. |
| Damage | Requires Attack Test (−1) belongs to the effect itself. |
| ability Improved | Source (−1) of radiation absorption and Extra Enhanced options do not change other powers on the character sheet. |

The specific source must remain resolvable after import and editing, even when a generic modifier has the same identifier. The choice to apply generic modifiers remains with the player/GM.

## Editorial divergences and limits

When composition and printed cost disagree, the preview presents the composition, result and justification with the base rule. The notes are located next to the recipe in the catalogue. Do not invent modifiers or discounts to reach the printed number; editorial divergence does not imply engine defect.

Recipes that require the character's missing abilities are for consultation only. The [library guide](../guides/power-library.md) identifies these entries. Do not apply incomplete versions or introduce ability changes disguised as flaws.

### Sustained Affliction

The app adopts the DC Adventures progression in Increased Duration: Instant → Concentration → Sustained → Continuous, for +1 PP per effect rank per step. It is an explicitly adopted interpretation; the Deluxe Hero's Handbook's generic definition omits Concentration → Sustained. The [comparison of the ](https://rpg.stackexchange.com/questions/56926/can-i-make-an-instant-duration-effect-sustained) texts and the [report of the Green Ronin consultation by the Hero Lab](https://forums.wolflair.com/threads/increased-duration.12650/) developer documents the context, without constituting an official errata to the Handbook.

Friction Blindness, Friction Muzzle, Blinding Aura, and Fifth Wheel of Weyan use two steps (+2 PP/rank), with free action upkeep. The interpretation appears in the preview and accompanies the notes when applying the power. Resistance and recovery follow the normal rules; Sustained does not eliminate testing.

The costs come from the normal composition: the two attrition powers cost 0.5 PP/rank, rounded per component; Blinding Aura costs 4 PP/rank and includes the sensory dependence of Area of Perception; Fifth Wheel of Weyan costs 4 PP/rank. The divergences of the printed values (1, 1 and 3, respectively) appear in the preview, without artificial compensations.

Steps use `options.subtypeId` Increased Duration. Without this option, an application continues to purchase a step for +1 PP/rank, even with legacy `ranks` greater than 1. Existing character sheets are not rewritten or migrated.

Applying a recipe does not record the editorial price, rank policy or live catalog identifier in the character sheet. Import and save preserves legacy applications, options, and identifiers; any future conversion requires explicit review and backup.

## Identifying legacy definitions

The palette, applied modifiers, and quick references identify the Legacy/Recommended options in Summon and Heal. Tooltips/descriptions explain the actual pricing modality and the corresponding current option. The list remains alphabetical in the selected language; the recommendation does not hide the old settings.

Persistent Healing removes Incurable damage; Does not grant temporary resistance bonuses to healthy targets. `persistent` preserves +1 per effect rank; `persistent_flat` follows Handbook's fixed +1 purchase. Persistent Regeneration is another definition and does not receive the legacy label of Healing. Existing IDs, options, and prices remain intact when importing, editing without changing purchase, and exporting.
