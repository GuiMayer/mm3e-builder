# Power library

The **Power Library** tab, between Resources and References, offers Book Powers, Sheet Powers and Models. Desktop displays the list and details side by side. On mobile, selecting an entry opens its details and **Back to results** returns to the list. Search and names follow the selected language, and search ignores accents.

The sections share a header, search, cards, preview and action footer. Book Powers and Sheet Powers have sidebar filters on desktop and a filter selector on smaller screens. Models uses two columns without a filter sidebar.

## Book Powers

The **Core Book** filter contains 21 example powers from the Deluxe Hero's Handbook in 22 entries. Invisibility has fixed versions for normal vision (4 PP) and all visual senses (8 PP). Alternate Form is a reference for assembling effects and Activation in the Builder. The book does not define a fixed recipe. The other 21 entries can be applied. Scalable effects start at rank 1.

Handbook versions coexist with Power Profiles versions. Duplication uses Active, Force Field uses sustained duration, Mimic and Metamorph use a move action, and Sleep does not include Cumulative. Choices of element, affected sense and absorbed energy are requested in the preview and copied to the notes. Energy Absorption allows a category and enhanced trait to be selected, with cost based on the selection. Affliction conditions and Snare recovery are normal composition fields. Each reference identifies its source book.

The book catalog is read-only. Ranks and required choices change the preview without changing recipes. **Use on sheet** opens a dialog listing current sheets and **New Character**. Selecting a sheet opens a copy in the Power Builder. Creating a character opens the Builder for that sheet. Save in the Builder to add the power. Cancelling preserves the sheets and preview. Reference-only entries cannot be applied.

## Character sheet powers

Lists the powers of all open local character sheets, with origin character, cost and filter by character. character sheets in external files or closed tabs are not part of this index. Powers that were copied from the book also appear: the format of the character sheet does not maintain an authorship link with the catalogue.

**Edit on the character sheet** selects the correct character and opens its power in the Builder. When saving, the system checks the identity and original composition: a character sheet removed or a power changed while the editor was open is not overwritten. Changes to other fields in the character sheet are preserved. **Save as template** copies the power and opens the template editor, without changing the character sheet.

## Personal templates

**Create template** uses Power Builder to assemble the composition, even without an open character sheet. Then, the editor allows you to define name, description and rank policies. **Edit Composition** returns to the Builder to configure effects, modifiers, descriptors, notes, linked and alternate components.

Each component has an independent policy:

- **Fixed** keeps the configured ranks. It is the default when copying a composition, to preserve purchases whose function depends on a specific value.
- **Scalable** starts at rank 1 when using the template. The multiplier indicates how many ranks of the effect correspond to each chosen rank. Zero allows purchases of extras on top of an existing effect, without purchasing the base effect.
- The advanced options allow you to scale modifier ranks, affected ranks and sense purchases, with their own coefficients. Repeated applications of the same modifier are independent. Purchases not configured are fixed.
- Structured senses add up your purchases. Changing these purchases in the editor clears your previous scaling; Changing an effect resets your policy.

**Use template** opens the same target popup, without requiring a character sheet opened first. There is no character selector on the main library screen. The application creates new identities for power, components, alternates, and modifier applications. The character sheet only receives the composition, without authorship policies or links to the template. Editing, duplicating or deleting a template does not change powers already used. PP/EP use the normal engine; Strength-based powers consider the target character and its purchased enhancements. No manual prices are stored. The main preview uses a neutral context; the popup shows the cost for each character, including their Strength, and the Builder recalculates the chosen destination. Required fields are reviewed in the Builder before saving.

Templates also appear in the Power Builder library icon. Arrays and global configurations require the main destination, following the same rule as the catalog. Apply only modifies the draft being edited.

### Persistence and backup

The templates use the `mm3e-personal-power-library` key in localStorage and the `mm3e-personal-power-library` JSON format, version 1. There is no schema change or migration of existing character sheets. The file limit is 10 MB and 1,000 templates.

**Export templates** and **Import templates** transfer the library separately. When importing, existing IDs allow you to keep local templates, replace them with imported ones or import new copies. The entire file is validated before recording. Illegible data is not replaced; **Export original data** allows you to preserve the content. Write failures and changes to another window keep the previous data. Reopen a template after reloading to edit its current version.

Character JSON and JSONL/ZIP drafts remain in their previous formats and **do not include templates**. Use library export for your backup. Clearing all application data or website data also removes local templates.

## Library inside Builder

In Power Builder, click the four-square icon in the header of the base effect, linked component, or alternate effect. Choose Basic book or one of the 39 Power Profiles chapters, or search by name in Portuguese/English, without having to type accents.

The library contains 1,004 entries: 982 from Power Profiles and 22 from the Handbook. The preview allows you to choose variable ranks, keeps the book's purchases fixed and asks for choices that the recipe leaves open. Components can have independent ranks. Penetrating/Corporate Affects declared as full purchases accompany the chosen rank; Fixed purchases like Homing 2 remain at 2.

Preview and result costing uses the normal application engine, including PP/EP and the Builder context. There is no revenue price that replaces the calculation. Divergences between the composition of the book and the printed total appear in the preview, with the composition and justification for the difference.

**Apply Power** only modifies the Builder draft. **Save** is still necessary to save the power. Canceling or closing the library keeps the previous draft. The existing name is preserved unless empty or when the user chooses to use the recipe name. Existing notes are also preserved, with the original mechanical reference added for conditions, triggers, and constraints without their own field.

Array recipes and global settings such as Removable/Activate require the primary target; cannot be inserted partially within another AE. Replacing a component preserves its siblings and other alternatives.

Four entries are **Reference only**: Ghost Form, Undead Form and Construct Body require abilities absent from the character; Alternate Form leaves the effects open. The application is blocked to prevent loading an incomplete recipe. The four Sustained Affliction recipes use the DC Adventures progression, explained in the preview and power notes; see the [library rules](../development/power-library-rules.md#sustained-affliction) for cost and compatibility. Summons carry the effect, but the creature is created separately. Improved Extras indicate the purchased improvement over an existing ability; do not automatically modify another power on the character sheet.

After applying, the power is an independent copy in the current format of the character sheet. No live references to the catalogue, editorial price or rank policy are written to the JSON. There is no migration of old character sheets or changes to previous costs. Each chapter is loaded on demand.

The Builder accepts independent applications of the same extra/flaw. When you add it again, another entry appears, numbered when repeated. ranks, affected ranks and options are edited separately; an optional note identifies the nature/condition of each application. Removing one keeps the others. This behavior applies to base, linked and alternative components, including the Resource Builder. Existing warnings remain present; the choice of combination is up to the player/GM and specific modifiers remain limited to the effect to which they belong.

`instanceId` is an optional application identity, with no effect on costs. Old character sheets do not need to contain this field: it is prepared in the draft when opening the editor and is only persisted when saving. Import/export preserves all applications, ranks and options. Activation and Removable remain global power settings, with their own controls and calculations.

The duplicate modifiers warning lists all repetitions of the component. The `enforceDuplicateModifiers` preference allows you to hide only this diagnosis; does not prevent repeat purchases or hide other warnings.

Authorship and compatibility agreements are in [Library Rules](../development/power-library-rules.md). Limitations with open work are in [Pending work](../PENDENCIAS.md).
