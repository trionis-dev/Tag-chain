# Coffee and whistle (city-24, city-25)

City-22 with two pickups that say at a glance what they do. The rules are the same in Kyiv and Lviv.

![A coffee on the road, steam, the warm trail of the sprint, the same on lite; a whistle, its wave, the runner lit up, the same on lite](run.webp)

- **Runner, a coffee to go:** fills the sprint ring. Steam rises on the pickup, and the next sprint leaves a warm trail.
- **Chaser, a whistle:** fills the lunge ring. A wave runs out over the road, and the runner is lit up for a second and a half.
  It takes the radio's place, which filled half the ring, and lies on the road half as often.
- One runner pickup in three is a coffee; the others are shields and magnets as before.
- The ring in the HUD jumps when it is filled. Both players see both effects.
- A whistle, like the radio before it, stays on the road until the chaser passes it; it used to vanish when the runner did.

The rules are in `game/src/simulation.ts` (`advance`) and `config.ts` (`pickup24`), the shapes in `game/src/visual/alive.ts`, the effects
in `visual/particles.ts` (medium, max) and `alive.ts` (lite), their timing in `visual/brew.ts`. The figures are boxes of the crowd's batch
and the effects quads of the particles' draw: no new draw call, texture or geometry.

## Balance (bots, not people)

`node tools/balance.mjs --curve city-24`, 200 seeds.

| Check | Target | city-22 | city-24 |
|---|---|---|---|
| Casual runner, median | 2-3.5 min | 3.38 | 2.92 |
| Skilled runner, median | 10-16 min | 10.37 | 10.28 |
| Expert runner: median, reaching 30 minutes | 12+ min, 10-30 % | 18.23, 22.5 % | 17.51, 12.5 % |
| Skilled chaser: median, p10, caught | 2.5-5 min, 1+ min, 90 %+ | 4.01, 2.63, 100 % | 4.08, 2.66, 100 % |
| Lunge share of touches | 15-40 % | 17.5-33.1 % | 19.1-34.7 % |
| Cash offered per minute, skilled | at most $848 | $723 | $726 |

Coffee gives the runner about 0.9 sprints a minute instead of 0.6, so the chaser's edge after the first minute is higher (`edge24`).

**Recordings and links:** older sets are untouched, so links made on them replay. Saved chains stay stored but are no longer matched.

**Rollback:** in `routes.ts`, `current` back to `city-22` and `dailySet` to `city-23`. Keep both new sets registered.

**Tests:** `game/tests/coffee-whistle.test.ts`.

**Captures:** real frames, 390 x 780, software rendering. The capture script triggered the pickups.

**Not verified:** on a phone, people instead of bots, whether a new player understands both at first sight. Neither has a sound of its own.
