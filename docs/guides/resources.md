# Resources

The library stores reusable resources; each character sheet maintains its links, without copying powers to the character. The form of acquisition defines the charge: devices use PP; Common equipment, vehicles and bases use EP. The GM decides which rank is appropriate for the series.

The normative reference is Deluxe Hero's Handbook, pp. 135, 209–214, 221–223 and 226–230. When editorial examples of vehicles differ from the normative tables, the calculation uses the normative tables and formulas.

## Use the library and link to the character sheet

Create or edit the resource in the **resources** tab, then use **Add resource** in the character sheet. The selection and cards follow the alphabetical order of the active language. In the **resources** tab, the search finds names, notes, characteristics, descriptors and effects of powers, including movement and alternative effects. The search ignores accents and capital letters and recognizes the names of effects in Portuguese and English. Combine the **Type** and **Acquisition method** (PP or EP) filters to reduce the list; **Clear filters** restores the full view. These controls only filter the library and do not change saved resources or character sheets.

The **Create resource** shortcut in the resources section of the character sheet opens a type selector and points to **resources** with the corresponding creation editor open. The resource is only saved when confirmed; then use **Add resource** to link it. The library is shared by all character sheets in this browser: editing a linked resource changes its presentation and values in the associated character sheets.

The card shows traits, characteristics, notes, systems/effects and the cost.
**Total cost** opens the details. Characteristics have a name, rank and grades; edits preserve their IDs. Changing a vehicle's size preserves purchased increases to base Strength, Defense, and Endurance values.

In the character sheet and library, the name of the power, each effect and each modifier opens a rules reference when clicked; Hovering also shows the description. Alternate effects, vehicle movement, systems, and base effects all use this same query. The pencil next to the power opens your Builder; in the character sheet, the shortcut changes to **resources** and directly opens the selected power. The pencil in the resource header opens its general data. Consult or cancel the edit does not change the character sheet or the resource.

**Duplicate resource** (copy icon on library card) immediately creates an independent item and opens its data for renaming. The initial name receives
**(copy)** and a number when necessary. Canceling this edit keeps the copy already created. Powers, components, alternative effects and traits receive new IDs; notes, modifiers, acquisition and base configurations are preserved. The copy is not automatically linked to any character sheet; editing your powers does not change the original or existing bonds. These actions do not require migration or change the format of character sheets or the library.

Under **Ownership and Cost**, the link allows you to mark an item as free, set an EP contribution, and assign an alternative group. A device does not provide EP splitting. Information on local contributions only considers open character sheets; other campaign members may be absent.

## Builder costs and context

### Variable Settings

On the character sheet, each Variable effect of a personal power or equipped resource has its own pool of 5 PP per rank. Builder allows you to name the reservation and register its scope. The card shows the active configuration and reservation usage. Use **Set Variable** or **Switch Setting** to open the full list and create, edit, apply, or close a setting.

When editing, **Use from Library** copies effects and modifiers to the same Builder as common powers. The configuration cost consumes the reservation only when applied. The purchase total continues to count the Variable effect and other effects purchased on the power or device. A configuration above the reserve can be saved for review. Character sheet PL warnings follow validation preferences.

The player decides when to reconfigure and when to end maintenance depending on the displayed action and duration. When unlinking the resource or leaving the branch that offers that source, the configuration stops contributing and remains saved. Manual tracking is available leaving the reservation unallocated.

| resources | Billing and behavior |
|---|---|
| Device | Power cost in PP, with the Removable/Easily removable option. Enter the total PP once; Does not consume EP pool. |
| Equipment | Effect cost in EP, no discount Removable. The Equipment perk provides 5 EP per rank. |
| Vehicle | Size and increases of traits + characteristics + movement + systems, in EP. The Motion and Systems Builder uses the vehicle's Strength; the operator provides the other attack abilities. |
| Base | Size, +2 Resistance per EP, characteristics and 1 EP per characteristic Defense Effect/System. The underlying cost of the effect is compared to 2×PL. |
| Free Item | It maintains its effects and description, but charges zero in the corresponding unit. |
| Alternative group | Higher cost charged + 1 EP per additional. The character sheet stores the group identification in its link. |
| Shared base | Your contribution is paid separately from personal base groups. |

In bases, choose the PL of the series or the value combined with the GM, the characteristic type (**Effect** or **Defense System**) and the target (**Base**, **Occupants** or **Both**). Defense systems receive an attack bonus equal to the base's PL. The Builder distinguishes the underlying PP cost from the 1 EP cost of the trait. Cost, PL and target warnings are for guidance; do not prevent saving.

Vehicle movement uses a complete power: effect, ranks, Extras/Flaws, Linked and alternative modes. The configured movement replaces the cost of the old Speed; is not added to it. Movement already present in systems can be indicated during the review to avoid double billing.

Calculation examples:

- 10 PP Effect with Removable: **8 PP** as device; **10 EP** as equipment.
- Huge Vehicle with Flight 7, no other boosts: **2 + 14 = 16 EP**.
- Damage System 5 based on Strength, with increased Range, on STR 8 vehicle: **18 EP**, effective rank 13, Resistance DC 28.
- Alternative 8 and 6 EP vehicles: **9 EP** in the group.
- Medium Base, Resistance 10 and three characteristics: **6 EP**.
- Heals 30 on PL 10 base: characteristic of **1 EP**, effect of **60 PP** and warning about the limit of **20 PP**; the decision remains with the table.

Extras and generic Flaws remain available according to the player's policy. Only specific modifiers of a power are restricted to the effect itself. Existing modifier diagnostic messages have been preserved.

## Compatibility and legacy data review

The current character sheet schema is **2.2.0**; your resource bindings maintain the existing format. The draft envelope uses version 1. The library and resource appendix use version 2 and accept version 1, including old powers in flat format. Compatibility is for reading old data by the new application; v2 library exports require an application that understands v2.

The change adds `costMode`/`costReviewRequired`, `movement`/`movementReviewRequired` and `powerLevel`/`effectSettings`. Preserves IDs, names, notes, systems, powers, links and unknown extensions of resources. The already configured movement is preserved even when a file contains an outdated revision mark. Campaign and PP history are not migrated by this update.

ambiguous old resources open a review after the draft has been uploaded:

- Old device remains in EP until you explicitly choose to purchase it.
- Old speed maintains the previous cost until you revise your movement mode.
- Old base requests PL; the initial proposal comes from the active character and can be changed before applying.
- Each item shows the cost before and after. **Review later** keeps old choices; review may be resumed by notice in the library.

Before the first update/recovery and before a replacement or revision, the original library is preserved and checked into `mm3e-resources-before-1.18-v1`. An existing copy is not overwritten. This also covers an import that has written v2 metadata prior to review. Preemptive update export includes local backups; Restoring your raw snapshot requires another revision by the installed version.

There is no automatic copying of power from a device to `character.powers`. Its cost is derived from the link and counted once in Powers/PP. The values can change due to corrections or a revised choice, without deleting the choices from the character sheet.

## Recovery and import

Resources saved before setting your power can keep the initial Builder component (empty effect, rank 1, no modifiers or settings). This state is accepted when importing character sheets, drafts and libraries, preserving the resource and its links without rewriting data. The exception only applies to this intact initial component; character powers, unknown effects and partially configured resources remain subject to normal validation. Errors in resource powers identify the `resources.<index>` path, including the corresponding power, move, system, or effect.

An invalid resource does not hide valid ones. Invalid items and duplicate UUIDs are preserved in the `quarantined` area of the library, with warning and export of the original content. Repair the originals in an archive copy before importing a repaired library. The application keeps isolated records as a source of recovery; does not discard them when saving other items.

Content that is illegible or of an unknown version is not replaced with normal writing. An explicit restore preserves your bytes in `mm3e-resource-recovery-v1`; if that copy cannot be protected, the action fails.

Every command confirms the recording before publishing the change or moving the history. Failures keep the editor open and the previous state. Writes from a window with an outdated library are refused: reload to use the current version. This protection detects changes between operations; localStorage does not provide atomic cross-process transactions or campaign synchronization.

When importing a character sheet with already known UUID resources and different content, choose **Keep local versions**, **Update shared library** or
**Import independent copies**. The shared update affects all links; the copy remaps only the links from the received character sheet. Canceling keeps the library and character sheets. The recording is postponed until a possible identity conflict of the character sheet is also resolved. Import updates/replaces save a verified backup in `mm3e-resource-library-import-backup-v1`.

Malformed appendices, duplicate UUIDs, and missing references in character sheet import are rejected with explanation, before saving. JSON/JSONL carry the new fields. PDF HTML and Excel use the same costs actually charged, units, groups and contributions from the character sheet, in addition to movement, characteristics, notes and context from the base. The legacy PDF retains its ten equipment fields at the same costs; remains subject to the fixed limits of the official form.
