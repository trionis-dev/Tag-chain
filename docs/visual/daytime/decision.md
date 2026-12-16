# Decision: time of day and weather, by light only (phase 2)

Goal: a 30 minute run visibly travels through the day and two runs do not look the same, with no gameplay change, no new texture (Max 32 of 32, Medium 30 of 32 live), at most +1 draw call, no new triangles, and no shader compiled mid-run.

## Options (costs on the street view, measured where marked, otherwise estimated)

| | Option | Textures | Calls | GPU memory | Frame cost | Main risk |
|---|---|---:|---:|---:|---|---|
| A | Uniform-only tint: drive the existing sun, hemisphere, fog, sky colours and four shared uniforms of the street tiles; lamp pools baked into the same three R8 tile targets after sunset | +0 (measured) | +0 (measured) | +0 | a few ALU ops a fragment; one re-bake of the three tiles at sunset | Shadows of the sun cannot follow its direction; night pools only where a lamp is registered |
| B | A second baked light map per tile (shade and lamps side by side, or an RG target) | +3 render targets, or a format change of the three | +0 | +0.75 MiB | one more channel read a fragment | Over the texture cap on Max; the RG change breaks the tile format test |
| C | Real-time lights (one point light per lamp, a moving sun with a shadow map) | +1 or more (shadow map) | +1 per shadow pass | 4 to 16 MiB | per-light cost in every lit fragment; shadow pass | Breaks the zero-shadow-map rule and the program cache (light count is a define) |

## Five views

- Art: A gives warm golden hour, a violet dusk and a dark-blue night with warm pools under the lamps; B adds nothing visible over A; C could move the sun but costs a shadow map.
- Performance: A measured the same calls, triangles, live textures and programs as before on every capture, and nothing new in the first 120 run frames. B and C break the texture or shadow rules.
- Gameplay: view only. The clock is the run tick, the start and weather come from the route seed with their own salts; the simulation, routes, world, bot and sets do not change (digest tests pass unchanged).
- Player: the 30 minute run changes slowly (no keyframe jumps, under 0.01 per second on every channel); the runner, opponent, bundles and markings keep a fill floor and fog contrast floor; the HUD is not touched.
- Rights and privacy: no images, no brands; captures are real `tools/shots.mjs` frames.

## Decision

A (implemented: `game/src/visual/daytime.ts`, used by `render.ts`; uniforms in `visual/street.ts` and `visual/tiles.ts`). B and C are not taken: B needs textures we do not have, C breaks the shadow and program rules.

Look table (multipliers on today's light; clock minutes = seeded start 0 to 6 + run minutes):

| Key | Clock | Sun | Fill | Sky | Fog colour | Fog distance | Lamps |
|---|---:|---|---|---|---|---:|---:|
| afternoon | 0 | 1, 1, 1 | 1, 1, 1 | 1, 1, 1 | 1, 1, 1 | 1 | 0 |
| golden | 10 | 1.12, 0.82, 0.52 | 0.92, 0.84, 0.76 | 1.02, 0.8, 0.62 | 1.02, 0.85, 0.68 | 0.95 | 0 |
| dusk | 18 | 0.5, 0.27, 0.18 | 0.55, 0.47, 0.6 | 0.46, 0.3, 0.44 | 0.4, 0.3, 0.42 | 0.9 | 0 |
| sunset | 21 | 0 | 0.32, 0.31, 0.46 | 0.13, 0.11, 0.24 | 0.12, 0.11, 0.22 | 0.88 | 0 |
| night | 25 on | 0 | 0.16, 0.2, 0.34 | 0.03, 0.045, 0.11 | 0.03, 0.045, 0.1 | 0.86 | 1 |

Weather (seeded, weights clear 2, overcast 1, haze 1): overcast sun about ×0.35, fill about ×1.1, sky and fog 75 % grey, fog distance ×0.8; haze sun about ×0.66 and warmer, fill about ×1.06, 45 % grey, fog distance ×0.74. Keys blend with a smooth step. At sunset neither the sun nor the lamps give light, so the tiles switch from shade to lamp pools there unseen.

Readability floor (tested on the table every half minute for every weather, `tests/daytime.test.ts`): the fill keeps at least 0.45 of the afternoon's on-screen brightness (luminance ratio to the power 1/2.2; lowest 0.48, clear night); an obstacle 2 s ahead at full chaser speed (22.3 m) keeps at least 60 % of its contrast through the tightest fog (lite, 13 to 62 m; worst case 65 %, night haze); lamps are full from minute 25. Captures also print the mean luma of the lower half (road) of each frame.

Per tier: lite gets sun and fill colour on its lights, fog colour and distance, a tint of the flat street surfaces and a dark overlay of the page sky (no pools). Medium and max get the same plus sky dome and skyline tint, floors and facades by the tile uniforms, reflections of heroes and vehicles by the fill, and lamp pools on street, pavement, turn and crossing tiles. Underground halls keep their own light; the daylight at their stairs follows the fill.

Not decided here (owner): whether night should be darker or lighter on the phone, the share of each weather, and whether lamp lenses and facade windows should glow (not done: no cheap hook without a new program or texture).

Owner playtest on a phone: open the preview with `?debug&minute=28` for night, `?debug&minute=18&weather=haze` for a hazy dusk (weather: `clear`, `overcast`, `haze`). Without `minute` the run's own clock runs.
