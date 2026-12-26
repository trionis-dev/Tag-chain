# Next tasks

[English](next-tasks.md) | [Українська](next-tasks.uk.md)

One task is one branch from the current `main` and one pull request; take any free task.

Every branch: `npm run verify` in `game/` is green before pushing; the critical path (HTML + JS + CSS, gzip) stays at or under 240 KB; released route sets, saved recordings and challenge links keep working; `prefers-reduced-motion` is respected; UK and EN strings stay in tables; notes and real captures of visual changes go in `docs/<step>/`.

Tasks 1 to 7 and 10 change only the view or the sound: the simulation, the route sets and the recordings stay as they are. Tasks 8 and 9 change the course, so they go into a new route set only.

## 1. The runner and the chaser lean into a lane change, and a sprint shows in the body

A lane change already bends the body: the photo figures roll the whole body (`leaning` in `game/src/skins/poses.ts`), and the max-tier heroes bend the trunk over legs that keep running (`game/src/visual/mh.ts`). The camera banks into it too (`game/src/visual/chasecam.ts`). A sprint or lunge (`dashT`) shows in the camera's push, the FOV kick (`game/src/visual/speedfx.ts`) and a trail (`game/src/visual/particles.ts`), but not in the body.

- Done when: at the start of a sprint or lunge the body dips a little and then stretches forward, and settles back into the stride when the move ends, on every tier and for both roles.
- The lane-change lean stays as it is, unless a capture shows that it is hard to read; then it may be made clearer, on both kinds of figure.
- The pose is a pure function of the simulation state, like the other poses, so a recording and its opponent show the same body.
- The pink cap, the moustache and the glasses stay on the runner in every frame.
- Reduced motion: the dip and the stretch are left out or kept to a faint hint.
- No new draw call, texture or geometry; the simulation, routes and recordings are untouched.
- Tests show the pose at the start of a sprint, during it and after it, and with reduced motion.
- Notes and real captures go in `docs/body-feel/`.

## 2. The chase camera looks further ahead in a sprint and leads into the new lane

The chase camera in `game/src/render.ts` is placed behind the player and aimed 3.7 m ahead of them, at a point that follows most of the player's lane (`x * 0.78`). `game/src/visual/chasecam.ts` lays the bank, the stride bob, the danger lean, the shake and the punch on a dash, a bribe or a catch over it.

- Done when: in a sprint or lunge the camera aims a little further ahead, and on a lane change it leads a little towards the lane the player is moving into, then eases back.
- The moves are small and smooth at any frame rate (the springs in `chasecam.ts` are one way), and the road ahead and the lanes stay readable on an upright phone.
- The capture tools' fixed views (`debug.angle`, `debug.distance`) and the dawn after a run keep the plain camera.
- Reduced motion: none of the new moves.
- View only: reads the state, never writes it; no allocation per frame; the simulation, routes and recordings are untouched.
- Tests, like `game/tests/chasecam.test.ts`, show the look-ahead in a sprint, the lead on a lane change, the return to the usual aim, and reduced motion.
- Notes and real captures go in `docs/look-ahead/`.

## 3. A hit or a catch holds the picture for two or three frames

A hit, a bribe and a catch shake the camera (`jolts` in `game/src/visual/chasecam.ts`), and a catch plays on for 0.4 s before the result screen (`endBeat` in `game/src/main.ts`). Nothing holds the picture still at the moment of impact.

- Done when: on a hit and on a catch the drawn figures and the street hold still for about 40 to 67 ms (two or three frames at 60 Hz), while the camera shake goes on, and then the picture carries on from where it would have been.
- Only the drawing waits: the simulation keeps its fixed 60 Hz ticks (`game/src/main.ts`), so a recording, its opponent and a duel replay exactly as before.
- The hold never delays the result screen past the end beat, and never stacks when hits come close together.
- Reduced motion: no hold.
- Tests show that the ticks and the state are the same with and without the hold, that the hold lasts the set time, and that reduced motion skips it.
- Notes and real captures go in `docs/hitstop/`.

## 4. A moving hazard is heard from the side it comes from

The sound effects in `game/src/audio/sfx.ts` are synthesised (oscillators and one noise buffer, no files) and play in the middle. Cross traffic, vans and kick scooters make no sound of their own as they come.

- Done when: a short synthesised cue tells the player that a moving hazard is coming, placed to the left or the right by where it is across the road, and it follows the hazard as it crosses.
- It uses `StereoPannerNode`; where that is missing, the cue plays in the middle, and where there is no cue at all, the game sounds as before.
- The cue follows the music's context and the one sound switch (`game/src/audio/control.ts`): nothing before the first tap, silent while sound is off, the run is paused or the page is hidden.
- The cue stays quiet enough not to cover the near-miss whoosh, the hit or the music, and does not pile up when several hazards come together.
- No audio file and no new download; the view reads the state and never writes it.
- Tests on a faked audio context show the side, the fallback without a panner, and silence when sound is off.
- Notes go in `docs/hazard-sound/`.

## 5. Close calls in a row throw sparks and a higher whoosh

A close call (a near miss right after the player steered, `closeCall` in `game/src/feedback.ts`) lights the edge of the screen on the side of what was passed (`brushed` in `game/src/dodge.ts`) and shows "Close!", then "x2", "x3" while they keep coming (`Streak` in `game/src/feedback.ts`, `game/src/hud.ts`). Each near miss of the local role plays the same whoosh (`game/src/audio/sfx.ts`). Sparks (`spark` in `game/src/visual/particles.ts`) fly only on a tag.

- Done when: a close call throws a few sparks from the side of what was passed, more or brighter as the row grows, and the whoosh of a close call in a row rises in pitch with the row, as the cash sound rises in a row of pickups.
- The rules 9 combo keeps its own look and sound unless the change fits it without changing what it means.
- Lite, which has no particles, keeps the edge light; the pool and the one instanced draw of the particles stay as they are.
- Reduced motion: no sparks, or a faint still hint; the sound may still rise.
- Scoring, the simulation, routes and recordings are untouched.
- Tests show the sparks on the right side, the pitch by the place in the row, and the limits.
- Notes and real captures go in `docs/close-call-streak/`.

## 6. Speed is felt at the edges of the screen

Speed already shows in the FOV kick and the speed lines on max (`game/src/visual/speedfx.ts`), the comic focus lines on every tier (`game/src/visual/streaks.ts`) and the camera shake. The edges of the screen, where speed is felt most, hold little that passes close to the camera.

- Done when: in a sprint or a tight chase a subtle, rhythmic pulse or small motion adds to the sense of speed, and props close to the edges of the view (posts, lamps, trees or the like) pass by and make the speed readable at the edges.
- The pulse is not a copy of the camera shake, and it never hides the lanes, the obstacles or the runner.
- The props are batched like the other scenery: draw calls stay within the tier caps (60 lite, 80 medium, 150 max), and the triangle limits hold.
- Reduced motion: no pulse, and the props stay still scenery.
- View only; the simulation, routes and recordings are untouched.
- Tests show the pulse by state and with reduced motion, and the budget check shows the draw calls.
- Notes and real captures go in `docs/edge-speed/`.

## 7. A run has stretches of tension and short breathers to look at

The light of a run follows the day clock and the weather (`game/src/visual/daytime.ts`): afternoon, golden hour, dusk, sunset, evening and night. It does not follow how busy the course is.

- Done when: over a run, busy stretches and quieter stretches look different, through light, fog, sky or how dense the props at the edges are, so that a hard stretch feels tense and the short stretch after it feels like a breather.
- The rhythm comes from the route seed and the run tick, like the day clock, so a recording and its opponent see the same look.
- The changes are smooth and never make an obstacle, a lane or a warning harder to read, at any hour and in any weather.
- Reduced motion: the changes stay slow and gentle.
- No new texture or download; the simulation, released route sets and recordings are untouched.
- Tests show the rhythm from the seed and the tick, and that the look never jumps.
- Notes and real captures go in `docs/pacing/`.

## 8. Mirrored sections give more variety without new art

A course is a sequence of 108 m sections from a seed (`game/src/routes.ts`). New runs use `city-26` and the daily run `city-27`. Nothing mirrors a section, so a section always meets the player the same way round.

- Done when: a new route set (the next free `city-N` for normal runs, and one of its own for the daily run) draws some sections mirrored left to right, chosen from the seed, so the same sections give more variety with no new art.
- Every released set stays frozen: its courses, recordings and challenge links replay exactly as before. Challenge links and duels read the set from its `city-N` id (`game/src/duel.ts`).
- A mirrored section keeps its rules, its fairness for both roles and the joins with its neighbours (`joins` from `city-22`), and bends, forks and the bridge still fit.
- `L` and `R` keep their meaning on screen.
- Balance is measured with `node tools/balance.mjs --curve <set>` and compared with `city-26`.
- Tests show that released sets are unchanged, that mirrored sections are mirrored and fair, and that old recordings open.
- Notes and real captures go in `docs/mirrored-sections/`.

## 9. Climbs and descents on the street

The ground already rises and falls below street level: underpass stairs, the metro escalator and its descent and ascent (`ground` in `game/src/places.ts`). The street itself is flat.

- Done when: some street sections climb and come down again, readable from the slope of the road, the camera's pitch and the view over or towards the skyline at the top.
- The lanes, the obstacles and their warnings stay readable on the slope, and hits stay what they look like (`docs/collisions/`).
- If the slope is only drawn, the feet, the shadows and the collisions must still agree; if it changes speed or rules, it goes into a new route set only (the next free `city-N`), with a daily set of its own.
- Every released set stays frozen, and saved recordings and challenge links replay as before.
- Draw calls and triangles stay within the tier limits.
- Tests show the ground height along a climb, the joins with flat sections, and that released sets are unchanged.
- Notes and real captures go in `docs/climbs/`.

## 10. An experiment: a gently curved horizon

The horizon is straight today: the skyline painting and the view distance were fixed in `docs/visual/horizon/` and `docs/visual/horizon-bends/`. A gentle curve of the world in the distance, down or to the side, is a known way to make a runner feel faster and to hide the far end of the road.

- Done when: an experiment bends the world gently in the distance by moving vertices, drawn only, behind a switch that turns it off cleanly.
- It is measured: the number of shader programs, the compile time at loading, and the frame rate, on each tier and in the comic look. If it costs too much, it stays off and the notes say why.
- The lanes, the obstacles and the bends ahead stay readable, and hits stay what they look like.
- Reduced motion: no curve, or the same curve without any added motion.
- The simulation, routes and recordings are untouched.
- Notes and real captures, with and without the curve, go in `docs/curved-horizon/`.

## 11. The reduced-motion preference is read live, and is off when the browser cannot say

`reducedMotion` in `game/src/motion.ts` tells the camera, the speed effects and the dawn whether the system asks for reduced motion. It keeps one media query for the page and reads `matches` on every call. A browser without `matchMedia` counts as no such request. No test calls `reducedMotion`.

- Done when: tests show that it is false when `matchMedia` is missing, false when the query does not match, and true while the query matches.
- A change of the preference is seen on the next call, and `matchMedia` is asked once, for `(prefers-reduced-motion: reduce)`.
- The tests are deterministic and do not need a real browser preference.
- The camera, the speed effects and the look of a run stay as they are unless a test shows a fault.
- `npm run verify` in `game/` stays green, and the critical path stays at or under 240 KB.

## 12. A page whose storage is missing still gets the stand-in

`standIn` in `game/src/shelf.ts` puts a `localStorage` in memory on a page whose own storage cannot be read, so the game plays and only forgets on the next visit. `game/tests/lang.test.ts` covers a storage that throws when it is read, and a storage that works and is left alone. It does not cover a page that has no `localStorage` at all, or `clear()` and a `key` past the end of the stand-in.

- Done when: a test shows that a scope with no `localStorage` receives the stand-in, and that the stand-in keeps what is written until `clear()`, and returns null for a `key` past the end.
- A storage that works is still left alone, and a storage that throws when it is read still gets the stand-in.
- The tests are deterministic and do not need a real browser.
- What the game keeps, and when it forgets, stay as they are unless a test shows a fault.
- `npm run verify` in `game/` stays green, and the critical path stays at or under 240 KB.
