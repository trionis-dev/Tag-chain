# Patch v1 report

<!-- check-report: historical -->

Filled in during Phase 1 of `prompts/patch-v1.md`. Audited commit `76aba25` (main). Phase 1 changed no file under `game/`. Throwaway checks ran in a scratch copy of `game/` outside the repo.

Phase 2 ran after the owner's "go" (relayed by the orchestrating session, with the decisions listed under Phase 2 results). Its commits are on the audit branch, not `patch/v1` as the prompt says: the session could push only to the audit branch, so the patch rides in the same draft PR as the audit.

## Run

All commands re-run in this session, Node 22, from `game/`.

| Step | Command | Result |
|------|---------|--------|
| Install | `npm ci` | OK, exit 0 |
| Typecheck | `npx tsc --noEmit` | OK, no errors, exit 0 |
| Test | `npm test` | 12/12 passed in 1 file (`tests/game.test.ts`), exit 0 |
| Build | `npm run build` | OK. `dist/assets/index-*.js` 496.75 kB, gzip 128.73 kB; CSS 2.74 kB. Exit 0 |
| Dev server | `npx vite --port 5199` | Ready in 135 ms; `/` and `/src/main.ts` return 200 |
| Browser check | `vite preview`, Playwright, headless Chromium (SwiftShader WebGL), 390x780, keyboard and mouse | Menu renders in en and uk (language toggle works). Three full runs: runner with motion on (won at 60 s, 63.8 s real time), runner with reduce on (caught at tick 526, 9.2 s real time), chaser vs the run-2 recording (caught at tick 1299, result screen shows "Link 2"). All three saved to `tag-chain.v1`. After each run 0 canvases remain. Console: no errors; only GPU "ReadPixels stall" warnings caused by the screenshots |
| Replay check | Saved browser recordings replayed in Node with `step()` | All three reproduce exactly: runner@3600, chaser@526, chaser@1299 |
| Orbit check | HUD distance sampled every 50 ms in the page, 30 s per run | Motion on: slow phases of about 1 s starting at 2.0 s, 14.5 s and 27.7 s (each more than 8 s apart). Reduce on: no slow phase longer than 0.2 s (the 0.2 s blips are the 3 m collision setbacks) |
| Swipe check | Mouse drag 75 px left on the canvas during a run | Saved recording contains `[1720, "L"]` |

## Checks that passed

| Requirement (source) | Evidence |
|----------------------|----------|
| Simulation is pure (CONSTRAINTS) | `simulation.ts` imports only `config`, `content`, `registry`, `types`; `content.ts` imports only `registry`. `grep -nE "three\|document\|window\|Date\.now\|Math\.random\|performance\|localStorage\|navigator"` over `simulation, config, content, registry, types, recordings` returns nothing. RNG is an LCG in `simulation.ts:13-16` |
| Determinism (MVP 3, acceptance) | Scratch test: two runs, seed 77, about 180 random inputs per actor, deep-equal final state (`chaser@535`). `step()` does not mutate its input state (JSON snapshot unchanged). Existing test `game.test.ts:35-48` replays each bot twice |
| Catch rule (concept) | `simulation.ts:43-45` same lane and strict `<` 1.15 after both actors move; `game.test.ts:49-62` covers both sides of the threshold, lanes, and a catch on the last tick |
| Timer rule (concept) | `config.ts:26` limit = 3600; `game.test.ts:63-67` ends at tick 3600 with runner win |
| Recording format (CONSTRAINTS, acceptance) | `types.ts:8-19` has `v: 1`, `seed`, `role`, `cityId`, `mapThemeId`, `cosmetics`, `durationTicks`, `inputs`, `result`, `meta`. Recordings are 486-612 bytes as JSON |
| Recording round-trip and migrate (CONSTRAINTS) | `game.test.ts:68-96`; browser-saved recordings replay exactly (see Run) |
| Saved run becomes an opponent (acceptance) | Browser: the chaser run picked the runner recording saved one run earlier; chain depth 1 -> 2 |
| Playable in both roles on first launch (acceptance) | Five scripted recordings (`recordings.ts:45-66, 77`): 3 chasers, 2 runners. Scratch matchups: a runner that only follows the coin lane beats all 3 chaser bots; a chaser doing the same catches both runner bots (tick 693 and 601). Browser runs in both roles |
| Camera effect logic (MVP 6) | See F-01 |
| Reduce camera motion (acceptance) | `camera.ts:9` returns before subscribing; `game.test.ts:124-128`; browser orbit check |
| three.js resources disposed (CONSTRAINTS) | `render.ts:62-76` disposes every mesh geometry and material, InstancedMesh, renderer, forces context loss and removes the canvas. Called at run end (`main.ts:95`) and when leaving the title (`main.ts:22-25`). Browser: 0 canvases after each run |
| Typed event bus (CONSTRAINTS) | `types.ts:21-43`; simulation returns events (`simulation.ts:78-79`), `main.ts:72` dispatches; camera and HUD subscribe |
| RecordingStore interface (MVP 5) | `recordings.ts:68-72`, `LocalRecordingStore` takes an injected `Storage` |
| Registries, attachment slots, animation states (CONSTRAINTS) | `registry.ts:3-14`; `models.ts:38-43` slots head, torso, feet, fx; `models.ts:32` five poses, flee-react and win-dance fall back to run |
| HUD (MVP 8) | `ui.ts:40-59`: role, time, distance, coins, danger meter, gap. Seen in browser |
| Files under 250 lines | Largest: `tests/game.test.ts` 163, `models.ts` 145 |
| No `any` | `grep -nw any` over `src` and `tests`: no match; no `@ts-` comments |
| Runtime dependencies | `package.json`: only `three` |
| Terminology, no "ghost" | `grep -rni ghost` (excluding `node_modules`, `.git`): only `ghostwhite`, a CSS colour name inside the bundled three.js in `game/dist` and `releases/TagChain.html`, plus the audit prompt and this report, which name the check. None in source, tests, README or concept |
| `releases/TagChain.zip` matches `game/` | `diff -r` of `src`, `tests`, `README.md`: identical |

## Findings

| ID | Requirement (source) | Status | Evidence | Severity | Fix size |
|----|----------------------|--------|----------|----------|----------|
| F-01 | Camera triggers and 8 s cooldown (prompts/mvp.md, MVP scope 6) | pass | **Pre-filled evidence corrected:** `tests/game.test.ts` has 12 tests, not 8, and five of them cover `CameraDirector`: `game.test.ts:97-111` (special obstacle event from a real `step`) and `:112-141` (all trigger types, 7.99 s no retrigger, 8.01 s retrigger, eased angle, scale 0.25, reduce on, chaser role). A scratch test also feeds real `step()` events into the director: special cleared, 3 m collision drop and the 2.1 m close-in each trigger it. Browser: orbits observed more than 8 s apart, none with reduce on | — | — |
| F-02 | No real insignia on characters (docs/concept.md, Characters) | accepted by owner (Phase 2) | `models.ts:98-101` adds a blue (`0x1374ea`) over yellow (`0xffd632`) patch to each chaser sleeve: a Ukrainian flag on a military-style uniform. Visible in the menu screenshot. The white mark on the cap front (`models.ts:58`) is shared with the runner and reads as a logo. Owner decision: remove the patch or keep it on purpose | minor | S |
| F-03a | README guide: add a cosmetic in 3 steps or fewer, no core file (acceptance) | pass | Followed literally in a scratch copy: new `src/berry.ts`, plus import, register and `defaults.cap = 'berry'` in `content.ts` (the registration file). `tsc`, 12/12 tests and build pass; new recordings carry `cap: 'berry'` and `load()` resolves the tint. Side effect not stated in the guide: changing `defaults` also re-dresses all five scripted recordings | — | — |
| F-03b | README guide: add a city map theme in 4 steps or fewer, no core file (acceptance) | fail | Followed literally: compiles, tests and build pass, but step 4 edits `config.ts:4` (`authorTheme`) and both tables in `strings.ts:7,36`, which are core files. The title city is a fixed string, not derived from the theme, so it shows the author's city while the street comes from the opponent's city. Following this guide also triggers F-06 | major | M |
| F-03c | README guide: swap in a remote store in 3 steps or fewer (acceptance) | partial | Step 1 says to "supply scripted recordings when the remote list is empty", but `scripted()` is not exported (`recordings.ts:45`); importing it fails with `TS2459`. It works without core edits only through a workaround: a `LocalRecordingStore` on in-memory storage as the fallback. Step 2 says "validate incoming JSON", but no validator exists and `migrate` does no shape check. With the workaround: 2 files (`remote.ts` new, one line in `main.ts:11`), `tsc` and build pass | minor | S |
| F-04 | Slow motion slows the simulation but not the cooldown (`main.ts:86-91`) | pass | Simulation ticks scale with `director.scale`. The cooldown and orbit length use real `dt` (`camera.ts:23-25`). Inputs are stamped with the simulation tick (`main.ts:67`), so the recording does not depend on frame timing. Browser run 1 (motion on, orbits observed) replays in Node to the same `runner@3600`. A catch during an orbit ends the simulation, and the orbit finishes before the result screen (`main.ts:93`), as the README states | — | — |
| F-05 | 60 fps on a physical phone (MVP 7) | unverified | Needs a real device. Headless SwiftShader numbers do not count | minor | L |
| F-06 | A recording replays on the course it was played on (MVP 3-4, city maps roadmap) | fail (latent) | A recording stores the **author's** `mapThemeId` (`recordings.ts:27-28`), but the author played on the **opponent's** course (`main.ts:37`). `course()` picks obstacle types from `theme.weights` (`simulation.ts:17-26`), so a later replay uses a different course. Scratch test: register a second theme with different weights; a runner who jumps and slides correctly on the Kyiv course ends at z = 653.0; the same inputs replayed on its own `mapThemeId` course end at z = 608.0, 45 m (15 extra collisions) short. Not visible with one city; occurs as soon as F-03b is followed. Existing test `game.test.ts:151-163` reuses identical weights, which hides it. See contradiction 1 | major | M |
| F-07 | Catch rule vs collision setback (docs/concept.md, Outcome rules) | fail (edge case) | A runner collision moves the runner back 3 m in one tick (`simulation.ts:66`). If the gap was between 1.15 and about 1.85 m, the runner lands behind the chaser without ever being within 1.15 m at a tick boundary. Scratch test: runner 10.0, chaser 8.5, same lane, runner hits a box: runner 7.18, chaser 8.69, no catch. The chaser is then ahead and faster, so the runner wins at the timer. Spec-literal, but probably not intended. See contradiction 2 | minor | S |
| F-08 | Chaser role is winnable (MVP 1, design) | fail (balance) | Speeds 11 vs 11.1 m/s and lead 8 m (`config.ts:6,8,9`): in 60 s the chaser closes 6 m, less than the 6.85 m needed. A runner that never collides cannot be caught. In the scratch matchups, chasers caught the bots only because the bots skip every 4th row (`config.ts:18`). Owner decision on tuning | minor | S |
| F-09 | Store stays usable with bad stored data (MVP 5) | fail | `LocalRecordingStore.saved()` parses and migrates the whole array (`recordings.ts:79-82`). One newer-version record (e.g. after a v2 rollback) or corrupt JSON makes `pickOpponent` and `save` throw. Every start then shows "Recording unavailable" (`main.ts:41-43`) and the scripted recordings become unreachable until storage is cleared. Scratch test confirms all three rejections | minor | S |
| F-10 | No hardcoded UI text (MVP 9, acceptance) | fail (minor) | Words all come from `strings.ts`, but separators and symbols are inline: `ui.ts:22` `' • '`, `ui.ts:52` `'  🟡 '`, `ui.ts:74` `　•　`. The city label (`strings.ts:7,36`) is a fixed string rather than derived from the theme (see F-03b) | minor | S |
| F-11 | JSDoc on exports (CONSTRAINTS) | fail (minor) | Every top-level export has JSDoc. Public members of exported classes do not: `types.ts:35,40` (`Bus.on`, `emit`), `registry.ts:5,9`, `camera.ts:8,23,27,30,34`, `models.ts:8,16` | minor | S |
| F-12 | Characters: new content = one definition file + one register line (CONSTRAINTS) | fail (by design, documented) | `Character.id` is typed `Role` (`registry.ts:40`), so only `runner` and `chaser` can be registered; the README says the two role IDs are fixed. Appearance changes go through cosmetics instead. See contradiction 3 | minor | M |

## Acceptance checklist status (docs/acceptance.md)

| Item | Phase 1 | After Phase 2 (evidence) |
|------|---------|--------------------------|
| `npm install && npm run dev` starts the game | pass | pass (`npm ci` exit 0; build exit 0; preview served and played) |
| `npm test` passes | pass (12/12) | pass (19/19 in 2 files) |
| Playable as runner on first launch | pass | pass (browser runs; matchups below) |
| Playable as chaser on first launch | pass (see F-08 on balance) | pass (browser chaser run won at tick 249; a clean chaser can now beat a clean runner) |
| A finished run is saved and usable as an opponent | pass | pass (chain link 1 -> 2 in the browser; saved recordings replay exactly in Node) |
| Slow-motion 360 effect on all three triggers, 8 s cooldown | pass (F-01) | pass (camera code unchanged; 5 camera tests pass) |
| Reduce camera motion disables the effect | pass | pass |
| All UI text from uk and en tables | fail, minor (F-10) | pass (`ui.ts` is ASCII-only, enforced by test) |
| Add a cosmetic per README, no core file | pass (F-03a) | pass (re-followed: 2 files, `berry.ts` + `content.ts`; tsc, 19/19, build) |
| Add a city map theme per README, no core file | fail (F-03b, F-06) | pass (re-followed: 3 steps, `lviv.ts` + `content.ts`; tsc, 19/19, build; new recordings and the menu use Lviv) |
| Swap in a remote store per README | partial (F-03c) | pass (re-followed: `remote.ts` + one line in `main.ts`, using `scriptedRecordings()` and `validate()`; tsc, 19/19, build) |
| Recording format has `v`, `cityId`, `mapThemeId`, `cosmetics` | pass | pass (format unchanged, still `v: 1`) |
| Simulation deterministic | pass | pass (unchanged tests; Kyiv courses byte-identical to v1 for 56 seeds) |

## Contradictions and better-than-spec choices

1. **Author city vs course city (F-06).** The spec makes each recording carry its author's city and takes the run's theme from the opponent's recording. But both actors share one course, and the opponent's inputs are only valid on the course they were recorded on, which was their own opponent's. So the course must stay fixed along the whole chain (the root's theme weights), and only the visuals can travel across cities. Options: (a) carry the course theme separately, e.g. copy a `courseThemeId` from the opponent, with visuals from `mapThemeId`; (b) make `course()` ignore theme weights and let a theme change only art. Both change the recording contract or published course generation, so the owner should choose before Phase 2.
2. **Tick-sampled catch vs 3 m setback (F-07).** The rule "same lane and |dz| < 1.15 on the same tick" lets a setback skip past the chaser. Options: treat a sign change of `runner.z - chaser.z` in the same lane as a catch, or keep the literal rule.
3. **Character registry (F-12).** The spec asks for a Character registry where new content is one file plus one register line, and also fixes two roles. v1 keys characters by role. This is a reasonable MVP choice because cosmetics carry appearance, but the spec item is not met literally.
4. **"No core file" for a new city.** Something must name the local player's home city. v1 puts it in `config.ts`. A home theme chosen in `content.ts`, the registration file, would satisfy the guide.
5. **Better than spec, keep:** `step()` returns events instead of emitting during the tick, so it stays pure and subscribers cannot change a tick. Scripted recordings are generated at runtime from the physics, so they cannot drift from it. The cooldown runs in real time, which suits a presentation effect (the spec does not say which clock). The store takes injected storage, so it is testable.
6. **Notes, no change proposed:** every link inherits the root seed (`recordings.ts:26`), so a local chain only ever uses the five bot seeds (13, 27, 42, 56, 89). The rating argument is always 1000 (`main.ts:32`, `config.ts:21`), so nearest-rating selection has no effect yet.

## Proposed patch plan

Fix blockers and majors first. There are no blockers. Each commit adds a test that fails before the fix.

| Commit | Finding IDs | Notes |
|--------|-------------|-------|
| 1 | F-06 | Needs the owner's choice from contradiction 1. Test: two themes with different weights; a recording authored on the opponent's course replays to the same state. Update the cross-city test at `game.test.ts:151-163` to use different weights |
| 2 | F-03b, F-10 (city label) | Move the home-theme choice out of `config.ts` and derive the city label from the theme's `cityId` through the string tables; rewrite README guide 2 and re-run all three guides literally |
| 3 | F-03c, F-09 | Export the scripted recordings for other stores; skip (not throw on) invalid stored records; add a shape check next to `migrate`; update README guide 3 |
| 4 (if approved) | F-10, F-11 | Move separators and the coin symbol into `strings.ts`; add JSDoc to public class members |
| 5 (owner decision) | F-02, F-07, F-08 | Remove the sleeve patch; catch-on-crossing rule; tune speed or lead so a clean runner can be caught |
| — | F-05 | Not patchable here; needs a physical phone check |

## Phase 2 results

Owner decisions received with the "go": F-06 option (b), theme changes art only and the format stays v1; F-02 keep the sleeve patch; F-07 catch on crossing; F-08 tune speed and/or lead; F-03b, F-03c, F-09, F-10, F-11 as planned; F-12 stays documented; F-05 stays unverified.

Final checks on the last commit, from `game/`: `npm ci` exit 0; `npx tsc --noEmit` exit 0; `npm test` 19/19 passed (`game.test.ts` 12, `patch.test.ts` 7); `npm run build` exit 0, JS 497.61 kB, gzip 129.08 kB. Browser (same script as Phase 1): menu shows "Kyiv" / "Київ" from the theme, HUD starts at 6.5 m, three runs saved (runner win at 60 s with orbits, runner caught at tick 526, chaser win at tick 249 for chain link 2), 0 canvases left after each run, no console errors. The three recordings replay in Node to the same results. No source file exceeds 250 lines (largest `recordings.ts` 157); no `any`; no "ghost".

| ID | Status after patch | Test added | Before / after evidence |
|----|--------------------|------------|-------------------------|
| F-01 | pass (no change) | — | Camera code untouched; its 5 tests still pass |
| F-02 | accepted by owner | — | Sleeve patch kept on purpose. `docs/concept.md` Characters now says so, so later audits do not flag it |
| F-03a | pass (no change) | — | Guide re-followed after all commits: passes |
| F-03b | fixed (`1dbdf42`) | `patch.test.ts` "adds a home city from its definition and content.ts only (F-03b)" | Before: `expected undefined to deeply equal { uk: 'Київ', en: 'Kyiv' }` (1 failed, 13 passed). After: passes. The home city is `home.theme` in `content.ts` (no more `config.authorTheme`); each MapTheme carries `name: { uk, en }` and the menu shows it, so `strings.ts` has no city. Guide 2 is 3 steps touching only the new file and `content.ts` |
| F-03c | fixed (`b3c86db`) | `patch.test.ts` "exports scripted recordings and a validator for other stores (F-03c)" | Before: `scriptedRecordings is not a function`. After: passes; `scriptedRecordings()` and `validate()` are exported and guide 3 uses them |
| F-04 | pass (no change) | — | — |
| F-05 | unverified | — | Still needs a physical phone |
| F-06 | fixed (`706ebf8`) | `patch.test.ts` "replays a recording identically whichever city theme its run uses (F-06)"; cross-city test in `game.test.ts` now registers a theme with different buildings | Before: `TypeError: Cannot read properties of undefined (reading 'weights')`, because `course()` needed a theme and drew obstacle types from its weights (Phase 1 scratch test: a 45 m replay difference). After: passes; `course(seed)` uses `config.course` with the former Kyiv weights. All Kyiv courses are identical to v1 (byte-for-byte for 56 seeds, including the five bot seeds), so existing recordings replay unchanged. `MapTheme.weights` was removed, which departs from the spec's "MapTheme ... obstacle weights" by the owner's choice |
| F-07 | fixed (`146c49d`) | `patch.test.ts` "catches when a setback moves the runner past the chaser in the same lane (F-07)" | Before: `expected null to be 'chaser'` (runner 10.0, chaser 8.5, collision). After: passes; the same crossing in different lanes is still no catch. `docs/concept.md` and the README describe the new rule |
| F-08 | fixed (`afb01bd`) | `patch.test.ts` "lets a clean chaser catch a clean runner before the timer, but not one that is set back (F-08)" | Before: `expected 68.5 to be less than 60`. After: passes. Numbers below |
| F-09 | fixed (`b3c86db`) | `patch.test.ts` "skips unreadable stored records instead of blocking every run (F-09)" | Before: `Error: 2` thrown from `migrate`. After: passes; a newer-version record is skipped but kept on save, and corrupt JSON falls back to the scripted recordings |
| F-10 | fixed (`9241843`) | `patch.test.ts` "keeps UI text in the string tables and documents every export (F-10, F-11)" | Before: `ui.ts` failed the ASCII-only check (`•`, `🟡`, ideographic spaces). After: passes; `dot`, `coin`, `sep` are in both tables |
| F-11 | fixed (`9241843`, `bb9ec3c`) | same test | Before (with the check in place): 15 undocumented public members. After: passes. The three README guides now ask for a JSDoc line, because a literal run without one fails this test |
| F-12 | open, documented (owner) | — | No change, as decided |

**F-08 numbers.** The lead went from 8 m to 6.5 m. Speeds (runner 11, chaser 11.1 m/s), the catch distance and the 3 m setback are unchanged.

| | Before (lead 8) | After (lead 6.5) |
|---|---|---|
| Closing rate | 0.10 m/s | 0.10 m/s |
| Clean runner vs clean chaser, same lane | runner always wins: catch would need 68.5 s | chaser catches at 53.5 s (tick 3210) on all five bot courses |
| Clean chaser after one 3 m collision vs clean runner | runner wins | runner wins (needs 83.5 s) |
| Clean chaser vs a clean runner that leaves the coin lane after 40 s and jumps or slides its obstacles | — | runner escapes on seed 27; caught at 45.3-55.9 s on the others |
| Clean runner vs chaser bots 13, 42, 89 | runner wins all | runner wins all |
| Idle runner vs chaser bots | wins vs 13, 89; caught by 42 at 8.8 s | same |
| Clean chaser vs runner bots 27, 56 | caught at 11.6 s, 10.0 s | caught at 11.6 s, 10.1 s |

Scripted recordings: the three chaser recordings are unchanged. The two runner recordings (seeds 27 and 56) are regenerated from the new start, so their input ticks shift slightly. Replaying the old runner-bot inputs under the new lead gives the same distances (645.0 m and 636.0 m), but runner recordings saved by v1 players start 1.5 m further back and can, in general, meet obstacles differently. Speed was not changed because a speed change would make every saved recording drift over the whole run.

Remaining: F-05 (needs a device) and F-12 (owner keeps it documented).
