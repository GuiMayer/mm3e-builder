# Rule coverage

The baseline covers waves 7–9 on `v1.35.15` (`253fe0f`). The v1.35.18 update adds selected wave 10 combinations and regression checks for the fixes in 1.35.16–18. Waves 11–13 were audited on the unchanged v1.35.18 build (1e91223). As of v1.37.2 the matrix contains 200 scenarios. Of these, 198 are verified and two document interpretations. No rows remain under review. The 17 recorded mismatches and the Extended Hearing gap were retested.

The main regression files are [rulesWaves7to10.test.ts](../../src/__tests__/rulesWaves7to10.test.ts) and [combatSpecialization.test.ts](../../src/__tests__/combatSpecialization.test.ts). Run `npm test -- --run` for the complete suite.

[Deflect, Grab and vehicle tests](../../src/__tests__/rules1372.test.ts) cover the four scenarios reviewed in v1.37.2. Deflect substitutes for an active defense when protecting yourself. For allies, check the target's Toughness at the table. Elongation increases the resistance DC once. The optional all-limbs circumstance is outside the PL calculation.

The vehicle text permits buying off a size penalty while the price table gives a per-point cost without an explicit ceiling. Positive Defense remains available at that price. Shared alternate discounts apply to each character's contribution because the rules give no order for combining the two mechanisms. Both cases retain existing charges and show a GM reminder when equipment validation is enabled.

 [Vehicle and memory tests](../../src/__tests__/rules1371.test.ts) cover zero contributions and contextual Eidetic Memory checks. With automatic conditions enabled, W8.5 gives +4 during play for STA 4 and Defensive Roll 3 under Vulnerable or Defenseless. Purchased defense totals still apply to PL checks.

[Rule matrix](rule-coverage.csv) · [Individual modifier probes](modifier-probes.csv) · [Power Profiles probes](power-profile-probes.csv)

## Reading the matrix

Each row records a specific observation. For instance, a verified ranked flag for Evasion says nothing about its interaction with Enhanced Trait. The inventory is incomplete. Dividing verified rows by total rows would give a misleading coverage percentage.

- **Verified** means the stated scenario agreed with the source. These include metadata checks, manual comparisons and temporary engine probes. They do not imply permanent regression tests.
- **Mismatch** means a calculation, option or diagnostic differed from the expected behavior in the stated case.
- **Gap** means the interface does not currently track a choice or apply a situational rule. Confirm product scope before automating it.
- **Interpretation** records a tested application policy where the source leaves a choice to the table.
- **Review** needs a ruling or an additional end-to-end check.
- **P1** affects a roll, legal action, cost, power level check or effective purchase limit. **P2** covers narrower prerequisites, misleading messages and missing context.

References are one-based lines in the local Markdown extracts in `docs/sources`. The common filename prefix is `Mutants & Masterminds 3 - `. H refers to `Heros Handbook Deluxe.md`, P to `Powers.md`, M to `Modifiers.md`, A to `Advantages.md` S to `Skills.md` and PP to `Power Profiles.md`. Lookup by section title if the extracts are regenerated.

## Scope and evidence

| Wave | Checks performed | Remaining work |
| --- | --- | --- |
| 7 | Base cost at ranks 1, 2, 4 and 10 plus parameters at rank 4 for six effects. Single-modifier calculations for 213 entries. Selected legal and illegal combinations. | Independently verify each printed price, option, application limit and multi-modifier interaction. Separate legacy and supplemental variants. |
| 8 | Compare 74 ranked flags with advantage headings. Check basic rank pricing, selected caps, subtypes and projected advantages. | Review individual benefits and situational uses, including maneuvers and GM choices. |
| 9 | Compare the 16 skill headers and check each base roll and training warning. Exercise skill and defense limits around PL 10, absent abilities and enhanced skills. | Check each skill usage and conditional exception. Extend tests to rolls, exports and old saves. |
| 10 | Combine generic and specific range steps in both orders, compare partial prerequisite coverage, change Dynamic Array allocations with Variable and switch a linked, removable device. | Expand interaction coverage across modifiers, multiple arrays and conditional actions. |
| 11 | Vehicle sizes, movement, shared purchases, alternates, HQ caps, device activation and Equipment grants. | Check grant provenance before allowing equipment to fund itself. |
| 12 | Character switch, overlapping conditions, effective defenses, check penalties and maneuver references. | Agree on manual versus automatic situational adjustments. Preserve purchased values for validation. |
| 13 | Power Profiles catalog pricing and schema, normalized source lookup, selected resistance checks and copied variants. | Check remaining effects against source semantics. |

The probes used disposable characters in Node with Vitest. The attack selector was rendered to static React markup. Condition tests set the session store and checked the defense calculation with a temporary storage stub. Firefox checks on the production build at 1366 and 390 pixels also exercised Daze, Precise Attack and Improved Critical. Other scenarios were tested at the engine or component level.

For the modifier probes, apply one rank of the identified power-specific modifier to an otherwise empty component at rank 4 (3 for Insubstantial). Use the default option, zero Strength, default validation and no other modifiers. Record component cost, effective parameters and diagnostics. The parent line identifies the effect, not necessarily the source of a supplement or legacy modifier.

The comparison uses the unmodified component total divided by rank as the starting rate. Add the catalog adjustment to the rate for per-rank changes. Below one PP per rank, divide ranks by two minus the adjusted rate and round up. For flat changes add the adjustment once and enforce a one-point floor. All 213 prices agreed with this arithmetic for these inputs. A single modifier may lack a prerequisite, so a matching price alone does not establish legality.

## Audit notes for waves 11–13

- **v1.35.19** — [Resource checks](../../src/__tests__/resourceRules11.test.ts) cover both directions of the HQ cap, recipient coverage, active Equipment grants, disabled devices and alternate vehicles. EP purchases cannot increase their own budget. Inactive attacks remain visible for PL and purchase accounting.
- **v1.35.20** — [Session checks](../../src/__tests__/conditionSessions.test.ts) and [condition cards](../../src/__tests__/conditionsPanel.test.ts) cover legacy session ownership, rehydration, supersession and maneuver text. The previous tracker leaked conditions across characters in Firefox at 1366 and 390 px. After the change, switching from Apollo to Boreal and back preserved separate states on both production layouts. The first loaded sheet inherits any existing unscoped session once.
- **v1.35.21** — [Recipe checks](../../src/__tests__/powerProfiles13.test.ts) cover printed saves, variant text, repeatable Extended Hearing and round-tripping existing powers. New copies use corrected recipes. Existing character powers and notes remain unchanged.

- **v1.36.0** — [Live condition checks](../../src/__tests__/playConditions.test.ts) and [Firefox checks](../../scripts/check-conditions.mjs) cover W8.5 and W12.3–5. Conditions apply only to the live sheet. Automatic application defaults to off when upgrading sessions with active conditions. Players still track changing traits, recovery and turns manually.

The Power Profiles probe covers 982 recipes in 39 profiles, excluding Handbook recipes. For each recipe the engine instantiated inputs 1, 2, 3, 5, 7, 10, 12, 15 and 20, including fixed purchases. All 8,838 instances passed schema and price checks without unresolved pricing diagnostics. Expected totals used catalog samples where available, otherwise fixed cost plus rounded-up variable cost, including 40 documented pricing exceptions. Three recipes require manual character changes. These checks measure internal consistency only.

The lookup keeps ASCII letters and digits, ignoring case, punctuation and whitespace. The first matching line identifies the name and audit formula together for 897 recipes, or the formula alone for another 81. Four had no complete match. A match anywhere in the extract cannot verify variant selection, copied notes or roll parameters. The CSV records diagnostics at input 5 separately from pricing. The v1.37.1 review identified all four unmatched variants manually (W13.11). The CSV retains their original automated lookup results. Four explicit links still trigger range warnings, and Umbral Kraken retains its Heroic/Active advisory. [Published purchase tests](../../src/__tests__/publishedPowerWorkflow.test.ts) cover the corrected Spatial Beacon and Power Theft (Affliction) recipes and the four range exceptions.

For the six resistance cases, inspect Targeted Effects at rank 5 with zero base traits. The initial Affliction save is distinct from both a recovery check and any Area check for reduced effect. W13.3–7 check both the displayed original configuration and generated notes.

## Maintaining coverage

Keep the IDs stable when adding permanent tests. Record the spec, independent expected value and test name before closing a finding. Preserve older sheets and respect per-character warning switches. In-play adjustments should not silently change purchased totals or PL checks.

Before reporting a percentage, enumerate all distinct in-scope rules and exceptions by source section. Track manual and out-of-scope items separately with reasons. Count a rule once even if it has several tests. Require passing boundary and negative cases for critical cost and PL rules.
