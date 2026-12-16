# Fight foundation: report

Draft PR into `main`, branch `feat/fight-foundation`. Decision: `docs/fight/decision.md`.

## What changed
- Pure duel `game/src/duel.ts` (60 Hz, seeded from route seed and brawler position, no clock or random); every number in `config.duel`.
- `step()` runs the runner's duel while `state.duel` exists; the runner stands still, the chaser keeps moving (`game/src/simulation.ts`).
- `brawler` obstacle via the registry and `content.ts`; generated only by the new frozen set `city-7` (rules 7) in `routes.ts`; city-1..6 unchanged (test "city-1..6 courses are unchanged").
- Recording version 4 exists only on rules 7 sets; `validate()` enforces the pairing. Duel answers reuse L block, R strike, J/S dodge, so the wire format is unchanged (`recordings.ts`).
- Touch: three buttons (pointer down) and vertical swipe dodge only while dueling (`input.ts`, `ui.ts`, uk and en strings).
- Preview switch `?fight` selects city-7; the default set stays city-6 (`routes.ts useFight`, `main.ts`).
- Capture: `docs/fight/lite-duel-1-heavy.jpg`, real capture by `node tools/shots.mjs ../docs/fight lite fight` (new `fight` mode; lite tier, SwiftShader, 390 x 780). It shows the placeholder (brawler uses the `puffer` figure look); layout is rough (panel overlaps the bribe note).

## Verification (head commit, `game/`)
| Check | Baseline `main` (4ecca9e) | This branch |
|---|---|---|
| `tsc --noEmit`, build | pass | pass |
| `npm test` | Vitest 209/209 (27 files) | Vitest 223/223 (28 files) |
| `npm run budget` | exit 1: only medium and max p95 frame time (SwiftShader) | same two rows only |
| scene calls / triangles, lite | 13 / 14062 | identical |
| scene calls / triangles, medium | 28 / 46155 | identical |
| scene calls / triangles, max | 31 / 97932 (limit 100000) | identical |
| main JS (raw / gzip) | 649,625 / 182,126 B | 654,604 / 183,972 B (+5.0 KB / +1.8 KB) |
| check:images, check:privacy, check:report | not run | pass |
| `npm run check:budget` | not run | exit 0 (frame-time rows only, printed as info) |
Frame times: lite 16.7/17.6 ms, medium 35/59.8 ms, max 51.6/70.8 ms (median/p95) on baseline; SwiftShader, not a phone. Branch frame times not compared (budget runs overlapped).
Scene numbers measure the default city-6 course; city-7 scenes were not measured by `budget.mjs` (unverified).

## Changed existing tests (one reason each)
- `tests/game.test.ts` migrate: `v: 4` is now a known version, the unknown-version case uses `v: 5`.
- `tests/underground.test.ts` set check: city-7 reuses the city-6 weights, so it also lists the underground variants.

## Assumptions
1. `courseRevision` not bumped (deviation from the brief): brawlers live in a new set, not in `generate()`; a bump would have invalidated frozen city-1..6 fixtures. Old v3 recordings stay valid on their own sets and are skipped by matchmaking (`tests/fight.test.ts` "skipped without a crash").
2. Small edits outside the owner's file list: `routes.ts`, `bot.ts` (autopilot never picks a duel), `main.ts`, `crowd.ts` (look id), `style.css`, `wire.ts`, `tools/shots.mjs`.
3. Win: one bundle, 1 s immunity from being caught. Lose: one bribe at the current price (at most the wallet), 1 s stagger, price does not double.
4. Timeout: more hits landed than taken wins, a tie loses. Duel 8 s, health 3 each; values untuned.
5. Brawler chance 0.7 per section, one per section, not in stairs, crossing or van sections, not in the first 10 s.

## Not verified / not done
- Owner playtest: no public preview address exists for this build; not done. Use `?fight` once one is deployed.
- Key finding for the owner: the chaser is 6.5 m behind, so a duel (up to 8 s) outlasts the 0.6 s gap. A runner without a bribe in the wallet is caught during the duel (test "the chase clock is the price"). Needs a decision: keep, or shorten the duel and delay the catch.
- No art, camera slide, haptics, reduced-motion handling, chaser-side duel view in the 3D scene.
- Medium and max captures, desktop captures, real phone touch feel: not checked.

## Owner decisions
1. Release `city-7` as the default set (flip `current`)?
2. Chase gap during a duel (see above).
