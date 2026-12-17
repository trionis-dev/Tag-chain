# Trees and park lawn (medium and max; lite frozen)

Code: `game/src/visual/trees.ts` (new), tree and park code in `game/src/scenery.ts`, per-channel corner colour in `game/src/skins/kit.ts` (`Mesher.quad`). Tests: `game/tests/trees.test.ts` (new, 6).

- **Crowns**: each clump is a 60-triangle geodesic ball (32 corners) with twelve lumps out and creases in (broken outline), mostly smooth-ball normals (soft lit top, dark underside) and vertex colours warm on top, cool below, darker in the creases. 4 clumps and a two-piece tapered trunk per tree (276 triangles; was 4-5 clumps x 36 + 4 rods = 216-252).
- **Variety**: seed hashed from the route seed and the tree's place (`treeSeed`); four silhouettes (round, tall, wide, sparse), four leaf tints (one yellowed), trunk height and thickness, crown size, lean and clump turn spread; a tree never shares silhouette and tint with the previous one in its row. Trees by the path lean away from it.
- **Lawn**: lusher and drier patches across the park, a ragged worn band of dusty earth along the alley and round the benches, shade, sun flecks and a few fallen leaves under the crowns. No new texture: two more reads of the park sheet (soil and leaves cells) on lawn pixels only; wear and shade come from lawn corner colours. Lane markings unchanged.
- **Night**: a clump near a park lamp takes warm light on the side facing it (per-clump lamp direction and strength, instanced attribute, scaled by the `dayLamp` uniform: 0 by day).

## Measured (city-8, seed 7, run camera, 390x780 @2x, minute 2; one-off capture script; before = 3187efe)

| View, tier | Triangles drawn | Calls | Live textures | Programs |
|---|---|---|---|---|
| park, max | 37,912 -> 38,566 (+654) | 19 -> 19 | 32 -> 32 | 32 -> 33 |
| courtyard, max | 39,650 -> 39,710 (+60) | 24 -> 24 | 32 -> 32 | 32 -> 33 |
| park, medium | 21,417 -> 22,071 (+654) | 16 -> 16 | 30 -> 30 | 31 -> 32 |

- Built (all instances, max, `tests/park-courtyard.test.ts` window, its limit 14,000 unchanged): park section 11,078 -> 13,190, park ahead 11,438 -> 13,406, courtyard -504 -> -384, park behind 3,002 -> 3,458. That pin, not the +9,000 drawn allowance, caps the crown at about 4 x 60 triangles.
- Lite: park day and night, courtyard and street captures pixel-identical to 3187efe outside the HUD time/distance row (which differs run to run); calls, triangles, textures and programs identical (6/5,448/4/8 park).
- Programs: the crown material is one more program, compiled at loading. `tools/shots.mjs <out> medium,max loading`: "nothing new" on both tiers (max warm 31 -> 32 programs). No program added between street, courtyard, park and night in the capture script.
- Captures: `trees/before-*` and `trees/after-*` (park day, dusk, night; courtyard day; medium park day).

Not verified: owner phone playtest (no preview address); frame time (headless SwiftShader only, not measured); `npm run check:budget` (left to the lead); other seeds and sets; orbit views.
