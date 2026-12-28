# Custom Themes

## Usage

In Settings, click the square palette button next to the theme list. The same button appears in the cell phone menu. The editor starts with the already saved palette or, on first use, with the colors of the selected theme.

Edit the colors in the Highlights, Backgrounds, Texts, Borders, States, Effects, Ability Colors, and Effect Categories groups. There are 36 colored papers. Each one has a visual selector, a field with HEX, RGB or HSL notation and a button to restore the base value; Transparent papers also offer opacity from 0 to 100%.

The preview follows the changes. **Save and Apply** saves the palette in the browser and adds **Custom Theme** to the picker. This option only appears when there is a saved and valid palette; the four default themes are still available, with their original colors. Selecting another theme preserves the custom palette. There is a single custom theme, editable again by the same button.

**Cancel**, X and Escape discard the edit without saving or changing the active theme. Selecting a base immediately updates the draft, fields, and preview.
**Restore colors from base** undoes draft edits from that base. You must save to apply these changes to the page.

An invalid color entry keeps the last valid color from the preview and disables saving until corrected. Contrast warnings are informational and do not prevent saving. The editor window tracks the application's active theme; only the preview uses the colors from the draft until saved.

## Storage and isolation

- The palette uses the `mm3e-custom-theme-v1` key, with version 1, base theme and colors standardized in the `{ hex: '#RRGGBB', alpha: 0..1 }` format.
- The selection continues in field `theme` of `mm3e-app-preferences`. The additional identifier is `custom`.
- Reloading the page restores the palette and selection. Preferences are local to the browser and source; there is no synchronization of accounts or servers.
- JSON or invalid structures do not prevent the application from opening. Unknown versions and custom selection without a valid palette use Dark Knight as an alternative; missing colors from a valid structure recover the base.
- Writing happens when saving. If the browser blocks storage or runs out of space, the editor reports the failure and keeps the draft to try again. The palette is saved before selection; a failure to persist the selection does not remove a palette that has already been saved.
- The existing action **Clear all local data** continues to remove preferences, including theme. The editor's restore colors buttons do not perform this action.
- Themes do not appear in character sheets, reviews, undo/redo, JSON/JSONL, PDF or Excel. Color customization of PDF documents remains independent.

## Implementation

`features/themes/presetPalettes.ts` contains the original colors of the four themes; `themeModel.ts` defines roles, normalization, validation, derivatives, and contrast. `themeStorage.ts` limits persistence to the palette key. `customThemeStore` keeps the palette saved, while the editor keeps your local draft.

`applyTheme` applies only permitted properties to the document. `main.tsx` does the initial application before rendering, and `useTheme` synchronizes changes. When you return to a ready-made theme, all custom overrides are removed. RGB auxiliary variables, soft states and shadows are calculated from the editable roles. Previously fixed colors use replacements only in the custom theme, with the original values as a fallback in ready-made themes.

The editor loads on demand and reuses Modal's focus management. The mobile menu closes before opening it. When closed, focus returns to the Settings button or mobile menu trigger.

The selector reuses `react-colorful`; `colord` interprets HEX/RGB/HSL. The input notation does not change the persisted format. Explicit alpha is only supported in roles that allow transparency.
