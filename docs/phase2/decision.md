# Decision: a run that stays dynamic for 30 minutes (phase 2, step 1)

Goal (concept, owner): "A runner still free at 30 minutes wins." The run should get harder by the minute, show something new as it goes on, and give runner and chaser a comparable load. This step measures and proposes. The simulation, the routes and the sets are unchanged.

## What depends on run time or distance today

- **Ramp over the first 28 sections only** (`game/src/routes.ts:192`, `ramp = min(1, index / 28)`, about 4.6 min at 11 m/s). It raises officer rows from 5 to 7 per section (`:204`, park 3 to 4) and lowers the chance of every third bundle slot by 0.25 (`:196`). After section 28 everything is flat.
- **Grandmothers against the chaser**: never within the first 10 s of chaser travel (`routes.ts:103`, `:292`). Otherwise a flat chance per gap between rows (`:277`, city-6 `granny: 0.6`, `:97`). There are `rows - 1` gaps, so the chaser can meet at most `rows - 1` of them per section against the runner's `rows` officers.
- **Flat in distance**: section weights and adjacency (`Route.mixed`, `:404`), the van chance and the 7-section gap (`:428`, `ambush: 0.3`), the cross-traffic schedule (`game/src/world.ts:45`), and the stairs slowdown (0.55 over 8 m, `game/src/simulation.ts:60`).
- **Flat in time**: the speeds (runner 11, chaser 11.04 on a route, `game/src/config.ts:5,11`, so the chaser closes 0.04 m/s), the catch distance, the 3 m hit penalty and the 1.5 s setback after a bribe (`simulation.ts:116`).
- **Scaling with progress**: only the bribe price, which doubles after each payment (`simulation.ts:118`; $1,000, 2,000, 4,000, 8,000). Wallets persist between runs (`game/src/main.ts:182`), and the start wallet changes everything (see the baseline).
- **The opponent**: its recording first (`reader`, `game/src/recordings.ts:78`), then the autopilot (`opponent`, `:90`; `game/src/bot.ts:43`) with a fixed 35 % deliberate miss rate for a runner (`config.ts:32`, `autopilotMiss`). Nothing changes with time.
- **The 30-minute cap**: `capTicks` (`config.ts:40`) ends the run for the runner (`simulation.ts:135`).

## Baseline: city-6 (bot numbers, not a person)

`node tools/balance.mjs --curve city-6`. The load pass uses 40 seeds for 30 min with catches off. The survival pass uses 200 seeds with catches on. Skilled bots skip 6 % of rows, casual bots 20 %. The full printout is in [baseline-city-6.txt](baseline-city-6.txt). The tool takes 77 to 103 s here (more with a start wallet: 174 s at $3,000).

Load per run-minute (skilled; blocking encounters met, runner / chaser):

| Minute | 1 | 2 | 3 | 5 | 10 | 15 | 20 | 25 | 30 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Runner (officers + van + cars + parked) | 21.4 | 27.1 | 29.1 | 33.9 | 34.1 | 32.2 | 33.9 | 33.9 | 32.8 |
| Chaser (people + cars + parked) | 11.7 | 13.8 | 15.3 | 18.0 | 17.3 | 17.6 | 18.6 | 18.0 | 18.4 |
| Ratio runner / chaser | 1.84 | 1.97 | 1.90 | 1.87 | 1.97 | 1.82 | 1.83 | 1.89 | 1.78 |

Hits per minute: skilled runner 0.5, chaser 0.3; casual runner 1.7, chaser 0.9. Stairs cost each role 1.5 s per minute. Cash offered is $450 to $480 per minute from minute 2 on. Lane changes: runner 20, chaser 9 per minute. The section mix is the same in every 5-minute band (street 17 to 20 %, each underground variant 5 to 7 %). From minute 4 on, nothing new appears and no number moves.

Survival from a $0 wallet: share still running, and the median price reached:

| Configuration | Min 1 | 2 | 3 | 5 | 10 | 15 | 20 | 30 | Run length p10 / median / p90 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---|
| Runner skilled vs autopilot chaser | 68 % | 34 % | 24 % | 23 % | 16 % | 3 % | 2 % | 0 % | 0.67 / 1.43 / 12.9 min |
| Runner casual vs autopilot chaser | 34 % | 10 % | 4 % | 2 % | 1 % | 1 % | 1 % | 1 % | 0.35 / 0.94 / 2.0 min |
| Both skilled (matched) | 73 % | 43 % | 33 % | 32 % | 27 % | 22 % | 19 % | 6.5 % | 0.78 / 1.9 / 27.2 min |
| Both casual (matched) | 50 % | 25 % | 17 % | 14 % | 7 % | 4 % | 2 % | 1 % | 0.38 / 1.0 / 6.3 min |
| Chaser skilled vs autopilot runner | 0.5 % | 0 % | | | | | | | 0.11 / 0.24 / 0.50 min |

With a $3,000 start wallet (`--wallet 3000`), the skilled runner's median against the autopilot is 16.6 min instead of 1.4. So the run length depends mostly on the economy and the 6.5 m start gap, not on the route: the chaser closes about 3 m per minute, and the first catch at about 2 minutes is fatal unless the runner already holds $1,000. The autopilot runner (35 % deliberate misses) is caught within 15 s, so a chaser whose opponent's recording has ended wins at once.

## Targets (numbers from `--curve`, the start wallet is $0)

1. Casual runner vs the autopilot chaser: median run 1.5 to 3 min (baseline 0.94).
2. Skilled runner vs the autopilot chaser: median 8 to 15 min (baseline 1.43). At least 3 % reach 30 min, counting only clean runs: a run that ends with the chaser ahead in another lane does not count (baseline 0 %). Adjusted in step 2 (see Decisions); step 1 had 8 to 12 min and 5 to 15 %.
3. Blocking load per minute: runner / chaser between 0.83 and 1.2 in every minute from minute 3 on (baseline 1.78 to 1.97).
4. The difficulty index never falls from one stage to the next. It has two parts: the runner's blocking encounters per minute spent in the stage, and the chaser's edge. Minute 2 is not below minute 1. The first two sections of each stage after the first are calmer (one row fewer).
5. Something new first appears at least every 5 minutes up to minute 20.

Adjusted: the targets use the configuration against the autopilot chaser, because it is a fixed, strong opponent. In the matched runs the chaser bot's own misses decide the result. Caveat for target 2: a bot of one skill varies little from seed to seed, so a median near 10 minutes and a 5 to 15 % tail to 30 minutes pull against each other (see the estimates). A person varies more. The tail target should be re-checked on the owner's phone runs, not only on bots.

## Options

| | Option | What it costs | What it risks | Estimate (skilled / casual median, reach 30, ratio) |
|---|---|---|---|---|
| 0 | Leave it flat | nothing | the owner's complaint stays: flat after minute 4, a load ratio of 1.9, a 1.4 min skilled median | 1.43 / 0.94 min, 0 %, 1.86 (measured) |
| A | Stage table by section index: allowed section types, rows per section, grandmother chance, van chance, plus a grandmother at the section start (gap 0) | route data in `routes.ts`, a new set | moves hits and load, but barely moves run length on its own (the closing rate is set by the speed edge) | load ratio 0.98 (scratch run); run length not measured on A alone |
| B | Opponent autopilot skill by minute (runner miss rate from 35 % falling, reaction distance) | `bot.ts`, data only | touches only runs that outlast the opponent's recording; does not shape the player's own curve | not measured |
| C | Chaser speed edge by minute (0.015 m/s at the start, rising to 0.06) | one table in `config.ts`, one line in `simulation.ts` behind rules 7 | this is a simulation rule: it must be versioned; too steep makes the end a wall | with A, see below |

## Five views

- Art: A brings the underground variants in one by one, so each is noticed. The early streets show no stairs or vans. No new assets.
- Performance: no new geometry. Late stages hold 7 rows per section, which city-6 already reaches after minute 4. Stair and crossing adjacency stays as it is (budgets measured in `docs/rules6/decision.md`). Needs a `check:budget` run on the new set (not done here).
- Gameplay: C is the only lever that moves run length strongly. A makes the minutes feel different and balances the roles. B fixes the 15 s autopilot runner.
- Player: the first 2 minutes are learnable (no stairs, no crossing, no van). The chaser sees as many people as the runner sees officers.
- Rights and privacy: data only; no images, names or brands.

## Choice: A + C in a new set `city-7` (rules 7), as built

The stage table is keyed by section index; the minutes are for a runner at 11 m/s, 6.1 sections per minute. It is the set's data (`stages7`, `edge7` in `game/src/routes.ts`). Load per stage is measured (`--curve city-7`, skilled load pass, 40 seeds). It counts blocking encounters per minute spent in the stage's sections, runner / chaser.

| Stage | Sections (min) | Section types in | Officer rows per section | People vs chaser per gap (gap 0 included) | Van chance | Extra cash per half slot | Chaser edge m/s (by minute) | New | Load R / C |
|---|---|---|---:|---:|---:|---:|---|---|---|
| 1 | 0 to 5 (0 to 1) | street, pavement, park, courtyard, turn | 3 | 0.8 | 0 | 0 | 0.015 | base set | 13.7 / 11.6 |
| 2 | 6 to 11 (1 to 2) | same | 4 | 0.8 | 0 | 0 | 0.015 | more rows | 15.3 / 19.3 |
| 3 | 12 to 30 (2 to 5) | + crossing, underpass | 4.5 | 0.85 | 0 | 0 | 0.035 from minute 3 | cross traffic, stairs | 20.4 / 21.4 |
| 4 | 31 to 61 (5 to 10) | + arcade | 5 | 0.9 | 0.3 | 0 | 0.055 from minute 8 | arcade, van ambush | 24.9 / 24.2 |
| 5 | 62 to 91 (10 to 15) | + underpass-turn | 5.5 | 0.95 | 0.3 | 0 | 0.055 | bent underpass | 26.7 / 27.0 |
| 6 | 92 to 121 (15 to 20) | + concourse | 6 | 1.0 | 0.4 | 0.5 | 0.055 | concourse, extra cash | 27.9 / 29.5 |
| 7 | 122 on (20 to 30) | all ten | 7 | 1.0 | 0.45 | 1.0 | 0.06 from minute 22 | densest rows, most cash | 30.6 / 31.4 |

Rows: a fraction is the seeded chance of one row more. Park has two rows fewer, and a crossing keeps 4. The first two sections of stages 2 to 7 have one row fewer.

Extra cash: a bundle can also sit on the half slot halfway between two regular slots (66 m apart). The regular slots keep city-6's steady-state chance, and the price still doubles. Cash offered per minute is about $450 up to minute 15, $620 to $700 in minutes 16 to 20, and $860 to $940 from minute 21.

People against the chaser step in 1.2 s before his nominal arrival, which now includes the edge (`chaseTick`). The edge applies by tick, the same for both roles.

Measured numbers (`--curve city-7`, [curve-city-7.txt](curve-city-7.txt); bots, $0 wallet, 200 seeds; a person and a phone are not measured):

| Target | Measured | Met |
|---|---|---|
| 1. Casual runner vs autopilot chaser, median 1.5 to 3 min | 1.96 min (p10 0.62, p90 7.92) | yes |
| 2. Skilled runner vs autopilot chaser, median 8 to 15 min, clean share reaching 30 min at least 3 % | 14.81 min (p10 2.29, p90 24.77); 5.0 % reach 30 min, all clean (before the rules 7 touch fix: 14.82 min, 5.5 % raw, 5.0 % clean) | yes then; replaced in step 4 (see below) |
| 3. Load ratio 0.83 to 1.2 every minute from minute 3 | 0.88 to 1.09 (minute 2: 0.81, minute 1: 1.11); mean 0.98 | yes |
| 4. Index non-decreasing by stage; no minute-2 dip | runner load by stage 13.7, 15.3, 20.4, 24.9, 26.7, 27.9, 30.6; edge never falls; minute 1 13.5 < minute 2 15.7 | yes |
| 5. Something new every 5 min up to minute 20 | first appearances at minutes 0, 2.0, 5.1, 10.1 and 15.1 | yes |

Per minute, single minutes can dip by up to 1.4 encounters (minute 16 after the step at 15 is the calm stretch; minute 8 is sampling noise). The chaser bot's matched runs (both skilled: median 30 min, 63 % reach 30) are long because both roles now carry the same load. The autopilot runner is still caught in 0.35 min (B, not in this step).

Tuning, all on the same tool and seeds; the skilled median and clean share vs the autopilot chaser:
- With cash from stage 5: 14.93 min, 4.0 %.
- More cash earlier: 18.76 min, 6.5 %.
- A flatter edge (0.05 late): 15.24 min, 2.5 %.
- A steeper edge with more cash: 17.85 min, 1.5 %.
- 0.04 from minute 3: 14.29 min, 2.0 %.
- 0.04 / 0.06 with more cash: 17.12 min, 2.0 %.
- Cash from stage 6 with 0.4 / 1.0: 14.91 min, 2.5 %.
- Chosen (cash 0.5 / 1.0 from stage 6): 14.87 min, 4.0 % on the stage-5 start at section 61. Moving that start to section 62 so that minute 10 to 15 has a first appearance gave the final numbers above.

Cash earlier raises the median faster than the tail, and the edge moves both together. So a median well inside 8 to 15 together with a clean tail of at least 3 % was not found within the eight variants.

Rejected: 0, flat and lopsided; A alone, it balances the load but cannot set the run length; B alone, it never touches the player's own curve; C alone, the load stays at 1.9 and nothing new appears.

## Versioning

- city-1 to city-6 are released and frozen. Their digests in `game/tests/rules6.test.ts` (city-6 `61e64e85`) must not change. All changes go into a new set `city-7` with `rules: 7`, registered through `sets` (`routes.ts`). `current` moves to it, and the set gets its own digest test. Every new branch is behind `rules >= 7`, so earlier sets take the same code paths as today.
- The roadmap's metro chapter is planned as `city-7`; it moves to the next set (`city-8`). This is a naming note for the owner.
- Old recordings: a recording names its set (`setId`) and course revision (`course`, `recordings.ts:19-21`). City-6 recordings still validate and replay on frozen city-6 (`playback.ts:14`). Matchmaking picks only `setId === current` (`recordings.ts:198`), so they stop being chosen as opponents without a crash. Until local city-7 recordings exist, the scripted recordings fill in, made on `current` (`recordings.ts:103`).
- Deterministic: stage lookup by section index (the seed and the distance), the edge by tick, at 60 Hz, with no `Date.now` or `Math.random`. Recordings store inputs only.
- Built: `Route.stages`/`Route.edge` are set only for `rules >= 7`, and every new branch reads them. So city-1 to city-6 take the same code paths, and their digests are unchanged (`tests/rules6.test.ts`, untouched expectations). city-7 has its own digest `e220f60` (`tests/rules7.test.ts`).

## Step 2 plan

1. `routes.ts`: `stages7` table plus `stageOf(i)`; `city-7` (rules 7) using it in `mixed`, `candidate`, `populate` (rows, grandmother gaps from 0, calm sections); `current = 'city-7'`.
2. `config.ts` edge table by minute; `simulation.ts` `advance` uses it for the chaser on rules ≥ 7 only.
3. `tests/rules7.test.ts`: city-1 to city-6 digests unchanged; city-7 digest; stage types never appear before their stage; adjacency rules hold.
4. Number tests (fast sample): load ratio 0.83 to 1.2 from minute 3 on; the casual runner median 1.5 to 3 min.
5. The skilled median and the tail stay a reported `--curve` number (too slow for Vitest).
6. Re-tune the edge with `--curve city-7`; run `check:budget` on city-7 (lead); captures of each stage's first new type.
7. Then B (the autopilot runner's miss rate by minute) as its own step.

## Step 4: pressure on an error-free runner

The owner's phone test said city-7 was too easy to escape. Cause, measured with bots (runner steers and skips a seeded share of rows, vs the autopilot chaser, $0 wallet, 40 seeds, `--curve city-7 --quick` with the pressure set to 0):

| Skip share | 0 % | 2 % | 6 % | 20 % |
|---|---|---|---|---|
| Median / reach 30 / bribes per run | 30 min / 87.5 % / 3.23 | 25.1 min / 40 % / 3.23 | 15.1 min / 0 % / 2.23 | 2.1 min / 0 % / 0.55 |

The curve was tuned on the 6 % runner. The autopilot chaser is hit about 0.37 times a minute (3 m each), which eats most of the early edge. Each bribe sets him back 1.5 s, and an error-free runner can pay the three bribes he meets in 30 minutes.

**Rule (rules 7, city-7 only):** the chaser's edge gets extra pressure. It is `pressure.rate` × minutes since the runner's last hit or bribe (from the run's start before the first), capped at `pressure.cap`.
- `pressure7 = { rate: 0.005, cap: 0.02 }` m/s in `game/src/routes.ts`; `pressureAt` and `step` in `game/src/simulation.ts`.
- The state gets `free`, the tick of the last hit or bribe. It is set only on rules 7; it is undefined on earlier sets and so absent from their JSON, and their digests are unchanged.
- It comes from simulation state only, so recordings replay it. The debug stage start counts it from the staged tick.
- A casual runner (a hit every 35 s or so) gets under 0.003 m/s from it. An error-free runner reaches the cap after 4 minutes.
- A simpler lever, a steeper stage edge, was not taken: it hurts the casual runner as much as the expert, and target (a) comes first.

Tuning (`--quick`, 40 seeds; medians in minutes and reach 30 for skip 0 / 2 / 6 / 20 %):

| rate / cap | 0 % | 2 % | 6 % | 20 % |
|---|---|---|---|---|
| 0.01 / 0.04 | 14.3 / 0 % | 14.3 / 0 % | 11.6 | 1.9 |
| **0.005 / 0.02 (chosen)** | **23.3 / 25 %** | **15.8 / 7.5 %** | **13.3** | **2.0** |
| 0.004 / 0.03 | 23.3 / 20 % | 21.2 / 10 % | 13.3 | 2.2 |
| 0.003 / 0.02 | 25.0 / 40 % | 22.2 / 17.5 % | 13.5 | 2.3 |
| 0.01 / 0.02 | 21.1 / 7.5 % | 14.4 / 0 % | 11.7 | 1.9 |
| 0.008 / 0.025 | 20.6 / 7.5 % | 14.5 / 0 % | 13.0 | 2.0 |
| 0.015 / 0.02 | 19.8 / 2.5 % | 14.3 / 0 % | 11.6 | 1.8 |
| 0.007 / 0.02 | 23.3 / 10 % | 18.8 / 2.5 % | 12.7 | 2.0 |
| 0.006 / 0.022 | 22.8 / 17.5 % | 19.9 / 10 % | 12.5 | 2.1 |

Final, measured (full `--curve city-7`, 200 seeds, [curve-city-7.txt](curve-city-7.txt)):

| Target (priority order) | Measured | Met |
|---|---|---|
| (a) casual 20 %: median 1.5 to 3 min | 1.96 min | yes |
| (b) reach 30 falls as the skip share grows | 25.5 % → 5.5 % → 0.5 % → 0 % | yes |
| (c) expert 0 %: reach 30 10 to 35 %, median at least 12 min | 25.5 %, 22.75 min (3.03 bribes per run) | yes |
| (d) expert 2 %: median 8 to 18 min, reach 30 3 to 20 % | 19.48 min, 5.5 % | reach yes, median no (1.5 min over) |
| (e) skilled 6 %: median 6 to 12 min | 12.81 min | no (0.8 min over) |
| (f) load ratio 0.83 to 1.2 from minute 3, stages | 0.88 to 1.08; stage loads unchanged | yes |

The 40-seed quick runs put (d) and (e) inside or near their ranges (15.8 and 13.3), but the 200-seed run is higher. Variants that meet (e) (0.01 / 0.02: 11.7 min) fail (c) and (d) (7.5 % and 0 % reach). Within the 10 variants, (e) and (c) + (d) could not be met together, so the table keeps the higher-priority targets.

Start wallet (wallets persist; `--quick --wallet N`, 40 seeds), median and reach 30:

| Profile | $0 | $3,000 | $10,000 |
|---|---|---|---|
| expert 0 % | 23.3 min, 25 % | 29.1 min, 32.5 % | 29.1 min, 32.5 % |
| expert 2 % | 15.8 min, 7.5 % | 21.5 min, 12.5 % | 26.1 min, 12.5 % |

A carried wallet buys one or two extra bribes, after which the doubling price ($16,000 for the fifth) stops it. So $10,000 moves the 0 % profile no further than $3,000 does.

## Decisions (taken for the owner, delegated)

1. Set name: the curve is `city-7` (rules 7), and `current` moves to it. The metro chapter moves to `city-8`.
2. Judge: bot numbers against the autopilot chaser are the automatic check; the owner's phone runs are the acceptance. Only the fast targets are tests (load ratio, casual median); the skilled median and the tail are reported numbers.
3. Economy: the bribe price keeps doubling. The lever is cash by stage, a data column on city-7 only (extra bundles on half slots).
4. Targets as adjusted above (skilled median 8 to 15 min, at least 3 % clean reach 30 min, no minute-2 dip).
5. B (the autopilot runner's skill by minute) is not in this step.

## Found in step 2

- Chaser ahead in another lane: this was in the game, not only in the tool, and is **fixed in rules 7** (step 3).
  - Example: city-6 seed 53, tick 5412, the steering runner against the src autopilot chaser. The runner hits a parked car in his own lane, and the 3 m penalty (`simulation.ts` `advance`) puts him behind the chaser.
  - The chaser is in the next lane: the autopilot keeps out of a lane the next row blocks (`bot.ts` `autopilot`). The crossing catch needs the same lane, so the faster chaser stayed ahead and the runner won at 30 minutes.
  - Fix: on rules >= 7, a runner at or behind the chaser is touched whatever the lanes (`game/src/simulation.ts` `step`, `behind`), with a normal touch's consequences (bribe if the wallet covers it, otherwise caught). This covers any setback.
  - It also covers the mirror case, a chaser overtaking in another lane on the speed edge alone. That never happened with the autopilot chaser in 200 city-7 runs (8 passes, all after a setback; scratch count), but a person playing the chaser can stay out of the runner's lane.
  - city-1 to city-6 keep the old lane rule (digests unchanged). Test: `tests/rules7.test.ts`, city-7 seed 95, tick 6388, plus a constructed overtaking state on city-7 and city-6.
  - After the fix the tool reports no flawed runs, so the raw and clean shares are equal. Moved: skilled median 14.82 to 14.81 min; casual median 1.97 to 1.96 min and raw reach 30 from 1.0 % to 0 %; both casual raw reach 30 from 29.0 % to 29.5 %. Load is unchanged (that pass runs without catches).
- Owner playtest hook: `?debug&stage=N` (N from 1 to 7 on city-7; `game/src/main.ts` `staged`, `game/src/debug.ts` `stage`).
  - The run starts at the stage's first section, at the runner's nominal tick there. Traffic, vans and the edge keep their absolute timing.
  - The opponent plays on the autopilot (a recording does not fit a later start). The run saves no recording and leaves the wallet as it was; the result screen shows "Recording unavailable".
  - Other sets ignore it. It is type-checked only; it was not opened in a browser or on a phone.
- `npm run balance` (default mode) accepts bundles 66 m apart on rules 7 (half slots) instead of 132 m.

## Step 5: the chaser's run against the autopilot runner

**Cause.** A chaser whose opponent is not a human recording (first launch, or after a recording's last input) plays the autopilot runner. It runs into 35 % of the blocking rows it meets from the first second (`config.autopilotMiss`), about 5 hits a minute of 3 m each against a 6.5 m lead, and the scripted runners start with $0. So the skilled chaser bot caught it at a median of 0.35 min with 0.01 bribes per run (`curve-city-7.txt`). On first launch it was worse: the two scripted runner recordings play their own inputs for 65 to 71 s before the autopilot, and seed 27's recording has no inputs at all; the chaser bot caught them at 0.74 to 1.12 min (scratch run, 8 chaser skip patterns each).

**Rule (rules 8, city-8 only; three lines).**
- The autopilot runner's miss share comes from the set's table by run minute, `pilot8` in `game/src/routes.ts` (`[0, 0.05], [1, 0.1], [2, 0.15], [3, 0.2], [4, 0.25], [5, 0.35]`), read in `bot.ts` `mistake` at the tick; sets without the table (city-1 to city-7) keep the flat 35 %.
- The scripted runner recordings on rules 8 start with `scriptedWallet` = $1,000 (`game/src/recordings.ts`), so the first touch is a bribe: the chaser takes cash, the runner gets the grace and the setback, the price doubles.
- Their inputs are the autopilot runner's own (lever 3, needed: with the old scripted inputs the first-launch run ends within about a minute whatever the table says), so a first-launch chaser meets the same runner before and after the recording ends. The legacy (v2) scripted recordings and the scripted chasers are unchanged.

A human runner's recording is untouched: its inputs play as before, and only the autopilot part after its last input uses the table (by the run's minute). Deterministic: the table is read at the state's tick and the miss is seeded per row, so a replay makes the same mistakes.

**Tuning** (`node tools/balance.mjs --curve city-8 --chaser`, 200 seeds, 37 s; tables tried with `--try '{"pilot":...}'`, the wallet by editing the constant; skilled chaser p10 / median / p90 in minutes, bribes per run mean (median); casual chaser median, bribes mean; every variant ended 100 % of runs with a catch before minute 30):

| Variant | Table | Wallet | Skilled | Bribes | Casual | Bribes |
|---|---|---:|---|---|---:|---:|
| 0 (before) | flat 0.35 | $0 | 0.18 / 0.35 / 0.84 | 0.01 (0) | 0.35 | 0.01 |
| 1 | 0.04, 0.1 at 2, 0.2 at 4, 0.35 at 6 | $1,000 | 3.68 / 5.70 / 6.70 | 1.65 (2) | 6.52 | 1.90 |
| 2 | 0.04, 0.1 at 1.5, 0.2 at 3, 0.35 at 4.5 | $1,000 | 3.24 / 4.01 / 5.69 | 1.35 (1) | 5.35 | 1.60 |
| **3 (chosen)** | **0.05, +0.05 a minute, 0.35 from 5** | **$1,000** | **2.77 / 3.55 / 5.49** | **1.20 (1)** | **4.31** | **1.44** |
| 4 | as 3 | $0 | 1.06 / 2.03 / 4.52 | 0.39 (0; 61.5 % none) | 3.69 | 0.58 |
| 5 | as 3 | $2,000 | 3.92 / 4.73 / 5.57 | 1.99 (2) | 5.38 | 2.00 |
| 6 | flat 0.35 | $1,000 | 0.92 / 1.30 / 1.88 | 1.00 (1) | 1.39 | 1.00 |

Neither lever alone meets the targets: the table without the wallet leaves 61.5 % of runs without a bribe (4), the wallet without the table ends the run at about 1.3 min (6). Variant 3 is the most even ramp that meets every target with the skilled median nearest the middle of 2 to 5 min.

**Final** (full `--curve city-8`, 200 seeds, [curve-city-8.txt](curve-city-8.txt); bots, not a person):

| Target (priority order) | Measured | Met |
|---|---|---|
| (a) skilled chaser: median 2 to 5 min, p10 at least 1 min, 90 % caught before 30 | 3.55 min, p10 2.77, 100 % | yes |
| (b) bribes per run: median at least 1, mean 1 to 3 | median 1, mean 1.20 (skilled), $1,400 taken per run; casual 1, 1.44, $1,870 | yes |
| (c) casual chaser: median 3 to 8 min, 60 % caught | 4.31 min, 100 % | yes |
| (d) runner rows unchanged | see below | yes |
| (e) human runner recordings untouched | inputs replay as before; only the autopilot part follows the table | yes (by construction, `tests/rules8.test.ts`) |

First launch (the scripted runners 56 and 27 as opponents, chaser bot with 8 skip patterns each, scratch run): caught at 3.5 to 5.8 min with 1 or 2 bribes (was 0.74 to 1.12 min, 0 or 1).

Runner rows (200 seeds, $0 wallet, against the autopilot chaser; median min / reach 30 / bribes per run). This step does not touch them: `--curve city-8 --quick` prints the same runner rows on this branch and on its base 53ad5f6. The differences from city-7 are the metro's own effect or sampling noise:

| Runner skips | city-7 (`curve-city-7.txt`) | city-8 (`curve-city-8.txt`) |
|---|---|---|
| 0 % | 22.75 / 25.5 % / 3.03 | 23.13 / 19.5 % / 3.03 |
| 2 % | 19.48 / 5.5 % / 2.42 | 15.47 / 5.5 % / 2.40 |
| 6 % | 12.81 / 0.5 % / 1.57 | 12.94 / 0.0 % / 1.61 |
| 20 % | 1.96 / 0 % / 0.28 | 1.96 / 0 % / 0.29 |

Versioning: city-1 to city-7 have no `pilot` table and take the old code path; their route digests and their autopilot replay digests are unchanged (`tests/rules8.test.ts`, values from 53ad5f6). The city-8 route digest stays `d189aedf` (its bot sample does not use the autopilot); city-8's autopilot replay digest changed on purpose (`95285ba8`, as city-7, to `d556b688`). The run is narrow: 80 % of the bot runs (p10 to p90) end with a catch between 2.8 and 6.3 minutes, because the table reaches 35 % at minute 5 whatever the chaser does; a person varies more, and the owner's phone runs are the acceptance.
