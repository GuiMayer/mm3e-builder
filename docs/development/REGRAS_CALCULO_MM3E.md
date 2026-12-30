# Calculation rules

This guide describes the calculation contracts used by the application. The regulatory source is Deluxe Hero's Handbook, with Power Profiles add-ons for its recipes. The catalog contains settings and descriptions; does not replace the player/GM's interpretation. Verified limitations are in [Pending work](../PENDENCIAS.md).

## Canonical modules

| Responsibility | Implementation |
| --- | --- |
| Price of components, modifiers, arrays, Activation and Removable | [mathEngine.ts](../../src/shared/lib/mathEngine.ts) |
| Character PP/EP Summary | [pointSummary.ts](../../src/shared/lib/pointSummary.ts) |
| effective ranks and Strength-based Damage | [componentRanks.ts](../../src/shared/lib/componentRanks.ts) |
| Option-compatible strength of the array and its components | [pricingStrength.ts](../../src/shared/lib/pricingStrength.ts) |
| Resource collection and link allocation | [resourceCalculations.ts](../../src/shared/lib/resourceCalculations.ts) |
| Effective range and duration | [effectParameters.ts](../../src/shared/lib/effectParameters.ts) |
| Imported/edited power diagnostics | [semanticValidation.ts](../../src/shared/lib/semanticValidation.ts) |

character sheet, Builder and exports must reuse these modules. Do not calculate prices by recipe name or maintain parallel formulas in the interface or in exporters.

## Traits and budget

| Category | Cost |
| --- | --- |
| Present abilities | 2 PP per rank; negative values reduce cost |
| Absent ability | −10 fixed PP, regardless of the value preserved in the file |
| Defenses purchased | 1 PP per Dodge, Parry, Fortitude or Will rank |
| skills | `ceil(total purchased skill ranks / 2)`; round the total, not each line |
| Advantages | Sum of ranks, 1 PP per rank |
| Powers | Price of own powers plus PP charge for linked resources |
| Equipment | 5 EP per rank of the Equipment advantage |

Toughness is derived from the applicable traits and cannot be purchased directly. A missing ability has an effective value of zero in derived calculations, without erasing the original value. This numerical convention does not grant the ability to perform actions that require a missing ability.

In standard mode, available PP = current PL × 15. In campaign, available PP = fixed initial base + sum of launches; raising PL changes the limits, without automatically granting PP. Remaining = available − expenses. See [Campaign Mode](../guides/campaign-mode.md) for base review and migration.

`calculateCharacterPointSummary` adds the canonical values. Linked devices enter PP once; legacy equipment and resources paid in EP go into the equipment reserve, without copying their powers to the character.

## Component Price

Each component resolves its effect and the applied modifiers. The resolution considers the generic or specific origin, the subtype and the variable cost option. `per_rank`, `flat` and `flat_ranked` are different modalities:

- `per_rank`: changes the price per rank of the effect. The modifier's rank multiplies its contribution only when the definition admits this progression.
- `flat`: adds or deducts a fixed purchase.
- `flat_ranked`: fixed value multiplied by the modifier ranks.

`affectedRanks` indicates how many ranks of the effect receive one application; when absent, it affects everyone. Do not confuse this field with modifier ranks. Independent applications of the same extra/flaw are calculated separately, according to [Modifier policy](../guides/power-builder-modifier-policy.md).

### Fractional progression

Let `t` be the base cost adjusted for extras and flaws by rank. For `b` fractional bases, the engine uses the `t = 2 − 1/b` equivalent position before adjustments.

| Adjusted cost per rank | Price |
| --- | --- |
| `t >= 1` | `t` PP per rank |
| `t = 0` | 1 PP for 2 ranks |
| `t = -1` | 1 PP for 3 ranks |
| `t = -2` | 1 PP for 4 ranks |
| `t < 1` | `ceil(ranks / (2 − t))` PP |

The application does not impose an arbitrary floor of 1 PP/5 ranks. Partial modifiers divide the effect into groups of ranks with the same price; each fractional group is rounded up. Groups and fixed purchases are added together, respecting the minimum of 1 PP per component.

Example: Damage 7 costs 7 PP. Area +1 per rank applied to only the first four ranks results in `4 × 2 + 3 × 1 = 11 PP`, before fixed purchases.

Variable cost options can represent price per rank or fixed package. A 10 PP functional Immunity is not a 10 PP per rank purchase. Structured senses preserve each purchase and its scope; do not replace these purchases with an arbitrary final price.

### Strength-based damage

The explicit option adds the effective Strength to the purchased Damage ranks for profile and DC. The base price of Strength is not purchased again. Extras on your contribution may generate additional costs; flaws do not return the price of Natural Strength. `affectedRanks` continues to limit the incidence of modifiers. Without the option, old files only use effect ranks.

The purchase context considers the natural Strength and improvements compatible with the calculated option. Enhanced Strength on another static alternative of the same array does not increase the price of extras. Linked components contribute together. The purchased cost remains stable when activating, deactivating or exchanging options. Affects Only Others and Strength for lifting only do not increase the user's Strength in these calculations.

## Linked, alternative and global discount

The linked components of the main effect are summed. The cost of the components of an alternative is calculated in full to compare with the main budget; the charge for the array slot is separate.

```text
array = main + static alternates × 1
                  + dynamic alternates × 2
                  + (dynamic base ? 1 : 0)
after Activation = max(1, array − Activation discount)
final PP = max(1, after Activation − Removable discount)
final EP = after Activation
```

A static alternative already costs +1 PP. Marking it as dynamic changes the slot to +2 PP, so it only adds 1 PP to the total. The dynamic base costs +1 PP.

Global activation discounts 1 PP per move action or 2 PP per standard action. Removable discounts `ceil(cost / 5)` PP; Easily removable discounts double. The calculation uses the cost after Activation, including array slots. Equipment does not receive this discount again, as its purchase already uses EP. The optional *Indestructible* modifier for Removable devices (flat −1 reduction in discount, down to 0) is left as a manual table adjustment rather than a separate schema field.

Usage selection allows you to swap options and distribute dynamic array ranks. The allocation preview includes extras on natural Strength and actually allocated Strength enhancements, comparing consumption with the main budget. Exceeding the budget generates a warning; Concurrent use and fictional restrictions remain at the discretion of the Board.

## PL limits and diagnostics

| Rule | Limit |
| --- | --- |
| Attack requiring an attack check | Attack bonus + effect rank ≤ 2 × PL |
| Area Effect or Perception without attack roll | rank ≤ PL |
| Dodge and Toughness | Sum ≤ 2 × PL |
| Parry and Toughness | Sum ≤ 2 × PL |
| Fortitude and Will | Sum ≤ 2 × PL |
| All skills, including Close Combat and Ranged Combat | Total bonus ≤ PL + 10 |

The sums allow for compensations; there is no isolated PL ceiling for each defense. Skill bonuses include ability, purchase and other applicable adjustments. attack skills participate in the corresponding offensive limit. Impervious Toughness protects an existing resistance; Does not increase defense bonus.

Preferences control specific diagnoses. Notices of applicability, incompatibility and repetition of modifiers are not purchase prohibitions. Saving requires valid structure, selected effect, resolvable source of modifiers, and mandatory configuration. Do not claim that all validation flags are integrated: current gaps are listed in Pending.

## Queries and rolls

Damage uses DC 15 + rank; Affliction and Weaken use DC 10 + rank. Recognized manual Damage effects use the same DC, preserving the original text. Nullify uses opposing roll against the highest rank between the target effect and Will (or the alternative resistance); against the subject of an effect, uses only the rank of the effect, with no fixed DC.

Accurate and Inaccurate accumulate all applications, respecting their respective partial scopes. combat skills include Close Attack or Ranged Attack in totals and rolls. The skill limit warning includes advantage modifiers and skills usable without training, excluding circumstances. The damage query receives the final resistance total: failures of 1–5, 6–10, 11–15, and 16+ represent one to four degrees. The query does not apply conditions or simulate recovery. Measurements use official rounded tables and extrapolation by doubling outside the published range; see [References](../guides/references.md).

The [dice roller](../guides/dice-roller.md) reuses the derived bonuses and records the session result. It does not decide success, critical, eligibility or damage nor does it change the character sheet.

## Compatibility and verification

Legacy settings whose price differs from a new purchase are preserved by identifier. A catalog correction does not authorize silent conversion of character sheets. The Summon and Heal cases are in [Library Rules](power-library-rules.md); resources have their own review at [resources](../guides/resources.md).

Tests should compare mechanical inputs with source-based results, including partial ranks, fractions, Force context, and exports. Library expectations are test data, never engine parameters. See [testing guide](../../src/__tests__/README.md).

## Effective parameters of action and duration

`effectParameters` derives parameters without writing values to the character sheet or changing the price. Resolution uses the specific/generic definition corresponding to the origin of the modifier. Builder, character sheet, resources and library references use the same resolution; Ambiguous combinations display tentative parameters.

| Modification | Transition / behavior | Source |
| --- | --- | --- |
| Reaction | Standard or free → reaction; cost uses original printed action | Handbook, p. 196 |
| Increased Action | Reaction → free → move → standard | Handbook, p. 200 |
| Variable Action | Movement, free or reaction; respects legacy subtype and tier | Handbook, Variable |
| Increased Duration | Instantaneous → concentration → sustained → continuous; +1 PP/rank per stage | Interpretation of DC Adventures adopted by the app; extends Handbook, p. 192 |
| Concentration (flaw) | Sustained → concentration | Handbook, Modifiers |
| Permanent (generic flaw) | Continuous → permanent | Handbook, Modifiers |
| Sustained (generic/Protection/Immunity/Extra Limbs) | Permanent → sustained | Handbook, p. 198 and specific effects |
| Nullify: Concentration + Sustained | Instant → concentration → sustained | Handbook, Nullify |
| Permanent specific to Create/Growth/Insubstantial/Enhanced Trait | Sustained → permanent, for the specific price preserved | Handbook, specific effects |

Valid transitions are composed regardless of the order of modifiers. Increased Duration allows you to select one, two or three steps; independent applications add up steps. The route ends in Continuous; Surplus purchases, cycles, and competing destinations require GM review. Generic Sustained +0 remains exclusive to the Permanent → Sustained transition. Generic application remains permitted. Records without `options.subtypeId` preserve one step and +1 per rank, regardless of legacy `ranks`; there is no migration or recalculation of old prices. The context and supported recipes are in [library rules](power-library-rules.md#sustained-affliction).

Usage, maintenance and trigger actions are presented separately. Global activation does not change the component's action. Specific concentration of Affliction and Weaken allows repeating tests as a standard action; it is not the generic flaw nor an automatic authorization to transform Affliction into sustained.

## Enhanced Traits and Circumstances

[Trait modifiers](../guides/trait-modifiers.md) describes the optional targets and usage state. Enhanced Dash uses the target category in the catalog; projection changes associated values and training without repurchasing natural ranks. Arrays consider the active option or dynamic allocation, not the sum of all alternatives. Ancient powers without destiny are not interpreted by notes.

New circumstances apply only to the registered scope and do not buy traits. Legacy `otherBonus` maintains its historical interpretation. The price of Strength-based damage extras takes into account the ability purchased; activation does not change PP. Queries, references and source diagnosis do not authorize automatic repricing of legacy modifiers: correction requires review and backup.
