# Tag Chain · Доганялки / У квача

Use Node.js 22.12+ or 24, npm and a WebGL 2 browser. From the directory containing the extracted project, run

    cd game
    npm install
    npm run dev

Open the URL Vite prints. Run `npm test` for Vitest or `npm run build` for strict type checking and static production output. Only three.js ships as a runtime dependency.

The build is served below `/Tag-chain/` (GitHub Pages). For another host or path set `BASE`, for example `BASE=./ npm run build`. `npm run budget` checks the size, texture and scene budgets on `dist/` (its runtime part needs Playwright with Chromium; `-- --static-only` skips it). `npm run assets` regenerates the photo textures and `npm run shots` writes screenshots to `docs/v3/`; both need Playwright too.

Look reference set (for before/after art changes): after `npm run build`, `node tools/shots.mjs <dir> medium look` captures runner, chaser, a crossing car, the van, the crowd and each of the seven places at 390 by 780 at 2x, from a fixed seed and fixed ticks (`lite,medium,max` for every tier). `node tools/compare.mjs <beforeDir> <afterDir> [sheet.jpg]` writes a side-by-side contact sheet and prints the SHA-256 of every image, flagging duplicates. The committed baseline is `docs/perf/look-baseline/`.

Phone telemetry: add `?stats` to the URL (for example `https://trionis-dev.github.io/Tag-chain/?stats`) to show tier, fps, frame time p50/p95 and dropped frames over the last 5 s, draw calls, triangles, JS heap (Chromium only), pixel ratio, viewport and browser family. "Copy report" copies a short text report to the clipboard; nothing is sent anywhere. Without `?stats` the overlay code is not even downloaded.

## Play

Choose Runner to escape until the 30-minute cap or Chaser to tag the runner. Switch lanes with left/right arrows, A/D, or a sideways swipe. Watch the officer's lean and amber chevron before a sidestep. A hit costs 3 m. Pedestrians sometimes swing a bag, clearing a lane for both players for 3 seconds.

The runner can collect $100 bundles at least 132 m apart. On the first touch, a runner with $1,000 automatically pays the chaser, gains two seconds of immunity and sets the chaser back by 1.5 seconds of travel. Each payment doubles the next price. Insufficient funds end the run. The local wallet carries over, while the price resets. A touch requires matching lanes and a gap below 1.15 m or a same-tick crossing.

Both roles see an eased 1.6 s orbit for close passes, payments, pedestrian help and the result. Events share five seconds of cooldown. A final turn can bypass that cooldown. Reduce camera motion disables turns and time scaling.

Run `npm run balance -- --all` for per-seed data. After building, `npm run orbit` uses Playwright and Chromium like the budget tool. It records both roles and captures four views under `docs/v3/`. See [the report](../docs/v3/report.md).

## Routes and quality

Each 108 m section announces its successor 24 m ahead. The first release set alternates two weighted groups to avoid repeats and consecutive bends. Street and Crossing share one group, Pavement and Turn the other. The path bends over 72 m. To add a segment, define its policy in a module, register it in routes.ts and include it in a new versioned weight table. Keep city-1 and v2 generation frozen.

Auto starts at Medium. Software rendering, low memory, four or fewer cores, data saving or a weak connection favour Lite. The first menu paints in flat colour before downloads. Promotion requires 8 Mbit/s measured throughput, at least 6 GB reported memory and 114 of 120 intervals below 14 ms. Ten percent above 20 ms over three seconds or a pressure signal lowers quality for the next run and blocks further automatic promotion this session. A stored good tier is informational. Every session measures again.

Manual Lite, Medium and Max are stored locally. Lite uses flat materials and shared character rigs. Medium adds portraits, cloth, the skyline and surface atlases. Max fetches normals at the menu or between runs, draws more people and street furniture and extends visibility. A pressure guard can lower manual Max. Select it again to override. The simulation has no tier input.

The budget tool times Chromium at 390 by 780, samples sections in an accelerated full-length run, then checks 50 completed matches per tier. Memory includes collected JS heap, backing storage, estimated texture copies and 32 MiB for buffers and compositor. It cannot measure physical GPU allocations. Install Playwright separately with Chromium available to Node for the browser checks.

## Code map

- `game/src/main.ts` owns the run, recording store, fixed-step accumulator and teardown.
- `game/src/simulation.ts` generates a seeded course and returns the next state with ordered event dispatches. Each actor has an independent item cursor. The public step copies actor state and reuses a three-section route cache.
- `game/src/types.ts` defines events and the v2 and v3 contracts. `game/src/recordings.ts` resolves content, builds five scripted recordings, reads ordered action pairs and implements storage.
- `game/src/config.ts` contains gameplay tunables. Preserve v2 physics, content IDs, course generation and action semantics for reproducibility.
- `game/src/render.ts`, `game/src/skins/people.ts` and `game/src/scenery.ts` own graphics. Head, torso, feet and fx slots belong to each character. Flee-react and win-dance currently use run motion.
- `game/src/tier.ts` detects and stores the tier; `game/src/photo.ts` loads a theme's and both characters' photo looks and tracks download progress; `game/src/look.ts` holds the look contracts. `game/src/skins/` contains the Kyiv photo look (`kyiv.ts`, `../scenery.ts`, `atmosphere.ts`), the photo characters (`people.ts`, `poses.ts`), texture loading and mesh helpers (`kit.ts`), the atlas layout (`layout.json`) and the generated images (`assets/`, see `game/ASSETS.md`). `game/tools/` holds the texture painter, budget and screenshot scripts.
- `game/src/camera.ts` and `game/src/ui.ts` subscribe to the run bus. Input and translated strings are separate.
- `game/tests/game.test.ts` exercises both roles, simulation, storage, content resolution and camera timing. `game/tests/patch.test.ts` holds the patch-v1 regression tests, including a check that every export and public member has JSDoc.

## Recording contract

The store takes the local role and returns an opposite-role recording. It prefers unused player recordings, then nearest rating, then newest. If none exist it rotates scripted recordings. Local records are append-only under `tag-chain.v3`, with used indices in `tag-chain.v3.used`. Records that fail `validate()` (corrupt or from a newer version) are skipped but kept. Storage is per browser origin and subject to quota. A failed save is reported on the result screen.

Tick zero is the first step. L and R change lane. Legacy J and S are parsed and ignored. Equal-tick actions keep insertion order. After the final action the opponent continues without new inputs. The result is the winning role. Depth zero identifies a scripted recording. A new recording carries the course seed, the author's own city, theme and cosmetic IDs. The opponent selects the current street. The course depends only on the seed, so a recording replays the same in any city. Kyiv is the only included city.

Version 3 stores setId and a base64 string of unsigned varints. The low two bits encode the action and the remaining bits encode the tick delta. The in-memory API retains ordered pairs. A recorded catch ends a new match if no earlier catch has occurred. The runner wins at 108,000 ticks. Use LocalRecordingStore.legacy() and playback(runner, chaser) for compatible v2 pairs from tag-chain.v2. New matchmaking uses v3.

Version 2 adds startWallet. The local author starts from `tag-chain.wallet.v2`, the opponent from its recording. The same pair of recordings on the same seed reproduces the same transfers. The store leaves v1 keys untouched and rejects v1 data in v2. For future versions, use an explicit version branch and version the simulation if rules change. Recordings also carry `course`, the course generator revision (`courseRevision` in `world.ts`, now 2). Stored recordings from another revision (none means 1) are skipped, not deleted, because their inputs would replay on a different course. Bump it whenever `generate()` changes.

## Add a cosmetic

1. Export a typed Cosmetic, with a one-line JSDoc comment, from a definition file such as `game/src/berry.ts` with `{ id: 'berry', slot: 'cap', tint: 0xb12c82 }`.
2. Import it in `game/src/content.ts` and register once with `content.cosmetics.register(berry)`.
3. Equip it through `defaults.cap = 'berry'` after registration or set the cap ID on a new recording before load. Keep old IDs registered.

## Add a city map theme

1. Export a MapTheme, with a one-line JSDoc comment, in a new definition file such as `game/src/lviv.ts`. Give it unique id and cityId values, a `name` in every language (`{ uk: 'Львів', en: 'Lviv' }`), a palette, nonempty building colours and supported props. A theme changes art only, never the course.
2. Import the definition in `game/src/content.ts` and call `content.themes.register(lviv)`.
3. To make it the local player's city, add `home.theme = 'lviv-day'` after that line in `game/src/content.ts`. New recordings then carry it, and the menu shows its name. Switch roles to see the author's theme.

## Add a city skin (photo look)

1. Add the city's MapTheme as in the guide above (lite always works with it).
2. Paint or add its images: copy the Kyiv painters in `game/tools/paint/street.js` to new painter names (or replace their output with CC0 photos, recorded in `game/ASSETS.md`), add the names to the `jobs` list in `game/tools/make-assets.mjs` and the `themeImages` list in `game/tools/budget.mjs`, then run `npm run assets`.
3. Add `game/src/skins/lviv.ts` exporting `load(): Promise<StreetLook>` (with a one-line JSDoc comment); the simplest start is a copy of `skins/kyiv.ts` that loads your image names.
4. In the theme definition add `photo: () => import('./skins/lviv').then((m) => m.load())`. It is downloaded only on the photo tiers; run `npm run build && npm run budget`.

Register officers, pedestrians and bundles with stable IDs in content.ts. The shared course and crowd are independent of street art. Keep authored maps compatible with the same seeded schedule.

## Swap in a remote store

1. Implement RecordingStore in `game/src/remote.ts`. Implement async save, list and pickOpponent with the same signatures, and give the class and each public member a JSDoc comment. Return the opposite role. When the remote list has none, fall back to `scriptedRecordings()` from `game/src/recordings.ts`.
2. Pass every incoming item through `validate()` from `game/src/recordings.ts`, which checks the shape and migrates supported versions; skip items it rejects. Preserve input order, author metadata and seed.
3. In `game/src/main.ts` import RemoteRecordingStore and replace the single store initializer. No changes to simulation, camera or UI are needed.
