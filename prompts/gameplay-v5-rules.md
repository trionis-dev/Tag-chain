# Gameplay v5: who is slowed by whom, and runs that end only by a catch or at 30 minutes

```
GOAL
A run never ends because a recording ran out. It ends when the chaser reaches the runner, or after 30 minutes when the
runner stops, looks back and the caption says the runner escaped. Officers slow only the runner. Grandmothers sometimes
block the chaser too. The owner will feel: playing either role, the run goes on until a real catch.

OWNER'S WORDS (translated, binding)
- Those who block the runner's way must slow the runner. They must not slow the chaser.
- Grandmothers must not only go for those who block the runner; sometimes they also block the way of the chaser.
- "I played the chaser and he simply won for some reason, although the runner could still run." No limits by route
  length or recording length. They run until the chaser reaches the runner.
- The only limit: the runner can run for at most 30 minutes. Then the runner stops, looks back and a caption says the
  runner got away.

CONTEXT PACK
- Game in `game/` (TypeScript strict, Vite, three.js, Vitest). Read first: AGENTS.md, docs/concept.md,
  docs/v3/report.md, then `game/src/simulation.ts`, `config.ts`, `world.ts`, `routes.ts`, `recordings.ts`,
  `playback.ts`, `main.ts` (function `play`), `ui.ts`, `strings.ts`, `crowd.ts`.
- Words: recording, opponent, runner, chaser, chain; cash, bundle, bribe, wallet. Never "ghost", never "coin".

FACTS (checked on main a1cf2b3; check again)
- `simulation.ts` `advance()` applies an officer hit to both roles: the chaser is slowed by officers today.
- Grandmothers exist only as `helper` + `strike` on an officer row: they stun one officer for `config.stun` seconds.
  Nothing blocks only the chaser.
- `main.ts` `play()` passes `opponent.durationTicks` as `endTick` with `endWinner` 'chaser' when the opponent's
  recording ended in a catch. So the run stops at the tick the old run stopped, and the chaser is declared the winner
  whatever the distance is. This is the owner's bug. `playback.ts` mirrors it.
- After a recording's last input the recorded actor simply keeps running straight with no inputs.
- `recordings.ts` already has a row-dodging bot for the scripted recordings (`botLead`, `botSkip`).
- The 30 minute cap exists (`capTicks`, runner wins). There is no look-back pose and the Ukrainian caption says
  "held out to the finish".
- Current set `city-4` (rules 4), recordings `v: 3`, `courseRevision` 2. Sets are frozen once released.

DESIGN (decided; record deviations under "assumptions")
1. New versioned rules, old data untouched. Add set `city-5` (rules 5) and make it `current`. Every behaviour change
   below is keyed on the set's rules (or a recording version bump if you need one). Recordings on city-1..4 replay
   exactly as today, or are skipped safely. Fixtures of old sets must still pass unchanged.
2. Officers and the chaser (rules 5): an officer row never knocks or sets back the chaser, and emits no near miss
   for the chaser. Vehicles (cars, cross traffic, the van itself) still hit both roles.
3. Grandmothers against the chaser (rules 5): a new encounter that only the chaser can collide with. It is generated
   deterministically from the seed, steps into a lane with a visible warning (same warning time as officers), and on a
   hit costs the chaser the same penalty and knock as an officer costs the runner. The runner passes through it
   untouched. Frequency: start at about one per 3 sections, never in the same row as an officer, never within the
   first 10 seconds. Draw it with the existing grandmother/woman figures and make it readable which side she is on
   (she faces and reaches towards the chaser).
4. End of a run (rules 5): no `endTick` from a recording. When the opponent's recording has no more inputs, the
   opponent continues under a deterministic autopilot that is a pure function of the simulation state (reuse the
   scripted bot's row dodging as a shared function; no randomness outside the seeded sampler). A recorded runner
   on autopilot dodges officers and cars; a recorded chaser on autopilot dodges cars and grandmothers. The run ends
   only by a catch (the bribe rule stays as it is) or at `capTicks` with the runner as winner.
   Playback of a v5 pair must reproduce the same result from inputs alone, including the autopilot part.
5. 30 minutes: on `capTicks` the runner stops, turns to look back, and the caption says the runner got away
   (Ukrainian: "Утікач утік", English: "The runner got away"; keep them in the tables). A simple turn of the
   existing figure is enough.
6. Balance: with officers no longer slowing the chaser the catch comes sooner. Run `node tools/balance.mjs` before
   and after and report median and spread of run length for a bot runner. If the median run for an attentive runner
   drops below about 60 seconds, tune only the new grandmother frequency (not speeds, not old sets) and say what you
   chose. Do not invent other rule changes; list ideas under "owner decisions".

OWNER ADDITIONS (binding, same branch; each covered by a test)
7. Autopilot runner makes mistakes. A recorded runner that continues on autopilot collides with at least 30% of
   the blocking rows it meets (officers and vehicles), so the player chaser can win or catch up and take a bribe.
   Decided per row with the seeded sampler (deterministic, replayable), target about 35% so the realised share stays
   at or above 30% over a long run; tested over many seeds. The autopilot chaser needs no forced mistakes.
8. Chaser end screen. If the player is the chaser, has taken at least one bribe in this run, and the run ends with
   the runner getting away, the chaser does not see a loss: a congratulation on a successful run and the sum taken
   (both tables; Ukrainian plain casual tone, e.g. "Вдалий забіг! Зароблено $N").
9. 30 minute caption for the runner: Ukrainian exactly "Вітаю, нарешті відірвався"; English "Congrats, you finally
   shook them off". (Replaces the wording in item 5.)
10. Orbiting camera only for the runner. The orbit (`camera.ts` / `CameraDirector`) happens only when the player is
   the runner; as the chaser it never orbits. Report what triggers it today.
11. Cash is for the runner only. The chaser never picks up bundles; his only income is the bribe, after which the
   chase goes on. Verify the simulation adds to the wallet only for the runner, and on the chaser's screen a bundle
   is not shown as collected by the chaser (no pickup effect, no wallet change, HUD shows only bribes taken).
Confirmed by the owner: vehicles hit both roles; officers hit only the runner; the bribe rule stays.
Not in this task: more car types, new route content.

STEPS
1. Read, confirm the facts, write the plan at the top of docs/v5/report.md. (20 min)
2. Rules 5 in the simulation and route generation, the autopilot, the end-of-run change in `play()` and `playback`.
3. Drawing: the grandmother against the chaser, the look-back at 30 minutes, the caption.
4. Tests for every rule above: officer does not touch the chaser on rules 5 but does on rules 4; the new grandmother
   hits only the chaser; a run against a short recording goes on past its last input and ends by a real catch; a
   v5 pair replays to the same result; the cap gives the runner the win; old fixtures unchanged.
5. One clean verification run and the report (at most 40 lines).

PROOF
- In `game/`: npm ci && npx tsc --noEmit && npx vitest run && npm run build && npm run check:images &&
  npm run check:privacy && BUDGET_FRAME=info npm run check:budget && node tools/balance.mjs. Paste real result lines.
- Real captures by `game/tools/shots.mjs` saved in `docs/v5/`: the grandmother stepping in front of the chaser, and
  the 30 minute ending (use the debug time scale; say how).

RULES
- Work only in the worktree and branch you were given. Commit there; do not push, open no pull request, touch no other
  branch. Commit author `trionis-dev <trionis-dev@users.noreply.github.com>`, no trailers. No personal names, emails,
  account data or model names anywhere.
- Never delete or weaken a test, a budget or a limit. Each changed existing test gets one report line saying why.
- Fixed 60 Hz deterministic simulation, no `Date.now` or `Math.random` in it; recordings store inputs only.
- Do not edit `package.json`, `tools/budget.mjs`, `assets-src/**` or `.github/**`.
- Invented people only; no real brands or emblems. Strings in Ukrainian and English tables.
- A claim you did not check is written as "unverified".

STOP AND REPORT INSTEAD OF GUESSING WHEN
- an old set's fixture changes; a budget or test passes only by loosening; the autopilot cannot be made deterministic
  for playback; the change needs a new stored-data format that would drop existing local recordings.
```
