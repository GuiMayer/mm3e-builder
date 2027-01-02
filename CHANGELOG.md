# Changelog

All notable changes to the MM3E Character Builder project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).
Version numbers identify update packages: substantial features use minor versions,
while fixes and small convenience improvements use patch versions.

---

## [Unreleased]

## [1.37.2] - 2027-01-01

### Fixed

- The sheet audit and Power Builder now check Deflect against Toughness for self-defense.
- Targeted Effects shows Grab when relevant. Elongation raises the resistance DC, Fast Grab reuses the unarmed hit and the optional Extra Limbs bonus stays outside power level limits.
- Shared vehicles show declared and charged contributions separately and explain how alternate equipment discounts apply.
- Vehicle Defense costs distinguish removing the size penalty from buying additional Defense. Both vehicle reminders follow the equipment budget setting. Saved values and charges are unchanged.

## [1.37.1] - 2027-01-01

### Fixed

- Vehicles with a zero contribution no longer add an alternate equipment charge.
- Modified Strength-based strikes remain visible at Strength 0, including Ghost Fighting, Finger Flick and Breaking Blow.
- Eidetic Memory offers separate rolls for information, recall and resistance to memory alteration. Ordinary checks keep their usual modifiers.
- Spatial Beacon grants Enhanced Teleport to others at 1 PP per rank.
- Breaking Blow now shows the full cost progression for Penetrating.
- Power Theft (Affliction) no longer adds an unwritten Linked modifier. Published combinations with different ranges explain their warnings. Existing saved powers keep their original components.

## [1.37.0] - 2027-01-01

### Changed

- Excel exports open on a linked character summary with PP shares, independent equipment limits and neutral defenses.
- Powers use collapsible groups with separate component costs and array charges. Targeted effects separate attack rolls from other checks and show resistance DCs in their own column.
- Worksheets use consistent headings, numeric formats, frozen rows, filters on simple lists, wrapped text and A4 print settings.

## [1.36.4] - 2027-01-01

### Fixed

- Excel now uses the same neutral sheet as both PDF exporters. Temporary modifiers, active power configurations and alternate equipment selections no longer change the exported values.
- The summary preserves optional character details and separates personal powers, linked devices and equipment. PP and EP limits are independent, including in campaign mode.
- Ability, defense, skill and advantage rows distinguish purchases from permanent grants. Powers and targeted effects identify alternate attacks, array costs, senses, trait targets and Variable reserves.
- Localized identity, combat and cost labels are consistent. Text beyond Excel's cell limit continues on a separate sheet with the original cell address.

## [1.36.3] - 2027-01-01

### Fixed

- The modern PDF uses the sheet's pricing for Strength-based powers, removable devices and older equipment. Power and device subtotals are separate, including when the device list is hidden.
- Unlimited budgets stay unlimited in the header and campaign history. Effects without an attack check show a dash in the bonus column.
- Long powers show their cost once. Continued lists drop empty columns, repeat worksheet headings and avoid extra pages just for spare note lines.
- The PDF uses a local symbol font and printable codes for unsupported characters. Complications without a title use their type. Updated translated effect labels and the display of absent abilities.

## [1.36.2] - 2027-01-01

### Fixed

- The legacy PDF puts attack bonuses in the narrow column and prints the sheet's range, effect and resistance in the description. Weaken, Affliction and Nullify use the same checks as the sheet.
- Legacy equipment is included alongside linked resources. Personal notes appear once, and point totals are written once.
- The overflow notice and the exported form use the same layout. Extra entries use available note fields, then editable supplement pages before the actions reference.
- Symbols unsupported by the original form font use printable equivalents or Unicode code points instead of interrupting export.

## [1.36.1] - 2026-12-31

### Fixed

- Both PDF exporters now use a neutral copy of the sheet. Conditions, manual trait modifiers, temporary power settings and Variable allocations no longer affect printed totals. The preview and legacy overflow check use the same snapshot as the final export.
- The legacy form includes granted advantages and alternate effects. Both formats show Variable reserve capacity and preserve the original sheet and purchase costs.

## [1.36.0] - 2026-12-31

### Added

- Apply conditions to live checks and defenses per character. Choose which checks Impaired and Disabled affect, select affected abilities for Debilitated (applying canonical derived effects and confirming close attacks when Fighting is debilitated, following Auto apply), inspect changes on the sheet and confirm actions while Stunned.
- Track manual effects in session notes. Existing sessions with active conditions keep automatic adjustments off until enabled. Character files, PP totals, PL checks and PDF exports remain independent of session conditions.

### Changed

- Standardized right-hand column alignment and spacing in Defenses and Skills rows on desktop while keeping the stacked full-width layout.
- Complication titles can shrink on narrow phones to keep the remove control visible.

## [1.35.21] - 2026-12-31

### Fixed

- Corrected initial resistance for Hypnotic Strobe, Blinding Beam, Blinding Burst, Blinding Aura, Dazzling Burst and Thunderclap. The five Dodge effects still use Fortitude for recovery.
- Fixed the original configuration and copied notes for five Power Profiles variants. Extended Hearing now scales with purchased ranks. Existing sheets keep their saved powers and notes.

## [1.35.20] - 2026-12-31

### Fixed

- Conditions stay with their character during the session. Superseded conditions identify the stronger condition and regain their summary when it ends.
- Accurate Attack and All-out Attack now specify when their effects end.

## [1.35.19] - 2026-12-31

### Fixed

- Headquarters attacks use the headquarters power level in sheet checks. Warnings recognize effect-specific Affects Others modifiers and check full coverage for both recipients.
- Active personal Equipment grants now contribute to the EP budget. Equipment bought with EP cannot fund itself.
- Inactive device and alternate vehicle attacks remain listed for review without a roll shortcut.

## [1.35.18] - 2026-12-31

### Fixed

- Generic range changes now combine with effect-specific steps in either order for Healing, Variable and Mind Reading.
- Modifier prerequisites are checked across partially modified ranks, including older saves that store coverage in modifier options.

## [1.35.17] - 2026-12-31

### Fixed

- Added warnings for missing Reflect, Selective Luck Control without Area, and invalid Insubstantial forms. Insubstantial Attack defaults to Dodge.
- Daze and Precise Attack use distinct choices. Improved Critical prompts for an attack. Existing purchases retain their ranks and text.
- Favored Foe accepts opponent categories, Skill Mastery recognizes specialized skills and training checks include active Enhanced Advantages.

## [1.35.16] - 2026-12-31

### Fixed

- Close Mind Reading follows Ranged Mind Reading. Legacy Close-only purchases keep their cost and receive a review warning.
- Deflect retains its standard action. Limited to Extended Teleport warns when Extended is missing.
- The sheet checks Luck Control, enhanced advantage limits and untrained skills available through Jack-of-all-trades.
- Absent abilities no longer produce ordinary skill rolls or physical unarmed attacks. The Power Builder offers combat specializations granted by active effects.

## [1.35.15] - 2026-12-31

### Changed

- Power Builder now shows the attack bonus breakdown and lets each eligible effect choose a matching close or ranged combat specialization, use automatic name matching or skip specialization. Alternate effects keep independent choices.
- Transform now offers a conditional attack roll for objects held or worn by another character. The sheet and exports explain when to roll.

## [1.35.14] - 2026-12-31

### Fixed

- Strength-based Damage now limits per-rank extras to their purchased coverage when Growth or Variable adds Strength. The full close attack remains available.
- Shrinking respects Normal Strength. Sustained Growth and Shrinking can be toggled from the sheet without editing the power.
- Partial Attack and Affects Only Others modifiers preserve the remaining personal ranks.
- Untouchable, both Perfect Defense variants and Temporal Sidestep now use Concentration with standard-action maintenance.
- Attacks that require absent Strength are unavailable until Strength returns. Zero and negative Damage still produce rolls and resistance DCs.

## [1.35.13] - 2026-12-31

### Fixed

- Targeted Effects, attack rolls and exports use allocated dynamic ranks. Power Level checks still cover purchased branches and count each active Variable attack once.
- Power Builder includes linked resource bonuses in Power Level warnings.
- Dynamic arrays without trait enhancements now offer rank allocation directly from the power card.
- Fixed packages such as Immunity show their actual ranks on the sheet and in PDF and Excel exports, including older saves.
- Excel now shows effective Agility and the additional initiative bonus separately.

## [1.35.12] - 2026-12-31

### Fixed

- Published Immunity purchases can be saved and edited at their printed ranks, including custom packages. Existing fixed packages retain their prices.
- Enhanced Trait recipes now apply supported bonuses, request missing choices and identify bonuses that require manual tracking.
- Reaction and Triggered recipes include their circumstances. Published groups distinguish accompanying effects from Linked effects.
- Corrected the source notes for two Mind Shield variants, Electrical Absorption and Power Theft. Documented the Heroic and Active overlap in Umbral Kraken.

## [1.35.11] - 2026-12-31

### Fixed

- Senses derives ranks from selected traits in main and alternate effects. Rapid keeps its speed when switching scope. Accurate and Counters Concealment use discrete costs. Older purchases can be reviewed without silently changing their price.
- Strength-based Damage now shows a separate direct attack when Growth or Variable raises Damage above the ranks covered by Multiattack.
- The builder warns when Summon combines Heroic with Active, Horde lacks Multiple Minions, or Simultaneous Weaken lacks Broad. Existing builds remain editable.

## [1.35.10] - 2026-12-30

### Fixed

- Attack conversions now target others without changing the user's traits. Teleport Attack starts at Close range with a Standard action. Reaction pricing uses the converted action.
- Communication, Environment, Remote Sensing and Teleport now use rank-based distance. The builder hides incompatible range changes for new builds and flags existing ones for review while preserving their costs.
- Damaging Move Object now appears in attack profiles with the correct Toughness DC and Power Level warnings, including partial ranks and Perception range.

## [1.35.9] - 2026-12-30

### Fixed

- Switching off a power with Activation now removes its permanent benefits until reactivated. Permanent effects in arrays are checked using their effective duration, including Sustained conversions.
- Power Level checks now consider both purchased effects and the current allocation of Dynamic Arrays, including attack bonuses granted by other active effects.
- Restore unambiguous legacy Removable discounts at the power level. Preserve conflicting choices for manual review.
- Warn about Linked effects with different attack bonuses, incompatible ranges on partial ranks or repeated effects. These warnings do not block saving.
- Update the point calculation notice to explain the Power Builder pricing corrections.

## [1.35.8] - 2026-12-30

### Changed

- Complete PT-BR localization for all 213 power-specific modifiers in `powers.json` (56 newly translated blocks and 27 backfilled `longDescription` entries), rename PT-BR `diminished_range` to `Alcance Diminuído` (resolving collision with `reduced_range`), align `palette.flatRank` (`fixo/rank`) and `diagnostic.triggered` (`Gatilho`), and add `Toughness` (`Resistência`) plus localized labels to `alternate_resistance` subtypes across `modifiers.json` and `powers.json`.
- Apply accent-insensitive search (`normalizeSearchText`) across all `EffectPalette` tabs, add polite `aria-live` confirmation when adding modifiers, remove remaining hardcoded EN/PT-BR Power Builder strings, add missing `htmlFor`/`aria-label` associations, and localize `options` (`displayLabel`/`notes`) in `useLocalizedData.ts`.
- Document the optional Removable *Indestructible* adjustment as a manual table rule in `REGRAS_CALCULO_MM3E.md`.

### Fixed

- Deduplicate symmetric `incompatibleWith` violations, validate colliding generic and power-specific modifier IDs independently without `.find()` cross-contamination, remove a dead lookup in `validatePowerSpecificModifiers`, and add non-blocking `diagnostic.effectRankCap` warnings when `Penetrating`, `Split`, `Affects Corporeal`, or flat/flat-ranked flaws exceed the effect rank.
- Emit non-blocking `diagnostic.attackPersonal` when `Attack` is applied to a non-personal effect and check `resolveEffectiveDuration` for `Triggered`.
- Fix `effectParameters.ts` to check `source === 'power-specific'` on range transitions, emit `builder.validation.rangeRank` on `Range: Rank` effects, and skip blank triggers when selecting an active trigger string.
- Guard `getRankBoundaries` against non-positive ranks (preventing negative `Damage` ranks under heavy negative Strength).
- Harden `offenseSummary.ts` with absent-DEX checks for Ranged attacks, trimmed `Ranged Combat` skill matching, cleaner `Inaccurate -N` breakdown formatting, expanded offensive modifier notes (including `Area` shape/Dodge DC and `Selective`), `(+ Resistible)` labels on `Damage`/`Mind Reading`/`Illusion`, `Alternate` fallback for unconfigured `Nullify + alternate_resistance`, and conditional sign formatting on fixed HQ attack bonuses.
- Clamp the Removable discount pill in `BuilderMetadata.tsx` by the 1 PP minimum floor, clear stale `affectedRanks` when shrinking effect ranks in `MainEffectCard.tsx` and `AltEffectCard.tsx`, remove redundant `(+0/rank)` suffixes on `alternate_resistance` subtypes, forward `costUnit` (`PP`/`EP`) through `ModifierParameterControls.tsx`, add `appliesToPower: true` to `activation` (simplifying `PowerReferenceDialog.tsx`), and remove the dead `removable` branch in `useComponentEditing.ts`.

## [1.35.7] - 2026-12-30

### Changed

- Remove `Linked` from the addable Extras palette list and add search redirect cards for both `Linked` and `Alternate Effect` guiding users to the structural Linked Effects and Alternate Effects controls.
- Display context-aware and range cost badges in `EffectPalette` (`+0/+1/rank`, `+1/+3/rank`, `−1/−2/rank`, `+1/+2/rank`, `−1/−2 flat`, `−1/−2 / 5 PP`).
- Show the inline modifier note input on single applications for modifiers requiring player specification (`Feature`, `Quirk`, `Limited`, `Check Required`, `Resistible`, `Sense-Dependent`, `Noticeable`, `Side Effect`, `Unreliable`, `Variable Descriptor`, and their power-specific variants).
- Centralize applied modifier and power-level modifier formatting in `modifierPresentation.ts` across character sheet pills, resource cards, price breakdowns, reference dialogs, PDF, and Excel exports (including `power.activation` in Excel).

### Fixed

- Align `affects_objects.costValue` with its +1/rank default and update symmetric `incompatibleWith` rules (remove erroneous `increased_range`/`diminished_range` conflict; add `extended_range`/`diminished_range`, `grab_based`/`increased_range`, and `subtle`/`noticeable`).
- Correct RAW descriptions and option notes in `modifiers.json` (`Multiattack`, `Affects Corporeal`, `Area`, `Attack`, `Impervious`, `Contagious`, `Homing`, `Indirect`, `Innate`, `Penetrating`, `Check Required`, `Increased Action`, `Unreliable`, `Resistible`, `Alternate Effect`, `Insidious`, `Selective`, `Subtle`, `Split`) and `powers.json` (`Affliction` `Cumulative`, `Progressive`, `Instant Recovery`).
- Convert scaled power-specific modifiers (`reduced_trait`, `luck_advantage`, `metamorph`, `improvised_weapon_move_object`, `rapid`) to `flat_ranked`, add official `maxRanks`/`repeatable` caps (`dimensional`, `subtle_mind_reading`, `burrowing.ranged`, `ranged_senses`, `concealment.area`, `limited`, `precise`, `innate`, `noticeable`, `incurable`), add defense subtypes to `affliction`/`nullify` `alternate_resistance`, and wire `side_effect_luck` to the `-1/-2/rank` `sideEffectAlways` toggle.
- Stop PDF/HTML exports from leaking raw camelCase option keys and fix `PowerReferenceDialog` to show effective `-2/rank` for `Side Effect (Always)` while hiding `Ranks: 1` on unranked flat modifiers.

## [1.35.6] - 2026-12-30

### Changed

- Treat `Reaction` as valid on `move`-action effects (such as Teleport, matching Power Profiles *Blink Teleport* at +3/rank) across parameter resolution, validation, and diagnostics.
- Keep `Move Object` Subtle (`maxRanks: 2`) and `Senses` Dimensional (`maxRanks: 3`) as canonical flat modifiers with their official rank caps.
- Bump `POINT_CALCULATION_REVISION` to `8` for persisted builds affected by canonical modifier pricing corrections.

### Fixed

- Unify prefixed `affects_others_*` and `attack_*` power-specific modifiers (`Insubstantial`, `Leaping`, `Morph`, `Variable`) across pricing (+0/+1 toggles including `attack_insubstantial`), personal-to-close range promotion, Offense Summary profiles, and `affectsOnlyOthers` trait filtering.
- Fix `Perception Area` default pricing to +1/rank (already includes Sense-Dependent per RAW) with a localized opt-in checkbox (`Already Sense-Dependent (+1/rank)`) for +2/rank, preserving legacy saved options and updating Dazzle Power Library recipes (`electrical`, `fire`).
- Fix `Mind Reading` `Limited to Emotions` flaw cost from -2/rank to canonical -1/rank, and mark `Healing` Action (`maxRanks: 2`) and `Luck Control` Action (`maxRanks: 3`) repeatable so pricing matches action step scaling.
- Fix `describeResourcePower` mislabeling `removable: "none"` as Easily Removable.
- Add all six power-specific `Continuous` extras to `SPECIFIC_DURATION_CHANGES` in `effectParameters.ts`.
- Resolve fixed-package ranks (`getFixedPackageRanks`) in `offenseSummary.ts` so Immunity 10 displays its package rank instead of rank 1.
- Expose trigger input and validation for `reaction_insubstantial`.
- Restore blocking save enforcement for structural array errors (`directAlternate`, `permanentArray`) in `powerSavePolicy.ts` and surface the five non-blocking applicability diagnostics in `PowerBuilderOverlay.tsx`.

## [1.35.5] - 2026-12-30

### Changed

- Move Activation and Removable into a dedicated Power Modifiers section with accessible selects and inline rule dialogs in desktop Power Builder, and an always-visible two-column bar on mobile.
- Remove power-wide flaws (Activation and Removable) from the per-effect Flaws palette list and show a search redirect card that scrolls to and highlights the top control.

### Fixed

- Display the Removable discount against the adjusted array cost (including Alternate Effects and Activation) instead of only the main component cost.
- Prevent Activation from appearing in the Flaws palette or being added as a component-level modifier.
- Portal `InfoDialog` to `document.body` and scope Glass background blur to live overlays (blurring `.builder-overlay` directly instead of `.app-main`) so closing rule dialogs in Light/Dark Glass no longer flickers or shifts the Power Builder off-screen.

## [1.35.4] - 2026-12-30

### Changed

- Compact mobile PP summary at the bottom of the sheet. All five category costs now fit in one row below the total and progress bar. Unlimited budgets still show points spent and the infinity symbol.

## [1.35.3] - 2026-12-30

### Fixed

- Use a single rotating chevron so expanding Background & Notes cannot reference an undefined icon.
- Animate both opening and closing in Conditions and Background & Notes. Keep collapsed controls out of keyboard navigation and respect reduced motion.

## [1.35.2] - 2026-12-30

### Changed

- Fit more characters on mobile with compact cards and a two-column library on phones.
- Align the published and personal archetype controls. Keep descriptions in the preview and give search and creation controls more room on small screens.

### Fixed

- Open contextual help when tapping the Power Library info button.

## [1.35.1] - 2026-12-30

### Changed

- Move mobile navigation to a bottom bar with icons and labels. Show the character selector only on the sheet.

### Fixed

- Keep the dice button in the same position when switching tabs.
- Prevent sheet content from showing through the Minimalist navigation bar and the backdrop from darkening Glass settings on mobile.

## [1.35.0] - 2026-12-30

### Added

- Create, inspect and export versioned content packs with archetypes, NPCs, powers and resources. Imported packs start locked. Review additions, removals and local conflicts before updating a pack.
- Switch between the personal library, an active pack and All in resource, power model and archetype selectors. Copies on character sheets remain independent of their source.
- Include packs in full backups and keep support for older saves.

## [1.34.1] - 2026-12-29

### Changed

- Redesigned Conditions on desktop and mobile. Active conditions show a short rules summary in English or Brazilian Portuguese. Select the info button for the full rule or remove a condition directly from the summary.
- Added an expandable picker with search and filters for basic and combined conditions. You can add several conditions without closing the picker.

## [1.34.0] - 2026-12-29

### Added

- Create a personal archetype from a blank sheet or choose **Save as archetype** in a character's menu. Select the sections to keep in a separate panel and review point costs as you edit.
- Search, edit, duplicate, export and delete templates in **My archetypes**. Each new character gets independent copies of the selected data and linked resources.
- Include personal archetypes in selective transfers and full backups. Restoring an older backup without an archetype library preserves existing local archetypes.

## [1.33.2] - 2026-12-29

### Changed

- Make desktop Power Library power switching instant with a stationary preview panel, subtle list highlight transition, and shorter mobile slide (`6px` / `150ms`).

### Fixed

- Cache resolved Power Library profiles synchronously and delay the loading placeholder (`120ms`) to eliminate loading flashes when browsing powers, while resetting preview scroll and ignoring repeated clicks on the active power.

## [1.33.1] - 2026-12-29

### Changed

- Animate selection changes in the Power Library, character roster and reference unit controls.
- Add transitions to Power Library navigation, previews and expandable details.
- Animate reference category changes and improve accordion movement while respecting reduced-motion preferences.

## [1.33.0] - 2026-12-29

### Changed

- Redesign Resources with a compact list, detailed resource panel, character filters and mobile navigation.
- Redesign Power Library with compact results, contextual previews and improved mobile navigation.
- Refresh References navigation and simplify topic selection on mobile.

### Fixed

- Keep Power Library previews consistent with search results and make rank controls and actions accessible on narrow screens.

## [1.32.6] - 2026-12-29

### Changed

- Keep the desktop menu bar on a single row between `769px` and `1439px` by replacing wrapped view tabs with a smoothly animated cascade dropdown selector (wide desktop `>= 1440px` and mobile `<= 768px` remain unchanged).

## [1.32.5] - 2026-12-29

### Changed

- Host Inter and Outfit fonts locally.
- Update Zod, DOMPurify, i18next and uuid to patched versions.

### Fixed

- Smooth the opening and closing of individual Skill point costs on desktop.

## [1.32.4] - 2026-12-29

### Changed

- Split the Power Builder into focused components and editing hooks, sharing modifier controls across main, linked and alternate effects.
- Add regression coverage for modifier editing and the production Power Builder workflow.

## [1.32.3] - 2026-12-29

### Changed

- Move the menu bar, character tabs and Power Builder overlay styles into separate CSS files.
- Test sticky navigation, tab collapse and Power Builder layout in the production build.

## [1.32.2] - 2026-12-28

### Changed

- Add smooth expand/collapse animations to References sections (including the damage matrix), Character Details, and the References Favorites navigation tab across desktop and mobile, respecting `prefers-reduced-motion`.
- Align search bar focus styling across Resources, Power Library, References, and Character Roster by removing the inner input focus box and using a concentric outer focus ring.

### Fixed

- Extract base modal styles from `Modal.tsx` into `modal.css` and strengthen `.modal-content.roster-modal` / `.modal-overlay.roster-overlay` selectors so opening Validation Rules or confirmation dialogs from the Character Selector no longer resizes the roster modal behind them.

## [1.32.1] - 2026-12-28

### Changed

- Unify page width, responsive container padding, shared page headers (`PageHeader`), and standardized `44px` search bars with focus-returning clear controls (`PageSearch`) across Resources, Power Library, and References.
- Simplify the embedded Power Library header while keeping usage/backup guidance near search, and increase mobile touch targets on Resources creation buttons.

### Fixed

- Constrain the embedded Power Library workspace to `100dvh` with internal result scrolling so desktop, ultrawide, and mobile views avoid extra page scroll.
- Add a Playwright layout regression check (`npm run test:layout`) covering alignment, overflow, search focus, and Power Library height across all 14 themes and 7 viewports.

## [1.32.0] - 2026-12-28

### Added

- Standardize Appearance into 7 theme families with 2 presets each (14 presets total): Solid, Glass, Minimalist, Comic (`Comic Noir`, `Comic Page`), Tactical (`Arc Reactor`, `Cyberpunk`), Retro (`Dark Retro`, `Light Retro`), and High Contrast (`Dark High Contrast`, `Light High Contrast` meeting WCAG AAA 7:1 contrast).
- Add dedicated Comic, Tactical, and High Contrast material styles, Appearance family cards/icons, custom theme editor samples, and toast integrations.

### Changed

- Migrate `Arc Reactor` and `Cyberpunk` to the new Tactical style while keeping legacy `solid:*` preference overrides compatible.
- Refine the Comic character bar so inactive tabs stay lightweight while the active tab and selector button retain crisp ink outlines and hard shadows without clipping.

## [1.31.5] - 2026-12-28

### Fixed

- Render the Sheet Audit modal in a document body portal so Glass themes blur the sheet behind it instead of keeping it inside `.app-main`, while preserving audit action button styles and dialog replacement transitions.

## [1.31.4] - 2026-12-28

### Changed

- Reorganize Appearance into Solid, Glass, Minimalist, Retro and saved theme families, with distinct headings and card finishes.
- Move language selection to its own settings page.
- Open mobile settings on the category list, with navigation back from each page.

## [1.31.3] - 2026-12-28

### Fixed

- Validate equipment points independently of the power point budget. Unlimited PP no longer disables the EP limit.
- Rename the Equipment Budget setting and clarify its warning and allowance of 5 EP per Equipment rank in both languages.

## [1.31.2] - 2026-12-28

### Added

- Open the character selector from settings. Selecting a character updates the active sheet and returns to settings for that character.

### Changed

- Standardized dialog and drawer motion across themes, including overlapping exits and entrances. Glass follows the opening control and keeps its blur stable. Reduced motion skips the transitions. Settings pages animate when navigating between sections.
- Refined the Light Glass settings backdrop for a lighter, more harmonious appearance.

## [1.31.0] - 2026-12-28

### Added

- Each character keeps its own validation rules. New sheets copy the application defaults, and older saves inherit their saved preferences when available.
- Settings now group sheet and application options in a responsive dialog with redesigned appearance, campaign, data, privacy and about pages. Inspect or change rules from the roster and sheet audit, and see each character’s own PP limit in the roster.

## [1.30.2] - 2026-12-28

### Changed

- In landscape on phones, dice controls and roll history sit side by side. The close button stays above the main menu.
- On small screens, the PDF preview keeps actions in view with long character names, adapts to the available width and preserves manual zoom on rotation.
- Campaign editing keeps in-progress entries when reopened, confirms before discarding changes and returns focus to the originating control.
- Bulk imports show how many conflicts remain and take you to the first unresolved choice.
- Shared resource contributions are calculated once per participating sheet instead of once per row. Saving a resource hidden by filters offers a shortcut to clear the filters and view it.
- Selective group exports include only selected characters and their groups. Exporting groups alone shares empty groups without character IDs. Full backups retain all memberships.

## [1.30.1] - 2026-12-28

### Fixed

- Protected both sides of a campaign PP reversal from amount changes, deletion and repeat reversals. Notes, dates and session labels remain editable.
- Resource editors now ask before discarding unsaved changes.
- Empty Gadget and Gear placeholders no longer consume PP or EP, including when linked as alternate equipment.
- Importing a conflicting character as a copy now assigns incoming group memberships to the copy and preserves the original character's local groups.
- Full backups can export and restore more than 200 character groups.

## [1.30.0] - 2026-12-28

### Changed

- Redesigned the mobile Power Builder around one effect at a time. A horizontal strip switches between linked effects, the structure panel lists base and alternate effects, and the bottom bar keeps modifiers and the cost breakdown within reach.
- Kept the compact editor in landscape on phones. The editor adapts to the visible screen and collapses expanded costs when typing in tight spaces.

### Added

- On mobile and desktop, closing a modified power asks for confirmation. Undo restores the last removed component or alternate effect with its modifiers and position, preserving subsequent edits.

### Fixed

- The cost preview and saved power now exclude the same empty effects. Saving lists unfinished items and lets players return to editing before anything is discarded.
- The modifier palette remembers its tab, search and scroll position. Returning to an alternate effect restores the selected component.

## [1.29.0] - 2026-12-24

### Changed

- Reorganize the desktop Power Builder into a modifier palette, a focused effect editor and a navigable power structure, with linked and alternate effects and their costs readily accessible. Retain the existing layout on narrower screens.
- Replace interface emojis with consistent icons across the Power Builder, complications and PDF dialogs.

### Fixed

- Add or update a power descriptor with Enter, clearing and refocusing the field while retaining duplicate validation.
- Keep modifier selection attached to the remaining component when the selected alternate-effect component is removed.

## [1.28.4] - 2026-12-24

### Changed

- Add a smooth `220ms` theme-switching crossfade using the View Transitions API with a paint-only CSS fallback (`data-theme-transitioning`), respecting `prefers-reduced-motion` and keeping initial mount and live Custom Theme Editor color edits synchronous.
- Remove the red outer border highlight from the Menu Bar character badge when over PP budget, keeping only the red PP readout text.

### Fixed

- Keep the Minimalist open-document visual style (`background: transparent`, `border-color: transparent`, top section dividers) while preserving the exact panel box-model geometry (`padding`, `1px` borders, header/title heights) so switching to or from Minimalist themes causes zero layout shift.

## [1.28.3] - 2026-12-24

### Added

- Add a schema-driven pre-update backup marker (`STORAGE_SCHEMA_MARKER`) across characters, drafts, resources, personal power library, portraits, and character groups, plus an explicit `FORCED_BACKUP_NOTICE_MILESTONES` mechanism for future releases that need a one-time backup prompt without a schema change.
- Package pre-update and corrupted-draft recovery backups as raw `.zip` archives (`mm3e-raw-backup`) combining untouched `localStorage` bytes (`snapshot.jsonl`), raw local IndexedDB portraits (best-effort with per-item isolation and timeout), and diagnostic warnings, with automatic fallback to standalone `.jsonl` if ZIP packaging fails.
- Add Character Groups (`mm3e-character-groups-v1`) export, merge, and restore support to the `TransferCenter` portable backup flow.
- Add full import and atomic rollback restoration support for `mm3e-raw-backup` `.zip` archives while keeping legacy `.jsonl` snapshots backwards-compatible.

### Fixed

- Prevent pre-update backup prompt fatigue on UI/patch releases that do not alter persisted schemas or require migration.
- Clear persisted hidden tabs (`mm3e-hidden-tabs`) on full/legacy backup restore, disable the `Current` export preset in `TransferCenter` when no tab is open, and automatically open newly imported characters during merge imports.
- Isolate per-key `localStorage` read errors during snapshot capture and preserve newer extended keys when restoring legacy v1 `.jsonl` snapshots.

## [1.28.2] - 2026-12-24

### Added

- Add a dedicated sheet start screen for both first access (no saved characters) and closed-tabs states, offering direct blank creation, direct archetype selection, character import, saved-roster reopening, and undo after deleting the last character.
- Add a group action button in the Character Roster (`List`, `Cards`, and `Library` views) to open all characters belonging to a specific group in the tab bar at once.
- Persist the chosen Character Roster sort preference (`mm3e-character-roster-sort`) across sessions.

### Changed

- Automatically collapse the character tab bar (leaving the floating toggle visible) when zero tabs are open, and expand it once when the first character opens while preserving user collapse preference afterward.
- Show a neutral character count badge and disable sheet-only actions (`Clear`, `Excel`, `PDF`, `Campaign Mode`, and hidden-tab undo/redo) when no character tab is open.
- Remove the `Tab order` sort option from the Character Roster and default sorting to `Name (A–Z)`.

### Fixed

- Prevent editing a non-existent phantom character on first access before any character exists or while drafts are still hydrating.
- Persist closed tabs in `localStorage` (`mm3e-hidden-tabs`, migrating legacy `sessionStorage` state) and avoid pruning hidden tab IDs before draft hydration finishes, so closed tabs stay closed across reloads and browser sessions.

## [1.28.1] - 2026-12-24

### Changed

- Show the character tab bar only on the character sheet. Closing a tab keeps its character in the roster, and the plus button opens the character selector.
- Keep tab close buttons visible, fade long names near the close button, and use a square selector button with a hover effect. Character creation and duplication remain available in the selector.

## [1.28.0] - 2026-12-24

### Added

- Remember each character's reading position, expanded costs, offense filter and open panels when switching sheets or consulting another area.
- Restore searches, filters and list positions in Resources, the Power Library and References. Each library section keeps its own search. Returning to a recipe rebuilds its catalog preview without applying a purchase.
- Reorder character tabs with Alt + Left/Right or use the roster group menu without dragging. Selecting and closing a character are now separate keyboard actions.

### Changed

- Keep navigation state in memory for the current browser tab. Reloading or closing the tab clears it. Saves and backups keep their existing formats.
- Improve text contrast across built-in themes, keyboard focus visibility, touch targets and localized labels for numeric controls. Respect reduced motion when navigating.

### Fixed

- Restore focus when closing stacked dialogs and group menus. Keep keyboard controls visible below the sticky header.
- Keep the Power Builder picker independent of the main library and give direct editing actions priority over previous scroll positions.

## [1.27.0] - 2026-12-23

### Added

- Add a centered, carved-in active character badge in the Menu Bar combining the current character name, Power Level, and live animated PP budget without an avatar or vertical divider.
- Add a lazy-loaded Character Roster Modal (`List`, `Cards`, and `Library` shelf modes) with accent-insensitive search, sorting, character creation, duplication (preserving portrait and group), confirmation-protected deletion, and drag-and-drop group organization and reordering.
- Add persistent character groups (`mm3e-character-groups-v1`) supporting collapsible folders in `List` mode, inline-expanding group cards in `Cards` mode, always-visible collapsible shelves with poster cards in `Library` mode, and a compact square group picker popover on every character item.
- Add a sticky, manually collapsible Character Tabs bar that stays mounted across all views with a square floating triangle toggle pinned right below the Menu Bar.

### Changed

- Separate Power Level and Hero Points in `HeaderPanel` into two standalone cards matching `.pp-review`'s `8px` corner radius, removing the middle divider and top inset highlight line.
- Refine the `Secret` / `Public` identity toggle in `HeaderPanel` so the selected pill aligns flush with the outer border without concentric double outlines.

### Fixed

- Add `getServerSnapshot` to `usePortrait`'s `useSyncExternalStore` subscription for SSR safety.

## [1.26.4] - 2026-12-23

### Added

- Integrate dice roll notifications into the unified toast system with an independent immediate pool (up to 5 visible on desktop, 2 on mobile, 5-second auto-dismiss, immediately evicting the oldest active roll on overflow without affecting warning or other toasts).
- Add a minimalist centered triangle collapse toggle between the dice roll history and the settings footer (collapsed by default to maximize history space, with smooth CSS Grid transition and bilingual accessibility labels).

### Fixed

- Render the desktop Settings panel outside `<header className="menubar">` with fixed viewport anchoring so glassmorphism `backdrop-filter` blurs only the content behind the panel instead of being isolated by the menubar's Backdrop Root.
- Fix CSS selector specificity in `materials.css` so glass surface tints and reduced-transparency / `@supports not` fallbacks reliably override the base non-solid surface rule.
- Reduce `--c-surface-glass` opacity by 10 percentage points in Dark Glass (`0.83 → 0.73`) and Light Glass (`0.82 → 0.72`) so the frosted backdrop reads clearly across mid-contrast content.

## [1.26.3] - 2026-12-23

### Changed

- Synchronize `enforcePPBudget` toggle animations across the Menu Bar PP counter (`135 / 90 PP (-45)` ↔ `135 / ∞ PP` with in-place morph and horizontal delta collapse) and the footer PP summary + progress bar (smooth color transitions, vector `∞` morph, gradient crossfade, and unlimited-mode shimmer), respecting `prefers-reduced-motion`.

## [1.26.2] - 2026-12-23

### Added

- Add a unified Sonner-inspired toast viewport with a smart priority queue (up to 3 visible toasts on desktop, 2 on mobile, and a bounded queue of 10), deduplication/upsert by key, and graceful preemption for urgent error and loading notifications.
- Add smooth enter, exit, and CSS Grid height-collapse animations across all toast types with zero layout jump, whole-stack hover/focus timer pause, Escape-key dismissal, theme style support (Solid, Glass, Retro, Minimalist), and full reduced-motion compliance.

### Fixed

- Mount the global toast viewport in the app root so PDF, portrait, file, and tab notifications display alongside sheet review warnings without overlapping portals.
- Fix a subscriber leak in `useToast` by switching to `useSyncExternalStore`.
- Dismiss sheet review warning toasts smoothly when resolved, suppressed by the review modal, or when leaving the sheet view.
- Deduplicate sheet review warning toasts per category (`PP`, `EP`, `PL limits`, `Absent Abilities`, `Alternate Effects`) so warnings from distinct categories stack or queue independently while warnings of the same category stay grouped.

## [1.26.1] - 2026-12-23

### Changed

- Apply the RAW single-defense Power Level cap (`≤ PL`) when its paired defense is absent, integrated into Power Level warnings, the sheet review, and warning toasts (and omitted when both defenses in the pair are absent).

### Fixed

- Tolerate legacy or inconsistent local preferences in the Transfer Center while keeping strict validation for imported files.
- Allow partial character exports when unrelated resource records are quarantined, while keeping full backups and imports protected.
- Migrate legacy `character.equipment` entries immediately when restoring a draft without a page reload.
- Avoid false merge conflicts when a character carries an explicit `equipment: undefined` property.
- Detect oversized Alternate Effects on linked devices, linked gear, and legacy equipment in the sheet review and warning toasts.
- Open the exact clicked power cost breakdown when legacy character files contain duplicate power IDs.

## [1.26.0] - 2026-12-23

### Added

- Add a sheet review with Power Level checks, active warnings, point budgets, and links to the relevant sheet entries.
- Show power cost breakdowns, including linked effects, partial modifiers, alternate effects, activation, and removable discounts.
- Expand individual costs from each sheet section with a smooth transition, including fractional skill costs and separate Variable reserves.
- Notify players of newly triggered warnings with grouped, dismissible toasts and a link to the sheet review.

### Changed

- Replace the Power Points display with a review card showing spending, warnings, and animated limited and unlimited budget states.
- Respect disabled validation rules in the sheet review and keep warnings informational.

## [1.25.1] - 2026-12-23

### Added

- Add the Minimalist style with Dark Minimalist and Light Minimalist presets, including subtle outlines around ability cards.

### Changed

- Improve Glass modal readability and blur the page behind dialogs, including in Firefox rendering environments where backdrop blur is unavailable.

## [1.25.0] - 2026-12-23

### Added

- Add Solid, Glass, and Retro appearance styles and the Dark Glass and Light Glass preset themes.
- Add a simplified color editor with light and dark modes, live previews, and support for multiple saved custom themes.

### Changed

- Keep preset themes fixed when customizing them and preserve existing custom palettes in the advanced editor and full backups.
- Respect system preferences for reduced transparency and increased contrast in the Glass style.

## [1.24.1] - 2026-12-10

### Changed

- Improve character tab navigation with mouse-wheel scrolling and directional buttons that appear when more tabs are available.

## [1.24.0] - 2026-12-10

### Added

- Add a unified export and import center with selective character, resource, portrait, personal power model, and preference transfer, plus full backups.
- Support selective imports, conflict resolution, shared resource links, and explicit confirmation before restoring a backup.

### Changed

- Keep existing character and draft formats available for import and protect local data when a transfer fails.

## [1.23.6] - 2026-12-09

### Changed

- Give Conditions and Background & Notes consistent collapsible headers with chevrons aligned to the right. Improve keyboard focus and touch targets, and show the active condition count in the header.
- Keep Clear All in the Conditions body and disable it when no conditions are active. Expose the selected state of condition buttons to assistive technology.
- Standardize character sheet section headings with a shared accent bar and text labels.

## [1.23.5] - 2026-12-09

### Changed

- Compact the character sheet header on wide screens, align the identity fields, and group Power Level, Hero Points, and Power Points below them.
- Show Secret and Public side by side in one identity control that alternates on each activation. Keep saved selections and display Secret by default when none is set.

## [1.23.4] - 2026-12-09

### Added

- Show the app version and a Send Feedback link in the mobile side menu.

### Changed

- Use the redesigned Settings panel at intermediate widths where the toolbar gear is available.

## [1.23.3] - 2026-12-08

### Added

- Add a feedback email link to desktop Settings and announce it with a dismissible notice shown once per browser. The link pre-fills the subject and app version.

### Changed

- Reorganize desktop Settings into Appearance, Game, Export & Data, and Privacy. Keep validation rules collapsed by default with an active-rule count and align the switches when expanded.

## [1.23.2] - 2026-12-08

### Fixed

- Preserve saved and active Variable configurations and alternate equipment selections when browser drafts, character JSON, or draft bundles are reopened and saved in the previous published build.

## [1.23.1] - 2026-12-08

### Changed

- Use compact, aligned fields for Variable and other configurable effects in the Power Builder, including Affliction conditions and attack skill, and for choices in the Power Library.
- Standardize supporting text for configurable dropdowns, Concealment options, and the vehicle editor's size and movement guidance.

## [1.23.0] - 2026-12-08

### Added

- Give each Variable effect on a personal power or linked device an independent reserve of 5 PP per rank, with its own name, scope, and saved configurations.
- Show the active configuration and reserve usage on the character sheet. Open a dialog to create, edit, apply, switch, or end a configuration for that reserve.
- Edit Variable configurations in the standard Power Builder. Copy ready-made powers from the Power Library and preview their cost against the reserve before applying them.
- Apply temporary effects to sheet totals and Power Level advisories. Count only the original Variable purchase toward the character's spent PP. Preserve configurations in character files and show active allocations in PDF and Excel exports.

### Changed

- Clarify how to link a newly created resource to the sheet and where to set Removal for devices bought with PP.

## [1.22.4] - 2026-12-08

### Fixed
- Open saved drafts when local storage is full. Save pending edits before reload or exit and warn if the write fails.
- Preserve power usage settings when copying conflicting resources during import or migrating legacy equipment. Protect linked resources when undoing or redoing library changes, and scope library shortcuts to its active view.
- Use sheet skill totals in the official PDF, including the Other field. Count linked resources in the overflow check and retain excess equipment and attacks in Notes and Conditions.
- Show Power Level violations as advisory notices on the sheet and in the Builder, honoring the selected validation rules and allowing users to save above the limit.
- Evaluate Alternate Effects in their own branch context. Keep dynamic allocations within the base pool, with priority for the selected branch, and apply the benefits of one item per alternate equipment group.
- Recognize Portuguese unarmed specializations and apply Improved Critical to the selected attack. Include Mind Reading, Illusion and close-range Healing in targeted effects, omit unavailable defenses and attacks, and derive the existing trait adjustments for Growth and Shrinking.
- Warn when Linked effects have incompatible ranges. Apply the Power Level limit to Accurate without a fixed rank cap, price partial Immunity modifiers by affected rank, and correct the rules references for Half Effect, Illusion and Affects Objects.

Point calculation revision 7 accounts for corrected costs in existing builds with partial Immunity modifiers.

## [1.22.3] - 2026-10-13

### Added
- Add optional Cloudflare Web Analytics for aggregate traffic statistics on the production site. Put the default-on browser preference last in desktop and mobile settings, with bilingual privacy information and a notice that changes apply on the next page load. Restore opt-out before loading the script; exclude local development and keep character data and exports unchanged.

### Fixed
- Keep the sheet and usage settings independent of the optional statistics collector. Load it dynamically after UI startup and handle blocked module requests, including uBlock Origin/EasyPrivacy filters during local development.
- Let the usage statistics explanation fill the settings menu width on desktop and mobile without expanding the menu to fit the paragraph.

## [1.22.2] - 2026-10-07

### Fixed
- Refuse stale character draft writes after another window changes or removes the saved draft, including cached autosaves. Keep local edits available for export and explain the conflict.
- Compensate failed character/resource imports only for writes still owned by that operation. Preserve newer external libraries and portraits; capture sheet snapshots after portrait I/O.
- Replace an imported character completely instead of merging old optional fields into it. Retain undo history and leave other characters unchanged.
- Persist closing the last character immediately without writing an empty replacement during fresh or unrecoverable startup.
- Make held number buttons use the latest value, bounds and callback. Support keyboard/assistive activation without double-counting mouse clicks, and cancel repeats on blur, touch cancellation or disablement.
- Price Strength-based extras using compatible array branches, and include natural Strength and allocated enhancements in dynamic pool usage across the sheet, Builder, library and exports.
- Keep Affects Only Others enhancements off the caster's derived traits, defenses and Strength pricing. Sum repeated Accurate/Inaccurate purchases, including partial applications.
- Resolve effect-specific Area and range modifiers using their effect catalog, including legacy source markers. Correct manual Damage resistance DCs and show Nullify as an opposed check.
- Include combat advantages in skill totals and roll breakdowns. Validate untrained skill modifiers and combat advantages against the power-level skill cap, without counting circumstance bonuses.

Character schema remains 2.3.0. These fixes require no sheet migration. Purchased ranks and configurations retain their saved values; derived costs, bonuses, resistance descriptions and validation notices may change to match the rules. Export file formats remain compatible.

## [1.22.1] - 2026-10-06

### Added
- Add search and combinable type/acquisition (PP or EP) filters to the Resources tab. Search names, notes, features, descriptors and power effects in English or Portuguese, including vehicle movement and alternate effects. Preserve the column layout, alphabetical ordering and existing saved data.

## [1.22.0] - 2026-10-06

### Added — Handbook sample powers
- Add a Basic book category alongside the 39 Power Profiles chapters, covering all 21 Deluxe Hero’s Handbook sample powers in 22 entries. Keep separate fixed Invisibility scopes and present Alternate Form as an open-composition reference.
- Preserve each book's composition and canonical pricing, including Active Duplication, sustained Force Field, move-action Mimic/Shapeshift and non-cumulative Sleep. Add editable Energy Absorption traits, required free-text choices and structured Affliction conditions/recovery.
- Rename the catalog tab to Published powers, show the correct book in previews and copied notes, and preserve existing character data and export formats without migration.

### Added — Character creation from archetypes
- Add Blank sheet and Start from an archetype to character creation. Include all 15 Deluxe Hero’s Handbook archetypes with bilingual search, previews, required choices, optional variants and independent characters/resources. Follow the Power Library layout on desktop and mobile.
- Set Hero Name to the archetype name in the language active at creation. Later language changes do not rename existing characters.
- Configure open power choices through the Builder or library within their budgets. Resume pending library powers after destination creation; preserve them on cancellation. Validate and persist the complete package with recovery on storage failures.

### Changed — Explicit enhancement associations
- Support explicitly associated granted advantages, lifting-only Strength and Impervious Toughness using existing optional fields. Keep purchased advantages separate from grants in editing, costs and PDF output. Preserve manual behavior for legacy powers without associations.
- Bind archetype attacks to combat skill specializations and allow reviewing those bindings in the Builder. Use canonical engine prices and disclose printed-cost differences in archetype previews; existing sheets require no migration and character schema remains 2.3.0.

### Changed — Resource library columns
- Stack resource cards vertically within responsive columns, keeping each card intact and avoiding gaps caused by neighboring card heights. Keep alphabetical ordering and the full-width empty state.

## [1.21.3] - 2026-10-05

### Changed — Duration progression and sustained library powers
- Adopt the DC Adventures Increased Duration progression (Instant → Concentration → Sustained → Continuous), at +1 PP per effect rank per step. Add explicit step choices while preserving the price of existing records without a choice.
- Enable Friction Blindness, Friction Muzzle, Blinding Aura and Fifth Wheel of Weyan with two duration steps. Explain the interpretation in the library preview and copied power notes; disclose printed-cost differences without overriding engine prices. Character schema remains 2.3.0 and existing sheets are not migrated.

## [1.21.2] - 2026-10-05

Interface fixes and small convenience improvements. Character schema 2.3.0,
existing calculations and export formats are unchanged.

### Changed — Mobile targeted effect cards
- Use the full card width for names and details: range and effect share two columns, while resistance and manual notes span both. Place the attack bonus and die in the bottom-right corner, with tags or manual edit/remove actions on the left. Wrap long content and omit empty mobile placeholders; keep desktop layout, roll sources and character data unchanged.

### Added — Resource creation shortcut
- Add Create resource to the sheet's Resources section. Choose a type in an inline selector, following existing sheet selectors, to open the creation editor in Resources with the same defaults and save/cancel behavior.

### Fixed — Resource editor sizing
- Keep resource creation and trait editing in a centered, content-sized dialog with responsive margins and internal scrolling, instead of filling the entire page.

### Changed — Consistent power library views
- Use the Power Profiles frame, search bar, result cards, preview and action footer across all three library tabs. Character filters use the same sidebar on desktop and dropdown on smaller screens; models keep their creation/import/export actions and use the available space without an empty sidebar.
- Remove the redundant tab divider above the rounded browser frame. Use a common 96px header baseline with space for two description lines, and 44px search/filter controls across all three views; let longer text and wrapped actions expand naturally on smaller screens.

### Changed — Mobile advantage rank placement
- Place rank controls beside advantage names, aligning ranked cards with ordinary cards when space permits. Keep touch controls accessible and wrap actions on narrower phones; desktop layout and costs are unchanged.

## [1.21.1] - 2026-10-05

### Added — Dice history preferences
- Add an opt-in footer switch to retain roll history between sessions in this browser. Turning it off removes saved results while keeping the current session; clearing also clears persisted results.
- Remember history capacity independently of retention. Restore validated result snapshots without rerolling or showing stale notices; keep dice preferences outside character data and exports.

### Changed — Mobile skill and advantage cards
- Arrange skill names, adjustment and removal actions in the header; align the calculation, total and die below, following the defense layout. Use compact ability abbreviations and allow narrow-screen reflow without cutting controls.
- Group advantage names and removal actions, with ranks, rank limits and roll shortcuts aligned below when ranked. Keep unranked advantages in one row where possible, omit empty dice slots and open descriptions from the name instead of a duplicate mobile info button.
- Preserve desktop layouts, touch targets, existing calculations and character data. Verify short and long names, ranked and passive advantages, and mobile/tablet/desktop widths.

## [1.21.0] - 2026-10-05

### Added — Personal power library
- Choose a destination through a popup when using a recipe/model, listing current characters and offering a new character; keep destination selection out of the main library view and show contextual costs in the popup.
- Add a Power library view between Resources and References with a read-only Power Profiles catalog, live local character powers and editable personal models.
- Create models through the existing Builder; configure fixed/scalable component ranks and independent modifier, partial-rank and sense purchase scaling. Copy compositions with fresh identities and calculate their costs through the canonical engine using the destination's Strength.
- Edit character powers through identity and source snapshot guards; preserve unrelated sheet changes and never link applied copies back to their models.
- Store models under a separate versioned browser key with protected writes and cross-window refresh. Import/export model JSON with keep, replace or independent-copy conflict handling. Character schema and existing JSON/JSONL/ZIP formats remain unchanged.
- Reuse personal models in the Builder library picker, retain full-array/global-configuration target restrictions and support mobile list/detail navigation.

### Changed — Portrait framing
- Use a stable 3:4 portrait frame on the character sheet and in the editor preview, with responsive widths for desktop and mobile. Keep image fitting, original bytes and character data unchanged.

## [1.20.1] - 2026-10-05

### Added — Favorite references
- Add independent favorite stars to every reference section header and show Favorites as the first category only while at least one section is starred.
- Persist stable section IDs in a dedicated browser preference, preserving selections across characters, languages and reloads; fall back to session memory when storage is blocked.
- Scope search to starred sections within Favorites, reuse existing tables and calculators, and return to At the table with keyboard focus when the last favorite is removed.
- Keep character data, export formats, rule calculations and migrations unchanged.

### Fixed — Imports containing unconfigured resources
- Accept the untouched initial resource power slot in character appendices, Drafts and resource libraries, matching the resource editor's supported state without removing or rewriting data.
- Keep invalid character powers and partially configured resource effects rejected; report resource validation failures under their own resource path rather than character powers.

### Added — Portable local portraits
- Offer optional ZIP export when characters or full Drafts contain manually uploaded portraits; keep standalone JSON/JSONL and URL-based portraits unchanged.
- Import ZIP through existing character/Draft actions, preserving tabs, resources, fit and identity conflict choices. Restore imported portraits to IndexedDB, with new associations for copied characters.
- Validate archive paths, expansion limits, image signatures and identity references before persistence; compensate image and data writes on failure. Preserve already-sized image bytes without recompression.
- Keep character schema 2.3.0 and Draft version 1 unchanged. Update portrait guidance and remove the completed portability backlog item.

### Added — Optional trait adjustments and explicit enhancement targets
- Add per-trait controls for scoped circumstance bonuses and targeting or creating Enhanced Trait powers. Keep natural purchases separate from effective values and offer source editing shortcuts.
- Resolve active, exclusive and dynamically allocated enhancements, including resource recipient choices and Permanent duration; use shared projections in rolls, PL checks, PDF and Excel without double charging.
- Character schema 2.3.0 introduces optional targets, modifiers and usage state. Legacy targetless enhancements and manual skill bonuses remain unchanged until explicit editing.

### Fixed — Legacy modifier source recovery and import compatibility
- Distinguish invalid explicit origins, ambiguous legacy origins and unknown modifier identifiers. Review selected repairs before persistence, with canonical before/after costs and verified original backups.
- Cover character/resource imports, JSONL, local drafts, storage snapshots and the Builder; preserve independent modifier instances and project shared-resource costs into open linked sheets.
- Include zero-rank skills with manual bonuses in filled PDFs, preserve optional cost categories/configuration from flat legacy powers, and keep enhancement projections and exports consistent after edits.

### Added — Builder budgets and optional Affliction configuration
- Show saved/draft costs, projected PP/EP and remaining budget using the canonical summary. Keep the character of origin fixed; shared-resource details cover linked sheets open in this browser.
- Add optional degree/condition/recovery fields for Affliction, including Limited Degree, simultaneous Extra Conditions and Variable Conditions. Preserve legacy notes; references, PDF and Excel show stored selections.

### Fixed — Rule diagnostics and catalog references
- Translate semantic, required-field, pricing and nested import diagnostics at presentation time. Preserve severity, save policy and user-authored text.
- Resolve usage action, maintenance and duration through generic/specific definitions and order-independent supported transitions. Ambiguous combinations remain advisory and provisional; prices are unchanged.
- Connect trained-only skill warnings to skills and advantage roll shortcuts, with Jack-of-all-trades support and independent preferences. Manual rolls and history are unchanged.
- Identify legacy/recommended Summon and Healing modifier definitions and correct their reference descriptions without converting IDs or historical costs.
- Keep four Sustained Affliction recipes reference-only pending a supported general composition; no invented modifier or price override.

### Changed — Duplicate modifier notices
- List every repeated modifier and its application count as an advisory Builder notice, localized in English and Portuguese, including linked and alternate effects.
- Settings on desktop and mobile can hide only these notices. Reuse the existing browser preference; keep other warnings, saving, costs and character JSON unchanged.
- Verified with 83 files / 1,904 passing tests, typecheck, lint, production build and static verification; browser checks confirmed independent visibility and persistence after reload.

### Changed — Independent modifier applications
- Adding an extra/flaw again creates a separate application, with independent ranks, affected ranks, options, notes and removal on base, linked and alternate components.
- Repeated applications are numbered in the Builder. Player/GM choices remain saveable with the existing diagnostic messages and power-specific scoping.
- Optional modifier instance IDs survive JSON import/export. Legacy sheets remain valid; identities are prepared only in an editing draft, with no automatic rewrite or price migration.
- Verified with 82 files / 1,900 passing tests, including independent partial-rank costs and legacy/JSON round trips.

## [1.20.0] - 2026-10-03

### Added — Power Profiles library
- Four-square library actions on base, linked and alternate effect headers.
- 39 book chapters with 982 bilingual recipes/variants, searchable without accent sensitivity, source configuration, editable previews and costs from the normal rules engine.
- 13 catalog commits containing three chapters each. Fixed functional ranks remain intact; scalable effects start at one.
- Seven reference-only recipes clearly identify character-level changes or unsupported Sustained Affliction duration; partial recipes cannot be applied.
- Editorial price discrepancies are shown and documented rather than forced with artificial modifiers.
- Chapter chunks load on demand. Applied powers are independent copies in the existing sheet format; no migration or legacy price changes.

### Validation
- Full suite: 81 files / 1,893 passing tests, including all recipes at ranks 1, 5 and 10; typecheck, lint, production build and static verification.


### Changed — Power Builder layout
- Fit existing power and alternate-effect notes when their editor opens,
  retaining manual vertical resizing and the two-row minimum for empty notes.
  Keep sizing out of sheet data.
- Clarify the Dynamic toggle as an additional 1 PP (2 PP total per alternate),
  with localized explanations of the shared budget and the separate 1 PP
  charge for a Dynamic base effect. Preserve the existing pricing rules.
- Remove the redundant Add Modifier selector from alternate effects; keep
  palette click-to-add, drag-and-drop and the mobile palette action.
- Improve desktop reference readability with a wider description column,
  14px text, balanced line spacing and a separate metadata row. Preserve
  the existing mobile reference typography and spacing.
- Show alternate and their linked effect descriptions in the same responsive
  reference panel as the base effect. Render only one plus icon on the linked
  and alternate effect buttons in both languages.
- Tighten wrapped PP summary rows with a 4px vertical gap and compact line
  height, preserving horizontal spacing and all cost calculations.
- Present mobile modifiers as compact rectangular cards with name, cost and
  removal in the header, labeled rank controls and full-width options. Reuse
  the layout for base, linked and alternate effects without changing values.
- Place the effect description and reference metadata to the right of the
  selector, ranks and modifiers. Stack the panels when the component card is
  narrow, preserving rules, warnings, costs and character data.

### Added — Sheet preferences
- Remember the Character Details accordion state per persistent character ID in
  localStorage. Keep new sheets collapsed by default and UI preferences out of
  character JSON, calculations and undo history.

### Added — Character portraits
- Click the sheet avatar to choose an HTTPS image link or a browser-local file,
  preview, enlarge, replace, refresh or remove the portrait.
- Store image files separately in IndexedDB; keep optional portrait URL and
  display fit in character schema 2.2.0, preserving older sheet compatibility.
- Preview and save portrait fit: preserve proportions with borders, center crop
  or stretch to fill. Reuse the choice in the sheet and HTML/PDF without changing
  the original image; allow fitting an existing portrait without reloading it.
- Share the portrait frame between the sheet and editor preview, using the
  actual responsive frame dimensions and preserving proportions when enlarged.
- Explain local-only persistence before file selection and during JSON export;
  preserve local portraits across character copies and include them in clear-all.
- Enlarge the HTML/PDF portrait to span the entire header, including details
  and point totals, with its bottom aligned to the section separator. Preserve
  contain/cover/stretch in PDF canvas rendering without rasterizing sheet text.
- Add opt-in portrait inclusion in the compact HTML/PDF header, preserving text
  selection and exporting without the image when it is unavailable.
- Document persistence, CORS fallback, image limits and legacy PDF limitations.


### Fixed
- Save the language-based measurement default on the first References visit even without clicking the toggle. Later language changes preserve that preference; explicit unit selections continue updating it.
- Allow an intermediate minus sign/empty value while typing measurement ranks, retaining the last valid result until the number is complete. Preserve keyboard arrows and rank selection without changing the shared character inputs.
- Pack References panels independently into the available column height, removing gaps caused by a taller neighbouring card. Reflow on expansion, search and resizing without remounting query fields; retain wide tables and the single-column mobile layout.

### Added
- Persist the reference measurement system under its own localStorage preference key; restore it across view/app reopening, with language defaults and graceful handling of unavailable storage.
- Visible Metric/Imperial toggles on Measurements and Size tables, sharing the current consultation selection. Convert size heights to metres/centimetres while preserving all official modifiers and the original imperial benchmarks.
- Remove the Measurements rank field's −5/30 bounds. Extrapolate from the official endpoints by doubling/halving each measure per rank, preserving published rounded values and both unit systems; show scientific notation for extreme magnitudes without infinity/underflow.

The retrospective commit packages and preserved historical tags are documented
in [Version history](docs/releases/version-history.md). Release dates identify the
completion commit, not a verified deployment date.

---

## [1.19.0] - 2026-10-03

### Added
- Official imperial/metric Measurements Table (ranks −5 to 30), size modifiers, DC examples, ability benchmarks, material Toughness and PL limits. Printed Handbook page references accompany every panel.
- Read-only degree/damage query tools and an optional 35 Ã— 20 damage resistance matrix. Metric values preserve the official rounded scale instead of converting imperial values.
- Resource power/effect/modifier quick references and sheet shortcuts opening the selected resource/power directly in Resources, including vehicle movement and alternate effects.
- Independent resource duplication with localized unique names and fresh nested IDs, preserving notes/extensions/HQ settings and original links/costs. These three Resource follow-up commits were already deployed after the v1.18.0 tag.

### Changed
- Replace the long References view with 16 collapsible panels, topic navigation, bilingual/accent-insensitive global search, keyboard controls and mobile summaries. Wide tables scroll within their own panels; the damage matrix mounts only when expanded.
- Review combat summaries against the supplied Deluxe Handbook, correcting Aid/Defend/Disarm/Escape/Grab/Recover/Trip/Slam/Team Attack reminders. Reuse existing condition data without changing shared names or mechanics.
- Character schema 2.1.0, Resource version 2, Draft version 1 and calculation revision 6 remain unchanged. No migration, character store writes, cost changes or warning changes. [References guide](docs/guides/references.md) records sources and compatibility.

### Quality
- 72 test files / 853 passing tests; lint, TypeScript/production build and static-asset verification passed. New checks cover literal rounded scales, fractions, degree boundaries, bilingual search, size baselines and localization.
- Isolated browser checks covered Portuguese/English, search, rank selection, units, damage matrix, collapse/expand and 390px layout with contained table scrolling. The existing update backup gate restored the synthetic 16/150 PP sheet unchanged; real user drafts were not accessed.

---

## [1.18.0] - 2026-10-02

### Added
- Explicit PP Device/EP Equipment acquisition, full vehicle movement powers and headquarters PL, Effect/Defense System and target settings. Contextual Builder and resource attack profiles use vehicle Strength or headquarters rules.
- Reviewed legacy acquisition/movement/PL migration with before/after costs, deferral, stable identities, verified original backups and preservation of configured movement. Character schema remains 2.1.0; Resource library/appendix is version 2 with version 1 reading.
- Ownership controls for free resources, shared EP contributions and alternate groups, structured features with notes, and collapsible cost details.
- Explicit local/shared/independent import conflict choices; independent copies only remap imported links. Missing references, duplicate identities and malformed appendices fail before changes.

### Fixed
- Devices enter PP once without being copied into character powers; ordinary equipment retains EP pricing without Removable discounts. Vehicle movement uses its actual effect cost; alternate groups charge the most expensive plus 1 EP per additional item, with shared headquarters paid separately.
- Preserve valid resources when another record is invalid, retain original bytes and unknown fields, and prevent normal writes over unreadable/future libraries. Verified writes precede store/history updates; quota, backup and stale-window failures preserve pending edits.
- Preserve feature IDs/notes and purchased trait improvements when changing vehicle size. Device protection uses personal-power stacking; ordinary equipment retains non-stacking protection.
- Match allocated PP/EP costs across sheet, PDF HTML, legacy PDF fields and Excel; include actual movement, feature notes, HQ context and localized descriptions in complete exports.
- Correct internal EP labels, resource-source translation, empty movement editing, extension-field retention and mobile footer wrapping without altering existing modifier diagnostics or adding generic modifier blockers.

### Quality
- 69 test files / 825 passing tests, type checking, lint, production build and static-asset verification. Added recovery, reviewed migration, official cost/context examples, import conflicts, quota/backup/stale-window checks and real PDF/Excel reopening.
- Isolated browser checks with synthetic sheets covered 10 EP → 8 PP acquisition, Flight 7 review, 18 EP vehicle systems, generic Limited on movement with undo, nonblocking headquarters effect budgets, feature notes, import cancellation/copies, English/Portuguese and 390px layouts. Real user browser drafts were not accessed; native Save dialogs were not automated.
- [Resources guide](docs/guides/resources.md) and [commit packages](docs/releases/version-history.md) document compatibility. Calculation revision is 6; no push/deploy is implied by this local release.

---

## [1.17.0] - 2026-10-02

### Added
- Reviewed startup migration only for old saved campaign characters, including inactive histories: starting PL/PP review, before/after totals, verified original local backup, download and storage-conflict protection. No frozen legacy budget policy remains.
- Compact campaign panel after the header, with optional sessions, full notes, editing, reversal entries, preview, session undo, per-character forms and search/order for histories of ten or more entries.
- Localized Excel Campaign sheet, including inactive campaigns; opt-in history in HTML-based PDF with repeated headings and budget context. JSON/JSONL transport the complete campaign state using additive character schema 2.1.0.

### Changed
- Campaign available PP now uses fixed starting PP plus the ledger. Raising PL changes character limits without granting PP again. Disabling preserves history/configuration and temporarily uses standard PL Ã— 15.
- Preserve every old ledger ID, date, note, amount and order, including finite fractional amounts; validate new entries as nonzero integers with local valid dates. Expose the original migration backup in budget options.
- Characteristic pricing, modifier availability and existing rule warning messages remain unchanged. [Campaign guide](docs/guides/campaign-mode.md) explains migration and compatibility.

### Fixed
- Prevent double-counting campaign advancement after raising PL, show signed negative adjustments correctly, retain PL above 15 on JSON export and keep pending campaign actions attached to their original tab.
- Translate effect names in Targeted Effects using the active-language catalog, including Affliction, power components, alternate effects and equipment. Keep custom names and manually typed effect text unchanged.
- Translate the Targeted Effects resistance column and difficulty abbreviation at display time (e.g. Toughness DC 16 → ResistÃªncia CD 16), retaining the original numerical DCs and calculation profiles.

### Quality
- 64 test files / 792 passing tests, type checking, lint, production build and static-asset verification. Migration tests cover original bytes, idempotence, quota, rollback and cross-tab conflicts; action tests cover targeted edits, duplicate legacy IDs and undo; Excel tests reopen real generated workbooks.
- Isolated browser checks cover reviewed migration (180 → 165 PP), NP changes, disable/reactivate, tab isolation, 320/390/768/960px layouts, long-history controls and seven-page PDF pagination with an oversized note. Real user drafts were not accessed.

---

## [1.16.0] - 2026-10-02

### Added
- Read-only rules dialogs directly on the sheet for powers, component effects, modifiers, whole-power Activation/Removable and alternate effects. Include localized descriptions, relevant catalog metadata, selected options, notes and descriptors; resolve effect-specific modifiers in their own effect's context.

### Changed
- Position shared tooltips with Floating UI, outside clipped panels and within viewport bounds. Long descriptions use a wider layout, readable line spacing and bounded scrolling; keyboard focus and Escape are supported.
- Use wider, responsive reference dialogs for skills, advantages, effects and modifiers in the sheet and Power Builder. Conditions and derived defense explanations use the shared tooltip/dialog presentation.
- Keep character data, schemas, calculation revision, rule calculations, modifier restrictions and warning messages unchanged. Consultations do not edit the sheet or catalog.

### Quality
- Four new tests cover modifier source resolution, localization fallbacks, alternate effects, missing catalog entries and preservation of input data.
- Verified with 58 test files and 770 passing tests, strict type checking, lint, production build and static-asset verification. Browser checks covered keyboard, descriptions and mobile widths of 320/390px without horizontal overflow.

---

## [1.15.0] - 2026-10-02

### Added
- Custom interface theme stored separately in localStorage, with 36 semantic color roles, opacity, isolated preview and informative contrast warnings. The Custom theme option appears only after a valid palette is saved.
- Modern color selection using react-colorful and colord, with typed/pasted HEX, RGB and HSL notation, alpha for compatible roles, and keyboard/touch controls.

### Fixed
- Apply custom colors consistently across the interface; retain the four built-in palettes.
- Let the editor inherit the active app theme; selecting a base immediately updates fields and preview before saving.
- Keep the top bar and settings above the draggable dice window.

### Documentation
- Group the commit history into annotated version tags, retain existing tags, and align current package metadata with 1.15.0. See the commit ranges and historical discrepancies in [Version history](docs/releases/version-history.md).
- Theme and dice preferences do not change character schemas or exported character data. The existing pre-update backup notice follows the application version; no new migration was introduced.

### Quality
- Verified the consolidated version with 57 test files and 766 passing tests, strict type checking, lint, production build and static-asset verification (2026-10-02).

---

## [1.14.0] - 2026-10-02

### Added
- Hidden d20 roller with a desktop right-edge control and mobile bottom drawer, manual integer bonus, and session-only history: 15 results by default, configurable in the footer.
- Contextual rolls for abilities, skills, initiative, resistance checks and eligible attacks; explicit advantage shortcuts and Skill Mastery routine checks. Results snapshot their source, while manual rolls show only d20 plus bonus.
- Desktop dice window draggable by its header or keyboard, with session-only position and viewport bounds after resizing.

### Changed
- Slide the drawer into view, hide the opener while expanded, restore focus on close and respect reduced-motion preferences. Dice results remain immediate, without rolling animation.
- Align roll buttons at the right edge of rows/cards and group totals/actions consistently across the sheet, including mobile wrapping.

---

## [1.13.1] - 2026-10-02

### Fixed
- Allow generic Extras and Flaws on every effect, including Movement and Senses. Applicability, incompatibility, maximum-rank and PL diagnostics do not block Power Builder saves; effect-specific modifiers remain scoped to their own effect. Warning messages are retained.

### Documentation
- Document the player-controlled modifier policy and its limits.

---

## [1.13.0] - 2026-10-01

### Added
- Compact A4 HTML sheets with explicit pagination, embedded fonts and localized labels.
- Preview of the exported PDF, editable zoom with reasonable limits, discreet floating zoom controls, selectable text and an initial zoom of 100%.
- Printable worksheet mode with empty fields and writing space for filling by hand.
- Reproducible PDF stress fixture and documented layout checks.

### Changed
- Simplify content modes and optional sections, retaining customization without redundant controls.
- Preserve offline HTML export alongside PDF export.

### Fixed
- Preserve full alternate-effect and device details without changing stored character data.

---

## [1.12.1] - 2026-10-01

### Changed
- Adapt the top bar to desktop, intermediate and mobile widths; retain named actions and keep settings within the viewport.
- Improve PowerBuilder drag handles, explicit modifier sources, valid alternate-effect targets, keyboard navigation, full modifier labels and mobile palette controls.
- Sort and filter effect/modifier lists alphabetically by their displayed names in the active language, without mutating catalogs.
- Share point summaries, subscribe sheet panels to their own fields, cache pricing independently of descriptive edits and load PDF dialogs on demand.
- Price partial modifiers by rank boundaries instead of iterating through each rank; improve dialog focus and keyboard/touch access to derived defenses.

### Fixed
- Validate Accurate against the current character's PL, abilities and combat skills.
- Charge per-rank extras on Strength-based Damage's effective Strength contribution, consistently across the sheet, Builder, Resources, PDF and Excel.
- Separate partial Area and range attack profiles; preserve Alternate Resistance and combat-skill miscellaneous bonuses.
- Include linked armor in Toughness and PL checks without stacking equipment or activating alternate effects.
- Reject imported modifiers whose declared generic/effect-specific source does not resolve; correct legacy equipment costs and derived defenses in Excel.
- Clear cancelled drags and prevent saved drawer height from revealing a closed mobile palette.
- Announce calculation revision 5 once for existing priced drafts. Character JSON format remains unchanged.

---

## [1.12.0] - 2026-08-30

### Added
- Structured Impervious Resistance utility effect: 1 PP/rank, without increasing the underlying defense.
- Explicit Strength-based Damage option using effective Strength for rank and resistance DC without purchasing those ranks twice.
- Optional absent-ability warnings for dependent skills, purchased defenses and Strength-based Damage.
- Reproducible production-engine recalculation of the 63 generated community sheets.

### Changed
- Centralize contextual power costs and unify sheet/export totals, removing stale pricing paths.
- Share the parameter editor across main and alternate effects, including localized subtypes, modifier/affected ranks and canonical cost previews.
- Declare repeatable per-rank modifiers explicitly; ordinary non-repeatable duplicates no longer change prices accidentally.
- Derive effective ability ranks consistently while preserving stored ranks of absent abilities; show range/duration warnings without preventing saves.

### Fixed
- Price Affliction at 1 PP/rank regardless of its failure degrees, and charge every purchased rank of Teleport Increased Mass.
- Correct Variable Action pricing for Move (+1/rank), Free (+2/rank) and Reaction (+3/rank), preserving legacy rank-encoded choices.
- Charge each absent ability −10 PP and use effective rank 0 mechanically.
- Apply Increased Duration once: Instant → Concentration, Sustained → Continuous. Legacy repeated ranks remain readable without repeated charges.
- Add one-time calculation revision notices through revision 4, without changing the persisted character JSON schema.

### Quality
- Replaced or removed all 16 pending tests; retained valid rule expectations as executable regressions.
- Recalculated all 63 community sheets: all remain structurally and semantically valid; 34 of 57 complete sources match their independently published sums under revision 4.

---

## [1.11.0] - 2026-08-16

### Added
- **Resources Library**: Added a reusable library for Gadgets, Gear, Vehicles, Headquarters, and custom resources. Characters now link to library items instead of copying them, with Equipment Point calculation and a GM-granted/free toggle.
- **Vehicle and Headquarters resources**: Added structured sizes, traits, features, systems/effects, and Power Builder integration for Vehicles and Headquarters.
- **Targeted Effects view**: Replaced the attack-only presentation with a grouped view of attack rolls, resistance-based effects, areas, Perception effects, Affects Others effects, linked resource effects, and custom entries.
- **Draft and Resource transfer**: Added JSONL export/import for the complete Draft (characters, open tabs, active tab, and Resources) and for the Resource library by itself.
- **Update safety backup**: When a new application version can migrate existing local data, the user can export a pre-update JSONL snapshot before migration continues.
- **Per-character undo/redo refinements**: Added restoration of recently closed character tabs, continued field-edit grouping, and independent runtime-only history for the Resource library.
- **Power Builder refinements**: Added multi-descriptor editing, structured Senses trait purchases, partial modifier ranks, conditional modifier costs, and further fixed, fractional, and variable-cost rule support.

### Changed
- **Architecture**: Refined the internal architecture without changing the public product scope: the application remains static, local-first, and deployable to GitHub Pages. Character defaults, operations, file processing, draft persistence, editor models, and exports now have focused boundaries.
- **Identity and import behavior**: Centralized UUID generation across characters, tabs, and Resources. Imports resolve identity conflicts without replacing an existing character unintentionally.
- **Persistence**: Draft saves now use revision-aware, transactional writes. Legacy drafts and legacy equipment are preserved, recoverable, and migrated only after validation.
- **PDF export**: The default exporter uses `jsPDF.html()` with selectable text and measured pagination. It keeps supported entries together when possible, while the official fillable PDF remains available as the legacy exporter.
- **UI consistency**: Replaced browser-native confirmation prompts with themed application dialogs; standardized form controls and translated the new Resource, recovery, and dialog flows in English and Brazilian Portuguese.
- **Build and deploy**: PDF and Excel code remains loaded on demand; static-build verification and deployment safeguards are part of the standard pipeline.

### Quality
- Expanded the automated suite to 42 test files and 626 passing tests, covering character and Resource persistence, migrations, identity, imports, histories, targeted effects, Power Builder behavior, PDF safety, and pagination.
- Kept strict type checking, linting, production build, and static-build verification as release gates.

### Documentation
- Updated the README, architecture guide, and future-expansions roadmap for the current Resource, draft, export, and PDF behavior.

---

## [1.10.0] - 2026-06-13

### Added
- **Multi-Character Tabs System**: Work on multiple characters simultaneously with full tab management
  - Character tabs with drag-and-drop reordering
  - Per-tab auto-save with dirty state tracking (• indicator)
  - Smart import based on characterId matching to prevent duplicates
  - Duplicate character functionality with automatic characterId regeneration
  - Tab labels showing character name or "Unnamed Character"
  - Multi-character persistence system with charactersStore
  - useActiveCharacter hook for accessing active character state
- **Advantage Subtypes System**: Take advantages multiple times with different subtypes
  - 8 advantages with subtype support: Skill Mastery, Favored Foe, Favored Environment, Ultimate Effort, Benefit, Daze, Fascinate, Second Chance
  - Hybrid mode for Improved Critical (stack ranks OR create multiple instances)
  - Automatic migration for existing characters (adds subtype: null field)
  - Subtype validation logic ensuring required subtypes are provided
  - Multi-instance UI with dropdown/autocomplete for subtype selection
- **Skill Mastery Dropdown**: Replaced text autocomplete with smart dropdown
  - Shows only character's actual skills
  - Excludes skills that already have Skill Mastery
  - Handles subtyped skills correctly (e.g., "Expertise: Magic")
  - Works in both hybrid mode and regular mode
- **Portal Rendering Fix**: Modal overflow clipping resolved for autocomplete dropdowns
  - Renders dropdowns directly to document.body using React Portal
  - Dynamic positioning with fixed coordinates
  - z-index: 10000 to appear above modals

### Changed
- **Performance Optimizations**: Significantly improved load times and caching
  - Lazy loading for heavy features (ReferencesView, PowerBuilderOverlay)
  - Vendor chunk splitting into 9 separate chunks (excel, pdf, dnd, icons, react, i18n, validation, state, game-data, locales)
  - Better browser caching for production builds
- **UI Improvements**: Enhanced user experience across multiple areas
  - Fractional cost display in Power Builder UI
  - PP budget toggle respected in menu indicator
  - Character reset now requires confirmation dialog
  - Skill validation corrected to follow official M&M 3e rules (PL + 10 limit)

### Fixed
- **Data Quality - Advantages**: 7 corrections to match official M&M 3e Hero's Handbook
  - **Improved Hold**: Corrected escape penalty description (-5 circumstance penalty)
  - **Languages**: Fixed to exponential progression formula (2^(rank-1): 1→2→4→8→16→32→64 languages)
  - **Beginner's Luck**: Expanded description with full Hero Point mechanics and routine check limitations
  - **Daze**: Expanded with complete interaction check mechanics, immunity rules, and dazed vs stunned effects
  - **Improvised Weapon**: Enhanced description with damage bonus details and weapon proficiency clarification
  - **Fascinate**: Expanded with target count mechanics, interaction requirements, and entranced condition details
  - **Takedown**: Corrected to remove "close attack" restriction and clarify "same attack modifiers" rule
- **Validation Improvements**: Enhanced rules enforcement
  - Luck advantage PL validation (max rank = PL Ã· 2, rounded down)
  - Effect-specific extras now validated as proper modifiers
  - Alternate Effects validation: unique names enforced, duplicate modifiers prevented
  - Skill rank cap corrections (PL + 10 for trained skills per official rules)
- **Export Fixes**:
  - PDF: Power Point Totals now show numeric values instead of strings
- **Multi-Character System Fixes**:
  - Fixed infinite loops in useAutoLoadDraftMulti
  - Regenerate characterId when duplicating characters
  - Mark new character tabs as dirty to enable auto-save
  - Remove markCharacterClean after load/clear to enable auto-save
  - Migrate MenuBar to use multi-character draft APIs
  - Flush draft to localStorage before export
- **Schema Compatibility**:
  - Added descriptors field to schema for JSON import compatibility
  - Added equipmentNotes property to character schema
- **TypeScript Fixes**:
  - Resolved TypeScript errors in Phase 3.5 of multi-character implementation
  - Fixed configurable fields and validation test errors

---

## [1.9.0] - 2026-05-14

### Added
- **Empty Component Detection**: Automatic cleanup of empty power components
- **Visual Incompatibility Warnings**: Real-time warnings for incompatible modifiers in UI

### Fixed
- React StrictMode race condition in draft auto-load
- sessionStorage blocking draft reload
- isDirty flag reset after successful auto-save

### Documentation
- Updated checklist marking empty component detection as completed

---

## [1.8.0] - 2026-05-14

### Added
- **Power Descriptors System**: Visual descriptor tags for powers
- **Modifier Incompatibilities**: Validation system for incompatible modifiers
- **Variable Cost Powers**: Support for powers with variable cost per rank
  - Affliction variable cost by condition degree
  - Enhanced Trait variable cost support
  - Environment variable cost documentation

### Changed
- Device toggle replaced with Removable modifier badge in PowerBuilder
- Equipment now uses PowerBuilder for consistent power creation
- Optimized Zustand selectors to prevent unnecessary re-renders

### Fixed
- **Auto-Save System Fixes** (5-phase refactoring):
  - Infinite loop in useDraftAutoSave
  - loadCharacter dependency issues in useAutoLoadDraft
  - isDirty flag reset after successful auto-save
  - Loop protection in saveDraft
  - Removed debug logs
- **Equipment Fixes**:
  - EP cost calculation corrected
  - Removed false removable flag
  - EP limit exceeded warning with calculation breakdown
  - Cached getSnapshot result to prevent infinite loop
  - Removed duplicate useCalculatedPP declaration
- **Mobile Refinements**:
  - Header color in unlimited mode
  - Mobile menu translation
  - NumberInput button sizes for mobile
  - Panel layouts optimized for mobile
- **Power Builder**:
  - Mobile drawer with 3-phase implementation
  - UX and accessibility improvements
  - Performance optimizations
  - Modifier layout for mobile devices
- Sustained/Permanent_flaw bidirectional incompatibility
- TypeScript errors in usePLValidation
- Reverted to stable hooks version (commit 43078d9)

### Documentation
- Complete MM3E v1.4.1 audit
- Environment variable cost documentation
- Affliction correction documentation
- Progress tracking document

---

## [1.7.0] - 2026-05-13

### Added
- **Equipment System (F-15)**: Complete equipment builder
  - IEquipmentItem type and schema with migration support
  - useEquipmentCalculations hook for EP tracking
  - EquipmentBuilder component with PowerBuilder integration
  - Equipment integration in CharacterSheet
  - Full i18n translations for equipment system
  - Shows only when Equipment advantage is selected

---

## [1.6.0] - 2026-05-13

### Added
- **Complete Mobile Responsiveness**: Full mobile optimization
  - Responsive design system with breakpoints and tokens
  - Navigation drawer with hamburger menu
  - Responsive layouts for SheetView, PowerBuilder, and all core panels
  - WCAG 2.1 AA compliant touch targets (44Ã—44px minimum)
  - Mobile-optimized AbilitiesPanel, SkillsPanel, DefensesPanel, AdvantagesPanel
  - Floating Action Button (FAB) for mobile navigation
  - Theme and language selectors in mobile drawer
  - Validation rules toggle in mobile drawer

### Fixed
- NumberInput double-increment bug on touch devices
- Mobile drawer height issue
- Desktop-specific hiding of mobile drawer and FAB
- strictMode parameter in usePowerCostCalculation

---

## [1.5.0] - 2026-05-11

### Added
- **Draft Auto-Load System**: Automatic recovery of unsaved work
  - Auto-load draft functionality on app start
  - Draft notification banner with metadata
  - Clear draft option in settings
  - Comprehensive test coverage for draft recovery
- **Custom NumberInput Component**: Themed spinbox controls
  - Integrated across all panels (Abilities, Skills, Defenses, Advantages)
  - Improved accessibility and touch targets
  - Consistent styling with app theme

### Technical
- Refactored NumberInput integration in 3 phases
- Added draft metadata tracking

---

## [1.4.1] - 2026-05-11

### Fixed
- **Excel Export Corrections**:
  - Fixed PP calculation in campaign mode to include PP Log adjustments
  - Added missing Toughness stat to Defenses sheet
  - Added missing Initiative stat to Defenses sheet
  - Corrected total PP calculation to use actual spent PP instead of PL-based estimate
- **PDF Export Corrections**:
  - Fixed Toughness calculation to include both STA and purchased ranks
  - Fixed Initiative display to show AGL bonus correctly

### Added
- **Campaign Mode Enhancements**:
  - New PP Log sheet in Excel export showing full award/deduction history
  - Running total display for PP tracking
  - Color-coded positive/negative PP adjustments
- **Test Coverage**:
  - Added comprehensive tests for export corrections
  - Validates PP calculations in campaign mode
  - Tests defense stats inclusion (Toughness, Initiative)
  - Validates skill formatting with/without subtypes

---

## [1.4.0] - 2026-05-10

### Added
- **Complete Powers Modifiers Audit**: Verified all 40 powers against official M&M 3e Hero's Handbook
  - 209 modifiers verified across all powers
  - Only 3 minor discrepancies found (structural differences, not errors)
- **Power-Specific Modifiers System**: 45+ power-specific modifiers added
  - High-priority modifiers (25): Accurate, Affects Corporeal, Affects Objects, etc.
  - Medium-priority modifiers (20): Alternate Resistance, Contagious, Dimensional, etc.
  - UI filtering to show only relevant modifiers per power
- **Automated Validation Scripts**: 
  - scripts/verify-powers-modifiers.js for continuous validation
  - Structural validation for modifiers.json
  - Incompatibility rules verification
  - Comparison with official rulebook

### Fixed
- AFFLICTION Progressive modifier cost (1 → 2 per rank)
- MORPH missing modifiers (Continuous, Precise, Selective)
- SENSES missing modifiers (Acute, Accurate, Extended, etc.)
- ILLUSION invalid modifiers removed
- Enhanced Trait duplicate Limited modifier removed
- Multiple power-specific modifiers corrections across 10+ powers

---

## [1.3.0] - 2026-04-28

### Added
- **Complete M&M 3e Rules Validation System**
  - Modular validation engine with 8 validation phases
  - Official builds tests (Daredevil, Battlesuit, Powerhouse, Paragon)
  - PL limits enforcement (Attack+Damage ≤ 2Ã—PL, Dodge+Toughness ≤ 2Ã—PL)
  - Skill rank caps (PL + 10 for trained skills)
  - Absent abilities validation
  - Affliction degree progression validation
  - Edge cases coverage (zero-rank powers, negative abilities)
- **Test Suite**: 50+ test cases covering all validation rules
- **Golden Fixture Tests**: Data integrity validation for powers.json and modifiers.json

### Changed
- Validation now runs automatically on character changes
- PL validation warnings displayed in real-time

---

## [1.2.0] - 2026-04-15

### Added
- **Power Builder v2**: Complete redesign with multi-component architecture
  - Multi-component powers (Linked Powers support)
  - Each component has independent effect, ranks, and modifiers
  - Real-time cost calculation per component
  - SCHEMA_VERSION 2.0.0 introduced
- **Alternate Effects v2**: Full multi-component support in arrays
  - Multi-component AEs (e.g., "Taser Blade: Damage 5 + Affliction 5")
  - Collapsible AE cards with cost badges
  - Cost validation per AE with status indicators
  - Dynamic array checkbox with tooltip
  - Contextual palette with orange "Editing: [AE name]" badge
- **Migration Layer**: Automatic v1.0 → v2.0 migration
  - powerMigration.ts handles backward compatibility
  - Legacy format (effectId + ranks) → new format (components[])
  - Zero data loss on import
  - Supports mixed formats (v1 powers + v2 AEs)
- **Drag-and-Drop System**: @dnd-kit integration
  - Drag modifiers from palette to component dropzones
  - UUID-safe dropzone IDs prevent fragmentation
  - Visual feedback during drag operations

### Changed
- Power structure: effectId + ranks + modifiers → components[]
- Alternate Effect structure: flat → components[]
- File schema validation accepts both v1.0 and v2.0 formats

### Fixed
- AE cost validation edge cases
- Dropzone ID collisions in nested components

---

## [1.1.0] - 2026-04-08

### Added
- **PDF Export System**: Complete implementation
  - Fill all 211 fields of official M&M 3e fillable sheet
  - 3-phase modular implementation
  - Abilities, defenses, skills, advantages, powers, complications
  - Offense table with attack bonuses
  - Initiative and movement calculations
  - Equipment notes section
- **Campaign Mode (F-17)**: PP advancement tracking
  - Opt-in toggle in Settings
  - PP log panel with date, amount, and notes
  - Persistent storage in character file
- **Custom Offense Rows (F-13)**: Manual attack entries
  - User-defined attack name, bonus, range, effect
  - Supports close, ranged, and perception attacks
- **Physical Description Fields (F-07)**: Character appearance
  - Gender, age, height, weight, eyes, hair
  - Group affiliation, series, game master
  - Collapsible accordion in header
- **Equipment Notes Panel (F-09)**: Free-text equipment block
- **Removable Powers (F-06)**: Device discount system
  - Removable (-1 PP/rank) and Easily Removable (-2 PP/rank)
  - Applied to entire power array
- **Complication Types (F-08)**: Structured badges
  - 11 types: Motivation, Enemy, Identity, Relationship, etc.
  - Optional emoji chips in complications panel
- **Skill Other Bonus (F-11)**: Manual skill adjustments
- **Identity Type Toggle (F-03)**: Secret vs Public identity

### Changed
- PDF export button always visible in MenuBar
- Settings panel expanded with new options

---

## [1.0.0] - 2026-04-01

### Added
- **Initial Release**: MM3E Character Builder with core features
- **Abilities System**: 8 core abilities (STR, STA, AGL, DEX, FGT, INT, AWE, PRE)
  - Automatic PP cost calculation (Ã—2/rank)
  - Absent abilities support (Construct, Immortal, etc.) at −4 PP
- **Defenses System**: Dodge, Parry, Fortitude, Will
  - Automatic calculation based on ability scores + bought ranks
- **Skills System**: 28+ skills with subtypes
  - Auto-cost at 1 PP per 2 ranks
  - Searchable selector with colored badges
  - In-place subtype editing
  - Collapsible description modal
- **Advantages System**: 49 advantages
  - Searchable selector with category filters
  - Ranked/flat type display
  - Description modal with full rulebook text
- **Powers System (v1)**: Basic power builder
  - Single effect per power
  - Modifier system (extras/flaws)
  - Cost calculation engine
  - Notes field for descriptors
- **Complications System**: Free-form complications
  - Title + description fields
  - Supports all standard complication types
- **Character Management**:
  - JSON import/export
  - Auto-save to localStorage
  - Draft recovery on reload
  - Schema validation with Zod
- **Internationalization (i18n)**:
  - English and Portuguese (pt-BR) support
  - Language switcher in MenuBar
  - Localized game data (powers, modifiers, skills, advantages)
- **UI/UX**:
  - Modern, responsive design
  - Dark theme
  - Collapsible panels
  - Real-time PP calculation
  - PL validation warnings

### Technical
- React 19 + TypeScript
- Zustand for state management
- Vite build system
- Vitest for testing
- GitHub Pages deployment
- PDF-lib for PDF generation
- Zod for runtime validation

---

## Version History Summary

| Version | Date | Key Feature | Schema Version |
|---------|------|-------------|----------------|
| 1.16.0 | 2026-10-02 | Readable tooltips and direct power rules descriptions | 2.0.0 |
| 1.15.0 | 2026-10-02 | Custom themes and modern color picker | 2.0.0 |
| 1.14.0 | 2026-10-02 | Contextual dice rolls and draggable session window | 2.0.0 |
| 1.13.1 | 2026-10-02 | Player-controlled generic Extras and Flaws | 2.0.0 |
| 1.13.0 | 2026-10-01 | Compact A4 PDF, zoom preview and printable worksheet | 2.0.0 |
| 1.12.1 | 2026-10-01 | Rules corrections and responsive interface | 2.0.0 |
| 1.12.0 | 2026-08-30 | Central pricing, rules audit and structured power options | 2.0.0 |
| 1.11.0 | 2026-08-16 | Resources, draft recovery, Targeted Effects, and PDF export | 2.0.0 |
| 1.10.0 | 2026-06-13 | Multi-Character Tabs + Advantage Subtypes | 2.0.0 |
| 1.9.0 | 2026-05-14 | Empty Component Detection | 2.0.0 |
| 1.8.0 | 2026-05-14 | Power Descriptors + Variable Cost | 2.0.0 |
| 1.7.0 | 2026-05-13 | Equipment System | 2.0.0 |
| 1.6.0 | 2026-05-13 | Mobile Responsiveness | 2.0.0 |
| 1.5.0 | 2026-05-11 | Draft Auto-Load + NumberInput | 2.0.0 |
| 1.4.1 | 2026-05-11 | Export Corrections | 2.0.0 |
| 1.4.0 | 2026-05-10 | Data Quality Complete | 2.0.0 |
| 1.3.0 | 2026-04-28 | Rules Validation System | 2.0.0 |
| 1.2.0 | 2026-04-15 | Power Builder v2 | 2.0.0 |
| 1.1.0 | 2026-04-08 | PDF Export Complete | 2.0.0 |
| 1.0.0 | 2026-04-01 | Initial Release | 2.0.0 |

---

## Schema Versioning

The project uses **SCHEMA_VERSION** to track character file format changes:

- **2.0.0** (current): Multi-component power format (components[])
  - Introduced in v1.2.0 with Power Builder v2
  - Supports Linked Powers and multi-component Alternate Effects
  - Backward compatible with v1.0 format via automatic migration

- **1.0.0** (legacy): Flat power format (effectId + ranks + modifiers)
  - Used in v1.0.0 and v1.1.0
  - Automatically migrated to 2.0.0 on import
  - Still supported for import (read-only compatibility)

**Note**: Application version (package.json) and Schema version (constants.ts) are independent. Schema version only changes when the character file format has breaking changes.

---

## Migration Guide

### Upgrading from v1.0/v1.1 Character Files

Character files created in v1.0.0 or v1.1.0 are **automatically migrated** to the new format when imported. No manual action required.

**What happens during migration:**
1. Legacy powers with effectId + ranks + modifiers are wrapped into components[0]
2. Legacy Alternate Effects are similarly wrapped
3. All data is preserved (ranks, modifiers, notes)
4. File is re-exported with schemaVersion: "2.0.0"

**Verification:**
- After import, verify power costs match expected values
- Check that all modifiers are present
- Confirm Alternate Effects display correctly

If you encounter issues, please report at: https://github.com/GuiMayer/mm3e-builder/issues

---

## Links

- **Live App**: https://guimayer.github.io/mm3e-builder/
- **Repository**: https://github.com/GuiMayer/mm3e-builder
- **Issues**: https://github.com/GuiMayer/mm3e-builder/issues
- **Documentation**: See docs/ folder

---

[Unreleased]: https://github.com/GuiMayer/mm3e-builder/compare/v1.34.1...HEAD
[1.34.1]: https://github.com/GuiMayer/mm3e-builder/compare/v1.34.0...v1.34.1
[1.34.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.33.2...v1.34.0
[1.32.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.31.5...v1.32.0
[1.31.5]: https://github.com/GuiMayer/mm3e-builder/compare/v1.31.4...v1.31.5
[1.31.4]: https://github.com/GuiMayer/mm3e-builder/compare/v1.31.3...v1.31.4
[1.31.3]: https://github.com/GuiMayer/mm3e-builder/compare/v1.31.2...v1.31.3
[1.31.2]: https://github.com/GuiMayer/mm3e-builder/compare/v1.31.0...v1.31.2
[1.31.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.30.2...v1.31.0
[1.29.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.28.4...v1.29.0
[1.28.4]: https://github.com/GuiMayer/mm3e-builder/compare/v1.28.3...v1.28.4
[1.28.3]: https://github.com/GuiMayer/mm3e-builder/compare/v1.28.2...v1.28.3
[1.28.2]: https://github.com/GuiMayer/mm3e-builder/compare/v1.28.1...v1.28.2
[1.28.1]: https://github.com/GuiMayer/mm3e-builder/compare/v1.28.0...v1.28.1
[1.28.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.27.0...v1.28.0
[1.27.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.26.4...v1.27.0
[1.26.4]: https://github.com/GuiMayer/mm3e-builder/compare/v1.26.3...v1.26.4
[1.26.3]: https://github.com/GuiMayer/mm3e-builder/compare/v1.26.2...v1.26.3
[1.26.2]: https://github.com/GuiMayer/mm3e-builder/compare/v1.26.1...v1.26.2
[1.26.1]: https://github.com/GuiMayer/mm3e-builder/compare/v1.26.0...v1.26.1
[1.26.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.25.1...v1.26.0
[1.25.1]: https://github.com/GuiMayer/mm3e-builder/compare/v1.25.0...v1.25.1
[1.25.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.24.1...v1.25.0
[1.24.1]: https://github.com/GuiMayer/mm3e-builder/compare/v1.24.0...v1.24.1
[1.24.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.23.6...v1.24.0
[1.22.2]: https://github.com/GuiMayer/mm3e-builder/compare/v1.22.1...v1.22.2
[1.22.1]: https://github.com/GuiMayer/mm3e-builder/compare/v1.22.0...v1.22.1
[1.22.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.21.3...v1.22.0
[1.21.3]: https://github.com/GuiMayer/mm3e-builder/compare/v1.21.2...v1.21.3
[1.21.2]: https://github.com/GuiMayer/mm3e-builder/compare/v1.21.1...v1.21.2
[1.21.1]: https://github.com/GuiMayer/mm3e-builder/compare/v1.21.0...v1.21.1
[1.21.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.20.1...v1.21.0
[1.20.1]: https://github.com/GuiMayer/mm3e-builder/compare/v1.20.0...v1.20.1
[1.20.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.19.0...v1.20.0
[1.19.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.18.0...v1.19.0
[1.18.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.17.0...v1.18.0
[1.30.2]: https://github.com/GuiMayer/mm3e-builder/compare/v1.30.1...v1.30.2
[1.30.1]: https://github.com/GuiMayer/mm3e-builder/compare/v1.30.0...v1.30.1
[1.30.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.29.0...v1.30.0
[1.23.6]: https://github.com/GuiMayer/mm3e-builder/compare/v1.23.5...v1.23.6
[1.23.5]: https://github.com/GuiMayer/mm3e-builder/compare/v1.23.4...v1.23.5
[1.23.4]: https://github.com/GuiMayer/mm3e-builder/compare/v1.23.3...v1.23.4
[1.23.3]: https://github.com/GuiMayer/mm3e-builder/compare/v1.23.2...v1.23.3
[1.23.2]: https://github.com/GuiMayer/mm3e-builder/compare/74702209269208990e1846732fcf6fe60542faf4...v1.23.2
[1.23.1]: https://github.com/GuiMayer/mm3e-builder/compare/2d2fe83519c12f8d1d84174f0754ba72672dfc2e...74702209269208990e1846732fcf6fe60542faf4
[1.23.0]: https://github.com/GuiMayer/mm3e-builder/compare/64f1560c45260ab14a50698450a9bd8bcf433426...2d2fe83519c12f8d1d84174f0754ba72672dfc2e
[1.22.4]: https://github.com/GuiMayer/mm3e-builder/compare/v1.22.3...64f1560c45260ab14a50698450a9bd8bcf433426
[1.22.3]: https://github.com/GuiMayer/mm3e-builder/compare/v1.22.2...v1.22.3
[1.17.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.16.0...v1.17.0
[1.16.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.15.0...v1.16.0
[1.15.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.14.0...v1.15.0
[1.14.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.13.1...v1.14.0
[1.13.1]: https://github.com/GuiMayer/mm3e-builder/compare/v1.13.0...v1.13.1
[1.13.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.12.1...v1.13.0
[1.12.1]: https://github.com/GuiMayer/mm3e-builder/compare/v1.12.0...v1.12.1
[1.12.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.11.0...v1.12.0
[1.11.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.10.0...v1.11.0
[1.10.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.9.0...v1.10.0
[1.9.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.8.0...v1.9.0
[1.8.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.7.0...v1.8.0
[1.7.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.6.0...v1.7.0
[1.6.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.4.1...v1.5.0
[1.4.1]: https://github.com/GuiMayer/mm3e-builder/compare/v1.4.0...v1.4.1
[1.4.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.3.0...v1.4.0
[1.3.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.2.0...v1.3.0
[1.2.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/GuiMayer/mm3e-builder/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/GuiMayer/mm3e-builder/releases/tag/v1.0.0
