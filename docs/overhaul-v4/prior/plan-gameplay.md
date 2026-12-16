# Tag Chain v4 gameplay: set `city-9` (rules 9), recording v4 — design (PARTIAL, 25 min budget)

All numbers below are design values (estimates) until `balance.mjs --curve city-9` measures them. Nothing was run.

## 0. What exists (pointers)
- Sets: `Registry<RouteSet>` `game/src/routes.ts:196-253`; city-1..8 registered in order, `current = 'city-8'` (:253, "current, not released"; city-7 is public, docs/roadmap.md:51). A set = weights + `rules` + optional data (`ambush`, `granny`, `stages`, `edge`, `pressure`, `pilot`) (:78-109). `Route` copies set data only when `rules >=` the rule that introduced it (:566-575).
- Rule gating: every new behaviour is `if (rules >= N)`: simulation.ts:39 (blocks), :46 (pressure), :64 (edge), :70 (stairs), :119-128 (free/behind); bot.ts:38 (pilot table); recordings.ts:113 (scripted pilot).
- How 7/8 stayed off older sets: new state field `free: undefined` (simulation.ts:24) so `JSON.stringify` digests of old sets do not change; digests pinned in tests (rules7.test.ts:46 `5a9a7288`; rules8.test.ts:50-52 city-5..8 autopilot digests, "values from 53ad5f6"); rules8.test.ts:28-34 asserts city-1..7 have no `pilot`.
- Recording: `RunRecording` types.ts:8-23 — `v: 2|3`, `setId`, `course`, `seed`, `startWallet`, `role`, cosmetics, `durationTicks`, `inputs: [tick, Action][]`, `result`, `meta`. Inputs only. `Action = 'L'|'R'|'J'|'S'` (types.ts:4); `J`/`S` are reserved and unused (input.ts:37 vertical swipe sends nothing; simulation.ts:59-62 ignores them).
- Wire: wire.ts:2 alphabet `['L','R','J','S']`, delta varint with action in low 2 bits, base64; `unpack` only for `v === 3` (wire.ts:21).
- Old versions: `migrate` accepts 2|3, throws otherwise (recordings.ts:10-13); `validate` checks set exists (:18) and `course === courseRevision` (:20) else throws; store `saved()` catches and skips but keeps the entry (:177-186); v2 read only for standalone replay (:188-197); matchmaking only `r.setId === current` (:217).
- Opposite-role replay: `opponent()` = recorded inputs until `durationTicks`, then `autopilot` (recordings.ts:90-95); main.ts:221-245 records local inputs `[state.tick, action]` and feeds the opponent; `playback()` replays a pair on `new Route(seed, setId)` (playback.ts:11-21). Each actor's `advance` depends only on its own inputs + route + tick (simulation.ts:52); cross-actor effects only in `step` (touch/bribe, :120-136).
- Seed: the next link reuses `opponent.seed` (recordings.ts:57, main.ts:190).
- Bots: `steer` dodges/collects (bot.ts:7), `mistake` seeded miss (bot.ts:37), `autopilot` (bot.ts:47). balance.mjs `--curve` (:252-265): load pass + survival pass, skip shares 0/2/6/20 %, `--chaser`, `--quick`, `--try`.
- Current targets (docs/phase2/decision.md step 4/5, city-8 measured): runner vs autopilot chaser, median min / reach 30: 0 % 23.13 / 19.5 %; 2 % 15.47 / 5.5 %; 6 % 12.94 / 0 %; 20 % 1.96 / 0 %. Targets: casual 1.5-3 min; expert-0 reach30 10-35 %, median >= 12; load ratio 0.83-1.2 from min 3. Skilled chaser vs autopilot runner median 3.55 (target 2-5, p10 >= 1), bribes mean 1.20 (target 1-3); casual chaser 4.31 (target 3-8).
- Fixtures: only `tests/fixtures/city-1..4.json` exist (routes.test.ts:3-5, route-feel.test.ts:14); city-5..8 are protected by digests.

## (a) Chosen mechanics (6) — one new input: `S` "dash" (role-dependent)
Principle (fairness in async): **a role's action changes only its own actor, never the other's course**, and its meter depends only on its own actor's history (time, own pickups, own close calls). Then a recorded opponent's presses land exactly as in its original run (until a touch/bribe, as today).

Per-actor state on rules 9 only: `pow?: { e, dash, rec, shield, magnet, combo, comboUntil, moved }` (all integers, ticks). Absent on rules <= 8 (keeps digests).

1. **Dash meter (both roles), input `S`.** `e` 0..1000. Fill: +1 every 6 ticks (100 s from empty), runner +250 per bundle, both +100 per close call (see 3), chaser +500 per radio pickup. `S` with `e < cost` is a no-op (still recorded).
   - Runner sprint: cost 1000; +2.5 m/s for 72 ticks (gain 3.0 m = one hit's penalty). A hit ends it. Collisions apply.
   - Chaser lunge: cost 600; +4 m/s for 24 ticks (+1.6 m), then `rec` 36 ticks at -2 m/s (-1.2 m) unless a touch happened during the lunge. Useful only inside ~2.7 m.
   - Telegraph: meter ring around the HUD wallet line; full = pulse. Sprint: streaks + lean; lunge: arms forward, 0.2 s wind-up pose for the opponent's view.
2. **Pickups (seeded route items, kind `power`, `for: role`).** Runner: shield (absorbs next obstacle hit within 900 ticks; not a touch), magnet (600 ticks: bundles in lane ±1 collected). Chaser: radio (+500 e). Chance per section by stage (city-8 stage index 0..6): runner 0, .15, .2, .25, .25, .25, .25; chaser 0, .1, .15, .15, .2, .2, .2. Type pick 50/50 shield/magnet. Placed on a half slot >= 6 m from any row (salt 901-904). Est. 1.2-1.5 runner, 0.8-1.2 chaser pickups/min from minute 2. Glowing token, colour per type, visible from 40 m.
3. **Close-call combo + cash multiplier.** Close call (sim, same rule as `feedback.ts:68` closeCall): pass a blocking row in an adjacent lane with own last lane change <= 30 ticks earlier (`moved`). `combo++`, `comboUntil = tick + 240`; a hit or timeout resets. Bundle value: combo 0 -> $100, 1-2 -> $150, >=3 -> $200. HUD reuses "Close! x2/x3" label + "x1.5/x2" next to wallet.
4. **Two new obstacles (registry `content.obstacles`).** Scooter rider: crosses the path like cross traffic (reuses vehicle `traffic/repeat` pose), 2x car speed, knock 19, any type except metro/underground, chance per section stage 2+ 0.15/0.2/0.25. Roadworks: static barrier `wide: 2` (blocks lane and lane+1), cones visible from 40 m, both roles, stage 1+ chance 0.1-0.2, never within 1 section of a van or metro end.
5. **Lucky trail (telegraphed random event).** Seeded per section (salt 920) from stage 2: chance .04/.05/.06; 5 bundles 6 m apart in one lane, yellow arrow sign 25 m (~2.3 s) before. Runner only (cash).
6. **Daily run + streak (UI only, local).** Menu button. Seed = hash(YYYY-MM-DD local date) mapped to 100000+ (avoids scripted 3/5/8/27/56) computed in `main.ts`/new `daily.ts`, never in sim. Opponent = `scripted(oppositeRole, seed)` (exists, recordings.ts:101). Streak in `tag-chain.daily.v1` `{last, streak, best}`. The run is a normal city-9 recording and joins the chain.
(7, optional after cut) Result card: canvas 2D PNG, role, time, metres, bribes, combo best, daily streak; `navigator.share` with file else download. No name, no network.

Strings (strings.ts tables):
| key | EN | UA |
|---|---|---|
| dash.runner | Sprint | Ривок |
| dash.chaser | Lunge | Кидок |
| dash.ready | Swipe up! | Свайп угору! |
| power.shield | Shield | Щит |
| power.magnet | Magnet | Магніт |
| power.radio | Radio tip | Підказка по рації |
| combo | Cash x{n} | Готівка x{n} |
| trail | Lucky street! | Щаслива вулиця! |
| obstacle.scooter | Scooter | Самокат |
| obstacle.roadworks | Roadworks | Ремонт дороги |
| daily | Daily run | Забіг дня |
| daily.streak | Streak: {n} days | Серія: {n} дн. |
| card.share | Share result | Поділитися |
| card.chain | Chain depth {n} | Ланцюг: {n} |

Input: swipe up / Space / ArrowUp / W -> `S`, sent only when `route.rules >= 9` (old sets never record `S`).

## (b) Determinism
- All placement from `sample(seed, index, salt)` (routes.ts:323) with new salts 900-960; no new RNG object, no state-carried RNG. Stage data in `stages9` (frozen).
- `pow` integers only; speeds are constants added in `advance`. No `Date.now`/`Math.random`/`performance.now` in simulation/routes/bot (grep test).
- `pow` created lazily in `step` when `rules >= 9` (or `initial(…, rules)`), so city-1..8 states serialize byte-identically.
- Daily seed: `daily.ts` (UI) turns the calendar date into a seed and passes it to `create()`/`Route`; the sim never sees a date. Unit test: same date -> same seed, pure function.
- Autopilot dash decisions are pure functions of state + route (needed: recorded opponents fall back to it).

## (c) Recording v4
- `v: 4` = same wire as v3 (2-bit alphabet, `S` already code 3), but `S` is live. Chosen over widening to 3 bits: zero codec change; a later v5 can widen.
- Rules: v4 requires set rules >= 9; v3 on a rules-9 set and v4 on city-1..8 throw in `validate` -> skipped. `migrate` accepts 2|3|4; anything else throws -> `saved()` skips, keeps in storage. `unpack` decodes v3 and v4. `saved()` keeps `v >= 3`. `create()` stamps `v: 4` when the set's rules >= 9, else 3 (scripted city-1..8 unchanged).
- An older cached build (service worker) reading a v4 entry throws in its `migrate` -> skipped, not crashed (already its behaviour).
- Tests: fixtures city-1..4 byte-identical (sha256 of each file pinned; no regeneration); rules7/rules8 digests unchanged for city-5..8; new `tests/fixtures/city-9.json` pair with `S` presses + pinned playback result; validate rejects v5, v4+city-8, v3+city-9; store skips a v5 entry without throwing and keeps it; wire round-trip v4.

## (d) Bot + balance
- `bot.ts`: `dash(state, role, route)`: runner sprints when `e >= 1000`, gap < 5 m and no blocking row within 30 m in its lane after the sprint; chaser lunges when same lane, gap <= 2.6 m, `e >= 600`, no blocking row within 3 m. Steer also chases pickups for its role like cash (bot.ts:12). `autopilot` and the steering bots both call `dash` on rules 9. `scripted` pilot inputs include it.
- balance.mjs: count sprints, lunges, pickups, close calls, combo cash per minute; touch share by lunge. Likely need `edge9` (start: edge7 +0.03 m/s from minute 3) — tune with `--try`.
- Targets city-9 vs city-8: casual 20 % median 2.0-3.5 min (city-8 1.96, a bit kinder); skilled 6 % median 10-16 (12.94); expert 0 % reach30 10-30 % (19.5), median >= 12; reach30 falls with skip; load ratio 0.83-1.2 from min 3 (unchanged gate); skilled chaser median 2.5-5 (3.55), p10 >= 1, >= 90 % caught; bribes mean 1-3; lunge share of touches 15-40 %; runner pickups 1.0-2.0/min, sprints 0.6-1.5/min skilled; cash offered/min <= city-8 +30 %.

## (e) Steps (one PR each)
1. [HARD] Recording v4 + `city-9` shell: register city-9 = city-8 data + rules 9 (no behaviour yet), `v:4` in types/migrate/validate/unpack/create/saved; `current` stays city-8. Files: types.ts, recordings.ts, wire.ts, routes.ts. Tests: new `rules9.test.ts` (version matrix, v5 skipped), fixture sha256 pins, digests unchanged. Rollback: revert; no data yet.
2. [HARD] Dash meter + `S` in sim: `pow`, sprint/lunge, close calls, combo cash. simulation.ts, config.ts (`dash9`), routes.ts. Tests: meter math by tick, press without energy no-op, recorded replay identical, city-1..8 digests unchanged, city-9 fixture pinned. Risk: digest drift via state shape.
3. [HARD] Bot dash + balance counters: bot.ts, recordings.ts (scripted), tools/balance.mjs; tune `edge9`. Acceptance: (d) targets on `--curve city-9`. Risk: runs become too long.
4. [ROUTINE] Input + HUD: swipe up/Space -> `S` on rules 9 (input.ts, main.ts), meter ring, combo label, strings. Captures in docs/v4/. **— MINIMUM SHIPPABLE CUT (owner playtest on preview, `?debug&set=city-9`) —**
5. [HARD-ish] Pickups (shield/magnet/radio) as route items: routes.ts populate, content.ts registry, simulation.ts; view tokens (cheap: one instanced mesh). Tests: placement law, deterministic, bot pickups/min.
6. [MEDIUM] Scooter + roadworks + lucky trail: routes.ts `stages9`, world.ts pose reuse, simulation.ts `wide`, scenery/crowd meshes (lite: boxes). Tests: chances by stage, telegraph distance >= 25 m, budget per tier.
7. [ROUTINE] Daily run + streak: new daily.ts, ui.ts, main.ts, strings. Tests: pure date->seed, streak rules (consecutive, gap resets, same day no double count).
8. [ROUTINE] Result card: ui.ts/photo.ts canvas, no metadata, local only.
9. Switch `current` to city-9 only on the owner's word.

## (f) Debate and rejected
- Art: tokens/cones/scooter must read at 390x780 in 2 s; one silhouette + one colour each. Performance: pickups instanced, scooter shares car batch; lite gets boxes; run `npm run budget` per step. Gameplay: dash gives both roles a decision; meters own-history-only keep async fair. Player: one new gesture only; meter pulse teaches it; daily gives a reason to return. Rights/privacy: no brands (generic scooter, no drink cans), card carries no name, daily/streak local, no network.
- Rejected: slow-time (time is shared by both actors; slowing it changes the recorded opponent's world). Ramps/jumps (needs vertical sim + new geometry; `J` stays reserved). Shortcuts/risk lanes (forks break the single-path route/`ahead` model and the 3-lane street; big art). Roadblock throw (alters the opponent's course; a recording cannot react to it: unfair). Dogs (leash across lanes is hard to read; animal rig cost). Trams (large mesh/budget, only fits Lviv). Puddles/ice (slowdown without a readable cause; stairs already slow). Random global events (blackout, rain) (view-heavy, hurts readability; lucky trail covers "luck"). 3-bit wire (not needed for one action).

NOT verified: no balance/test/budget runs; all numbers are estimates; scooter use of vehicle pose and `wide` collision not prototyped; UA wording not reviewed by a native speaker.
