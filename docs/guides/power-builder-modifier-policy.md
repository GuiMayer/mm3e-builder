# Power Builder modifier policy

The Power Builder leaves choices about generic Extras and Flaws to the player. The catalog's generic modifier list is available for every selected effect, in both the main power and Alternate Effects. For example, generic Limited can be applied to Movement or Senses.

## Effect-specific modifiers

Modifiers declared in an effect's own Extras or Flaws list are available only while editing that effect. The saved `isPowerSpecific` source flag keeps that choice tied to its effect, including when a generic modifier elsewhere shares the same ID. A modifier with an unknown or mismatched source is still rejected when saving.

## Diagnostics and saving

The Builder continues to calculate costs using the selected modifiers and show its existing diagnostics. Applicability warnings, modifier incompatibility warnings, maximum-rank diagnostics, and Accurate/Power Level diagnostics do not block saving the player's chosen combination. These messages are guidance for the player and GM.

Saving still requires a selected effect, a resolvable modifier source, and required configuration for effects that need it. Alternate Effects also use their dedicated array controls and retain their structural requirements.

## Independent applications

Generic and effect-specific modifiers may have multiple independent applications
on base, linked and alternate components, including Resource powers. Each entry
retains its own ranks, affected ranks, options and optional condition note.
Removing one application preserves the others. The catalog's `repeatable` flag
controls rank-based pricing within an application; it does not prohibit adding
another independent application.

`instanceId` is optional editing identity. Legacy entries remain valid without it;
the Builder creates identities in its draft and persists them only on save.
Activation and Removable retain their separate power-level controls.

The duplicate diagnostic lists every repeated modifier with its count.
`enforceDuplicateModifiers` controls only this warning's visibility. It is
available in desktop/mobile validation settings and persists with app preferences.
It does not impose a duplicate limit or hide other diagnostics.

## Character data

This policy changes no character schema, migration, or cost formula. Existing saved powers keep their modifier entries. New generic choices are stored as generic; choices from an effect-specific tab are stored as effect-specific.

The behavior is implemented by `src/features/power-builder/modifierApplication.ts` and `src/features/power-builder/powerSavePolicy.ts`, with regression coverage in `src/__tests__/modifierApplicationPolicy.test.ts`.

## Projected budgets

The editor shows the saved purchase/resource cost, draft cost and difference,
plus projected PP/EP spent, available and remaining. Preview uses temporary
replacements and the canonical point summary; it never mutates characters,
Resources, storage or history. Budget preferences control excess highlighting,
not visibility of the totals or permission to save.

The editor retains its original character context. Resource preview accounts
for free links, fixed contributions, alternate allocation, vehicle movement
and headquarters features. Unlinked Resources do not acquire an owner implicitly.
Expandable details cover other linked characters currently open in this browser.
Underlying headquarters effect PP and charged Resource EP remain distinct.

## Diagnostics and language

Validators and price calculation return fallback, stable key, parameters, and catalog identities. The interface translates into the active language, including the nested detail of import errors. User names and notes are literal. The translation does not change severity, paths, cost, trigger conditions, or save policy.

## Optional Affliction Conditions

The collapsible section allows you to record active grades, arrays of conditions per grade, grades with variable conditions, and recovery resistance. These choices use `fieldValues` (`afflictionDegrees`, `afflictionDegree1/2/3`, `afflictionVariableDegrees`, `afflictionRecovery`), without changing the 2.2.0 schema. Only an explicit edit writes values. Removing a modifier does not erase selections; Inactive data remains visible for review. Legacy notes are not interpreted or replaced.

Extra Condition adds **simultaneous conditions to each active degree**. Limited Degree reduces the number of degrees and accepts an explicit choice, including third degree only. Variable Conditions allows you to choose conditions for use on all grades or on individually purchased grades (Power Profiles, p. 80). Initial Resistance by Alternate Resistance and recovery resistance are separate information.

`enforceAfflictionProgression` produces warnings about the structured data available in Builder, including Linked, AE, and resources. It does not depend on `enforcePLLimits` and does not create save blocks. The default/presets are preserved; Notes without structured fields remain unverified. Registered conditions are displayed in references, PDF and Excel; JSON/JSONL preserves existing arrays, notes, and purchases without bulk migration.

## Reviewing legacy sources

Invalid explicit origin, ambiguous legacy origin, and a non-existent identifier receive different diagnoses. An ambiguous origin maintains historical generic pricing; an invalid explicit source continues without fallback. Modifiers uniquely specific to another effect are not converted to generic.

The Builder and import/restore flows provide review for old purchases marked as specific when a generic definition exists and the specific definition does not exist in the current effect. Entries start out unchecked. The review identifies each occurrence, shows component cost and projected totals, including resources and linked open character sheets. Free links and fixed contributions maintain your behavior.

**Export Original** allows you to save content before review. Apply requires verified local backup on `mm3e-modifier-source-backup:<id>`; storage failure keeps the dialog open. Only `isPowerSpecific` of the selected occurrences changes. Identities, options, partial ranks, repetitions and notes remain. Affliction 10 with isolated generic Incurable/Limited/Area increases, respectively, from 10 to 11/5/20 PP after confirming the generic origin.

Canceling an import does not write partial data. References are revalidated before importing character sheets/resources; remaining errors prevent the operation. Postponing a review when opening drafts preserves purchases and notice. Edits to open character sheets use your history; resources use library history. Snapshots preserve bytes of unchanged input and do not rewrite historical backups. Exported originals can be reimported for later review.
