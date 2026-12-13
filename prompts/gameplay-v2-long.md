# Gameplay v2 prompt: cash, plain-clothes officers, grandmothers, a camera effect you can see

Run **after** the skin upgrade PR is merged. Branch from `main`. Until then do not start: both touch the render code and would conflict.

Unlike the skin prompt, this one **changes the simulation**. Recordings of v1 stop being valid on purpose; the recording format version goes to 2.

```
Change the gameplay of "Tag Chain" (browser endless runner in `game/`, TypeScript, Vite, three.js). The reader is the repository owner. Read `docs/concept.md` and `docs/acceptance.md` first. Terminology: recording, opponent, runner, chaser, chain, as in `docs/concept.md`; use no other word for the opponent. Never write "coin" in code, UI or docs after this change.

# OUTCOME
1. CASH INSTEAD OF COINS. The runner collects bundles of banknotes. One bundle is $100 (`config.bundle`). Cash is scarce and paced: $1,000 can never be collected faster than 2 minutes of running. With a shorter run this means about 3 bundles per run. Enforce a cap per course in the generator (cash available per second of running, never above $1,000 per 120 s) and test it over many seeds. Bundles sit in the safe lane. The HUD shows the wallet in dollars. All coin art, text and tests are replaced.
2. THE WALLET CARRIES BETWEEN RUNS, AND THE BRIBE GETS DEARER. The run is shorter than 60 s (`config.seconds`; default 40, tune it by feel and report). The wallet is saved on the device between runs. Each recording stores the wallet the player started with (a new field in the v2 recording), so replaying it gives the same result everywhere. When the chaser touches the runner and the wallet holds at least the current price, the run does NOT end: the runner hands over the price, the chaser's wallet grows by the same amount, the runner gets a short grace period (`config.grace`, about 2 s, cannot be caught) and the chaser loses about 1.5 s of ground so the same touch is not repeated at once. The price in a run starts at `config.bribe = 1000` and doubles after every payment in that run (1,000, 2,000, 4,000, ...) and resets for the next run. Without enough money a touch ends the run. The HUD shows the wallet and the current price; the chaser's HUD shows the money taken. Money paid is lost; money in the wallet when a run ends by a catch without a bribe is kept.
3. OBSTACLES ARE PLAIN-CLOTHES OFFICERS, NOT OBJECTS. Rails, gates and boxes are removed. Instead, officers in civilian clothes stand and sidestep across the three lanes and block the road. Their lane over time is a pure function of (course seed, officer id, tick): irregular to a human, identical on every device and in every replay. Rules:
   - Every lane change is telegraphed: a visible lean or glance for at least 0.35 s before the officer moves, so the runner can read it and adapt. At the moment a runner arrives there must always exist at least one lane that an attentive player can reach. Prove this with a test (a perfect-reaction bot finishes any of 200 seeds without a hit; a bot that never moves is hit often).
   - Contact costs the same as a collision does today (distance penalty and hit flash); the numbers stay in `config.ts`.
   - Jump and slide stop being gameplay. Keep them in the recording's action alphabet and in the parser (so the format stays readable) but remove them from controls, help text and tutorial. State this in the PR.
   - The chaser meets the same officers at the same ticks, so the world is fair for both roles.
4. GRANDMOTHERS AND WOMEN HELP. Pedestrians (grandmothers with checked bags, women with shopping bags) walk on the pavements on both sides. From time to time, at times chosen from the seed, one of them steps onto the road and hits a nearby officer with her bag: the officer staggers off the road and that lane is open for `config.stun` (about 3 s). It must be visible from at least 20 m away so the runner can plan around it. About one such event per four officers. It uses no recorded input; it is part of the seeded world, so it is the same in every replay. If the chaser arrives while the lane is open, they benefit too: accept it and mention it in the PR.
5. THE 360-DEGREE SLOW-MOTION ORBIT MUST BE SEEN. The owner does not see it. Current code (`camera.ts`, `config.camera`) only orbits for the runner, for 1 s, on rare triggers (a "star" obstacle, a sharp change of gap, or a catch), with an 8 s cooldown, and it is silently disabled when the operating system asks for reduced motion. First find out and write down in the PR why it was not visible (check these causes with a real browser run, do not guess). Then make it reliable:
   - Works for both roles.
   - Fires on: a bribe, a near miss of an officer (gap of one lane or less), a grandmother's hit, and the final result. Cooldown about 5 s so it does not become noise.
   - Lasts 1.4 to 1.8 s with real slow motion, a full 360 degrees around the player, and looks right at 0, 90, 180 and 270 degrees.
   - If reduced motion is on, the effect is skipped but a one-line notice in the settings explains why and how to turn it on.
   - Evidence: a Playwright run that records the director angle and time scale per frame and proves a full 0 to 2π turn with the slowed scale, plus 4 screenshots of one orbit in `docs/v2/`. Add unit tests for the director.

# DETERMINISM AND COMPATIBILITY
- Fixed 60 Hz simulation, seeded RNG, recordings are inputs only. Same seed plus same inputs gives the same state, wallet and result. Add a test that replays 50 random recordings twice and compares.
- Recording `v` becomes 2 and the storage key changes accordingly. v1 records found in storage are skipped without a crash and without deleting them. `validate()` rejects v1 where a v2 is required.
- Regenerate the 5 scripted bot recordings. The bots must show the new mechanics: one pays a bribe, one passes next to a grandmother's hit.
- Existing tests are updated only where the rule changed (coins to cash, obstacle types, v1 to v2). For each changed test write one line in the PR saying why. Do not delete or weaken a test to get green.
- Keep the registries (Obstacle, Character, Cosmetic, MapTheme). Officers, grandmothers and women are Character or Obstacle entries, not special cases in the render loop.

# ART AND ASSETS
- Characters and props: plain-clothes officer (three outfits), grandmother (two), woman (two), cash bundle. Look at `game/assets-src/gameplay-v2/` (the owner adds generated reference images there; see `prompts/gameplay-v2-image-prompts.md` for what each file is). Use them as reference or texture where they fit, as in the skin work. If a file is missing, build a procedural low-poly placeholder with flat colours and say so in `game/ASSETS.md` under "Needed".
- Officers must look like civilians who are obviously police by small tells (earpiece, badge on the belt, stance). No real police emblems, uniforms, insignia or lettering. No real banknote design on the cash: a stylised fictional note.
- Respect all skin budgets (`npm run budget` must stay green): critical path <= 220 KB gzip, new characters and props <= 300 KB extra, whole site <= 10 MB, <= 120 draw calls. Instance the pedestrians and bundles.
- The lite tier gets the same gameplay with flat shapes and colours.

# STRINGS
Ukrainian and English tables: wallet, "bribe paid", "caught: no money", "grandma helps", settings notice about reduced motion. UI symbols stay in the string tables.

# WORKFLOW
1. Write the plan in the PR description: files to change, the answer on why the orbit was invisible, the balance numbers you chose, including the run length.
2. Implement, keeping `tsc --noEmit`, `npm test`, `npm run build`, `npm run budget` green.
3. Balance with a script, not by feel: report bundles per seed (min / median / max), share of seeds where a bot with perfect reaction reaches the bribe price, and how often an idle player is hit.
4. Open a DRAFT PR against `main`. Do not merge. Do not touch `main`, `tag-chain-mvp` or other branches.
5. PR description (short): what changed, the orbit diagnosis, test list with the changed tests explained, balance numbers, budgets, screenshots, what is not verified (60 fps on a real phone), owner decisions (bribe price, jump/slide removed).
6. Send a 10-line summary to the session that started you and stop.
```
