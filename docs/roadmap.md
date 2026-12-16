# Roadmap

Plain list of what is planned. Status is updated when pull requests merge.

| Item | Status | Where |
|---|---|---|
| Gameplay v2, v3, route feel v3.1 | merged | `docs/v2/`, `docs/v3/` |
| Gameplay v5: vehicles stop both roles, officers only the runner, passers-by block the chaser, runs end by a catch or at 30 minutes | merged, published | `docs/v5/report.md` |
| Visual overhaul, part 1: heroes on Medium and Max, street light tiles on straight sections, memory fix, load ladder, tier limits | merged, published; owner phone test passed | `docs/visual/` |
| Music: MIDI pieces on a built-in synth, seven CC0 pieces, menu switch | merged, published | `game/ASSETS.md`, `game/assets-src/music/README.md` |
| Visual overhaul, part 2: vehicles (four types, real proportions), street crowd, tile light on every route type, scenery, two more chase pieces and a sound button during a run | merged, published (PR #36; rollback point `ae04e70`) | `docs/visual/report.md` |
| Rules 6, set `city-6` (released with PR #36 and frozen from then on, like city-1 to city-5): two-way irregular cross traffic, people stepping into the chaser's way, closer van timing, three underground types, stairs slow both roles | merged, published | `docs/rules6/decision.md` |
| Loading screen before the menu and before each run; `auto` starts on Max where the device checks pass | merged, published; auto starts on Max on the owner's Pixel 6 Pro | `docs/visual/loading/decision.md` |

Target devices: Max must hold 60 fps on a Pixel 6 Pro class phone and is the default there; a Redmi 7 class phone stays supported on Lite and Medium. Short sessions on the owner's Pixel 6 Pro hold 60 fps on Max ([results](visual/perf/results.md)); every limit change still waits for the 30-minute soak. Working rule from now on: new visual work is built for Max; on Lite a new effect is switched off unless it is free, and Lite is checked by the automated limits only (no captures, no polish). Medium stays as it is until the soak; removing it is proposed after the soak and needs the owner's word, because its limits go with it.

| Phase | Item | Status | Where |
|---|---|---|---|
| 0 | Measuring on the phone: `?perf=1` overlay (frame time per minute over 30 minutes, tier and governor drops, calls, triangles, load times); the owner sends a screenshot | done for short sessions: Max holds 60 fps on the owner's Pixel 6 Pro and auto starts on Max there ([results](visual/perf/results.md)); the 30-minute soak is still open ([runbook](visual/perf/README.md)) | `docs/visual/perf/` |
| 1 | UX quick wins: swipes clear of the system edge gestures, safe areas and thumb reach on a tall screen, haptics with a switch, first-run hints, one-tap retry | merged, published; phone feel not verified | `docs/visual/ux/` |
| 1 | Visual leftovers: walkers through the van, car body past its collision box, box cars on Lite, far officers without camo, sun patch in the concourse, faint park shade | merged, published; the car body past its collision box (0.715 m at each end) is accepted as it is, so no test changes; park shade to judge on a phone | `docs/visual/leftovers/` |
| 1 | Offline cache for repeat visits (service worker), so the loading screen is short the second time | merged, published ([decision](visual/offline/decision.md)); phone behaviour not verified | `docs/visual/offline/` |
| 2 | Thirty minutes that stay dynamic: difficulty curve by minute, balance targets as numbers from `balance.mjs`, closer load for runner and chaser | merged with PR #38 at 6c4c870 in a new set `city-7` (rules 7; frozen from then on, like city-1 to city-6): seven stages by section, new section types stage by stage, chaser speed edge by minute, more cash late; bots meet the five targets ([decision](phase2/decision.md)); phone feel not verified. On rules 7 a runner at or behind the chaser is touched whatever the lanes (on city-1 to city-6 a setback could leave the chaser ahead for good). Open: the opponent's autopilot runner is caught in about 20 s (next step); a fast model in `balance.mjs` to tune tables without full runs (next step) | `docs/phase2/` |
| 2 | Time of day that advances with the run, and weather, by light only | merged with PR #38 at 6c4c870: afternoon at the start, golden hour at minute 10, dusk at 18, night with lamp pools from 25; seeded weather (clear, overcast, haze); phone look not verified ([decision](visual/daytime/decision.md)) | `docs/visual/daytime/` |
| 3 | Max on the Pixel class headroom: new Max limits proposed from phase 0 numbers (owner's word needed), denser crowd, longer view, cheap wet-road and baked-light effects | planned; waits for the 30-minute soak on the phone | `docs/visual/decision.md` |
| 4 | Metro chapter in set `city-8` (rules 8): long escalator down, station, transfer tunnels between lines, back to the street | merged with PR #38 at 6c4c870 (`city-8` is released and frozen from then on; a change to it goes into a new set). Slice 1: the run is placed as one unit from the seed, from stage 3 (about minute 12), lower level at -16 m; `city-8` is the current set. Slice 2: a standing train at the platform, a ribbed station vault, lit transfer-tunnel frames. Not built: a bent transfer tunnel. Not verified on a phone | `docs/metro/decision.md`, `game/tests/metro.test.ts`, `docs/visual/underground/` |
| 3 | Environment around the track, batch 1: audit of every route type on Max ([audit](visual/environment/audit.md)); instanced subsystems draw only what the camera sees; building looks per 12 m block with roofline, ledges, balconies and awnings; lit windows, lamp heads and skyline lights after sunset, skyline that differs by section | in PR #40 (draft), not merged; owner phone verdict pending | `docs/visual/environment/` |
| 3 | Environment around the track, batch 2: seeded ground marks on street, turn, crossing and courtyard floors with puddles after sunset; rounder seeded tree crowns and park lawn detail; underground far ends, daylight at the ways out, dressed exit stairs, ceiling fixtures, train windows | in PR #40 (draft), not merged; owner phone verdict pending. Found, not fixed: in the concourse a walker can stand right in front of the run camera (already in the audit capture) | `docs/visual/environment/ground.md`, `trees.md`, `underground-ends.md` |
| 5 | Server for chain recordings (needed to go beyond local recordings) | not started | `docs/concept.md` |

Owner items:

| Item | Status | Where |
|---|---|---|
| Phone playtest of the preview (swipes at the screen edges, vibration, hints, offline start) and the 30-minute soak with `?perf=1` | owner | `docs/visual/perf/` |
| Remaining vehicle sheets (26 of 38 types) | owner | `prompts/vehicle-skins-image-prompts.md` |
| Licence and rights: owner review of image generator terms, lawyer check of `LICENSE`, `CLA.md`, `ASSETS-LICENSE.md`, trademark | owner | `LICENSE`, `ASSETS-LICENSE.md`, `CLA.md` |

Decisions taken for the owner (delegated; each can be reversed in one small change):

| Question | Decision | Why |
|---|---|---|
| Back gesture during a run | stays swallowed | a stray edge swipe must not end a run; the menu still obeys it |
| Car body longer than its collision box | accepted | the fix shortens blocking cars and changes a vehicle test for a gap of 0.7 m that reads as a near miss |
| First-run hints | once per role | runner and chaser have different controls to learn |
| Offline cache page timeout | 3 s | long enough for a slow network, short enough that a dead one does not hold the menu |
| Time of day | every run starts in the afternoon (seeded start minute 0 to 6); no weather picker; Lite gets no lamp pools; night brightness judged on the owner's phone | the run itself tells the time: night means minute 25 |
| Thirty-minute tail | the bribe price keeps doubling; late stages pay more cash instead | the player already learnt the doubling |
| Judge of the curve | bot numbers are the automatic check, the owner's phone runs are the acceptance | a bot of one skill varies less than a person |
| Camera orbit | removed from the game (owner: take it out in favour of better graphics elsewhere), with the "reduce camera motion" switch and `tools/orbit.mjs` | the camera follows from behind for the whole run; the view angle stays only as a hook for the capture and budget tools |
| City-7 too easy to escape (owner) | rules 7 pressure: the chaser's edge grows 0.005 m/s per minute since the runner's last hit or bribe, capped at 0.02 | the curve was tuned on a bot that skips 6 % of rows and a person errs less; an error-free bot now reaches minute 30 in 25.5 % of runs (was about 88 %), the casual bot is unchanged (`docs/phase2/decision.md`, step 4) |
| Caught with cash and no bribe (owner) | rule unchanged (the price doubles after every payment); the end screen, the paid notice and the HUD colour now say which bribe is due | bots found no run ended while the wallet covered the price; $1,100 does not cover the second bribe of $2,000 |
| Current set | `city-8` (set as current overnight under delegation so that a normal run meets the metro); the owner merged the whole of PR #38, items 1 to 15, to `main` at 6c4c870 | the owner's merge; rollback point is `main` at 4ecca9e. Items 9 to 15 had not been played on a phone when merged |
| Sound effects switch | one switch for music and effects, now labelled "Sound" (same stored setting) | the audio context opens only after a tap with sound on; the speaker button already reads as all sound (`docs/visual/sfx/README.md`) |
| Chaser's run was over in 20 seconds (found in bot runs, not reported by the owner) | rules 8 only: the autopilot runner misses 5 % of blocking rows in minute 1, growing to the old 35 % from minute 5; scripted runners start with $1,000 and run on the autopilot from the first tick | skilled chaser bot: median 3.55 min (was 0.35), 1.2 bribes per run, every run ends with a catch (`docs/phase2/decision.md`, step 5; `docs/phase2/curve-city-8.txt`). Not felt on a phone yet |
| Weakest places by a capture audit of every route type | park and courtyard rebuilt from the existing sheets (no new texture): photo paving, seeded trees, hedges, courtyard houses, lighter courtyard fog | the audit put them last; before and after in `docs/visual/park-courtyard/`. Underground floors and ceilings followed the same way (stone slabs and panels in squares, `docs/visual/underground/`) |
| What rewards good play now that the orbit is gone | small on-screen feedback in the view layer: "+$N" at the wallet, a "Close!" label with a streak, a short screen kick on a hit, a wallet flash on a bribe; the end screen shows run time, bribes, close calls and a personal best per role | cheap, readable, no new texture or draw call (`docs/feedback/README.md`). A close call is only a late dodge (steered at most 0.5 s before passing an obstacle): every pass would show the label about 17 times a minute |
| Add to home screen | web app manifest (standalone, fullscreen preferred, portrait) and procedural icons; the icons ship as PNG, 28.7 KB together | a phone opens the game without browser bars. PNG is an exception to "shipped assets are WebP or AVIF": iOS reads the home-screen icon only as PNG and `check:images` accepts it. Owner to confirm the exception; the install flow is not verified on a phone (`docs/install/README.md`) |
| Lite and Medium | Lite frozen (rule above); Medium decided after the soak | tier cost is in checking, not in code; Lite is the fallback for heat, weak phones and data saving |

Rule: an item moves to "in progress" only when a branch or draft pull request exists for it.
