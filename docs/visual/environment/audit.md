# Environment audit (city-8, Max, phone 390x780 @2x)

Captures: one-off Playwright script (kept out of the repo) using the same hooks and camera as `game/tools/shots.mjs` `light`/`metro` modes (`?tier=max&debug&set=city-8&metro`, runner run, paused, `tagChain.distance/tick`). Seed 7, first section of each type. Time of day is forced with the debug hook `tagChain.minute` (or `?debug&minute=19&weather=clear` on a phone, `game/src/visual/daytime.ts` `dayQuery`): day = minute 2, dusk = 19, night = 27 (keys in `daytime.ts:42`). All files `max-*.jpg` in this folder. Medium was captured for street and park: environment is the same apart from flat (unlit) asphalt, so no Medium file is kept.

## 1. Scores (1 weak .. 5 good; reason only for 3 or less; `-` = not present)

Share = share of sections in city-8 over the first 150 sections of 40 seeds (measured from `Route.typeAt`; sections, not seconds).

| Type (share) | Sky / far | Facade depth | Ground | Props | Trees | Light |
|---|---|---|---|---|---|---|
| street (17.9 %) | 3: the same skyline card closes every street ([street-day](max-street-day.jpg), [crossing-day](max-crossing-day.jpg)) | 2: flat photo quads, no sills, cornice or roofline ([street-day](max-street-day.jpg)) | 2: lower half of the frame is empty asphalt ([street-day](max-street-day.jpg)) | 3: lamps and signs only, nothing on the kerb edge | - | 3: night has no lit window, lamp head or city light ([street-night](max-street-night.jpg)); dusk fine ([street-dusk](max-street-dusk.jpg)) |
| pavement (13.1 %) | 4 | 3: shop awnings help, upper floors flat ([pavement-day](max-pavement-day.jpg)) | 4 | 4 | - | 4 |
| courtyard (12.8 %) | 3: skyline mostly hidden by the gate house | 3: panel photo reads, no balconies in depth ([courtyard-day](max-courtyard-day.jpg)) | 2: hard-edged tan sun patch reads as a rug ([courtyard-day](max-courtyard-day.jpg)) | 2: one tree, laundry, little else ([courtyard-day](max-courtyard-day.jpg)) | 2: single faceted tree | 2: night gate house is a grey slab with no lit windows ([courtyard-night](max-courtyard-night.jpg)) |
| park (12.3 %) | 4 | - | 3: road lane dashes on park paving, untextured flat grass ([park-day](max-park-day.jpg)) | 3: benches and lamps only | 2: 36-triangle crowns read boxy, all trees alike ([park-day](max-park-day.jpg)) | 3: at night crowns go flat dark, no lamp glow on leaves ([park-night](max-park-night.jpg)) |
| turn (11.5 %) | 4 | 3: close facade shows the photo, still a flat wall ([turn-day](max-turn-day.jpg)) | 2: empty asphalt ([turn-day](max-turn-day.jpg)) | 3: same lamp/sign kit | - | 4 |
| crossing (11.0 %) | 3: same skyline card ([crossing-day](max-crossing-day.jpg)) | 2: as street | 2: beige flat band before the zebra ([crossing-day](max-crossing-day.jpg)) | 3: signals small, no railings or islands | - | 3: as street at night |
| underpass, underpass-turn, metro tunnel (10.6 %) | 2: grey fog wall at the far end | 3: one tile photo repeated | 3: lighting tiles show square seams | 2: exit stairs are plain white blocks, grey untextured side walls ([underpass-exit](max-underpass-exit-day.jpg)) | - | 3 |
| arcade (4.7 %) | 2: grey fog at the far end ([arcade-day](max-arcade-day.jpg)) | 4 | 3: as underpass | 4 | - | 3: flat ceiling light |
| concourse (2.0 %) | 1: the hall ends in a pale blank opening ([concourse-day](max-concourse-day.jpg)) | 3 | 3 | 3 | - | 3 |
| metro station, escalators (4.2 %) | 3 | 3: train is a box with painted windows ([station-day](max-station-day.jpg)) | 3 | 3 | - | 3 |

## 2. Top 6 weaknesses (ranked by run share x place in the frame)

1. **Empty ground, lower 40-50 % of every open-air frame** (street, turn, crossing, courtyard: 53 % of sections). [street-day](max-street-day.jpg), [turn-day](max-turn-day.jpg). Code: road and place floors are one tiled photo, `game/src/scenery.ts:113` (`road = surface(photo.asphalt, …)`), floors laid by `flat(...)`. Cheapest fix: instanced decal quads (manholes, patches, drains, oil stains; puddles at night) from one small atlas. Estimate: +300 triangles, +1 call, +1 texture (or 0 if packed into an existing sheet; needs a freed slot, see 3).
2. **Flat facades, both sides of the frame** (street, crossing, turn: 40 %). [street-day](max-street-day.jpg). Code: `facade()` `game/src/scenery.ts:327-339` lays 4 m quads at x = ±8.5 with about four UV variants (`u = (j % 24) / 48`, `v` from `j % 36`). Cheapest fix: cornice band per floor, sills/balcony slabs and a broken roofline (parapets, chimneys against the sky) as boxes in the existing `props` instanced mesh (`scenery.ts:132`); more UV variety per block. Estimate: about +3,500 triangles in view, 0 calls, 0 textures.
3. **The same skyline card at the end of every street** (top centre of street, crossing, pavement, park). [street-day](max-street-day.jpg) vs [crossing-day](max-crossing-day.jpg): identical picture. Code: `skyline()` `game/src/skins/atmosphere.ts:72-98`, moved with the camera at `game/src/skins/kyiv.ts:60` (never changes with distance or section). Cheapest fix: slide the card's UVs with run distance (slow parallax) and mirror/offset per section seed; a second layout in the same sheet later. Estimate: 0 triangles, 0 calls, 0 textures.
4. **Night and dusk are only darker day** (all open-air types after run minute 21; share depends on run length, not measured). [street-night](max-street-night.jpg), [courtyard-night](max-courtyard-night.jpg). Code: light keys `game/src/visual/daytime.ts:42-49` scale fill/sun/sky only; facade material `scenery.ts:114` has no emissive term. Cheapest fix: in the facade and skyline shaders, after sunset light a hashed share of window cells warm (procedural mask from the window darkness of the photo), plus a glowing face on lamp heads. Estimate: 0 triangles, 0 calls, 0 textures; a few shader ALU ops.
5. **Boxy, identical trees** (park, courtyard: 25 %). [park-day](max-park-day.jpg). Code: `crownGeometry()` `game/src/scenery.ts:1398` (dodecahedron, 36 triangles per clump), `treeParts()` `:1354`. Cheapest fix: icosahedron detail 1 (80 triangles) with the same noise and per-tree tint/scale spread. Estimate: +44 triangles per clump; with the measured 214 clumps drawn in the park view about +9,400 triangles, about +3,400 if off-frustum clumps are culled first (see 3). 0 calls, 0 textures.
6. **Underground ends fade into grey or a blank opening; plain exit stairs** (underground types: 21.5 %). [concourse-day](max-concourse-day.jpg), [underpass-exit](max-underpass-exit-day.jpg). Code: fog per place `game/src/places.ts:86-199`, blended towards the open-air haze near exits (`places.ts:221`, inferred); stairs as plain boxes `game/src/scenery.ts:423-426`. Cheapest fix: dark end cap like the metro neighbour cap (`scenery.ts:708`) and a lit daylight rectangle at the top of exit stairs; stair side walls from the existing tile sheet. Estimate: +20 triangles, 0 calls, 0 textures.

Also seen, not ranked: hard courtyard sun patch (`scenery.ts:1113`, `game/src/visual/tiles.ts:234`); lane dashes painted on park paving.

## 3. Budget room on Max (measured, set city-8, seed 7, run camera, minute 2)

Measured with three.js `renderer.info` per draw (wrapped `renderBufferDirect`) and the scene graph, attributed by the source file that added each object (Vite dev server, same scene as the build: street totals match, 79,674 vs 79,662 triangles). Off-frustum = whole instance or triangle outside the camera frustum, still sent to the GPU.

| Subsystem | Street d=354 tris / calls (off-frustum) | Park d=570 | Crossing d=2382 (peak) |
|---|---|---|---|
| Vehicles `visual/fleet.ts` (6,250-tri car) | 40,056 / 3 (13,352) | 0 / 0 | 40,056 / 3 (26,704) |
| Heroes `visual/mh.ts` (runner in view) | 16,384 / 2 (0) | 16,384 / 2 | 16,384 / 2 |
| Near crowd `visual/pedestrians.ts` | 12,698 / 4 (2,592) | 12,922 / 4 (2,590) | 12,502 / 4 (2,562) |
| Far crowd, cash `skins/cast.ts` | 5,304 / 4 (4,008) | 756 / 1 (0) | 1,824 / 4 (984) |
| Scenery props, rods, crowns (instanced) | 2,550 / 2 (1,650) | 14,556 / 3 (9,078) | 13,902 / 3 (11,754) |
| Scenery near and far (road, facades, places) | 1,696 / 5 (1,153) | 3,706 / 5 (2,202) | 4,020 / 5 (3,269) |
| Sky dome and skyline | 984 / 3 | 984 / 3 | 984 / 3 |
| **Total** | **79,674 / 24** | **49,310 / 19** | **89,674 / 25** |

Live textures: 32/32 in all three views. Scenery near/far split by distance: in the street view 879 of 4,246 scenery triangles are beyond 40 m; far sections are not the cost. The lead's 94,002 is a different view and is not compared.

Where 10,000-20,000 triangles can be freed without visible loss (measured candidates):
- Every instanced subsystem sets `frustumCulled = false` (`visual/fleet.ts:150`, `scenery.ts:135,142`, `visual/pedestrians.ts:186`, `skins/cast.ts:79`) and draws all instances in the built window, behind the camera included: 22,755 off-frustum triangles in the street view, 45,273 at the crossing, 13,870 in the park. Compacting each instanced buffer to in-view instances on the CPU (the fleet already rewrites its instances every frame) frees 13k-45k; estimate a few hundred instance checks per frame.
- Cars beyond 40 m at full 6,250 triangles: 13,352 in the street view. A 1,500-triangle far version saves about 9,500 (estimate; `fleet.ts:223` already has a detail level).
- Texture slots: 18 of the 32 are referenced by scene materials. Runner and chaser each hold a 2048 map and a 1024 normal (4 slots); the fleet holds two 64x128 canvases (`visual/vehicles.ts:1034`). Sharing these is 1-3 slots (estimate, the hero atlas halves resolution). The other 14 (tile light maps, render targets, PMREM) were not attributed.

## 4. Not checked

Lite tier; desktop; overcast and haze weather; orbit views; the metro escalator up and exit; every seed other than 7 (the type share used 40 seeds). Night share of a typical run (needs run length data). Texture attribution of 14 of the 32 live textures. Frame time: headless SwiftShader only, not measured or reported. No owner phone playtest of this audit.
