# Documentation

## Organization

| Location | Content |
| --- | --- |
| `development/` | Library architecture, calculation contracts and authoring rules |
| `guides/` | Feature guides and their current behaviors |
| `releases/` | Version history and commit grouping |
| `sources/` | Local rulebook references |
| [Pending work](PENDENCIAS.md) | Open work and planning decisions, centered at the root |

## Development

| Document | Scope |
| --- | --- |
| [README](../README.md) | Product, local development and persistence |
| [Architecture](development/ARCHITECTURE_REFINED.md) | Module limits, data flows and compatibility |
| [Field reference](../MM3E_CHARACTER_SHEET_REFERENCE.md) | Mapping the character sheet to the current template |
| [Calculation rules](development/REGRAS_CALCULO_MM3E.md) | Prices, rounding, contexts and canonical summary |
| [Library Rules](development/power-library-rules.md) | Authorship of recipes, editorial differences and legacy definitions |
| [Contributing](../CONTRIBUTING.md) | Code, data, translations and review |
| [Tests](../src/__tests__/README.md) | Execution, regressions and export checks |
| [Pending work](PENDENCIAS.md) | Active backlog, limitations and open decisions |

## Features

| Guide | Scope |
| --- | --- |
| [Navigation and accessibility](guides/navigation.md) | Context by character sheet, queries, keyboard and touch |
| [Character creation](guides/character-creation.md) | clean character sheet, archetypes, choices, preview and compatibility |
| [Modifier policy](guides/power-builder-modifier-policy.md) | Origin, repeated applications, diagnostics and saving |
| [Power library](guides/power-library.md) | Catalog, local powers, personal templates, rank and backup policies |
| [Resources](guides/resources.md) | PP/EP, links, Builder context, review and recovery |
| [Campaign](guides/campaign-mode.md) | Fixed base, history, migration and backups |
| [References](guides/references.md) | Sources, search, tables and measurement preferences |
| [Portraits](guides/character-portraits.md) | URL, local files, framing and export |
| [Trait modifiers](guides/trait-modifiers.md) | Circumstances, Enhancements, Targets, Usage, and Compatibility |
| [Dice roller](guides/dice-roller.md) | Contextual bonuses and temporary history |
| [Themes](guides/custom-themes.md) | Custom Palette, Color Notations, and Persistence |
| [Usage statistics](guides/usage-statistics.md) | Cloudflare Web Analytics, Location Preference, and Production Setup |

## Versions and sources

[CHANGELOG.md](../CHANGELOG.md) maintains release notes; [Version history](releases/version-history.md) groups commits and distinguishes publication tags. Work still open belongs only to Pending; remove completed items and update the current behavior guide.

Local documents in `sources/`, ignored by Git, are query sources for rules, subject to the rights of the holders. They are not implementation plans or specifications of the application's JSON format.
