# Instance culling (env-cull)

**What changed.** One primitive, `game/src/visual/cull.ts` (`cullable`, `cullScene`), used by the fleet (`visual/fleet.ts` batch), near crowd (`visual/pedestrians.ts`, bodies with their bone-palette rows, and contact patches), far crowd and cash (`skins/cast.ts` batch) and scenery props, rods and crowns (`scenery.ts`, one line after the instanced-mesh setup). `render.ts` calls `cullScene(scene)`. In `scene.onBeforeRender` (so against the camera of each `renderer.render`, orbit and debug cameras included) every tracked group is compacted to the instances whose world bounding sphere plus a margin (1 m, people 1.5 m for skinned poses) touches that camera's frustum, in their original order; the full set is kept aside and reused until a writer sets `count` again. While a shadow map is drawn (only the one-off street bake in `visual/light.ts`; no shadow map per frame, the environment map is sky-only) every instance is kept. No allocation per frame; static scenery keeps its world spheres until rewritten or moved.

**Drawn triangles / calls** (set city-8, seed 7, minute 2, run camera, 390x780 at 2x, built game, headless SwiftShader; same views as `audit.md` section 3).

| View | Before | After | Freed |
|---|---|---|---|
| Max street d=354 | 79,674 / 24 | 60,700 / 23 | 18,974 |
| Max crossing d=2382 | 89,674 / 25 | 47,730 / 24 | 41,944 |
| Max park d=570 | 49,310 / 19 | 37,912 / 19 | 11,398 |
| Max street, orbit 90 deg | 97,998 / 26 | 47,172 / 19 | 50,826 |
| Max crossing, orbit 180 deg | 107,156 / 27 | 41,380 / 18 | 65,776 |
| Medium street / crossing / park | 28,632 / 21; 45,010 / 22; 31,412 / 18 | 21,015 / 20; 23,055 / 19; 21,417 / 16 | 7,617; 21,955; 9,995 |
| Lite street / crossing / park | 9,362 / 10; 8,996 / 11; 7,258 / 7 | 6,652 / 10; 6,096 / 10; 5,448 / 6 | 2,710; 2,900; 1,810 |

Crossing sweep (d=2382, tick -120..+120 in steps of 20, a cross car entering and leaving at the left edge): before 89,662-90,650, after 41,042-61,516.

**Picture diff** (PNG captures decoded and compared per pixel, before vs after, same seed, tick, camera): 8 max views, 13 sweep frames, 3 medium and 3 lite views. Every differing pixel lies in (a) the HUD distance/time digits (rows 56-76), (b) the runner hero (`visual/mh.ts`, not culled; its pose differs between two runs of the unchanged build too: 23k-61k px), or (c) the fading lane hint (rows 1420-1489). No differing pixel elsewhere; lite differs only in the HUD.

**Tests.** `game/src/visual/cull.test.ts` (3 tests: which instances survive a frustum, margin and scale respected, object matrix and sphere centre, compaction order, other camera, writer restart, moved object).

**Not verified.** Phone frame time and CPU cost (host estimate only: 3,000 static sphere tests about 43 us per frame in Node, not a phone). `npm run check:budget` (left to the lead). The budget tool's 94,002 view was not measured here. Captures and the one-off capture/diff scripts are in the agent's scratch space, not committed.
