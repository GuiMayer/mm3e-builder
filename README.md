# Mutants & Masterminds 3e Character Builder

[English](#english) | [Português](#português)

<a id="english"></a>
## English

Browser-based character builder for Mutants & Masterminds 3rd Edition. Runs as a
static site, calculates Power Points (PP) and Equipment Points (EP), and stores
everything locally — no accounts, no backend, no setup.

[Open the application](https://guimayer.github.io/mm3e-builder/).
Release notes are in [CHANGELOG.md](CHANGELOG.md); version and commit groups are
in [Version history](docs/releases/version-history.md).

### Features

| Area | What you can do |
| --- | --- |
| **Character creation & sheet** | Start from scratch or from official *Deluxe Hero's Handbook* archetypes ([guide](docs/guides/character-creation.md)); manage abilities (including Absent), defenses, skills, advantages with subtypes, complications, manual attacks, and [trait modifiers](docs/guides/trait-modifiers.md). |
| **Character library & groups** | Switch sheets from the Menu Bar badge or the sticky collapsible tab bar; organize heroes, villains, and NPCs into custom groups across **List** (folders), **Cards** (expandable group cards), and **Library** (poster shelves), with search, sorting, duplication, and drag-and-drop. |
| **[Navigation and accessibility](docs/guides/navigation.md)** | Return to the same place on each sheet, including expanded costs. Resources, the Power Library and References remember your searches until you reload or close the browser tab. Reorder focused character tabs with Alt + Left/Right or use the roster group menu. |
| **Power Builder** | Build Linked powers, Alternate Effects (Arrays), partial modifiers, repeated applications, and Removable discounts with drag-and-drop and [player-controlled diagnostics](docs/guides/power-builder-modifier-policy.md). |
| **Power library & personal models** | Browse ready-made [Power Profiles](docs/guides/power-library.md), reuse powers across your characters, and save, import, or export your own personal power models. |
| **Rules review & cost breakdowns** | Check Power Level caps (including absent-ability rules), PP/EP budgets, and active warnings from the PP card with direct jump links, grouped non-blocking toasts, and expandable cost breakdowns per section and per power. |
| **Resources (Devices, Gear, Vehicles & HQs)** | Create reusable devices, equipment, vehicles, and headquarters with [shared links and automatic PP/EP allocation](docs/guides/resources.md). |
| **Campaign Mode** | Track a [fixed starting budget and session PP ledger](docs/guides/campaign-mode.md) so raising Power Level updates limits without awarding extra points automatically. |
| **Session Dice Roller** | Roll manual `d20` checks or 1-click contextual rolls directly from abilities, defenses, skills, and attacks, with [instant roll toasts and configurable history](docs/guides/dice-roller.md) kept for the session or saved locally in the browser. |
| **Quick rule references** | Look up [conditions, combat actions, and measurement/rank tables](docs/guides/references.md) without leaving the app, with search, metric/imperial switching, and rank extrapolation. |
| **Portraits & themes** | Add [local or remote portraits](docs/guides/character-portraits.md) (with display fit and optional PDF inclusion) and switch between Solid, Dark/Light Glass, Retro, Minimalist, or a [custom saved palette](docs/guides/custom-themes.md). |
| **Exports & backups** | Export compact selectable-text PDFs (or the optional official fillable PDF form), Excel spreadsheets, standalone character JSON, full-Draft JSONL backups, or portable ZIP bundles with local portraits. |
| **Quality of Life (QoL)** | Per-session Undo/Redo (`Ctrl+Z` / `Ctrl+Shift+Z`, including restoring closed tabs), auto-save with unsaved-change indicators, smart non-blocking toast queues, per-character validation rules with defaults for new sheets (including unlimited PP budget), a responsive settings dialog, bilingual EN/PT-BR interface, responsive mobile layout, and 100% local private storage. |

Calculations share canonical modules across the sheet and all exports. Generic
modifier choices stay under player/GM control; effect-specific modifiers keep
their source restriction. Current limits and verified open items are tracked in
[Pending work](docs/PENDENCIAS.md).

### Local development

Use Node.js 24, matching CI.

```sh
npm ci
npm run dev
```

Run the project checks:

```sh
npm run lint
npm run typecheck
npm test -- --run
npm run build
npm run build:verify
```

`npm run preview` serves the production build locally. The GitHub Actions
workflow runs all checks before deployment; pull requests validate without
publishing. Production deployment uses GitHub Pages from `main`.

### Data and compatibility

Characters and Resources persist in `localStorage`. Portrait bytes live in
`IndexedDB`, so a local image does not travel inside standalone character JSON
or Draft JSONL files. Choose to include images in a ZIP when exporting a
character or Draft to carry local portraits across browsers, then use the
matching import action to restore them. Remote portrait URLs and optional fit
settings travel with the character. Character groups (`mm3e-character-groups-v1`)
and personal power models use separate browser storage; character and Draft
exports do not include the personal model library. Export backups before
clearing site data or switching browsers.

Current character JSON uses schema `2.3.0` and accepts historical `1.0.0`,
`2.0.0`, `2.1.0`, and `2.2.0`. Resource library/appendix uses version `2`;
Draft JSONL uses version `1`. Application versions and data-schema versions are
independent. Migrations keep original-data backups and prompt for review on
ambiguous campaign or resource choices. See the
[architecture](docs/development/ARCHITECTURE_REFINED.md) and feature guides
for details and limits.

### Documentation and contributions

Start with the [documentation index](docs/README.md),
[contribution guide](CONTRIBUTING.md), and [test guide](src/__tests__/README.md).
The stack uses React, TypeScript, Vite, Zustand, Zod, i18next, dnd-kit,
Floating UI, jsPDF, pdf-lib, and ExcelJS. Heavy export and catalog dependencies
load on demand.

The code is licensed under [GNU GPL v3](LICENSE). This is a noncommercial fan
project, unaffiliated with Green Ronin Publishing. Mutants & Masterminds and
source-book content belong to their respective rights holders; the code license
does not grant redistribution rights to those works.

<a id="português"></a>
## Português

Construtor de personagens de Mutants & Masterminds 3ª edição executado direto
no navegador. Funciona como site estático, calcula Pontos de Poder (PP) e Pontos
de Equipamento (EP) e salva tudo localmente — sem conta, sem backend e sem
configuração.

[Abrir o aplicativo](https://guimayer.github.io/mm3e-builder/).
As notas de versão estão em [CHANGELOG.md](CHANGELOG.md); os grupos de versões
e commits estão no [Histórico de versões](docs/releases/version-history.md).

### Funcionalidades

| Área | O que você faz na prática |
| --- | --- |
| **Criação e ficha completa** | Comece do zero ou a partir de arquétipos oficiais do *Deluxe Hero's Handbook* ([guia](docs/guides/character-creation.md)); gerencie habilidades (incluindo Ausentes), defesas, perícias, vantagens com subtipos, complicações, ataques manuais e [modificadores de traços](docs/guides/trait-modifiers.md). |
| **Biblioteca de personagens e grupos** | Troque de ficha pelo badge na barra superior ou pela barra retrátil fixa; organize heróis, vilões e NPCs em grupos personalizados nos modos **Lista** (pastas), **Cards** (grupos expansíveis) e **Biblioteca** (estantes com retratos), com busca, ordenação, duplicação e arrastar-e-soltar. |
| **[Navegação e acessibilidade](docs/guides/navigation.md)** | Retome cada ficha no ponto em que parou, com os custos expandidos. Recursos, Biblioteca e Referências lembram suas buscas até você recarregar ou fechar a aba do navegador. Para reordenar personagens, use Alt + seta esquerda/direita com foco na aba ou abra o menu de grupo da coleção. |
| **Power Builder** | Monte poderes vinculados (*Linked*), efeitos alternativos (*Arrays*), modificadores parciais, aplicações repetidas e descontos de Removível com arrastar-e-soltar e [diagnósticos sob controle do jogador](docs/guides/power-builder-modifier-policy.md). |
| **Biblioteca de poderes e modelos** | Explore [Power Profiles](docs/guides/power-library.md) prontos, reutilize poderes entre seus personagens e salve, importe ou exporte seus próprios modelos pessoais. |
| **Revisão de regras e custos** | Confira limites de NP (incluindo regras de habilidades ausentes), orçamento de PP/EP e avisos ativos no cartão de PP com atalhos diretos, notificações agrupadas não-intrusivas e detalhamento expansível de custos por seção e por poder. |
| **Recursos (Dispositivos, Equip., Veículos e QGs)** | Crie dispositivos, equipamentos, veículos e bases reutilizáveis com [vínculos compartilhados e cálculo automático de PP/EP](docs/guides/resources.md). |
| **Modo Campanha** | Controle [orçamento inicial fixo e registro de PP por sessão](docs/guides/campaign-mode.md), permitindo subir o NP sem conceder pontos extras automaticamente. |
| **Rolador de dados** | Role `d20` manuais ou testes contextuais em 1 clique direto das habilidades, defesas, perícias e ataques, com [notificações imediatas e histórico configurável](docs/guides/dice-roller.md) por sessão ou salvo no navegador. |
| **Referências rápidas** | Consulte [condições, ações de combate e tabela de medidas/graduações](docs/guides/references.md) sem sair do app, com busca, alternância métrico/imperial e extrapolação de graduações. |
| **Retratos e temas** | Adicione [retratos locais ou por URL](docs/guides/character-portraits.md) (com enquadramento e inclusão opcional no PDF) e personalize o visual entre Solid, Dark/Light Glass, Retro, Minimalist ou [paleta própria](docs/guides/custom-themes.md). |
| **Exportações e backups** | Exporte PDF compacto com texto selecionável (ou o formulário PDF oficial opcional), planilhas Excel, JSON individual, backup JSONL completo ou pacote ZIP portável com retratos locais. |
| **Qualidade de vida (QoL)** | Desfazer/Refazer por sessão (`Ctrl+Z` / `Ctrl+Shift+Z`, inclusive restaurando abas fechadas), salvamento automático com indicador de alterações não salvas, fila inteligente de notificações não-intrusivas, regras de validação por personagem com padrões para novas fichas (como orçamento ilimitado de PP), configurações em modal responsivo, interface bilíngue EN/PT-BR, layout responsivo para celular e armazenamento 100% local e privado. |

Os cálculos compartilham módulos canônicos entre a ficha e todas as
exportações. Extras e flaws genéricos ficam a critério do jogador/narrador;
modificadores específicos continuam restritos ao próprio efeito. Os limites
atuais e o trabalho aberto estão em [Pendências](docs/PENDENCIAS.md).

### Desenvolvimento local

Use Node.js 24, alinhado ao CI.

```sh
npm ci
npm run dev
```

Execute as verificações do projeto:

```sh
npm run lint
npm run typecheck
npm test -- --run
npm run build
npm run build:verify
```

`npm run preview` serve o build de produção localmente. O workflow do GitHub
Actions executa todas as verificações antes da publicação; pull requests
validam sem publicar. O deploy de produção usa GitHub Pages a partir da `main`.

### Dados e compatibilidade

Fichas e recursos persistem em `localStorage`. Os bytes dos retratos ficam em
`IndexedDB`, portanto uma imagem local não acompanha arquivos JSON individuais
ou backups JSONL isolados. Ao exportar uma ficha ou rascunho, marque a inclusão
de imagens em ZIP para transportar retratos locais entre navegadores e use a
ação de importação correspondente para restaurá-los. URLs remotas e ajustes de
enquadramento acompanham a ficha. Grupos de personagens
(`mm3e-character-groups-v1`) e modelos pessoais de poderes usam armazenamento
separado no navegador; exportações de fichas e rascunhos não incluem a
biblioteca de modelos pessoais. Exporte backups antes de limpar os dados do
site ou trocar de navegador.

O JSON de ficha atual usa o schema `2.3.0` e aceita os formatos históricos
`1.0.0`, `2.0.0`, `2.1.0` e `2.2.0`. A biblioteca/apêndice de recursos usa a
versão `2`; o rascunho JSONL usa a versão `1`. Versões do aplicativo e versões
de schema são independentes. Migrações preservam backups dos dados originais e
solicitam revisão para escolhas ambíguas de campanha ou recursos. Consulte a
[arquitetura](docs/development/ARCHITECTURE_REFINED.md) e os guias de cada
recurso para detalhes e limites.

### Documentação e contribuições

Comece pelo [índice de documentação](docs/README.md), pelo
[guia de contribuição](CONTRIBUTING.md) e pelo
[guia de testes](src/__tests__/README.md). A stack usa React, TypeScript, Vite,
Zustand, Zod, i18next, dnd-kit, Floating UI, jsPDF, pdf-lib e ExcelJS.
Dependências pesadas de exportação e catálogo são carregadas sob demanda.

O código é licenciado sob [GNU GPL v3](LICENSE). Este é um projeto de fã, sem
fins comerciais ou vínculo com a Green Ronin Publishing. Mutants & Masterminds e
o conteúdo dos livros pertencem aos seus respectivos titulares; a licença do
código não concede direitos de redistribuição dessas obras.
