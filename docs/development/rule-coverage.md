# Rule coverage

The baseline covers waves 7–9 on `v1.35.15` (`253fe0f`). The v1.35.18 update adds selected wave 10 combinations and regression checks for the fixes in 1.35.16–18. Of 161 scenarios, 157 are verified, one is a product gap and three require review.

The main regression files are [rulesWaves7to10.test.ts](../../src/__tests__/rulesWaves7to10.test.ts) and [combatSpecialization.test.ts](../../src/__tests__/combatSpecialization.test.ts). Run `npm test -- --run` for the complete suite.

Open scenarios include the Deflect PL trade-off, Elongation grab rolls and contextual Eidetic Memory checks. Defensive Roll under Vulnerable or Defenseless stays open for the conditions audit in wave 12. Purchased defense totals still apply to PL checks.

[Rule matrix](rule-coverage.csv) · [Individual modifier probes](modifier-probes.csv)

## Reading the matrix

Each row records a specific observation. For instance, a verified ranked flag for Evasion says nothing about its interaction with Enhanced Trait. The inventory is incomplete. Dividing verified rows by total rows would give a misleading coverage percentage.

- **Verified** means the stated scenario agreed with the source. These include metadata checks, manual comparisons and temporary engine probes. They do not imply permanent regression tests.
- **Mismatch** means a calculation, option or diagnostic differed from the expected behavior in the stated case.
- **Gap** means the interface does not currently track a choice or apply a situational rule. Confirm product scope before automating it.
- **Review** needs a ruling or an additional end-to-end check.
- **P1** affects a roll, legal action, cost, power level check or effective purchase limit. **P2** covers narrower prerequisites, misleading messages and missing context.

References are one-based lines in the local Markdown extracts in `docs/sources`. The common filename prefix is `Mutants & Masterminds 3 - `. H refers to `Heros Handbook Deluxe.md`, P to `Powers.md`, M to `Modifiers.md`, A to `Advantages.md` and S to `Skills.md`. Lookup by section title if the extracts are regenerated.

## Scope and evidence

| Wave | Checks performed | Remaining work |
| --- | --- | --- |
| 7 | Base cost at ranks 1, 2, 4 and 10 plus parameters at rank 4 for six effects. Single-modifier calculations for 213 entries. Selected legal and illegal combinations. | Independently verify each printed price, option, application limit and multi-modifier interaction. Separate legacy and supplemental variants. |
| 8 | Compare 74 ranked flags with advantage headings. Check basic rank pricing, selected caps, subtypes and projected advantages. | Review individual benefits and situational uses, including maneuvers and GM choices. |
| 9 | Compare the 16 skill headers and check each base roll and training warning. Exercise skill and defense limits around PL 10, absent abilities and enhanced skills. | Check each skill usage and conditional exception. Extend tests to rolls, exports and old saves. |
| 10 | Combine generic and specific range steps in both orders, compare partial prerequisite coverage, change Dynamic Array allocations with Variable and switch a linked, removable device. | Expand interaction coverage across modifiers, multiple arrays and conditional actions. |

The probes used disposable characters in Node with Vitest. The attack selector was rendered to static React markup. Condition tests set the session store and checked the defense calculation with a temporary storage stub. Firefox checks on the production build at 1366 and 390 pixels also exercised Daze, Precise Attack and Improved Critical. Other scenarios were tested at the engine or component level.

For the modifier probes, apply one rank of the identified power-specific modifier to an otherwise empty component at rank 4 (3 for Insubstantial). Use the default option, zero Strength, default validation and no other modifiers. Record component cost, effective parameters and diagnostics. The parent line identifies the effect, not necessarily the source of a supplement or legacy modifier.

The comparison uses the unmodified component total divided by rank as the starting rate. Add the catalog adjustment to the rate for per-rank changes. Below one PP per rank, divide ranks by two minus the adjusted rate and round up. For flat changes add the adjustment once and enforce a one-point floor. All 213 prices agreed with this arithmetic for these inputs. A single modifier may lack a prerequisite, so a matching price alone does not establish legality.

## Maintaining coverage

Keep the IDs stable when adding permanent tests. Record the spec, independent expected value and test name before closing a finding. Preserve older sheets and respect per-character warning switches. In-play adjustments should not silently change purchased totals or PL checks.

Before reporting a percentage, enumerate all distinct in-scope rules and exceptions by source section. Track manual and out-of-scope items separately with reasons. Count a rule once even if it has several tests. Require passing boundary and negative cases for critical cost and PL rules.
