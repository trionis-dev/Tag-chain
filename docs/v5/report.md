# Gameplay v5 report: who slows whom, runs end only by a catch or at 30 minutes

Task: `prompts/gameplay-v5-rules.md`. New set `city-5` (rules 5) is current; `city-1` to `city-4` are untouched and their fixtures replay unchanged.

## What changed
- Officers (also van officers) block only the runner; vehicles and parked cars block both roles (`blocks()` in `game/src/simulation.ts`).
- A grandmother against the chaser: seeded, warns, steps from the kerb into a lane, costs the chaser 3 m and a knock; the runner passes her (`game/src/routes.ts`, `game/src/crowd.ts`). Measured 0.288 per section.
- No end tick from a recording: when an opponent's inputs end, a deterministic autopilot drives it (`autopilot()` in `game/src/bot.ts`, `opponent()` in `game/src/recordings.ts`). A run ends only by a catch (bribe rule unchanged) or at the 30 minute cap, which the runner wins.
- The runner on autopilot runs into 34.1% of 3147 blocking rows over 40 seeds (target 35%, `config.autopilotMiss`).
- 30 minute ending: the runner stops and turns round; caption "Вітаю, нарешті відірвався" / "Congrats, you finally shook them off".
- A chaser who took a bribe and then lost the runner sees a success screen with the sum taken.
- The camera orbits only for the runner (`game/src/camera.ts`). Cash is the runner's only; the chaser's HUD shows the bribe and the sum taken.
- Lite crowd heads use 7 x 6 segments (70 triangles, was 252); medium and max keep 14 x 10.

## Tests
All tests pass on the branch head (the count is in the pull request text). New: `game/tests/rules5.test.ts` (12 tests; the 100-seed statistics test has a 30 s timeout). Changed:
- `routes.test.ts`: the recorded-catch case is pinned to city-4, where that rule lives.
- `route-feel.test.ts`: the city-4 fixture test no longer asserts that city-4 is the current set.
- `game.test.ts`: two orbit tests expect no orbit for the chaser (owner's rule).

## Budget (`BUDGET_FRAME=info npm run check:budget`, exit 0)
- Lite pavement triangles 14398 of 15000. It was 15672 before the head change: the chaser is no longer set back by officers, stays in view in the 30 minute budget run and its figure is counted. No limit changed.
- Medium pavement 19048 of 25000, max 25096 of 45000 triangles.
- Packages: lite 159.4 KB, medium and max 1115.0 KB. Retained growth: 367.0 / 618.5 / 642.2 KB of 1024 (lite / medium / max).
- Frame time in SwiftShader is informational and not a phone.

## Balance (`node tools/balance.mjs`, 500 seeds, as reported by the implementer, not re-run by the reviewer)
- Average runner against a steering chaser: median 107.3 s on city-4 and on city-5.
- Average runner against the autopilot chaser: median 96.1 s.

## Captures (real, `tools/shots.mjs`)
`docs/v5/rules5/`: grandmother warning, step-in and hit for both roles; the 30 minute look-back and result (lite, medium). `docs/v5/lite-pavement/`: lite heads before and after.

## Assumptions
- The autopilot starts at the recording's `durationTicks`; the chaser autopilot seeks the runner's lane.
- Bundles leave the street when the runner passes them, taken or not.
- The ending captures use a debug wallet; it is not a real balance.

## Not verified / not done
- No phone test. No capture of the chaser's success screen (test only).
- Medium captures before and after the lite head change are not byte-identical; medium triangle numbers are.
- More vehicle types and a design for 30 interesting minutes are separate tasks.
