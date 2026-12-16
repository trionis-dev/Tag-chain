# Decision: the metro run (rules 8, slice 1)

Goal (owner): "a long descent by escalator, a run through the station, then transfer tunnels, and back up to the street", recognisable on a phone within 2 seconds. Today every underground type is one section with stairs at both ends, and two of them never meet (`docs/rules6/decision.md`, "Why two halls never meet"). The metro needs several consecutive sections that stay down. It goes into a new set `city-8` (`rules: 8`); city-1 to city-7 stay bit-identical and `current` stays `city-7`.

## Options (numbers: SwiftShader, phone 390 x 780, run camera, five points per section, `node tools/shots.mjs <out> <tiers> metro`, [shots.txt](shots.txt); medium from an earlier run of the same tool)

| | Option | Max / medium / lite scene triangles (peak) | Calls max / medium / lite | New textures, materials | Files touched |
|---|---|---:|---:|---:|---|
| **A** | **A metro run placed as a unit (descent, station, 1 or 2 tunnels, ascent) on its own lower level (-16 m); escalators fill whole sections; closed metro sections meet each other only** | **42,474 / 26,402 / 13,020 (measured)** | **24 / 24 / 10 (measured)** | **0, 0 (32 of 32 live textures on max, unchanged)** | **9 source, 1 tool, 2 tests** |
| B | Let the existing halls stay down: neighbouring underpass, arcade, concourse at -3 and -4.4 m with a ramp between, stairs only at the run's ends | about the base's 66,796 max concourse peak (estimate) | about 25 (estimate) | 0, 0 | places, the four stair builders, tile bake, routes, ramp (about 7 files, estimate) |
| C | One "metro" section: 108 m with a 30 m escalator down, a 48 m platform, a 30 m escalator up | about 40,000 max (estimate) | about 22 (estimate) | 0, 0 | about 6 files (estimate) |

Base for comparison (73560d1, same tool, max): concourse exit 66,796, bent underpass exit 62,854 triangles.

## Debate

- Art: A gives each part its own shape: a lit tube with three escalators, yellow step edges and balustrade lamps; an island platform with yellow edge strips, two tracks, a ribbed vault, name boards and dark tunnel mouths; a narrow tiled passage with ring frames. B can only re-use halls that already exist, so nothing reads as a station. C is too short to feel like a long descent (3 s down).
- Performance: A measured below the base's own underground peaks on max and medium. Escalators, station and tunnel use the underpass sheet, the existing flat and lit materials and box props. Lite peak 13,020 of 15,000 per section at the run camera. One orbit frame on the lite station (angle 0.5) read 15,402, mostly people; the gate samples orbits only at the run start. Critical path 186.7 KB of 220 (base 183.8), medium package 2,938.4 of 3,072 KB (`budget.mjs --static-only`).
- Gameplay: no simulation change. The escalators carry the `stairs` flag, so the rules 6 slowdown (0.55 over 8 m at each end) lands on the top and foot of each escalator. A run is a unit from the seed alone (random access, as the van). Its neighbours draw as if beside stairs: no crossing, no other stairs type, never another metro section. No cars below; people, officers and cash by analogy (escalators and tunnel as the underpass, station as the concourse). From stage 3 (section 12, about 2 minutes in) a section starts a run with chance 0.15, at most one run per 17 sections. Over 2,000 seeds the first descent comes at 2.6 minutes median (p10 2.0, p90 4.4), by minute 5 in 95 % of runs; 2.7 runs per 30 minutes, 6.5 % of sections.
- Player: the street ends at a pavilion with a board over the opening, and the camera tilts down a long lit escalator (16 m over 104 m). Then come the platform edge and tracks, a passage with ring frames, an escalator up to daylight, and the street again. The HUD sign names each part from the string tables ("Ескалатор у метро", "Станція", "Перехід на іншу лінію", "Ескалатор нагору").
- Rights and privacy: invented shapes only. Boards have no lettering, and the three line squares use invented colours (amber, teal, violet). No real system's logo, name or line colours.

## Choice

A: `game/src/routes.ts` (`metro`, `metroLaw`, `stages8`, `city-8`), `game/src/places.ts` (`ends`, `metroGround`, open ends only lerp to the street), `game/src/scenery.ts` (`metro`), `game/src/visual/tiles.ts` (daylight only down an end that reaches the street), `game/src/render.ts` (a closed hall's long view past the far plane takes the hall's tint), the strings, and the playtest hook `?debug&set=city-8[&stage=N][&metro]` (`debug.ts`, `trial.ts`, `main.ts`). Station and tunnel at minutes 0 and 28: byte-identical captures on lite and max (same hash, [shots.txt](shots.txt); the image gate refuses identical copies, so they are not kept as files), same mean luma on medium (earlier run of the same tool).

Rejected: B, nothing in it reads as a metro and it reworks four builders of released content; C, too short to be "a long descent" and no tunnel.

Not done (later ideas): a train at the platform, a moving platform edge; bent tunnels (underpass-turn logic); a second station on a transfer; the budget gate rows for the four types (proposed in the report, the owner approves `budget.mjs` edits).
