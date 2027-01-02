# Trait Modifiers and Enhancements

## Character sheet controls

abilities, defenses and skills offer a **+** button that opens the modal
**Adjustments**. The counter indicates sources and associated circumstances, including sources turned off and alternatives out of use. Ability cards show the natural value and composition of the test: with natural 2 and enhancement 5, the test displays `+5 = +7`; with circumstance +2, it displays `+5 +2 = +9`. The test description identifies each installment and accompanies the roll. There is no separate effective indicator or permanent adjustment lists; card height is independent of active enhancements. In the modal, **Add Modifier** opens the optional fields. A circumstance adjustment records value, origin/condition, scope, and active state; can be edited, removed or turned off. ±2 and ±5 are Handbook guidelines for minor and major situations, with no artificial limit in the editor. A test adjustment does not buy ranks, grant training, or modify all traits associated with the ability.

Dodge and Parry allow you to distinguish test adjustments from active defense adjustments. New circumstance modifiers are not treated as ranks for PL limits. The user/GM remains responsible for the specific conditions and exceptions of the indicated origin.

The `otherBonus` skill field retains historical interpretation, including negative values. Empty fields are hidden and can be added using the same button; completed entries remain visible. There is no automatic conversion of this bonus into a circumstance or improvement. skills with manual bonuses and zero ranks also appear in the completed PDF.

## Power enhancement

The enhance option creates a power in the Builder or targets an existing component. Powers with `enhancedTarget` automatically appear in the trait modal after saving, without copying their ranks to natural fields. Each source offers quick reference and source power editing. The rank is edited upon original purchase; the character sheet shows the effective value and the font with a shortcut to edit. abilities/defenses/skills maintain separate natural draw fields. The target can also be a skill with a specialization not yet purchased naturally.

Enhanced Trait uses the fate cost in the catalog: ability 2 PP/rank, defense 1 PP/rank, skill 1 PP for two ranks, before modifiers and canonical rounding. Natural Strength 2 and Enhancement 5 result in Strength 7 and total cost 14 PP. The five ranks are not charged again as natural. Agility affects Dodge, initiative and skills; Fighting affects Parry and attacks; Stamina affects Fortitude and Endurance. Enhanced Strength affects Strength-based damage. Missing abilities do not gain automatic application.

Resistance does not offer direct natural purchase. Creating an enhancement in this line opens Protection; Powers and Defensive Rolling remain sources of Resistance. Test adjustments do not equate to increasing defense.

The Enhanced Dash editor brings category and target together. Target selection defines the canonical cost category. The preview uses the existing pricing engine. skills offer searching, existing specializations, and creating a new specialization. The same interface serves basic, Linked and alternative effects. The category also allows you to save a purchase without automatic association.

Defining a destination in old possession without association for the first time presents current/proposed cost and warning about possible manual prior inclusion of the bonus. The system does not deduce natural ranks or interpret grades. Cancel the dialog or the Builder does not write data. Enhanced Trait perks and extras retain their price, but do not receive automatic application like abilities, defenses or skills.

## Usage status

The usage state is managed in the **Adjustments** modal for each trait, including Resistance sources such as Protection. Powers, legacy equipment, and associated resources also provide **Enhancements**, allowing you to manage untargeted sources and explicitly transfer vehicle/base upgrades. The character sheet does not have a separate usage section.

Sources remain visible when turned off, unallocated, in another option in the array, assigned to the resource, with a missing/invalid destination or replaced by a stronger source. Manual application of perks/extras is identified separately. Rule warnings are displayed next to the source. Own powers start active at base effect. Common alternatives select an option; Linked components of this option are simultaneous. In dynamic arrays, allocation allows you to distribute ranks between dynamic options and compares their canonical cost to the base budget. The preview displays allocated PP and budget; Excess generates warning. Permanent Enhancements remain active when you turn off an option that also contains other effects.

The choices pertain to the character and the origin of the power. Vehicles and bases do not transfer improvements to the character without explicit choice. Equipment follows the existing strongest source policy; your contributions do not all accumulate. Turning on, off and selecting alternates changes in-use values without recalculating the saved purchase price. Strength-based damage extras use the purchased Enhanced Strength ability for pricing, regardless of active state, to prevent PP changes when switching powers.

The sheet, rolls and PL warnings use the current state. Excel uses the same neutral state as PDF exports. Point summaries use original purchases.

## Neutral PDF and Excel exports

Excel and both PDF formats use the base power at purchased ranks, its default recipient and the first valid equipment link in each alternate set. Variable reserves show their capacity. Temporary allocations, conditions and manual trait modifiers are excluded. Saved skill bonuses (`otherBonus`), Hero Points and campaign awards are preserved.

The preview and legacy overflow check capture the sheet when you start the export. Close and reopen the export to include later changes. Exporting leaves the live sheet and its active effects untouched.

### Modern PDF

The header separates personal powers from devices paid for with PP. Hiding equipment removes the detailed list while keeping its PP in the summary. Equipment bought with EP stays separate. With the PP budget disabled, the PDF shows the amount spent and the unlimited status.

The exporter embeds the local Noto fonts and a subset of DejaVu Sans for arrows and mathematical symbols. Characters outside the embedded fonts use printable Unicode codes in the PDF. The HTML download retains the original text.

### Legacy form limits

The legacy exporter keeps the first two pages editable. Personal notes start on page two. Extra attacks, powers, equipment, advantages, complications and skill specializations use available note fields. If more space is needed, the exporter inserts editable supplement pages before the actions reference. The confirmation dialog shows where the extra entries will appear.

The original form uses WinAnsi. Characters outside its font are represented by a printable equivalent (for example, `->` for an arrow) or a code such as `[U+1F6E1]`. This substitution only affects the exported form.

## Persistence and compatibility

Character Schema 2.3.0 adds only optional contracts:

- `components[].enhancedTarget`: target ability, defense or skill/subtype.
- `traitModifiers[]`: identity, destination, value, origin, scope and active state.
- `powerUsage`: choices by key `power:<id>`, `equipment:<id>` or `resource:<resourceId>:<powerId>`, with option, allocations and recipient.

JSON, JSONL, drafts, and resources preserve these fields. Duplication swaps your own identities and remaps your choices; references to shared resources remain shared. Opening an old character sheet does not create these fields. Untargeted enhancements maintain legacy values and costs and show explicit review notice. Flat format 1.0 import preserves optional cost category and configuration present in the file when creating the component.

## Sources and maintenance

Deluxe Handbook: circumstances p. 15; improved abilities p. 108; defenses and Resistance p. 110–111; skills p. 112; Enhanced Trait p. 158. Presentation by button is an interface decision, maintaining the distinction between purchase and use.

`traitValues`, `powerUsage`, `traitTargets` and `pricingStrength` concentrate the projections. `traitContracts`, `traitValues`, `powerUsage`, and `traitCompatibility` cover contracts, pricing, seeding, arrays, and historical import/export.

`traitSources` provides a read-only inventory of sources and states for modals, including inactive sources. Its cache tracks the shared projection. `traitSources.test.ts` covers read-only queries, arrays, permanent effects, manual activation, resources and armor rules.
