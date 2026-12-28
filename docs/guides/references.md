# References

The tab brings together 16 consultation panels without editing the character. The “During Game” entry shows measurements, turn, damage, and testing degrees. The other categories separate measurements/size, combat, conditions, tests/characteristics and heroic resources. “All Matters” begins with the collected panels.

The search queries all subjects in the regular categories; in Favorites, consults only the marked sections. Accepts names and descriptions in Portuguese or English, ignores accents and requires all words typed. Expanding/collapsing results conserves the search. Each panel indicates the **printed** pages of the book, not the Markdown lines.

## Favorites

Each section has a star in the header, to the right of the book pages. The outlined star adds the section to favorites; the filled one removes it. This button is independent of expanding/collapsing the panel and offers translated label, pressed state, visible focus, and 44 px touch area.

The “Favorites” category appears as the first option only when there is at least one section marked. Reuses tables and calculators from other categories, in catalog order; when you select it, the panels start open. Adding a favorite does not change the current category. The initial opening screen remains at “During Game”, even when there are favorites.

In the Favorites category, the field and count identify the restricted search; a search without matches does not hide the category. Removing a section immediately removes your dashboard and keeps the focus on navigation. When removing the last favorite in that category, the screen returns to “During the game”, clears the search and places the focus on that option; the Favorites category disappears.

The preference is global for the browser, regardless of character and language. Key `mm3e-reference-favorites` contains `{"version":1,"sectionIds":["turn","damage"]}`. Reading validates the format, eliminates duplicates, and ignores unknown IDs. If storage is locked, bookmarks remain available in memory when browsing the app during the session, but are not guaranteed after reloading the page.

## Tables and queries

| Content | Source in Deluxe Hero’s Handbook |
|---|---|
| Imperial and metric measurements, ranks −5 to 30 | 10–11, 347 |
| Modifiers by size rank | 347 |
| Shift and initiative | 235–237 |
| Combat actions | 246–248 |
| Combat maneuvers | 249–251 |
| Damage Resistance and Damage Matrix | 241, 243–244, 346 |
| Attacks, criticals, range, cover and camouflage | 240–246 |
| Basic and combined conditions | 17–19 |
| Degrees, Routine/Opposite Tests, and Team Help | 12–16 |
| Examples of difficulties | 13 |
| PL limits | 24–25 |
| Material resistance | 244 |
| Ability parameters | 107 |
| Hero Points and Extra Effort | 19–21 |

The metric and imperial tables have been transcribed separately: the official values are rounded game scales, not exact physical conversions. Selecting a rank shows mass, time, distance and volume; clicking on a row selects that rank. The field accepts entire ranks with no maximum game limit: above 30, each measure doubles for each rank; below −5, reduces each measurement by half. The summary identifies the extrapolation and maintains the corresponding extreme units. Extreme numbers use scientific notation to avoid infinity or zero by numerical limits. Values −5 to 30 remain published roundings, and the table does not grow indefinitely. The field uses integers accurately representable by JavaScript. For intermediate values, see the next largest measurement. Human size corresponds to **size** rank −2, not Growth/Shrinkage rank. The Metric/Imperial toggle appears in both panels and shares the selection. The choice is saved in `mm3e-reference-measurement-system` and restored when reopening the tab or app. In the first opening, without a saved preference, the default is metric in Portuguese and imperial in English. This initial choice is already saved, even without clicking the toggle; changing the language later does not replace it. The next choices in the toggle update the preference normally. If the browser blocks recording, the toggle continues to work in the session. The rank field accepts the `-` signal and the empty field during typing, without replacing the last valid result; when leaving the field, it normalizes the text. Keyboard arrows and buttons increase/decrease a rank. In the size table, the metric option converts feet/inches to meters/centimeters (1 foot = 0.3048 m), rounding to two decimal places; modifiers do not change. This height conversion is distinct from the rounded metric scale of Measurements.

Degree inquiries receive the **final total** of the test, including penalties. Damage calculation uses DC 15+ rank, with failures of 1–5, 6–10, 11–15, and 16+ points. The matrix plays totals 1–35 versus Damage 1–20; numbers and labels explain results in addition to colors. The damage rank can be −5 to 100; the total can be −100 to 200. The general query accepts DC −100 to 100. These fields do not roll dice or apply conditions; previous results, recovery and exceptions to powers remain relevant.

On cell phones, summaries become blocks with labels. Measurement/matrix tables maintain their own roll and fixed headers, with keyboard access. The array is only mounted when expanding it. The interface uses the semantic colors of the current theme.

## Query sources and criteria

The normative source was the file provided `Mutants & Masterminds 3 - Heros Handbook Deluxe.md`. The new summaries are reference paraphrases, not a full reproduction of the book. Existing condition data is reused; English names along with the translation distinguish terms that share labels in the Portuguese catalog.

Summaries follow the rules of the indicated pages. Examples: Aid grants +5 with **three** degrees; Defend adds 10 to the die when it shows 10 or less; Team Attack adds degrees of **other** hits. Team Test and Team Attack have different procedures. Recover retains the book's standard action classification, but requires the entire turn in the summary. The initiative tiebreaker follows Dodge → Agility → Awareness from the rule on p. 235; the combat example on p. 241 uses a different order and has not been adopted.

Design references consulted:

- [GM’s official Revised Edition Kit](https://greenroninstore.com/products/mutants-masterminds-gamemaster-s-kit-revised-edition): three-panel shield, four query cards, and combat tracker.
- [Presentation of kits by publisher](https://greenronin.com/blog/2015/11/02/ronin-round-table-game-masters-kits-are-coming/): quick access to rules during the game.
- [Official announcement of revised edition](https://greenronin.com/blog/2016/02/08/mm-gms-kit-revised-edition-mm-deluxe-heros-handbook-and-rogues-gallery-tun/).

Categories, search, and collapsible panels are our digital adaptation of this quick query principle. The search covered the publisher's public descriptions, without access to the inside of the shield's commercial PDF.

## Compatibility

The catalog, tables and query fields belong to `features/references`. They do not depend on character sheets/resources stores and do not change exports, history, costs or warnings. Unit and favorite preferences are saved in localStorage's own keys, outside of the character data. The current character schema is 2.3.0, resource library/appendix uses version 2 and draft uses version 1. The query does not require migration or change of calculation revision. The existing preventive backup routine continues following the app version.
