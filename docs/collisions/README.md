# Hits that match the picture (city-26, city-27)

City-24 where a hit is what it looks like. Same sections and pickups; only what blocks, and when, is different.

![A scooter standing in a parked car before, the car gone after; a car on the crossing before and after](before-after.webp)

*Scooter before and after, cross road before and after.*

| What was seen | Cause | Now |
|---|---|---|
| Scooters riding through parked cars | Kerb cars are scenery, and nothing compared them with a scooter on the outer lane | No kerb car is drawn within 3 m of a scooter, on every tier and set |
| Cars on the crossing hit too late or not at all | A car blocked one lane at one line, though it is two lanes long and 1.72 m deep | A car blocks where its 3.95 x 1.72 m body is, all the way across |
| Hits while already in the next lane, and the reverse | The rules changed lanes in one tick, the picture slid for nine | The rules slide too: both read the position from the same nine ticks |

- A press still acts on its own tick. Leaving a lane early enough is what saves: the slide lasts 0.15 s.
- A second press during a slide carries on from where the actor is, 0.3 s for two lanes.
- Obstacles have a front and a back. Moving sideways into a car that is alongside is a hit.
- The same holds for runner and chaser. Scooters, people and road works have their own footprints.
- Cross roads are 2.8 m per lane, so there is always a way past two cars. Their cars move a lane in 23, 27 or 31 ticks.
- The tag is unchanged: it still goes by lane, not by the position in the slide. So does picking up cash.

The sizes are data of the set (`solid26` in `game/src/routes.ts`), the geometry is in `game/src/footprint.ts`, the meeting in
`simulation.ts` (`meet`). On lite the crossing car is now drawn at the size that hits.

## Balance (bots, not people)

`node tools/balance.mjs --curve city-26`, 200 seeds. The bots dodge by the new footprints.

| Check | Target | city-24 | city-26 |
|---|---|---|---|
| Casual runner, median | 2-3.5 min | 2.92 | 3.37 |
| Skilled runner, median | 10-16 min | 10.28 | 10.20 |
| Expert runner: median, reaching 30 minutes | 12+ min, 10-30 % | 17.51, 12.5 % | 17.99, 21 % |
| Skilled chaser: median, p10, caught | 2.5-5 min, 1+ min, 90 %+ | 4.08, 2.66, 100 % | 4.13, 2.67, 100 % |
| Lunge share of touches | 15-40 % | 19.1-34.7 % | 22.6-36.0 % |
| Cash offered per minute, skilled | at most $848 | $772 | $784 |

A bot that never misses reaches 30 minutes in 52 % of runs (37.5 %), and 13.0 % of the touches on it are lunges (10.8 %).
The chaser's edge is retuned for this (`edge26`).

**A way through:** the search over lanes and slides found one in 10,000 generated stretches and in whole 30-minute runs.

**Recordings and links:** sets up to city-25 keep their rules, and links made on them replay. Saved chains stay stored but are no longer matched.

**Rollback:** in `routes.ts`, `current` back to `city-24` and `dailySet` to `city-25`. Keep both new sets registered.

**Tests:** `game/tests/collisions.test.ts`, `passable.test.ts`.

**Captures:** real frames on Max, 390 x 700, software rendering, the same seed and place on both builds.

**Not verified:** on a phone, people instead of bots, and whether the slide feels as quick as before. The narrow Lviv streets draw their
lanes closer together than the rules count them, so a near miss looks tighter there.
