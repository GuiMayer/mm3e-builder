# Mutants & Masterminds 3e Character Builder

<p align="center">
  <a href="https://guimayer.github.io/mm3e-builder/"><strong>Open Builder</strong></a> ·
  <a href="docs/README.md">Documentation</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <a href="https://github.com/GuiMayer/mm3e-builder/issues/new">Report a bug</a>
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: GPLv3" src="https://img.shields.io/badge/license-GPLv3-blue?style=flat"></a>
  <a href="CHANGELOG.md"><img alt="Version" src="https://img.shields.io/github/package-json/v/GuiMayer/mm3e-builder?style=flat"></a>
  <a href="https://github.com/GuiMayer/mm3e-builder/actions/workflows/deploy.yml"><img alt="Build status" src="https://img.shields.io/github/actions/workflow/status/GuiMayer/mm3e-builder/deploy.yml?branch=main&amp;style=flat"></a>
  <a href="CONTRIBUTING.md"><img alt="PRs welcome" src="https://img.shields.io/badge/PRs-welcome-brightgreen?style=flat"></a>
</p>

Create and edit Mutants & Masterminds 3e character sheets in your browser. The builder calculates costs, checks Power Level limits and exports sheets to PDF, Excel or JSON. Characters are saved locally without an account.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/readme/desktop.webp">
  <img src="docs/assets/readme/themes.gif" alt="Apollo's sheet in seven theme families" width="100%">
</picture>

[Desktop screenshot](docs/assets/readme/desktop.webp) · [Custom themes](docs/guides/custom-themes.md)

## Power Builder

Select modifiers on the left, edit the current effect in the center and switch between linked and alternate effects on the right.

In Apollo's Solar Arrow, Damage costs 16 PP and Weaken costs 12 PP. Three alternate effects add 3 PP. Adding one rank of Accurate raises the total from 31 to 32 PP. It also triggers a PL 10 warning because the attack bonus (+13) and Damage rank (8) add up to 21, one above the limit.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/assets/readme/power-builder.webp">
  <img src="docs/assets/readme/power-builder.gif" alt="Adding Accurate to Solar Arrow triggers a Power Level warning. Removing it clears the warning. The cursor then selects Weaken, Healing Light and Sun Chariot." width="100%">
</picture>

[Static view](docs/assets/readme/power-builder.webp) · [Modifier rules](docs/guides/power-builder-modifier-policy.md) · [Power library and saved models](docs/guides/power-library.md)

## Sheet review

Select the PP card to review warnings, Power Level limits and costs. Select a section total for an itemized breakdown. Each character has separate validation settings, including independent PP and EP budgets. Warnings let you continue editing.

![Apollo's point costs in the sheet review dialog](docs/assets/readme/audit.webp)

## Mobile

| Character sheet | Power Builder | Character library |
| :---: | :---: | :---: |
| ![Apollo in Comic Page](docs/assets/readme/sheet.webp) | ![Damage and its modifiers](docs/assets/readme/builder.webp) | ![Apollo, Athena and Dionysus](docs/assets/readme/library.webp) |

The interface supports English and Brazilian Portuguese. Version 1.32.0 includes 14 presets across Solid, Glass, Minimalist, Comic, Tactical, Retro and High Contrast.

## At the table

- Roll from an ability, defense, skill or attack and review [roll history](docs/guides/dice-roller.md).
- Look up [conditions, combat actions and measurement ranks](docs/guides/references.md).
- Track session awards in [Campaign Mode](docs/guides/campaign-mode.md).
- Share [equipment, vehicles and headquarters](docs/guides/resources.md) across characters.
- Review [trait modifiers](docs/guides/trait-modifiers.md) and [keyboard navigation](docs/guides/navigation.md).

## Storage and backups

Sheets and resources use `localStorage`. Local [portraits](docs/guides/character-portraits.md) use IndexedDB. Standalone character JSON includes remote portrait URLs but omits local image files. The [sample sheets](docs/examples) load portraits from The Met.

Before clearing browser data or changing devices, export a **Full backup**. It includes sheets, libraries, local portraits, settings and saved rolls. Use selective export to share individual characters. Keep full backups private.

Character files use schema `2.4.0`. File versions are independent of app releases. The importer supports older sheets and can request a review of ambiguous campaign or resource data. Manage optional Cloudflare Web Analytics under **Settings → Privacy**.

## Development

Use Node.js 24. From the repository root, run

```sh
npm ci
npm run dev
```

React and TypeScript render the interface. Zustand manages state. The sheet and exports share [point calculations](src/shared/lib/pointSummary.ts). Zod validates imported data. Vite loads larger export and catalog modules on demand.

<details>
<summary>Tests and production build</summary>

```sh
npm run lint
npm run typecheck
npm test -- --run
npm run build
npm run build:verify
npm run preview
```

[GitHub Actions](.github/workflows/deploy.yml) checks pull requests and deploys successful builds from `main` to GitHub Pages.

</details>

[Architecture](docs/development/ARCHITECTURE_REFINED.md) · [Testing](src/__tests__/README.md) · [Contributing](CONTRIBUTING.md) · [Known issues](docs/PENDENCIAS.md) · [Version history](docs/releases/version-history.md)

## Credits and license

The example portraits use public domain photographs from The Metropolitan Museum of Art. The works are [Head of a marble statue of Apollo](https://www.metmuseum.org/art/collection/search/246995), [Marble head of Athena](https://www.metmuseum.org/art/collection/search/248642) and [Marble head of a god, probably Dionysos](https://www.metmuseum.org/art/collection/search/251347).

The code is licensed under [GNU GPL v3](LICENSE). This noncommercial fan project is unaffiliated with Green Ronin Publishing. Mutants & Masterminds and sourcebook content belong to their respective rights holders. The code license does not grant redistribution rights to those works.

<p align="center">
  <a href="src/__tests__/README.md"><img alt="Tests passed in the published build" src="https://guimayer.github.io/mm3e-builder/tests.svg"></a>
</p>
