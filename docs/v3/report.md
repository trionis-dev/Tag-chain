# Gameplay v3 · Step 3 · Draft
**Still blocked on Medium and Max p95 frame time, measured only in headless SwiftShader (not a phone). No limit relaxed.**
## Earlier claims that were false (corrected here)
- "Plinth removed by omitting white base boxes": only comments were added. The plinth was the two touching 0.34 m shoe boxes of officers and pedestrians (white trainers). Fixed in `game/src/crowd.ts`.
- "500 seeds city-2: street 1476 ...": `tools/balance.mjs` used the default set (city-1) and never measured city-2.
- "42/42 tests" after the city-2 switch: two tests failed (fixed below).
## Changes
- Tests: `Route` needs an explicit set; new runs and scripted recordings use `routes.current` (`game/src/routes.ts`). Changed tests: the 30-minute test builds its course from the recording's set (it used city-1 while the recording said city-2); the scripted-set check compares with `current` (bots start chains, so they must be on the newest set). Nothing weakened.
- Frozen sets: fixture pairs `game/tests/fixtures/city-1.json` (recorded with the step 1 code, 5937783), `city-2.json` (step 2 code, 7bba747), `city-3.json`; each replays to its stored state (`tests/routes.test.ts`).
- New set city-3 (all seven types, `config.route.weights3`): no type repeats, every ordered pair can meet. Courtyard: parked cars never move; an officer waits behind each and steps out with the lean warning 0.75 s before the runner. Park: wider lanes, fewer officer rows, more grandmothers, more cash than pavement. Crossing: cars in timed gaps. Underpass: stairs slow runner and chaser in the simulation. One test per rule, plus a 500-seed test: all 42 ordered pairs, lane and path jump < 1 cm at checked boundaries.
- People: `docs/v3/decision.md` (option B). Lit relief heads; the portrait fades into its own cheek tone (no cut-out edge); flat face plane and sphere eyes removed (`skins/anatomy.ts`, `skins/people.ts`, `crowd.ts`).
- Route looks: courtyard, park, underpass use their own photographic sheets (512² WebP, `game/ASSETS.md`): courtyard gate, walls and laundry; park pillars, lawn, hedge; underpass portals, stairs, tiled walls and ceiling (`game/src/scenery.ts`). Fixed a page error: parked cars were drawn as people.
## Screenshots (real captures by `game/tools/shots.mjs`, 390 × 780 at 2x, headless Chromium SwiftShader)
- Every type, all three tiers: `docs/v3/routes/{lite,medium,max}-<type>.jpg`; underpass orbit `docs/v3/routes/underpass-orbit-*.jpg`; bend orbit `docs/v3/bend-*.jpg`; menus `docs/v3/*-menu.jpg`.
- Transitions (medium): `docs/v3/routes/transitions/`, the 36 of 42 ordered pairs met in the captured 90 sections; the other 6 are covered by the test only.
- Runner and chaser poses: `docs/v3/characters/`. Officers, grandmothers and women appear in route captures only; no close-up per person type.
## One verification pass
npm ci, `tsc --noEmit`, Vitest 50/50, build passed. `npm run budget` exited 1 on the two frame checks only.
| Tier | Calls (peak) | Triangles (peak) | p95 frame, SwiftShader | Est. JS+GPU |
|---|---:|---:|---:|---:|
| Lite | 11 | 12,574 | within limit | 42.0 MiB |
| Medium | 21 | 13,412 | **27.3 ms** (limit 16.7) | 117.3 MiB |
| Max | 21 | 18,596 | **49.3 ms** (limit 16.7) | 117.4 MiB |
Critical path 152.3 KB gzip; theme 709.8 KB; characters 245.8 KB (< 400); first photo frame 1,107.9 KB; site 1,841.2 KB. Route sheets: shops 33.8, junction 39.0, courtyard 44.5, park 68.4, underpass 27.0 KB (limit 80 each). Retained growth over 50 runs: 482 / 735 / 421 KB.
`node tools/balance.mjs` (city-3, 500 seeds): 42/42 ordered pairs, rarest 1,861; street 17,238, other types 12,371 to 12,556; average player median 108 s (mean 345 s); expert median 1,399 s; clean 40 s windows 2 to 3 bundles; first bribe after 4 windows; $1,000 no faster than 132.5 s on average.
## Not verified / not done
- No real phone and no Telegram in-app browser; frame times are SwiftShader numbers only.
- `budget.mjs` per-type rows still cover only street, pavement, turn, crossing; courtyard, park and underpass are not measured per type.
- Seams: lane and path continuity is tested; light and fog fade between types is not (the underpass has no darker light yet).
- People are not film quality: frontal photo faces on a relief head, rigid capsule bodies. Option C needs new owner sheets.
## Owner decisions
- Licence and origin of `faces.webp` and `cloth.webp` (sheets generated during implementation).
- Film-quality people: option C (new owner sheets) or paid option D (licensed models): money and licence.
- Release of v3 and merging PR #17.
