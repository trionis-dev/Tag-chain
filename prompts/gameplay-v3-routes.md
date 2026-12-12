# Gameplay v3 prompt: varied routes (works for Opus 5.5 or Astra 6.3, medium effort)

Run only after gameplay v2 (PR #11, branch `astra-gameplay-v2`) is merged to `main`; it builds on the world model from v2. Design in plain words: `docs/gameplay-v2-plan.md`, section "Added: varied routes". Owner decision: ALL seven route types (Street, Pavement, Crossing, Turn, Courtyard, Park, Underpass), their transitions, and photorealistic graphics are the MINIMUM for the MVP release, not optional extras (see MVP RELEASE MINIMUM below). Work may be split into several pull requests, but v3 is not releasable until every item of that section is met.

```
Make the route of "Tag Chain" (repository trionis-dev/Tag-chain, `game/`, TypeScript strict, Vite, three.js, Vitest) vary along the run instead of always being a straight two-way street. The reader is the repository owner, who will play it on a phone and read the diff. Read first: `docs/gameplay-v2-plan.md`, `docs/concept.md`, `game/README.md`, `game/ASSETS.md`, `game/assets-src/gameplay-v2/README.md`, and the code. Terminology: recording, opponent, runner, chaser, chain.

# MVP RELEASE MINIMUM (owner decision; release gate, nothing here may be dropped or postponed to save budget)
1. All seven route types ship: Street, Pavement, Crossing, Turn, Courtyard, Park, Underpass. Each has its own simulation rules, not only a different colour or props: Crossing (cars in timed gaps), Courtyard (parked cars, officers hide behind them, laundry lines, benches), Park (wide lanes, fewer officers, more cash, grandmothers more often), Underpass (stairs slow both roles briefly inside the simulation, dark tunnel, cash rich).
2. Transitions are part of the route: every pair of neighbouring segments joins without a visible seam, jump, or pop (road surface, kerb height, facade rows, lighting and fog fade, camera path, lane positions). Include entry and exit pieces (ramp into the underpass, gate into the courtyard, park entrance, crossing approach with signs). A script checks every pair of types in both directions, over 500 seeds, and reports the result.
3. Photorealistic graphics for the setting: every route type uses photographic textures and props of Ukrainian city places (not flat colours or plain boxes). Courtyard, park and underpass each get their own photographic atlas or set, with sources in `game/assets-src/` that never ship, and stay inside the budgets of every tier (lite may use cheaper variants but must still read as the same place).
4. People are movie-realistic (see CHARACTERS AND ANIMATION): no cut-out faces on blocky bodies, no plinths or boxes under feet.
5. Released route sets stay frozen: a new set id for new weights; old recordings still replay.
6. Proof: phone-size screenshots of every type and every transition in `docs/v3/routes/` for all three tiers, a balance report over 500 seeds with all types, tests for each type's rule and for transition continuity. Frame checks measured only in headless SwiftShader are reported as such; the owner judges on a real phone.

# OUTCOME
A course is a chain of SEGMENTS picked by the seed. A segment has a type, a length (60 to 120 m, tune), a bend (straight, left, right), a look and its own hazards. The 40 s run limit is removed (see RUN LENGTH): segments are generated one after another from the seed for as long as the run lasts, and the surroundings change about every 8 to 10 seconds.
Step 1 types: Street (officers sweep across lanes), Pavement (crowd of walkers, grandmothers close by, narrow lanes), Crossing (cars pass in timed gaps; cross in a gap or lose distance), Turn (a 90 degree corner; the camera swings round the bend). Step 2 types: Courtyard (parked cars, benches, laundry lines, officers hide behind cars), Park (wide lanes, fewer officers, more cash, grandmothers more often), Underpass (stairs down and up slow both roles briefly, dark tunnel, cash rich).

# STARTING POINT (facts from the v2 review, check them against the code)
- v2 modules: `world.ts` (seeded world: officers, pedestrians, cash as a function of seed and tick), `crowd.ts` (instanced pedestrians), `bot.ts` (scripted recordings), `camera.ts` (director for both roles, 1.6 s orbit, five-second cooldown), `simulation.ts`, `recordings.ts` (format v2, starting wallet stored in the recording, v1 skipped).
- Tools to extend, not rewrite: `game/tools/balance.mjs`, `game/tools/orbit.mjs`, `game/tools/budget.mjs`, `game/tools/make-assets.mjs`.
- Baseline numbers: critical path 132.9 KB gzip, photo theme 501 KB, characters 73 KB, whole site 1.39 MB, medium tier 43 draw calls and about 20k triangles, 31 tests. Keep all budgets green and report the new numbers next to these.
- v2 gave every course exactly 3 bundles (min, median and max all 3), so no course is richer than another. Segments must change that: Park and Underpass carry more cash, Pavement and Crossing less, while the cap of $1,000 per 120 s of running still holds on every course.
- In v2 a clean player with no spending can afford the first bribe only after four runs. After segments, report this number again and keep it between three and five runs.
- Officers, grandmothers and women in v2 are built from the existing procedural models; only the cash bundle uses an owner image. In step 1 give the officers (three outfits), the grandmothers (two) and the women (two) textures and colours from the owner's references in `game/assets-src/gameplay-v2/` where they fit, within the character budget.
- The device wallet is shared by both roles. Do not change that.

# HOW IT LOOKS 3D
The course is a path of straight pieces joined by arcs. Distance along the path (z, as today) stays the simulation's only coordinate, so the catch rule and the three-lane model do not change. The renderer places each segment in the world and the camera follows the path with a look-ahead into bends. Left and right keep meaning the lane, not the compass. The 360-degree orbit must look right on bends and in tunnels (near plane, fog, light).

# FOUR REQUIREMENTS
1. Player: a change about every 10 s, always announced a little before it (a sign, a bend, stairs). No forks. Every hazard is readable at first sight and the telegraph rule from v2 holds in every segment. A course never starts or ends inside a bend. Test these over many seeds.
2. Code: one shared segment interface and a registry (like obstacles and themes). A new type is one file plus one register line. The simulation sees only distance and a segment's hazard data; rendering is separate. Each type has its own tests. Segment lengths and weights live in `config.ts`.
3. Machine: only the current, next and previous segment exist in memory; build them from a pool and release them after use; instance crowds and props; textures of a type load the first time it is needed and are shared as atlases; the lite tier gets flat shapes and colours. Per-type budgets in `npm run budget`, on top of the existing ones (critical path <= 220 KB gzip, whole site <= 10 MB, <= 120 draw calls, decoded textures <= 64 MB). Measure that nothing leaks over 50 consecutive runs.
4. Scale: each recording stores the id of the segment set it was recorded on (a new field, recording format v3 or a minor bump; decide and document, keep v2 records replaying). Released sets are frozen; a new type goes into a new set. Replaying any stored recording gives the same result as when it was recorded. Test it with a fixture recording per set.

# ART
Use the images in `game/assets-src/gameplay-v2/` as the owner's sources (atlases for pavement shopfronts, courtyard, park, underpass, road crossing; references for cars, street props, crowd, traffic people, stairs, turns). `ref-*` and the two real-photograph references (`ref-underpass-stairs`, `ref-turn-vistas`) are looks for modelling only and never ship; originals never ship either; convert to WebP or AVIF and list every shipped asset in `game/ASSETS.md` with source and licence ("generated by the repository owner with an image generator; owner checks the terms; not CC0"). Where a file is missing build a procedural placeholder and list it under "Needed". No real brand names, badges or lettering.

# RUN LENGTH (owner decision: the 40 s limit is off)
- Remove the fixed 40 s run limit (`config.seconds`, `limit` in config.ts, recordings.ts, simulation.ts, ui.ts). A run ends only when the runner is caught, or at the new hard cap of 30 minutes (`config.maxMinutes: 30`, 108,000 ticks), when the runner wins. The HUD shows elapsed time (mm:ss) instead of a countdown.
- The course is endless: segments are generated lazily from the seed (still deterministic), only current, next and previous in memory, with pooling; nothing is pre-built for 30 minutes. Memory and draw calls stay flat over a 30-minute run (add a leak/stability check: simulate 30 minutes headless in tests, and one long browser run in the budget script).
- Speed and danger: the chaser gap logic must stay winnable over long runs. Add a slow difficulty ramp (officer density, gaps between cash) tuned so an average player is caught somewhere between 1 and 5 minutes, and a very good one can last much longer. Report the numbers from the balance script.
- Cash pacing: keep the owner's rule that $1,000 cannot be collected faster than about 2 minutes of running on average (bundles per minute, not per course). Wallet and bribe prices stay as in v2.
- Recordings: still inputs only, but a 30-minute recording must stay small (store inputs as run-length or delta encoded events; target under 50 KB for 30 minutes, report real size) and keep the segment-set id. Replays of long recordings must stay identical. Bump the recording version and skip old recordings safely, as v2 did. The opponent pool picks a recording for the same role pair; a recording that ends (caught) ends the match.
- The scripted bot recordings are regenerated for the new rules; the first-launch experience is still a short match.
- Tests: no limit at 40 s, result at 30 minutes, determinism of lazy generation (same seed, same segments regardless of generation order), recording size, replay equality.

# CHARACTERS AND ANIMATION (part of v3, after the routes work builds)
GOAL: every person in the game (runner, chaser, officers, grandmothers, women, passers-by, crowd) must look movie-realistic, like a live-action film still at phone size: believable faces with eyes, brows, nose and mouth shaped by light, skin tones and hair, real fabric texture and folds on clothes, hands with fingers, natural proportions, no mannequin or toy look. Invented people only, no likeness of real persons. This is a target for the whole v3 sprint, checked in the screenshots, within the budgets below.
Owner references already in `game/assets-src/gameplay-v2/`: `ref-actions.jpg`, `ref-actions-woman-runner.jpg`, `ref-actions-granny-b.jpg` (run, stumble, fall, get up, stop poses for the runner, a woman and a grandmother), `seq-caught-1/2/3.jpg` (storyboard of the runner being stopped and taken away; a game scene, keep it neutral and non-graphic), `icons-hud.jpg`, `cash-sheet.jpg`. Plus the runner and chaser looks `ref-runner.jpg`, `ref-chaser.jpg` and the fabrics.
1. Runner and chaser polish: replace the painted face and blob hands with readable ones (simple shaped hands with a thumb, nose and brow relief, hair or cap detail), hide the capsule joints (overlapping sleeves, cuffs, knees), keep the hoodie, pink cap, pixel uniform and sleeve patch. Characters stay under 400 KB total.
2. Animation set per role from the action strips: run cycle, lane change lean, stumble, fall and get up, stop, caught. Build them as procedural pose keyframes on the existing rigs (no skinned imports) with timing from the strips; the same poses for the recording replay, driven only by simulation state so replays stay identical.
3. Caught sequence: a short 3-frame sprite or pose sequence on the result screen from `seq-caught-*`, only if the budget allows; skip otherwise and say so in the report.
4. All other people (officers, grandmothers, women, crowd): same movie-realistic level as the two main characters, with face and hand detail on the near ones and a cheaper variant for the far crowd; use the `ref-*` sheets and `fabric-disguise.jpg`; far crowd may be flat cut-outs from a photographic atlas if the budget requires. Keep `cast` within its budget.
5. Screenshots of every pose for both roles in `docs/v3/characters/`, checked on phone size, plus one orbit per role.
Order: do the polish first (can be a separate pull request if the routes work is large), then animation.

# BUDGETS AND AUTOMATIC QUALITY TIERS (hard limits, set for the Telegram mini-app case)
Context: the game may run inside the Telegram in-app browser on weak Android phones and on mobile networks. Network is rarely the bottleneck (Ukraine mobile median is roughly 45-80 Mbit/s, weak users 2-5); device memory, GPU and heat are. Figures are estimates; measure and put real numbers in the report.
Three tiers, chosen automatically, with a manual override in settings (stored on the device):
| | lite (minimum) | medium (normal) | max |
|---|---|---|---|
| to first frame (gzip) | <= 0.5 MB | <= 0.7 MB | <= 1 MB |
| whole package | <= 1 MB | <= 1.5 MB | <= 3 MB, loaded in parts after the first frame |
| decoded textures | <= 64 MB | <= 128 MB | <= 192 MB |
| everything in memory (JS + GPU) | <= 150 MB | <= 200 MB | <= 256 MB |
| triangles per frame | <= 15k | <= 25k | <= 45k |
| draw calls | <= 30 | <= 50 | <= 80 |
| frame rate | steady 30 | 60 | 60 |
Rules:
1. Add `max` next to the existing lite and medium tiers through the same tier registry; max is extra content only (higher texture resolution, normal maps, denser props and crowd, longer view distance, softer shadows), never different rules. The simulation, recordings and results are identical on every tier.
2. Automatic choice, in this order, and write down the method:
   - Start on medium (or lite when `navigator.deviceMemory` <= 2, `hardwareConcurrency` <= 4, or a known weak profile). The first frame never waits for max assets.
   - Measure, do not guess: time the real downloads of the first-frame assets (bytes / seconds), sample frame time for the first seconds of play, and read `navigator.connection` (`effectiveType`, `downlink`, `saveData`) where it exists (not on iOS Safari, so it can only add information, never be required). `saveData` on forces lite.
   - Promote to max only when the measured download is fast (for example >= 8 Mbit/s over the first-frame assets) AND frame time is steady (for example 95 percent of the last 120 frames under 14 ms) AND memory headroom is there. Max assets then load in the background, in parts, never during a run: between runs or on the menu.
   - Demote at once and for the rest of the session when frames drop (for example 10 percent of frames over 20 ms in a 3 s window), when a memory warning or a lost WebGL context happens, or when the device reports thermal pressure where available. Never promote again in the same session after a demote.
   - Remember the last good tier on the device, but re-check it each session; do not trust a stored value after an update.
   - A tier switch never changes a run in progress: apply it at the next run or on the menu.
3. Segments (see the four requirements) load their max extras per segment and release them with the segment; the leak check covers all three tiers.
4. Telegram: if `window.Telegram?.WebApp` exists, read it only for platform and theme; keep the game fully working without it. Do not add the SDK dependency in this step, only a guarded read.
5. `npm run budget` checks every table row per tier and fails on any breach. Add a per-tier line to the report. Report separately what was measured in a real browser and what was only estimated.
6. Manual quality setting, in the menu (settings): four choices, "Auto" (default), "Lite", "Medium", "Max", in Ukrainian and English. A manual choice is stored on the device and switches the automatic logic off; "Auto" turns it back on. Show the tier in use and, in Auto, a one-line reason ("weak connection", "frame drops", "fast device"). Picking Max on a weak device is allowed but shows a short warning, and the frame-drop guard may still step down once with a message; the player can raise it again by hand. Changes apply at the next run or on the menu. Add a test for the stored choice and for Auto resuming.
7. Extend `tools/shots.mjs` to produce the same view for lite, medium and max so the differences can be reviewed.

# CONSTRAINTS
- Fixed 60 Hz simulation, seeded RNG, no Date.now or Math.random in the simulation. Same seed and inputs give the same state and result.
- Existing tests change only where a rule changed; one line in the report per changed test; never delete or weaken a test to get green.
- Do not change the bribe, wallet, officer or grandmother rules from v2, except where a segment gives them different weights.
- Strings in Ukrainian and English tables for new signs and messages.

# ACCEPTANCE
- `npm ci && npx tsc --noEmit && npm test && npm run build && npm run budget` pass for all three tiers.
- A test or script shows the automatic tier logic: fast network and steady frames lead to max, slow network or weak device stays lite or medium, frame drops demote and never promote again.
- A script reports, over 500 seeds, the segment mix, run length in segments, and that no course breaks the requirements in item 1.
- Screenshots of each new segment type and of one orbit on a bend, in `docs/v3/`.
- No "ghost" wording anywhere.

# DELIVERY
New branch from `main`, DRAFT pull request against `main`, no merge, no changes to other branches. Report (max 40 lines): what changed, test list with changed tests explained, budget numbers including leak check, assumptions (max 10 lines), what is not verified (60 fps on a real phone).
```
