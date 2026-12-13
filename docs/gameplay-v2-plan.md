# Gameplay v2: plan

Status: plan only. Implementation is not started and not scheduled. Prompt for the implementer: `prompts/gameplay-v2-long.md`. Image prompts and sources: `prompts/gameplay-v2-image-prompts.md`, `game/assets-src/gameplay-v2/`.

## Goal
Make the run about reading people, not clearing objects: pick up cash, dodge plain-clothes officers who block the street, get help from grandmothers, and buy a second chance when caught. Make the 360-degree slow-motion orbit show up reliably.

## Rules of the new game
| Topic | Rule |
|---|---|
| Cash | Bundle = $100, in the safe lane. Pacing: 2 to 4 bundles per course, mean about 3 ($300 per 40 s run), so $1,000 takes at least 120 s of running on average over courses; no course above 4. The wallet is kept between runs |
| Bribe | Touch with wallet >= price (wallet carries between runs, stored in the recording as starting cash): pay, chaser gets the money, runner is immune ~2 s, chaser loses ~1.5 s. Price starts at $1,000 and doubles after every payment (1,000, 2,000, 4,000). Not enough money: the run ends |
| Officers | Sidestep across three lanes. Lane = function of (seed, officer, tick). A lean of 0.35 s or more before each move. Contact costs distance as today |
| Grandmothers, women | Walk on the pavements. About one hit per four officers: a bag swing knocks an officer off the road, the lane is open for ~3 s. Visible from 20 m |
| Controls | Left and right only. Jump and slide leave the game, stay in the recording alphabet |
| Orbit | Both roles. Triggers: bribe, near miss, grandmother's hit, final result. 1.4 to 1.8 s, real slow motion, cooldown ~5 s |
| Recordings | Format v2, storage key changes, v1 records skipped without a crash, bots regenerated |

Owner decisions: price starts at $1,000 and doubles each time; $1,000 cannot be collected in under 2 minutes.

**Settled by the owner:** a run can be shorter than 60 s. So the wallet is kept between runs on the device (saved locally) and each recording stores the starting wallet; the 2-minute pace is a cap on cash per second of running, about 3 bundles per run. Default run length 40 s, one constant.

## Steps
1. **Wait for the skin.** Merge PR #8 first. Both change the render code.
2. **World model.** Add cash, officer and pedestrian entries to the registries. World state is a pure function of (seed, tick). Update the course generator, recording version and storage key.
3. **Simulation.** Cash pickup, wallet, bribe with immunity and chaser delay, officer lanes with telegraph, knock-down and open lane, events for the camera and HUD. Tests first: perfect-reaction bot never hit on 200 seeds, idle player hit often, same inputs give same state on 50 recordings.
4. **Bots.** Regenerate the five recordings. One pays a bribe, one passes a grandmother's hit.
5. **Camera.** Find why the orbit was not seen (runner only, 1 s, rare triggers, reduced motion), then add both roles, new triggers and the notice for reduced motion. Evidence: a browser run recording angle and time scale, four screenshots.
6. **Art.** Models and textures from `assets-src/gameplay-v2/`: cash box, three officers, two grandmothers, two women, HUD icons. Procedural placeholders where a file is missing. Brighter hoodie for the runner (dark on dark asphalt today). Instance the crowd.
7. **UI and strings.** Wallet, bribe messages, grandmother message, reduced-motion notice, in Ukrainian and English. Controls help without jump and slide.
8. **Optional: caught cut-scene.** The `seq-caught-*` frames as a short sprite sequence on the result screen. Only if budgets allow.
9. **Balance and budgets.** Script that reports bundles per seed (min, median, max), the share of seeds where a perfect bot reaches $1,000, and how often an idle player is hit. `npm run budget` stays green: critical path <= 220 KB, +300 KB for new art, site <= 10 MB, <= 120 draw calls.
10. **Delivery.** Draft PR against `main`, no merge by the implementer. Unverified items listed: 60 fps on a real phone.

## Added: varied routes (version 3)
Prompt: `prompts/gameplay-v3-routes.md`. Run it only after version 2 is merged.

### In plain words
A segment is a brick of the route. A run is a chain of bricks picked by the seed: for example street, left turn, pavement with a crowd, road crossing, courtyard, park. A brick has a type, a length (60 to 120 m), a bend (straight, left, right), a look and its own hazards. With a run of about 40 s (about 440 m) that is 4 to 6 bricks, so the surroundings change about every 8 to 10 seconds. The same seed gives the same chain on every device.

| Segment | What changes in play |
|---|---|
| Street | Officers sweep across lanes |
| Pavement | Crowd of walkers, grandmothers close by, narrow lanes |
| Crossing | Cars pass in timed gaps; cross in a gap or lose distance |
| Courtyard | Parked cars, benches, laundry lines; officers hide behind cars |
| Park | Wide lanes, fewer officers, more cash, grandmothers more often |
| Underpass | Stairs down and up slow both roles briefly, dark tunnel, cash rich |
| Turn | 90 degree corner; the camera swings round the bend; lanes keep their meaning |

### How it looks like 3D
The course is a path of straight pieces joined by arcs. Distance along the path (z, as today) stays the simulation's only coordinate, so the catch rule does not change. The renderer places each brick in the world and the camera follows the path with a look-ahead into bends. Left and right keep meaning the lane, not the compass.

### Four requirements, one per goal
| Goal | Requirement |
|---|---|
| Player | A change about every 10 s, always announced a little before (a sign, a bend, stairs). No forks in the first version. Every hazard readable at first sight; the telegraph rule holds in every segment |
| Code | One shared segment interface; a new type is one file and one register line, like obstacles and themes. Simulation sees only distance; rendering is separate. Tests per type |
| Machine | Only the current, next and previous brick exist at a time, built from a pool and released after use. Crowds and props are instanced. Textures of a type load the first time it is needed. Lite tier gets flat shapes. Budgets per type |
| Scale | Each recording stores the id of the segment set it was recorded on. Released sets are frozen; new types go into a new set, so old recordings keep replaying |

### Rollout
Step 1: Street, Pavement, Crossing, Turn. Step 2: Courtyard, Park, Underpass. Each step is its own pull request.

Art: `game/assets-src/gameplay-v2/` holds all atlases and references. Real-photo files (`ref-underpass-stairs`, `ref-turn-vistas`) are modelling references only.

## Risks
| Risk | Answer |
|---|---|
| Officers unavoidable on some seeds | Telegraph rule plus a test over many seeds |
| Orbit becomes noise | Cooldown, only on four triggers |
| Old recordings break | Version 2, v1 skipped, nothing deleted |
| Budget overrun by people art | Atlas the characters, instance crowds, lite tier gets flat shapes |
| Two tasks conflict | Strict order: skin merged first |

## Order of work
Skin PR #8 merged, then gameplay v2 PR, then a phone test by the owner.
