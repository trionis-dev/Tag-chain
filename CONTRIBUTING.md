# Contributing to Tag Chain

**English** | [Українська](CONTRIBUTING.uk.md)

Bug reports, playtest notes, code, tests, translations, art and sound are all welcome. Please follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Licensing of contributions

- The code is open source under the **GNU General Public License v3.0** ([`LICENSE`](LICENSE)): anyone may read, run, modify and share it, and any distributed fork or derivative must stay open under GPL-3.0.
- The look and sound of the game are covered separately by [`ASSETS-LICENSE.md`](ASSETS-LICENSE.md).
- **Contributor License Agreement:** before a pull request can be merged, every author of it accepts [`CLA.md`](CLA.md) by posting the comment given there. You keep the copyright in your work and can use it elsewhere. Code you contribute is open to everyone under GPL-3.0. You also allow the project owner to use your contribution in any way and to license it under any other terms, including commercial and closed-source ones. This permission is permanent and free of charge. If you are under 18, a parent or guardian must accept too.
- Submit only work you have the rights to. Name every third-party source and its licence in the pull request; shipped assets are also listed in [`game/ASSETS.md`](game/ASSETS.md).
- Contributing does not make you an owner or a partner, and does not by itself create any payment. Any other arrangement is agreed in writing, starting from a GitHub issue.

## Finding something to work on

- Issues labelled [`good first issue`](https://github.com/trionis-dev/Tag-chain/labels/good%20first%20issue) or [`help wanted`](https://github.com/trionis-dev/Tag-chain/labels/help%20wanted) are scoped starter tasks.
- Questions and gameplay ideas go to [GitHub Discussions](https://github.com/trionis-dev/Tag-chain/discussions).
- For anything bigger than a small fix, open an issue first so the direction is agreed before you spend time on it. The [roadmap](docs/roadmap.md) shows what is planned.
- To report how a build plays, use the [playtest guide](docs/playtest.md).

## Local setup

Requires Node.js 22.12+ (or 24), npm, and a WebGL 2 browser:

```bash
cd game
npm ci
npm run dev
```

Open the local URL Vite prints. [`game/README.md`](game/README.md) describes the code and how to add content.

## Sending a pull request

1. Fork the repository and create a branch off `main` with a clear name.
2. Keep the change small and focused, one idea per pull request. Follow the [engineering rules](AGENTS.md), and [`game/AGENTS.md`](game/AGENTS.md) for rendering and performance.
3. Run `npm run verify` in `game/`. It covers the type check, build, tests, wording, privacy, image hygiene and static budgets.
4. If the change affects what the player sees, add captures made with `npm run shots`. If it affects rendering cost, run `npm run check:budget` too. Both need Playwright with Chromium.
5. Open a **draft pull request** against `main` and fill in the template: what changed, results, and anything you could not check. If you accept the [CLA](CLA.md), post its acceptance comment.
6. Mark it ready when CI is green.

The maintainer reviews with the [review checklist](docs/review-checklist.md) and decides what is merged. A pull request may be accepted, sent back with changes, or declined.

## Project rules at a glance

- **Deterministic simulation:** a fixed 60 Hz step, with no gameplay difference between quality tiers. Released route sets and recording formats stay compatible.
- **Budgets are hard gates:** do not weaken tests, raise budget limits or skip checks to get a pass.
- **Terminology:** `recording`, `opponent`, `runner`, `chaser`, `chain`, `cash`, `bundle`, `bribe`, `wallet`.
- **Language:** code, commits, pull request texts and technical docs are in English. Issues and discussions may be in Ukrainian or English. A change to `README.md` or this file should also update its Ukrainian version.
- **Strings:** player-facing text lives in the string tables, in Ukrainian and English.
- **Assets:** no real-world brands, logos or emblems (the chaser's blue-yellow sleeve patch is the one exception). Ship textures as WebP or AVIF with metadata stripped, and list them in `game/ASSETS.md`.

## Privacy

Commits become part of the public history. Use your GitHub no-reply address (`ID+username@users.noreply.github.com`); CI rejects other addresses. Keep personal details out of files, screenshots and image metadata.
