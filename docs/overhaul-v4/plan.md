# Tag Chain v4: final build plan (merged memory, graphics and gameplay plans plus review fixes)
Goal: console-grade look inside phone memory, plus real action gameplay (city-9, rules 9, recording v4). Branch: `overhaul-v4`.
Rule: **memory first** (S1-S2), then gameplay core, then graphics that use the headroom. One idea per step branch, merged only when green.
Gate (in `game/`): `npm ci`, `npx tsc --noEmit`, `npm test`, `npm run build`, `npm run budget`, `check:images`, `check:privacy`, `check:report`.
Local test note: this laptop is throttled; baseline main gives 8 failures, all "Test timed out in 5000ms" (253/261, /tmp/tc4/base2-test.log). Local runs use `npx vitest run --testTimeout=60000` (a run flag; no test file changes). CI keeps the default.
Sources: `plan-memory-graphics.md` (M, G), `prior/plan-gameplay.md` (GP), `prior/review-plans.md` (findings F1-F16). Minimum shippable cut: S1-S6 + S12. Stop adding scope at about 45 agent calls.

## Baseline
BASELINE-BUDGET: to be filled by the orchestrator
Expected stored texture memory, MiB (all E = estimate, arithmetic from pixel sizes; nothing measured in a browser):
| Tier | before (real) | after S1-S2 | after S1-S3 and M4 (optional) | old gate reading |
|---|---|---|---|---|
| lite | about 1 (E) | about 1 (E) | about 1 (E) | 1 |
| medium | about 84 (E) | about 44 (E) | about 44 (E) | 37.3 (missed heroes) |
| max | about 85 (E) | about 85 (E, heroes stay WebP 2048) | about 53 (E, only with M4 KTX2) | 112 |
CPU-held images about 60 -> about 3 MiB after S2 (E).

## S1 [HARD] M1+M2 merged: medium heroes 1024/512 plus truthful budget
- Idea: medium loads half-size hero atlases and `budget.mjs` counts what each tier really loads. One PR, because any new image name fails "Unclassified images" (F16).
- Files: `game/tools/make-humans.mjs` (writes `mh-runner-1k.webp`, `mh-runner_n-512.webp`, same for chaser, metadata stripped), `game/src/visual/mh.ts` (`source(name,tier)`, cache key name+tier), `game/src/visual/hero.ts`, `game/tools/budget.mjs`, `game/ASSETS.md`.
- Change: medium heroes colour 1024 / normals 512; max keeps 2048 / 1024. budget.mjs gets a per-tier `loads` list (street, facades, skyline, faces, **cast, cash, cloth** (kyiv.ts:15-30), heroes, camo 1.33, runtime 1) and `gpuBytes(file)` in true bytes per format (.ktx2 header parser, only used if S13 M4 lands; its bytes and the transcoder count in max characters and max package rows, F16). **F16 fix:** the Chromium pass already in budget.mjs records requested URLs per tier; fail if a requested image is missing from `loads` or a listed file is never requested. Props, junction, seq-caught-*, grandmother, woman stay classified with size/transfer checks but leave the memory sums. New info row "worst case, all shipped" (printed, not enforced).
- Acceptance: `npm run budget -- --static-only` medium about 44 MiB (E until measured), all rows green; medium shows only -1k hero files in the requested-URL list; before/after captures from `game/tools/shots.mjs` (medium runner and chaser close-up) in `docs/overhaul-v4/`.
- Tests: `mh` test: `source('runner','medium')` resolves 1k URLs, max resolves 2048. New test for the KTX2 header parser only if M4 lands. Changed tests: none expected.
- Risk: softer faces on medium; atlas gutter halved (check bleed in captures). Rollback: revert the PR (old files stay).

## S2 [HARD] M3: page-lifetime Blob cache plus per-run texture cache
- Idea: hold compressed Blobs, not decoded images; decode per run, release after upload.
- Files: `game/src/skins/kit.ts`, `game/src/visual/mh.ts`, call sites in `skins/kyiv.ts`, `skins/people.ts`, `scenery.ts` (check every `texture(` call).
- Change: cache `Promise<Blob>` for the page lifetime. **F13:** faces are loaded in kyiv.ts:24 and people.ts:175 and route sheets during the run (kyiv.ts:38): add a per-run texture cache keyed by name, cleared when the run ends, so one texture is uploaded once. **F12 (BLOCKER):** three 0.180 uploads sRGB textures with UNPACK_COLORSPACE_CONVERSION = NONE, so use `createImageBitmap(blob,{colorSpaceConversion:'none', premultiplyAlpha:'none', imageOrientation:'flipY'})` ALWAYS (colour and data textures alike), set `texture.flipY = false`, call `bitmap.close()` in `onUpdate`. One renderer per run stays.
- Acceptance: endurance gate (retained growth after warm-up at most 1 MB, residual canvases 0) green; captures identical to before (flip, premultiply, colour); heap snapshot shows no bitmap/image left after upload (if a browser pass is possible).
- Tests: mock `createImageBitmap`: options are exactly the three above, `close()` runs on update, two calls in one run give one texture, a new run decodes again from one fetch. **Pixel-probe test (F12):** a known-colour PNG through the path gives the same RGBA bytes as the old path (alpha < 255 included). Safari option support unchecked: fall back to the old `ImageLoader` path when the call throws, and test that fallback.
- Risk: darkened hero RGB if premultiply is wrong; wrong colour space. Rollback: revert.

## S3 [HARD] GP1: recording v4 plus city-9 shell
- Idea: version the data before any behaviour; `current` stays city-8.
- Files: `game/src/types.ts`, `game/src/recordings.ts`, `game/src/wire.ts`, `game/src/routes.ts`, new `game/tests/rules9.test.ts`.
- Change: register city-9 = city-8 data + `rules: 9`. `v: 4` uses the same wire (S = code 3). `migrate` accepts 2|3|4; `validate` rejects v4 on rules <= 8, v3 on rules 9, v5; `unpack` decodes v3 and v4; `saved()` keeps `v >= 3` and skips unknown entries without deleting; `create()` stamps 4 only when rules >= 9.
- Acceptance: city-1..8 digests unchanged (metro.test:158-162, rules8:50-52); fixtures city-1..4 byte-identical (sha256 pinned).
- Tests added: version matrix, v5 skipped and kept, wire round-trip v4, a v4 pair playback on city-9. **F8 changed tests, one reason line each in the report:** `game.test.ts:97` expects migrate to reject v4 (migrate now accepts v4; assert v5 instead); `routes.test.ts:74` ties scripted recordings to `current` (rewrite to iterate set ids, city-8 stays covered).
- Risk: digest drift. Rollback: revert, no data yet.

## S4 [HARD] GP2: dash meter, sprint, lunge, close-call combo
- Idea: one new input `S`: runner sprint, chaser lunge; close calls build a cash multiplier.
- Files: `game/src/simulation.ts`, `game/src/config.ts` (`dash9`), `game/src/routes.ts` (rules available to `advance`), `game/src/types.ts`.
- Change: **F6:** flat optional integer fields on the actor (e.g. `dashE`, `dashT`, `dashRec`, `combo`, `comboUntil`, `moved`), absent on rules <= 8 (no nested object: `{...state.runner}` is shallow, so digests stay equal). **F2 (BLOCKER):** every own-actor rule (meter fill, sprint, lunge motion, combo, close call) lives inside `advance`, using only own state, own inputs and route; the scripted runner is generated with `advance()` and a dummy chaser at z=0 (recordings.ts:120) and must replay tick by tick. Sprint: cost 1000, +2.5 m/s for 72 ticks, a hit ends it. Lunge: cost 600, +4 m/s for 24 ticks then 36 ticks at -2 m/s unless touched. **F3:** a lunge with gap > 2.7 m or in another lane is a no-op and free (no energy spent, nothing recorded as used). Reword the fairness claim: a recorded runner replays exactly; a recorded chaser can drift after the live runner's first hit or bribe (pressure depends on `free`, simulation.ts:47-50,:121,:123). **F4:** on rules 9 a lunge never carries the chaser past `runner.z - catchDistance` unless both share a lane. Combo: close call (own lane change <= 30 ticks before passing an adjacent-lane row) adds combo, resets on hit or 240-tick timeout; bundle value $100 / $150 / $200 by combo.
- Acceptance: city-1..8 digests unchanged; press without energy is a no-op.
- Tests: meter math by tick; no-op cases (low energy, gap 2.8 m, other lane); adjacent-lane lunge never overtakes (F4); **playback() of a scripted city-9 recording ends as generated (F2)**; recorded replay identical; city-9 fixture `tests/fixtures/city-9.json` with pinned result.
- Risk: state-shape digest drift; wallet economy (see S12). Rollback: revert (shell stays).

## S5 [HARD] GP3: bot dash, scripted city-9 recordings, balance, tuning
- Idea: bots use the new move so balance numbers exist.
- Files: `game/src/bot.ts`, `game/src/recordings.ts` (scripted), `game/tools/balance.mjs`, `game/src/config.ts` (`edge9` if needed).
- Change: runner sprint decision from own state + route only (energy full, no blocking row within 30 m in own lane after the sprint), **never from the gap to the chaser (F2)**. Chaser lunge when same lane, gap <= 2.6 m, energy >= 600. balance.mjs counts sprints, lunges, pickups, close calls, combo cash per minute, lunge share of touches. Tune with `--try`.
- Acceptance (plan-gameplay (d), city-9 vs city-8 measured values): casual 20 % median 2.0-3.5 min; skilled 6 % median 10-16; expert 0 % reach30 10-30 %, median >= 12; load ratio 0.83-1.2 from min 3; skilled chaser median 2.5-5, p10 >= 1, >= 90 % caught; bribes mean 1-3; lunge share of touches 15-40 %; cash offered per minute <= city-8 + 30 %. Report numbers per skip share, labelled by set and mode.
- Tests: bot dash is pure (same state, same output); scripted city-9 recordings validate and replay; no `Date.now`/`Math.random` in sim files (grep test).
- Risk: runs too long or too short. Rollback: revert; S12 stays blocked.

## S6 [ROUTINE] GP4: input, HUD meter, combo label, strings
- Files: `game/src/input.ts`, `game/src/main.ts`, `game/src/ui.ts`, `game/src/strings.ts`, HUD view.
- Change: swipe up / Space / ArrowUp / W -> `S`. **F11:** map only a swipe up (input.ts:36); drop `S` in `play()` when `items.rules < 9` (main.ts:217); check touch-action CSS for swipe up. Meter ring near the wallet line (full = pulse), "Close! x2/x3" and "x1.5/x2" labels, EN and UA rows in the tables (dash.runner, dash.chaser, dash.ready, combo).
- Acceptance: 390x780 capture shows the meter; old sets never record `S`.
- Tests: key and swipe map to `S` only on rules >= 9; EN/UA tables have equal key sets.
- Risk: swipe conflicts with scroll or lane swipes. Rollback: revert.

## S7 [ROUTINE] G1: speed feel
- Files: `game/src/render.ts` (frame), new `game/src/visual/speedfx.ts`, `game/src/tier.ts` (profile field).
- Change: FOV kick +4..8 deg tied to sprint and speed, eased, `updateProjectionMatrix` only when the change > 0.05; max adds speed lines (one camera-parented additive InstancedMesh, 48 quads). Lite untouched.
- Acceptance: +1 call, +96 tris on max, 0 MiB (E); sprint capture; SwiftShader p95 labelled as such.
- Tests: fov clamped to 8 deg and back to base at rest. Risk: motion sickness (keep <= 8 deg). Rollback: revert file.

## S8 [HARD] GP5: pickups shield, magnet, radio
- Files: `game/src/routes.ts` (populate), `game/src/content.ts` (registry), `game/src/simulation.ts`, `game/src/bot.ts`, view token mesh (one InstancedMesh).
- Change: seeded route items kind `power` (salts 900-904, `stages9` rows <= 8 so salts cannot overlap row salts 50+row*100+n, F11). **F5:** half slots already hold rules-7 extra bundles (routes.ts:366-371) and `ahead()` takes the first item with `z > consumed` (routes.ts:720), so place pickups **+3 m from the half slot**; no two items may share a z. **F3:** a shielded hit resets `free` (documented, tested). Shield absorbs the next hit within 900 ticks; magnet 600 ticks lane +-1; radio +500 energy (chaser). Bot collects them like cash.
- Acceptance: pickups per minute from balance.mjs inside runner 1.0-2.0 and chaser 0.8-1.2 (design values); calls +1.
- Tests: placement law (no two items share a z; each section keeps a reachable free lane, F5); deterministic by seed; shield absorbs once; shielded hit resets `free`; digests of rules <= 8 unchanged.
- Risk: items hidden behind obstacles. Rollback: revert; S5 balance rerun.

## S9 [ROUTINE] G4 + G6: night lamp glow, colour grade and haze table
- Files: `game/src/visual/scenery.ts`, `atmosphere.ts` (:110-123), `skins/kyiv.ts` (:47-50), `tier.ts`.
- Change: G4 additive camera-facing billboards over lamp heads, instanced, fading with daytime, depthWrite false, no post pass (medium 12, max 24, lite off). G6 grade/haze values in one per-place table (max far fog stays 104).
- Acceptance: +1 call, <= 48 tris, 0.08 MiB (E); night capture; all 10 sections captured; budget green.
- Tests: table has an entry per place; lamp count per tier. Risk: draw order with fog; taste (table, one-line revert).

## S10 [ROUTINE] G2: instanced particles
- Files: new `game/src/visual/particles.ts`, `hero.ts:52-56`, `skins/people.ts:166`, `render.ts`.
- Change: one pool of 64 (medium 24, lite off): dust, sparks on a catch, sprint trail; render-side, driven by sim events, no RNG in the sim.
- Acceptance: +1 call, <= 128 tris, 0.02 MiB (E). Tests: pool never allocates after warm-up. Risk: overdraw (small sprites). Rollback: revert.

## S11 [ROUTINE] GP7: daily run and streak
- Files: new `game/src/daily.ts`, `game/src/recordings.ts` (export `dailyOpponent`), `ui.ts`, `main.ts`, strings.
- Change: seed from the local date in `daily.ts` only (pure function, never in the sim). **F1 (BLOCKER):** seeds >= 100000 with `scripted(role, seed)` give `durationTicks = 3600 + seed*12` (recordings.ts:102) above `capTicks` 108000 (config.ts:39): validate rejects and the loop runs 1.2M ticks. So the daily opponent gets its **own duration law** (fixed `capTicks`, or the seed-8 law); export `dailyOpponent(seed)` (scripted is not exported, recordings.ts:100). Streak in `tag-chain.daily.v1` `{last, streak, best}`, local only; the run is a normal city-9 recording.
- Tests: **validate accepts `dailyOpponent(seed)` for several dates**; run ends within cap; date -> seed pure; streak rules (consecutive, gap resets, same day counts once).
- Risk: timezone edge. Rollback: hide the menu button.

## S12 [HARD] Switch `current` to city-9 (ONLY if S5 balance targets are met)
- Files: `game/src/routes.ts:253`, tests below, `docs/overhaul-v4/report.md`.
- Change: **F9:** main already ships `current='city-8'`, so city-8 is public and frozen. `pickOpponent` filters `setId === current` (recordings.ts:218), so stored city-8 chains stop matching and players fall back to scripted recordings; the wallet is shared across sets (main.ts:182), so combo cash changes the bribe economy. Switch only if S5 is green on `--curve` with a realistic start wallet; otherwise keep city-8 and say so in the report. **F10:** playtest needs a build with `current=city-9` (`?debug&set=city-9` uses only the autopilot opponent and stores no recording, main.ts:188,:225-230).
- **F8 changed tests, one reason line each:** `rules5.test:34`, `rules6:61`, `rules7:36`, `rules8:28`, `metro:48` pin `current` to city-8 (point them at `'city-8'` explicitly; the assertion on the set stays); city-8 digests unchanged.
- Tests added (F9): scripted city-9 v4 recordings replay; city-8 entries stay in storage and are skipped by matching; a v4 pair plays back; balance targets met with realistic start wallet; an old cached build skips v4 entries (its `migrate` throws, entry skipped).
- Risk: public players lose city-8 matches. Rollback: revert one line.

## S13 [OPTIONAL] cut in this order, first cut first
1. Result card (canvas 2D PNG, no name, `navigator.share` or download). Cheapest to drop; retention only.
2. Lucky trail (salt 920, 5 bundles + arrow sign 25 m ahead, runner only).
3. Scooter / roadworks (electric kick scooter, no brand). **F7 if kept:** `wide` touches more files than planned: `pose().lane` is read as a single lane in `bot.ts:21,:25-27,:53,:63`, near-miss `simulation.ts:84-89`, feedback close calls and the view; list them, allow `wide` only at lane -1 or 0, test a lane stays reachable when the next row is about 15 m later; keep `stages9` rows <= 8 (F11).
4. G5 hero rim light (max only, shader compile cost on the loading screen).
5. G3 wet road (`wet` uniform, default 0 for released sets).
6. M4 KTX2 ETC1S for max 2048 hero colour atlases. Optional because it has the worst cost/benefit: max already has headroom after S1-S2, ETC1S is bigger than WebP (578 KB vs 282 KB, M), and it breaks the shipped-format rule (F15). If kept: **F14** `KTX2Loader` loads fixed names `basis_transcoder.js/.wasm` from one folder (KTX2Loader.js:263-273) while Vite `?url` hashes names, so use `LoadingManager.setURLModifier`, one KTX2Loader per page, encode with y-flip and add a pixel probe; **F15** record the format exception in `OWNER.md`, teach `check-images.mjs` to read KTX2 key/value data (it matches only jpg/png/webp/avif, :15); WebP fallback on any failure; dispose the loader on teardown.

## S14 [ROUTINE] Close
- `game/ASSETS.md`: replace the stale "medium about 23 MB, KTX2 would not pay back" line with the measured table and new licences (only if M4 lands: ktx2-encoder MIT, basis Apache-2.0). Real before/after captures with `game/tools/shots.mjs` in `docs/overhaul-v4/` (if the headless browser works; else say so). `docs/overhaul-v4/report.md` max 40 lines (commit hash, gate output as printed, limits, assumptions <= 10 lines, not verified). Publish per TASK.md: record the main hash as ROLLBACK POINT, merge, push without force, watch Pages; never publish a red head.

## Limits changes (all in S1; values never loosened)
- "Decoded texture memory, medium" 64 MiB -> 64 MiB unchanged; now counts the real load (heroes in, never-loaded files out), so stricter in real bytes.
- New "Decoded texture memory, max (real)" 112 MiB, the value the old gate reported for max; measurement correction.
- "<tier> textures" rows 64/192/512 MiB unchanged; input changes to the per-tier real sum.
- "estimated JS+GPU" 150/256/640 unchanged; input becomes real GPU + CPU-held bytes.
- No triangle or call limit changes. G steps add about +4 calls on max against the 120 scene cap (margin unverified).

## Dropped ideas (one reason each)
- Slow-time: time is shared, so it changes the recorded opponent's world.
- Ramps/jumps: need vertical simulation and new geometry; `J` stays reserved.
- Shortcuts / risk lanes: forks break the single-path route and `ahead` model.
- Roadblock throw: alters the opponent's course; a recording cannot react (unfair).
- Dogs: leash across lanes is hard to read; animal rig cost. Trams: large mesh, fit only one city.
- Puddles/ice: slowdown without a readable cause. Random global events: view-heavy, hurt readability.
- 3-bit wire: not needed for one action.
- Reusing one WebGLRenderer across runs: saves time, not memory; risks the endurance gate.
- Dropping mips or RGB instead of RGBA: saves at most 25 %, aliasing, drivers pad anyway.
- UASTC and KTX2 normal maps: +4.5 MB transfer for two heroes.
- Real hero shadow map: second pass over hero draws, SwiftShader risk. Bloom: needs a post pass and render target.
- Menu/UI polish and theme KTX2 (M6): other stream / about +35 % transfer for the theme limit.

## Not verified
- No build, browser, test or budget run produced the numbers here: every MiB figure is E (arithmetic); BASELINE-BUDGET is empty until the orchestrator fills it.
- Gameplay numbers (meter costs, pickup chances, targets) are design values until `balance.mjs --curve city-9` runs.
- Not checked: KTX2Loader format on a Pixel 6 Pro, Safari createImageBitmap options, ETC1S face quality, playback.ts callers, feedback.ts close-call details, balance.mjs internals, touch-action for swipe up, slice.ts and mh-grandmother/woman reachability, a hero test pinning atlas sizes.
- UA wording not reviewed by a native speaker. Phone feel and real phone frame time are the owner's; SwiftShader numbers are not a phone.
