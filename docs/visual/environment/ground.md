# Ground detail (audit weakness 1: empty asphalt)

What changed (view layer only): `game/src/visual/ground.ts` lays seeded marks (route seed and section index, no random numbers) on street, turn, crossing and courtyard floors as flat quads of one instanced mesh, drawn in a small procedural shader (no texture read, no loop) blended as a 2x modulate, so each mark keeps the asphalt's own light, shade, sun and night and only darkens it. Kinds: manhole covers (on lane lines or the outer edge, never mid-lane), kerb drain grates, repair patches and long trench strips, seams and cracks, oil stains, a worn band along each kerb; on a crossing worn zebra paint, tyre and drip lines through the junction and the dark band before each stop line (zebras and stop lines are otherwise kept clear); shallow puddles at the kerb, outside the runner path, that brighten in the lamp light after sunset (`day.glow`). Marks fade out by 42 m and fine lines widen and fade with their pixel size, so nothing shimmers far away; they sit 12 mm over the asphalt and under the paint (worn paint over the zebra), with no depth write. Courtyard: the hard sun patch behind the low block gets a 2.2 m penumbra on its three edges (`opening` in `game/src/visual/tiles.ts`). Tiers through `GroundKit` in `game/src/visual/tiers.ts`: max all kinds, medium manholes, grates, patches and kerb band only, lite none (no mesh made). The new mesh uses `cullable()`.

Captures (`ground/`, city-8, seed 7, same tick and run camera with the audit's one-off capture script, 390x780 @2x, Max): before/after `max-street-day`, `max-crossing-day`, `max-courtyard-day`; after `max-turn-day`, `max-street-night` (before: `../max-turn-day.jpg`, `../max-street-night.jpg`).

Measured (debug stats of the same one-off capture script, headless SwiftShader; triangles / calls / live textures, before -> after):

| View | Max before | Max after | Ground mesh alone (instances in view) |
|---|---|---|---|
| street d=354 | 62,044 / 23 / 32 | 62,166 / 24 / 32 | 122 tris, 1 call (61) |
| crossing d=2382 | 48,834 / 24 / 32 | 49,012 / 25 / 32 | 178 tris, 1 call (89) |
| turn d=804 | 41,298 / 21 / 32 | 41,364 / 22 / 32 | 66 tris, 1 call (33) |
| courtyard d=138 | 39,650 / 24 / 32 | 39,740 / 25 / 32 | 90 tris, 1 call (45) |
| street, Medium | 21,615 / 20 / 30 | 21,685 / 21 / 30 | 70 tris, 1 call (35) |

Per-mesh column: renderer.info per draw of the same views. Totals of a view varied by one call and a few triangles between page loads in this session (traffic and crowd culling). Shader programs: +1 on Max and Medium, compiled during loading (`tagChain.warm.programs` 33 = programs in the street view on Max); `game/tools/shots.mjs` `loading` prints "nothing new" for max, medium and lite. These views are not the budget tool's view; `npm run check:budget` was not run here.

Lite identity: Lite captures of street, crossing, turn, courtyard (day) and street (night) are byte-identical before and after, with identical calls, triangles, textures and programs (10-11 calls, 6,096-6,652 triangles, 4 textures).

Tests: `game/tests/ground.test.ts` (seeded placement, marks inside the asphalt of their section, zebra and stop-line band clear, kerb open at side streets, puddles clear of the runner path, tier sets, capacity).

Not verified: any phone (frame time, fill cost of the extra blended quads on a Redmi 7 class GPU, the look at real brightness); other seeds and sets than city-8 seed 7; overcast and haze; dusk only on the street; orbit views; the budget tool's views. The effect is deliberately low-contrast: whether it reads in a 2-second glance on a phone is the owner's call.
