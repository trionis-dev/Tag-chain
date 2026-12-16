# Facade depth (audit weakness 2)

**Changed.** Code is in `game/src/visual/facade.ts`. Each 12 m facade block is now one building, seeded from the route seed, the block and the wall line (`facadeLook`). It shows one whole atlas style: plain, yellow arches, stained or pink. The old 0.25 offset, which cut windows in half at the block edges, is gone. Each building also gets a slight colour cast. The depth pieces (`facadePieces`) are boxes in the existing `props` pool (`scenery.ts` `facade()`), laid on the wall quad's own chord so they stay on the wall through a bend:
- Roofline: a dark cornice and a parapet in one of four heights, chimneys or a roof box set back, and sometimes a raised attic over the middle window.
- Walls: a string course over the ground floor, sills under the windows of the first two storeys, a balcony with a plaster balustrade at 8 m or higher, and an awning over one shop window.

All pieces sit on the atlas window grid (`facadeWindows`, `facadeGrid`: 4 m columns, sill at 0.47 m). That one helper is exported for the night windows. Blocks the run camera has already passed get no pieces. Pieces jut out at most 1.1 m, and anything deeper than 0.3 m is above 3 m (test `game/tests/facade.test.ts`). The pavement's shop wall keeps its own awnings. Tiers come from the `FacadeKit` registry in `game/src/visual/tiers.ts`: max gets everything, medium gets the roofline and roof pieces only, and lite gets none.

**Measured** with the audit's capture script on the built game, set city-8, seed 7, same tick, camera and minute as `max-*.jpg` in this folder (before = 743a045). Draw calls and live textures are unchanged in every view:

| View | Max triangles | Max calls | Medium triangles | Lite triangles |
|---|---|---|---|---|
| street d=354 | 79,674 → 82,842 (+3,168) | 24 → 24 | 28,632 → 29,844 (+1,212) | 9,362 → 9,362 |
| crossing d=2382 | 89,674 → 91,246 (+1,572) | 25 → 25 | 45,010 → 45,598 (+588) | 8,996 → 8,996 |
| turn d=804 | 77,698 → 80,722 (+3,024) | 23 → 23 | 26,459 → 27,623 (+1,164) | 8,368 → 8,368 |
| pavement d=246 | 67,732 → 70,696 (+2,964) | 24 → 24 | 26,658 → 27,762 (+1,104) | 9,216 → 9,216 |

Live textures: max 32 → 32, medium 30 → 30, lite 4 → 4. Street at dusk gives the same counts as street by day. One extra max run on this branch gave 23 calls and 12 fewer triangles in the street and turn views. The audit saw the same jitter between dev and build (one 12-triangle draw), and it is not counted above.

**Lite identity.** In all five views, lite triangles, calls and textures are equal. Below the HUD the frames are pixel-identical before and after (pixel diff of the two captures). The only differing pixels are the HUD's distance digits ([before](facade/lite-street-day-before.jpg), [after](facade/lite-street-day-after.jpg)).
**Captures (after):** [street](facade/max-street-day.jpg), [crossing](facade/max-crossing-day.jpg), [turn](facade/max-turn-day.jpg), [pavement](facade/max-pavement-day.jpg), [street dusk](facade/max-street-dusk.jpg), [medium street](facade/medium-street-day.jpg). The before captures are the audit's `max-*.jpg` in this folder.
**Not verified or not done:**
- In these views the roofline mostly sits behind the HUD or far away. On a phone the change reads mainly as varied buildings, ledges, balconies and awnings.
- Props take full fog and the photo walls only half, so pieces beyond about 70 m look paler than their wall (pale cornice edges at the far end). The fix belongs to the prop material or to per-frame culling (not this step). Balconies have a solid balustrade, not iron bars.
- No owner phone playtest and no preview address yet; night, seeds other than 7 and frame time (headless SwiftShader) not checked.
