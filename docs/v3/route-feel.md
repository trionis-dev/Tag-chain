# Gameplay v3.1 · Route feel · Draft
Numbers below come from one clean run (npm ci, tsc, npm test, build, budget, balance) on commit f54c539; this file is the only later change.
## What changed
- Places: per-type cross-section, ground, walls, ceiling, sky, light, fog and camera height, blended over 10 m at each boundary (`game/src/places.ts`); built per type, lite with flat colours (`game/src/scenery.ts`); camera, fog and light per frame (`game/src/render.ts`).
- Street: kerbs, parked cars, round signs. Pavement: runner at kerb height (0.15 m step in and out), shop fronts close on the right, kerb, bollards and a moving two-way road on the left. Underpass: 10 steps down 3 m, tiled tunnel 6.8 m wide and 2.9 m high, tube lights, dark fog, steps up. Courtyard: building with an arch in, panel walls, laundry, benches, open gate out. Park: gate, lawn, tree rows, benches, hedges. Turn: overhead arrow board and chevrons. Landmark at each entry; HUD sign names every type (`game/src/strings.ts`).
- Crossing: each car row is a cross road with side streets, traffic lights (pedestrian light green while the car is out of the lanes), blue signs and a zebra across the path. Cars drive along that road to 40 m either side; inside the lanes they sit exactly where the simulation has them (`crossX` in `game/src/crowd.ts`). Applies to every set, visual only.
- New set `city-4` (current): city-3 weights and law, two-way cross traffic, van ambush (rules 4, `game/src/routes.ts`). city-1 to city-3 unchanged.
- Van ambush: turn or crossing sections from index 3, chance 0.3, never within 7 sections of another. An unmarked van rolls out of a side street 7.5 s before the nominal runner arrival, stops at 6 s, doors slide at 4.6 s. 2 to 4 officers (`pixel`, chaser colours, pixel squares, blue-yellow patch only) run to posts after the van and block nobody until posted (`enter` in `game/src/world.ts`). After that the usual rules apply: sidesteps with lean warning, patrol cycle, exactly one stoppable by a grandmother or woman, bribe rules unchanged, same items for both roles. The van's cross road carries no car.
- Background runners (hoodies, some pixel-clothed): one jogger per side everywhere, three per van who jog towards it, flee when the doors open, one caught at a post. Decision: drawn only, never in the simulation, never blocking (test below).
## Tests (Vitest 63/63, 6 files; 13 new in `game/tests/route-feel.test.ts`, no existing test changed)
Cross-section values per type; pavement kerb step in and out; underpass stairs down 3 m and up, camera under the ceiling; no jumps in light, fog, sky or camera at boundaries; no car ever moves along a zebra (city-3 and city-4); crossing gaps in both directions, safe in a gap, a hit costs 3 m; van spawn rules (500 seeds: mean interval 203.1 s, min 78.5 s, 3,736 vans; none in city-1 to city-3); van officer rules; both roles; determinism over 500 seeds in any traversal order; frozen fixture `game/tests/fixtures/city-4.json` (meets two vans) replays exactly; pixel uniform; van stops outside the lanes before its doors open.
## Budget (`npm run budget`, headless Chromium SwiftShader, not a phone)
Exit 1 on the two frame-time checks only, as before this step. Per-type rows now cover all seven types (`game/tools/budget.mjs`, stricter).
| Tier | Peak calls (limit) | Peak triangles (limit) | p95 frame | Est. JS+GPU |
|---|---:|---:|---:|---:|
| Lite | 11 (30) | 13,366 (15,000) | 17.2 ms | 42.2 MiB |
| Medium | 21 (50) | 17,126 (25,000) | **33.5 ms** (16.7) | 118.0 MiB |
| Max | 21 (80) | 23,174 (45,000) | **49.3 ms** (16.7) | 117.2 MiB |
Before this step (same tool, same machine, base aea978d): medium p95 25.5 ms, max 42.8 ms, peak triangles 12,574 / 13,412 / 18,596. SwiftShader medium frame time got worse; cause not isolated. Critical path 158.2 KB gzip; characters 245.8 KB (< 400); first photo frame 1,113.7 KB. No new image sheet.
`node tools/balance.mjs` (city-4, 500 seeds): 42/42 ordered pairs, rarest 1,861; average player median 107.3 s; expert median 1,397 s; first bribe after 4 windows.
## Screenshots (real captures by `node tools/shots.mjs <dir> lite,medium,max feel`, 390 × 780 at 2x)
`docs/v3/route-feel/`: every type per tier, underpass stairs down and up, crossing with cross traffic, van rolling, stopped, doors open, runners fleeing, officers posted (crossing and turn, every tier; crossing also as chaser on medium); `transitions/`: medium every ordered pair met in 120 sections (37), lite and max one entry and one exit per type (8 each). JFIF with an sRGB ICC profile; no Exif, XMP or C2PA (grep); no duplicate hashes.
## Not verified / not done
- No real phone, no Telegram in-app browser; "felt within 2 seconds" is for the owner's playtest, not proven by any test.
- Medium and Max p95 frame time fail in SwiftShader (worse than before); not measured on a GPU.
- CI did not run: no pull request was opened (the workflow runs on pull requests and main). Local tsc, tests and build pass.
- People and the van are box-built; officers in the doors-open shot are still inside; officers are not shown dragging a caught runner.
- The turn's side street exists only for a van; plain turns have no side street.
## Owner decisions
- Merge and release of city-4 (it becomes the set of all new runs and chains).
- The committed prompt file `prompts/gameplay-v3-1-route-feel.md` names a model class in its title; left unedited as instructed.
