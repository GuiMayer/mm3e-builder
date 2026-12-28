# Version history and commit groups

Grouping reconstructed from repository commits and tags. Publication status checked on 2026-10-06. Retrospective releases identify the end of a full update: there is no release for each implementation step. The [changelog](../../CHANGELOG.md) describes the behavior delivered by each release.

## Grouping criteria

- Substantial features receive a minor version; occasional fixes and convenience improvements are patched. Favorites integrates v1.20.1; Personal Powers Library Inaugurates v1.21.0.
- Implementation, refinements, tests and documentation of the same functionality are in the same package, even when distributed across multiple commits.
- The range `anterior..final` excludes the previous commit and includes the final one. The count uses `git rev-list --count`, including commits from built-in branches.
- Tags are noted. Its creation date is the consolidation date; the historical date below is the completion commit, not a proven deploy date.
- Previously published tags are preserved. The application numbering and the character sheet schema are independent.

## Previous tags preserved

| Tag | Commit | Commit date | Update registered |
|---|---|---|---|
| v1.0.0 | `d20af45` | 2026-04-02 | character sheet and initial features |
| v1.1.0 | `dbda05f` | 2026-04-05 | Export to official PDF |
| v1.2.0 | `eff37b6` | 2026-04-05 | Power Builder and Alternative Effects v2 |
| v1.3.0 | `78467e7` | 2026-05-10 | Modular rule validation |
| v1.4.0 | `b551b4b` | 2026-05-10 | Audit of powers and modifiers |
| v1.4.1 | `643f9b3` | 2026-05-11 | Export fixes |
| v1.5.0 | `ba0dce3` | 2026-05-11 | Uploading drafts and numeric fields |
| v1.6.0 | `43078d9` | 2026-05-13 | Responsive interface |
| v1.7.0 | `6c8a354` | 2026-05-13 | Equipment |
| v1.8.0 | `4fdfbb6` | 2026-05-14 | descriptors and modifiers |
| v1.9.0 | `7bcc08a` | 2026-05-14 | Draft recovery |
| v1.10.0 | `cf6768e` | 2026-06-13 | Character tabs and perk subtypes |

There is a historical inconsistency: `eff37b6` (v1.2.0) is an ancestor of `dbda05f` (v1.1.0), with 25 commits between them. Therefore, these two tags do not form an increasing sequence of snapshots. The dates originally written in the changelog also differ in some cases from the commit dates and tag creation dates. The table above records what Git contains; old notes are kept as historical records. None of these tags have been moved or recreated.

The `desktop-stable`, `STABLE_WITHOUT_AUTO_SAVE`, and `stable-bundle-warning` tags are development checkpoints, not product versions.

## Versioned packages

| Version | Completion date | Commit range | Quantity | Package |
|---|---|---|---:|---|
| v1.11.0 | 2026-08-16 | `cf6768e..e00f847` | 133 | Resources, persistence, architecture and exports |
| v1.12.0 | 2026-08-30 | `e00f847..acc7985` | 16 | Cost driver, audit and new power options |
| v1.12.1 | 2026-10-01 | `acc7985..03a74dd` | 4 | Corrections to interface rules and usability |
| v1.13.0 | 2026-10-01 | `03a74dd..2d5d779` | 10 | Compact PDF, preview and character sheet for manual filling |
| v1.13.1 | 2026-10-02 | `2d5d779..abae384` | 2 | Extras and generic flaws at the player's discretion |
| v1.14.0 | 2026-10-02 | `abae384..0344af3` | 6 | rolls and data window |
| v1.15.0 | 2026-10-02 | `0344af3..v1.15.0` | 9 | Custom themes and version consolidation |
| v1.16.0 | 2026-10-02 | `v1.15.0..v1.16.0` | 3 | Tooltips and direct consultation of power rules |
| v1.17.0 | 2026-10-02 | `v1.16.0..v1.17.0` | 8 | Campaign Overhaul, Revised Migration, and Translations |
| v1.18.0 | 2026-10-02 | `v1.17.0..v1.18.0` | 10 | Resources, PP/EP costs, Contextual Builder and revised migration |
| v1.19.0 | 2026-10-03 | `v1.18.0..v1.19.0` | 6 | Official references, responsive query and resource shortcuts/copies |
| v1.20.0 | 2026-10-03 | `v1.19.0..v1.20.0` | 47 | Refinements of references, portraits, Power Builder and Power Profiles library |
| v1.20.1 | 2026-10-05 | `v1.20.0..v1.20.1` | 43 | Favorites, trait adjustments, diagnostics, compatibility and portable portraits |
| v1.21.0 | 2026-10-05 | `v1.20.1..v1.21.0` | 12 | Personal library, target selection, 3:4 portrait and version consolidation |
| v1.21.1 | 2026-10-05 | `v1.21.0..v1.21.1` | 4 | Preferences for rolls and compact skill/advantage cards on mobile |
| v1.21.2 | 2026-10-05 | `v1.21.1..v1.21.2` | 9 | Mobile interface adjustments, library standardization and creation/editing of resources |
| v1.21.3 | 2026-10-05 | `v1.21.2..v1.21.3` | 1 | DC Adventures duration progression and application of the library's four Sustained Afflictions |
| v1.22.0 | 2026-10-06 | `v1.21.3..v1.22.0` | 16 | Character creation with 15 archetypes, sample Handbook powers, explicit trait associations, resource columns and reorganized sources and documentation |
| v1.22.1 | 2026-10-06 | `v1.22.0..v1.22.1` | 1 | Composable search and filters by type and acquisition in the resource library, maintaining existing data |
| v1.22.2 | 2026-10-07 | `v1.22.1..v1.22.2` | 4 | Draft and import safeguards, number input improvements and fixes for arrays, modifiers, skills and defenses without migrating existing sheets |
| v1.22.3 | 2026-10-13 | `v1.22.2..v1.22.3` | 1 | Optional usage statistics, blocker support and presentation in settings |
| v1.22.4 | 2026-12-08 | `v1.22.3..v1.22.4` | 1 | Recovery and autosave of character sheets, PL warnings, rule corrections and export to the official PDF |
| v1.23.0 | 2026-12-08 | `v1.22.4..v1.23.0` | 1 | Independent Variable reservations, character sheet settings and integration with the Powers Library |
| v1.23.1 | 2026-12-08 | `v1.23.0..v1.23.1` | 1 | Compact fields and standardized help texts |
| v1.23.2 | 2026-12-08 | `v1.23.1..v1.23.2` | 1 | Preserving Variable Settings and Alternate Equipment During Rollback |
| v1.23.3 | 2026-12-08 | `v1.23.2..v1.23.3` | 1 | New Desktop Settings panel, feedback link, and one-time warning |
| v1.23.4 | 2026-12-09 | `v1.23.3..v1.23.4` | 1 | Settings panel in intermediate mode, version and feedback in the side menu |
| v1.23.5 | 2026-12-09 | `v1.23.4..v1.23.5` | 1 | Compact character sheet header and identity selector with two states |
| v1.23.6 | 2026-12-09 | `v1.23.5..v1.23.6` | 1 | Usability of Conditions and History and Notes, with standardized titles on the character sheet |

v1.11.0 already had release notes; its missing tag points to `e00f847`. The v1.12.0 to v1.14.0 tags point to the final commits indicated in the table. v1.15.0 includes the eight theme/interface commits up to `a5d051e` and a final commit that organizes this documentation and aligns the version in `package.json` and the lockfile. Previous snapshots retain the version metadata they had when they were created; the history was not rewritten.

v1.20.0 points to `9fbd77c`, its original release documentation commit. v1.20.1 ends in `121fa6c`, which completes bookmarks before personal library implementation. v1.21.0 includes this library and its refinements, with a final commit that updates the application's metadata. Retrospective tags do not change the version declared in old snapshots.

## Package compatibility

- v1.12.0/v1.12.1 fixes calculations and can change recalculated totals without necessarily changing the file format.
- v1.13.0 adds compact PDF and fill modes. v1.13.1 establishes generic modifier choices at the discretion of the player/GM.
- v1.14.0 keeps rolls in session only. v1.15.0 keeps themes out of character data. v1.16.0 adds rule queries without modifying purchases.
- v1.17.0 introduces schema 2.1.0 and fixed campaign base. Older local campaigns require review of the initial, backed-up PL/PP before migration; releases are preserved. There is no frozen legacy budget policy.
- v1.18.0 uses Resource library/appendix 2 and calculation revision 6. Character links and draft envelope remain in the existing format. Ambiguous acquisition, movement and PL require review before changing the charge.
- v1.19.0 adds reference queries without changing the 2.1.0 schema in force in this package. The unit preference is separate from the character sheet.
- v1.20.0 includes portraits, character sheet/Builder refinements and Power Profiles library. Portraits introduce schema 2.2.0, with optional URL and docking; local bytes are in IndexedDB. Applied recipes use the normal powers template and do not persist editorial price or live link to the catalog.
- v1.20.1 includes schema 2.3.0, with optional targets, settings, and usage state for traits. Reviewing legacy modifiers preserves backups; ZIP transports local pictures without changing this schema. Favorites are in preferences separate from characters.
- v1.21.0 maintains the 2.3.0 schema and character sheet, draft and ZIP formats. personal templates use their own storage and documents, in version 1; applied powers are independent copies. 3:4 portrait only changes the presentation.
- v1.21.1 maintains the 2.3.0 schema and export formats. Roll limit and optional history persistence use separate local preferences; skill and perk adjustments only affect the mobile layout.
- v1.21.2 maintains the 2.3.0 schema, calculations, and export formats. Cards and library receive presentation adjustments. The resource shortcut uses existing save types, patterns, and flow; Selecting a type opens the editor without saving or automatically associating a resource with the character sheet.

The current migration and persistence contracts are in the [campaign](../guides/campaign-mode.md), [resources](../guides/resources.md), [portraits](../guides/character-portraits.md) and [library](../guides/power-library.md) guides. Application version and schema version are independent.

v1.22.0 maintains schema 2.3.0 and character sheet, draft and ZIP formats. Archetypes create independent copies, with revised choices and saves; Optional associations use existing fields. Powers from the Handbook coexist with those from Power Profiles and do not replace powers from already saved character sheets. Query sources in `docs/sources/` are only in the local checkout, outside of the Git index.

v1.21.3 maintains the 2.3.0 schema and export formats. New Increased Duration step purchases use the existing field `options.subtypeId`; Records without this option preserve the original cost. The four supported recipes are independent copies, with the interpretation in the notes and without automatic migration of character sheets or templates already saved.

## Publication

The deployment of v1.21.1 in commit `51a652c` was completed successfully in [run 37359143528](https://github.com/GuiMayer/mm3e-builder/actions/runs/37359143528). v1.21.2 bundles the following eight interface and convenience commits, plus the commit that consolidates changelog, history, and version metadata. It was confirmed published in [run 37368886291](https://github.com/GuiMayer/mm3e-builder/actions/runs/37368886291), with version 1.21.2 identified in the public HTML/bundle. v1.21.3 brings together implementation, recipes, tests, documentation and metadata in one commit; your publication must be checked after the push.

v1.22.0 brings together the following 14 commits, a Handbook powers commit and a version metadata commit commit. The publication must be confirmed in the workflow and public files after the push.

Pushes to `main` trigger the publishing workflow. The status of each deployment must be checked in [GitHub Actions](https://github.com/GuiMayer/mm3e-builder/actions/workflows/deploy.yml) executions. A tag identifies a package of commits; its existence does not prove deploy and does not create a GitHub Release. Creating tags does not change existing character sheets, schemas, migrations or commits.

To check a package:

```sh
git show v1.13.0 --no-patch
git log --reverse --oneline v1.12.1..v1.13.0
git rev-list --count v1.12.1..v1.13.0
```
