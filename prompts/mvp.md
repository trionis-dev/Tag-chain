# MVP prompt

Give everything inside the block below to the executor. Save the returned files under `game/`.

Prompting notes: state the outcome, constraints and acceptance checks, name the reader, and let the model decide the implementation. Remove broad style rules before adding new ones. Change one thing at a time and compare on the same task at your production reasoning effort.

```
Build a playable MVP of "Tag Chain" (Ukrainian: "Доганялки / У квача"), a browser endless runner. The reader is a developer who will run the project, read the code, and later add features without touching core files.

# OUTCOME
Third-person endless runner, 3 lanes, camera behind the character, low-poly bright street of a Ukrainian city. Before each run the player picks a role:
- RUNNER flees from a chaser.
- CHASER chases a runner.
The opponent is never live. It is a RECORDING of a previous player's run, replayed in the opposite role. Every finished run is saved as a recording and becomes the opponent of a later run, forming a chain.
- Chaser wins when same lane AND |z distance| < CATCH_DISTANCE at the same tick.
- Runner wins when the timer (default 60 s) ends untouched.
Characters, built from primitives: runner = man in hoodie and pink cap; chaser = man in pixel-pattern uniform.

# MVP SCOPE
1. Role select -> run -> result -> retry.
2. Lane track with obstacles (jump, slide, lane-block) and coins.
3. Deterministic simulation: fixed 60 Hz, seeded RNG.
4. Recordings store inputs only, compact, versioned.
5. RecordingStore interface; MVP = localStorage plus 5 scripted-bot recordings so the game is playable on first launch.
6. Camera Director (RUNNER only): follow camera plus a 360-degree orbit with slow motion (time scale ~0.25, 0.6-1.2 s, eased), triggered by (a) special obstacle cleared, (b) distance to chaser drops sharply, (c) chaser catches up. Cooldown 8 s. Input stays active. Setting "reduce camera motion".
7. Touch swipe and keyboard controls, mobile-first, 60 fps.
8. HUD: distance, coins, danger meter, role.
9. uk and en string tables; no hardcoded UI text.

# MUST BE EASY TO ADD LATER (not built now)
- Cosmetics: caps, hoodies, shoes, escape reactions, victory dance.
- City maps: each recording carries its author's city; the run's map theme comes from that city, so the chain travels across cities.
Out of scope: backend, accounts, server validation, live PvP.

# CONSTRAINTS
- TypeScript strict, Vite, three.js, Vitest; no other runtime dependencies.
- Simulation is pure (no three.js, no DOM, no Date.now, no Math.random); rendering and input are separate.
- Content registries with register(def)/get(id): Cosmetic (slots cap, outfit, shoes, reaction, dance; one default per slot), MapTheme (id, cityId, palette, buildings, props, obstacle weights), Obstacle, Character. New content = one definition file + one register line.
- RunRecording JSON: { v: 1, seed, role, cityId, mapThemeId, cosmetics: {slot: itemId}, durationTicks, inputs: [[tick, action]], result, meta }. cityId, mapThemeId and cosmetics are present and used from day one (defaults now). Include migrate(recording) with v1 passthrough and a documented pattern.
- The run loader resolves theme and cosmetics from the opponent recording via the registries.
- Typed event bus between systems (obstacleCleared, distanceChanged, caught, runEnded); simulation emits, CameraDirector and HUD subscribe.
- RecordingStore: save, pickOpponent(role, rating), list. LocalRecordingStore now; a RemoteRecordingStore must be a drop-in replacement.
- Characters use attachment slots (head, torso, feet, fx) and a small animation state machine (run, jump, slide, flee-react, win-dance); MVP implements run/jump/slide, others map to defaults.
- One typed config file for tunables.
- Files under 250 lines; JSDoc on exports; no `any`; dispose three.js resources at run end.
- Terminology in code and docs: recording, opponent, runner, chaser, chain. Use no other names for recordings.
- Tests: determinism, catch detection, recording round-trip, migrate.

# ACCEPTANCE
- `npm install && npm run dev` starts the game; `npm test` passes.
- Playable as runner and as chaser on first launch.
- A finished run is saved and usable as an opponent.
- The slow-motion 360 effect fires on all three triggers and respects the cooldown.
- README shows: add a cosmetic (max 3 steps), add a city map theme (max 4 steps), swap in a remote store (max 3 steps).

# DELIVERY
Decide the implementation yourself. If any requirement conflicts with another or rests on a guess, say so and choose the simplest option that keeps the architecture; list assumptions in an ASSUMPTIONS block at the end (max 10 lines).
Output: file tree, then every file in full as `### path` plus one code block (config, types, simulation, registries, content, recordings, render, camera, input, ui, main, tests), then package.json, tsconfig.json, vite.config.ts, index.html, README. No placeholders or TODO.
Every path must start with `game/`.
```
