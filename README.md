# Tag Chain

**English** | [Українська](README.uk.md)

**A 3D chase game in the browser, set in Ukrainian locations** (Ukrainian: «У квача»).
Run away or chase, then send your run to a friend as a link: they race your **recording** on the same course.

[![CI](https://github.com/trionis-dev/Tag-chain/actions/workflows/ci.yml/badge.svg)](https://github.com/trionis-dev/Tag-chain/actions/workflows/ci.yml)
[![License: GPL-3.0](https://img.shields.io/badge/License-GPL--3.0-blue.svg)](LICENSE)

**[Play in your browser](https://trionis-dev.github.io/Tag-chain/)** on a phone or a computer. No login, no install.

## Screenshots

| Classic look | Comic look, sprint | Comic look, metro | Challenge duel |
| :---: | :---: | :---: | :---: |
| ![Runner heading for a crossing with a car on it](docs/readme/classic-street.jpg) | ![Runner sprinting with speed lines](docs/readme/comic-sprint.jpg) | ![Runner in a violet and blue metro station](docs/readme/comic-metro.jpg) | ![Runner chased beside the blue figure of the challenger](docs/duel/max-comic-run.jpg) |

Captured from the game at phone size, Max quality.

## How to Play

- **Runner:** stay free for 30 minutes of game time. Dodge cars and officers, and collect **bundles** of cash into your **wallet**.
- **Chaser:** get into the runner's lane and touch them. Cars and passers-by get in your way.
- **Bribe:** a caught runner with enough cash pays and runs on. The first bribe is $1,000 and each payment doubles the next. Too little cash ends the run.

| | Phone | Keyboard |
|---|---|---|
| Change lane | swipe sideways | Left / Right or A / D |
| Sprint or lunge (when the ring is green; a lunge also needs the runner right ahead) | swipe up | Up, W or Space |
| Pause | the button at the lower left | Escape or P |

## What's in the Game

The game is in active development: new locations, routes and gameplay features keep being added. The core of the game:

- **Locations with their own character:** each location has its own setting and look, chosen in the menu.
- **A changing course:** every run gets its own route, hour and weather.
- **Async challenges:** a finished run becomes a link with the same course, the same wallet and your **recording** beside the friend who opens it. A caught runner's link lets a friend chase that very run.
- **The chain:** your finished runs are saved in your browser and come back once each as **opponents** when you play the other role. Otherwise scripted opponents play.
- **Daily run:** one course a day, the same for everyone, with a streak.
- **Variety in a run:** sprints and lunges, pickups, obstacles and forks, with the pace rising as the run goes on.
- **Goals and rewards:** goals open new looks in the wardrobe.
- **Made for phones and computers:** several looks and quality levels, Ukrainian and English, music and sound, and a result card to share. It can be added to the home screen and keeps working offline.

The rules are in [docs/concept.md](docs/concept.md), and what comes next is in the [roadmap](docs/roadmap.md) and [docs/next-tasks.md](docs/next-tasks.md).

## Quick Start

Requires Node.js 22.12+ (or 24), npm, and a WebGL 2 browser. All commands run in `game/`.

```bash
git clone https://github.com/trionis-dev/Tag-chain.git
cd Tag-chain/game
npm ci
npm run dev
```

### Verify before a PR

```bash
npm run verify
```

It runs these in order; each also works on its own:

```bash
npm run build                          # tsc --noEmit + vite build
npm test                               # Vitest suite (game/tests/)
npm run check:invariants               # wording and a deterministic simulation
npm run check:privacy                  # commit emails, emails in files, file paths
npm run check:images                   # no image metadata, no duplicate docs images
npm run check:budget -- --static-only  # bundle size + texture memory budgets
```

Full runtime budgets need Playwright Chromium (not a project dependency):

```bash
npm install --no-save playwright@1 && npx playwright install chromium
npm run check:budget                   # static + headless runtime
npm run check:webgl                    # WebGL errors + live GPU memory of a run (after npm run build)
```

Visual changes also need captures of the running game: `npm run shots`. Tools, the code map and extension guides are in [`game/README.md`](game/README.md).

### CI gates (`.github/workflows/ci.yml`)

| Job | Checks |
|-----|--------|
| `scope` | Detects whether code changed |
| `game` | Image hygiene, privacy, type check, tests, report claims, build, static budgets, preview artifact |
| `budget-runtime` | Build + static and headless runtime budgets (Playwright Chromium); started by hand, skipped on pull requests |
| `webgl` | WebGL errors and live GPU memory on every tier and style; started by hand, skipped on pull requests |

`main` is protected: changes arrive by pull request with green CI, and a merge publishes the site. Tests are not weakened and budget limits are not raised to get a pass.

### Reference

- [Challenge links](docs/duel/README.md): link format, checks and duel rules
- [Frame-time benchmark](game/README.md#frame-time-benchmark): `?bench=1`
- [Documentation index](docs/README.md)
- [Engineering rules](AGENTS.md)

## Architecture Map

| Path | Purpose |
|------|---------|
| `game/src/main.ts` | Entry point and game loop wiring |
| `game/src/simulation.ts` | Deterministic 60 Hz gameplay simulation |
| `game/src/recordings.ts`, `playback.ts` | Recording capture and opponent replay (the chain) |
| `game/src/challenge.ts`, `challenge-menu.ts`, `duel.ts`, `card.ts` | Challenge links, their screen in the menu, duels and the result card |
| `game/src/daily.ts` | Daily run and its streak |
| `game/src/render.ts`, `tier.ts`, `look.ts` | Three.js renderer, quality tiers, look contracts |
| `game/src/street.ts`, `world.ts`, `scenery.ts`, `routes.ts` | Route generation and scenery |
| `game/src/ui.ts`, `strings.ts` | HUD/menus and UK/EN strings |
| `game/src/skins/`, `visual/`, `audio/` | Textures, characters, light, the Comic look (`visual/comic.ts`), music and sound |
| `game/tests/` | Vitest tests |
| `game/tools/` | Budget, image/privacy checks, screenshots, asset build |
| `docs/` | [Game rules](docs/concept.md), [roadmap](docs/roadmap.md) and design notes |

## Contributing

Fork the repository, branch off `main` and open a draft pull request with your verification results. [`CONTRIBUTING.md`](CONTRIBUTING.md) has the details; the [Code of Conduct](CODE_OF_CONDUCT.md) applies everywhere in the project.

- Starter tasks: [`good first issue`](https://github.com/trionis-dev/Tag-chain/labels/good%20first%20issue), [`help wanted`](https://github.com/trionis-dev/Tag-chain/labels/help%20wanted)
- Questions and ideas: [GitHub Discussions](https://github.com/trionis-dev/Tag-chain/discussions)
- Vulnerabilities: [`SECURITY.md`](SECURITY.md)

## License

- **Code:** GNU General Public License v3.0, see [`LICENSE`](LICENSE).
- **Original assets, name and logo:** all rights reserved except as stated in [`ASSETS-LICENSE.md`](ASSETS-LICENSE.md). Third-party material keeps its own licence, listed in [`game/ASSETS.md`](game/ASSETS.md).
- **Contributions:** you keep your copyright and accept the [Contributor License Agreement](CLA.md).
