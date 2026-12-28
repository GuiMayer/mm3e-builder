# Campaign mode

Campaign mode controls the PP advancement of each character. The panel is located right after the header and uses Series and GM in the existing details of the character sheet. There is no campaign registration, account, shared group or synchronization.

**Available = initial PP + sum of ledger entries; remaining = available − character sheet cost.** When activated for the first time, the suggested base is PL × 15. The base is fixed and can be edited in Budget options, with a preview. Raising the PL changes the construction limits, without granting PP. A character sheet with base 150 and a +15 PP award has 165 PP, even after increasing from PL 10 to 11.

Buying characteristics already increases the cost of the character sheet. A history deduction is a budget adjustment, not a purchase; registering both for the same purchase would reduce the remainder twice. The dashboard maintains the numbers even when the PP budget enforcement is off.

## Registration and controls

- New entries default to a +1 PP award. Awards are positive; adjustments accept positive or negative values. New values are integers, non-zero, between -1,000,000 and 1,000,000 PP; the date is valid and uses the local day.
- Session is optional. Complete notes can be expanded. Edit preserves the ID; reversing adds the opposite value with reference to the original. Reversing does not erase the original or recalculate a previous reversal when editing another entry.
- Removing requires confirmation. Add, edit, reverse, base and activate participate in character sheet undo/redo, available only during the current session.
- After ten entries, search and display order appear. These options do not change the persisted order. The search includes note, session, date and value.
- Changing tabs closes the form; Pending commits remain linked to the original character sheet and refuse changed releases while they were open.
- Disabling preserves base and history and reuses current PL × 15. Reactivating restores the same base and rolls.

## Migrating old drafts

When opening the app, a popup appears **only if an old character in localStorage used campaign**: `campaignMode=true` or non-empty history, including when the mode had been deactivated. Standard character sheets without history and already migrated character sheets do not receive this popup. The general backup warning before an upgrade remains separate and can appear for any draft.

The old format did not save the initial PL. Therefore, the popup asks for a review per character before completing the migration: enter the initial PL or personalized initial PP and check the total before/after. Example: current PL 11, premium +15, initial PL 10 → base 150 and total 165, correcting the 180 from the previous calculation. The app does not try to guess the base based on notes or delete apparently duplicate PPs.

Before recording, it saves and re-reads an exact copy of the original data in `mm3e-campaign-migration-backup-v1`. The popup allows you to download it; After migrating, the button remains under Budget Options. This backup includes all characters and Resources from that moment and can be restored by Import Draft. Restore replaces the entire local pool upon commit and requires reviewing the migration again. Automatic cleaning of temporary backups does not remove this copy; Clear all data, explicit user action, removes local data.

If the backup or write fails, the migration stops and the autosave remains protected; write failures attempt to restore the source. If another tab changed the drafts, the app asks for a reload and does not overwrite the new version.

The migration only adds `{version:1, initialPowerLevel, initialPP}` to the character. Preserves current PL, IDs, order, dates, notes and values of entries, including fractions, old invalid dates and duplicate IDs. Old fractions can be read and reversed or have notes edited without rounding; new premiums and adjustments must respect the current validation. Campaign migration does not change powers, modifiers, or feature prices; it only changes the basis used for the budget.

## Files and exports

- JSON uses schema **2.2.0**; import accepts 1.0.0/2.0.0/2.1.0. Campaign metadata was introduced in schema 2.1.0. JSON and JSONL preserve configuration and history even with the campaign turned off, including PL above 15. The draft envelope remains in version 1.
- Older files imported directly use a conservative fixed base of current PL × 15, maintaining the starting total. Review the basis in Budget Options. The review popup is for old drafts already saved in localStorage.
- Excel includes translated Campaign tab, status, initial/current PL, base, totals and records in persisted order, even with the mode disabled. Cumulative is the campaign budget after each launch; It’s not a spending history.
- In standard PDF/HTML, Campaign History is an option turned off by default, regardless of Fill by Hand mode. When chosen, it includes a summary and table, with repeated headings in the sequels. The official legacy template maintains its fixed layout and does not offer this additional section.
- Older versions of the app don't understand fixed base and may remove new metadata when re-exporting. Guaranteed compatibility is reading old character sheets in the new application, preserving your data.
