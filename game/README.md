# Tag Chain: game code

[English](README.md) | [Українська](README.uk.md)

The browser game, written in TypeScript with three.js and built with Vite. For what the game is, see the [project README](../README.md); for the rules, see the [concept](../docs/concept.md).

## Run and build

Requires Node.js 22.12+ (or 24), npm and a WebGL 2 browser. From this folder:

```bash
npm ci
npm run dev      # development server; open the URL Vite prints
npm test         # Vitest
npm run build    # strict type check and static build in dist/
npm run verify   # all checks that need no browser
```

The build is served below `/Tag-chain/` (GitHub Pages). For another host or path set `BASE`, for example `BASE=./ npm run build`. three.js is the only runtime dependency.

## Tools

The commands used most. [`tools/README.md`](tools/README.md) lists every script, what it needs and where it writes.

Tools marked * need Playwright with Chromium, which is not a project dependency: `npm install --no-save playwright@1 && npx playwright install chromium`.

| Command | Purpose |
|---|---|
| `npm run check:budget` * | Size, texture and scene budgets on `dist/`, then 50 completed runs per tier. `-- --static-only` skips the browser part, `--style comic` and `--dawn` measure the Comic look and the end of a 30-minute run. Frame times are informational |
| `npm run budget` * | The same checks with frame-time limits enforced |
| `npm run check:webgl` * | WebGL errors and live GPU memory of a run on every tier and look |
| `npm run check:invariants` | Terminology and a deterministic simulation |
| `npm run check:privacy`, `npm run check:images` | Email addresses and file paths; image metadata and duplicates |
| `npm run balance -- --curve city-26` | Bot runs over the 30 minutes of a route set. `-- --all` prints per-seed data of the fixed sample |
| `npm run shots -- <outDir> <tiers>` * | Screenshots of the built game. More modes are described at the top of `tools/shots.mjs` |
| `npm run assets` * | Regenerates the street and character textures. `node tools/make-lviv.mjs` does the same for Lviv |

Run `npm run build` before the tools that read `dist/`: budgets, WebGL and screenshots.

## Page parameters

| Parameter | Effect |
|---|---|
| `?tier=auto`, `lite`, `medium` or `max` | Quality for this page load |
| `?perf=1` | Frame-time panel, see [phone measurements](../docs/visual/perf/README.md) |
| `?bench=1` | Frame-time benchmark, see below |
| `?debug` | Hooks for the tools; `&set=<id>` plays a given route set |
| `?challenge=<seed>` | Starts a street at once. Challenge links add more fields, see [duels](../docs/duel/README.md) |

A seed in `?challenge=` is a number from 1 to 999999. In seed-only links, 3, 5, 8, 27 and 56 are reserved for the scripted opponents. The role is runner unless `&role=chaser` is given.

### Frame-time benchmark

Open `?bench=1` for Medium, or add `&tier=lite` or `&tier=max`. After warm-up, keep the page visible for 12 seconds; hiding the tab restarts the sample. The renderer follows two precomputed bots on `city-8` with seed 50, so no input or saved run is needed.

The result is one JSON line in the console and `window.__TAG_BENCH`, with `frames`, `avgMs`, `p1LowMs`, `minMs`, `maxMs`, `seed` and `tier`. `p1LowMs` is the 99th percentile of frame times; `1000 / p1LowMs` gives the 1% low in frames per second.

`npm run build && node tools/bench.mjs` runs it for Lite and Max in headless Chromium.

## Routes

A course is a sequence of 108 m sections derived from a seed. Section types are registered in `src/routes.ts`. A **route set** (`city-1` to `city-27`) fixes the types, weights and rules used to generate and play a course. New runs use `city-26` and the daily run uses `city-27`, which holds the same data.

Released sets are frozen, because a recording or a challenge link replays on the set it names. To change generation, physics or balance, register a new set and point `current` and `dailySet` at it.

## Quality tiers

| Tier | Content |
|---|---|
| Lite | Flat materials and simple figures, no texture downloads |
| Medium | Photo textures and modelled people |
| Max | Normal maps, larger textures, more people and street furniture, multisampling |

A player who has chosen nothing starts on Max and Classic. Auto also starts on Max, but on Lite with data saving on, a 2g connection, software rendering, under 3 GB of reported memory, or four or fewer cores.

Quality goes down when 40 percent of frames take over 20 ms for three seconds, when 10 percent do for ten seconds, or on a memory warning. It does not go back up in that session. A Max chosen by hand can drop to Medium; the default Max and Auto can drop to Lite. The simulation never sees the tier.

## Code map

| Path | Purpose |
|---|---|
| `src/main.ts` | Menu, run, fixed-step loop and teardown |
| `src/simulation.ts`, `config.ts` | The rules as a pure 60 Hz step, and their values |
| `src/routes.ts`, `world.ts`, `hazards.ts` | Route sets, obstacles, traffic and street extras |
| `src/recordings.ts`, `wire.ts`, `playback.ts` | Recordings, storage, their encoding and version 2 playback |
| `src/bot.ts` | Autopilot |
| `src/challenge.ts`, `duel.ts`, `card.ts`, `daily.ts` | Challenge links, duels, the result card and the daily run |
| `src/goals.ts`, `wear.ts`, `wardrobe.ts` | Goals and the clothes they open |
| `src/content.ts`, `registry.ts` | Registered content: characters, cosmetics, themes, obstacles, music |
| `src/render.ts`, `scenery.ts`, `crowd.ts` | Renderer, street geometry, people and vehicles |
| `src/visual/`, `src/skins/`, `src/cities/` | Light, models, looks, textures and city streets |
| `src/tier.ts`, `photo.ts`, `look.ts` | Quality tiers and texture loading |
| `src/ui.ts`, `strings.ts`, `lang.ts`, `input.ts` | HUD, menus, both languages (the chosen one is kept) and controls |
| `src/audio/` | Music and sound effects |
| `src/offline.ts`, `src/sw/` | Offline cache |

Every export and public member has a JSDoc comment; a test enforces it. The rules for rendering and performance work are in [`AGENTS.md`](AGENTS.md), and assets with their sources and licences in [`ASSETS.md`](ASSETS.md).

## Recording contract

- **Inputs only.** A recording holds the seed, the route set, the start wallet, the author's role, city and cosmetics, and the inputs with their ticks. The same recordings on the same seed give the same run.
- **Actions.** `L` and `R` change lane. `S` is the sprint or lunge, accepted from rules 9 on (`city-9`, `city-11` and later). `J` is legacy and ignored. Actions on one tick keep their order.
- **Versions.** Version 4 belongs to sets with rules 9, version 3 to other sets, and version 2 predates sets. A version that does not match its set is rejected.
- **Encoding.** Inputs are stored as base64 of unsigned varints: the low two bits are the action, the rest is the tick delta. Memory holds plain pairs.
- **Course revision.** `course` carries `courseRevision` from `src/world.ts`. Recordings from another revision are skipped, not deleted. Raise it whenever an existing course would change.
- **Validation.** Every stored or received recording passes `validate()`. Records that fail, or that come from a newer version, are skipped but kept.
- **Storage.** `LocalRecordingStore` appends to `tag-chain.v3` in the browser's local storage and notes used opponents in `tag-chain.v3.used`. A failed save is reported on the result screen.
- **Matchmaking.** The store returns an opponent in the other role on the current set: first an own recording on a street this role has not run, then a scripted one, then a new street.

## Add a cosmetic

1. Export a typed Cosmetic, with a one-line JSDoc comment, from a definition file such as `game/src/berry.ts` with `{ id: 'berry', slot: 'cap', tint: 0xb12c82 }`.
2. Import it in `game/src/content.ts` and register once with `content.cosmetics.register(berry)`.
3. Equip it through `defaults.cap = 'berry'` after registration, or set the cap ID on a new recording before load. Keep old IDs registered: saved recordings name them.

To make it a reward, give the cosmetic a `role`, add a goal in `game/src/goals.ts` and name both in `game/src/goal-strings.ts`. `game/src/cobalt.ts`, the blue cap, is a whole example: its goal is `near-15`.

## Add a city map theme

1. Export a MapTheme, with a one-line JSDoc comment, in a new definition file such as `game/src/odesa.ts`. Give it unique id and cityId values, a `name` in every language (`{ uk: 'Одеса', en: 'Odesa' }`), a palette, nonempty building colours and supported props. A theme changes art only, never the course.
2. Import the definition in `game/src/content.ts` and call `content.themes.register(odesa)`. The menu then lists the city.
3. To make it the default city, add `home.theme = 'odesa-day'` after that line. A city the player has chosen in the menu still wins.

A city can also have streets and landmarks of its own through the theme's `city` field; `game/src/cities/lviv.ts` is the example.

## Add a city skin (photo look)

1. Add the city's MapTheme as in the guide above (lite always works with it).
2. Paint or add its images, following `game/tools/make-lviv.mjs` and `game/tools/paint/lviv.js`. Record each image in `game/ASSETS.md` and add its name to `cityImages` in `game/tools/budget.mjs`.
3. Add `game/src/skins/odesa.ts` exporting `load(): Promise<StreetLook>` with a one-line JSDoc comment. The simplest start is a copy of `game/src/skins/lviv.ts`.
4. In the theme definition add `photo: () => import('./skins/odesa').then((m) => m.load())`. It is downloaded only on Medium and Max. Run `npm run build && npm run check:budget`.

Officers, pedestrians and bundles are registered with stable IDs in `game/src/content.ts` and do not depend on the city.

## Swap in a remote store

1. Implement RecordingStore in `game/src/remote.ts`. Implement async save, list and pickOpponent with the same signatures, and give the class and each public member a JSDoc comment. Return the opposite role. When the remote list has none, fall back to `scriptedRecordings()` from `game/src/recordings.ts`.
2. Pass every incoming item through `validate()` from `game/src/recordings.ts`, which checks the shape and the version; skip items it rejects. Preserve input order, author metadata and seed.
3. In `game/src/main.ts` import RemoteRecordingStore and replace the single store initializer. No changes to simulation, camera or UI are needed.
