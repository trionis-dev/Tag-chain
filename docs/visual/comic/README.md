# Comic visual style

An optional second look over the same scenes, models, layout and rules. Classic stays the default.

- Choose it in the menu (Graphics, Style) or with `?style=comic` / `?style=classic`. The address wins for that page load
  only; the menu choice is kept in `localStorage` (`tag-chain.style`).
- Code: `game/src/visual/comic.ts` (shading, palette), `ink.ts` (outlines), `streaks.ts` (speed lines), `style.ts` (the
  setting). The first three are a chunk of their own that classic never downloads.

## How it works

| Part | Way | Rejected |
|---|---|---|
| Cel shading | Three's shader chunks are changed while a comic view lives and put back on dispose. Light is cut into steps relative to the surface colour, so the steps hold in sun, shade, night and tunnels. Late models (heroes, traffic, route sheets) and instanced scenery are covered without touching their code. | Swapping each material for a toon material: loses the shader code that the vehicles, crowd, trees and street light depend on. |
| Outlines | The mesh is drawn once more as a dark hull right after itself, sharing its geometry, instances, skeleton and culling. No new object or texture, one draw call per outlined mesh. The runner's and chaser's hulls on max are simplified to a 2 cm grid. Lite and medium draw the line of figures and boxes in the shader, inside the body, and keep hulls for vehicles, trams and bundles. | Edge detection on the whole screen: needs a second pass over the full frame, too dear on phones. |
| Palette | A last grade in the same chunks: brighter and more saturated outdoors, a skyline printed in blues, cyan and magenta zones 30 m long underground. | New textures: medium already holds 30 of 32. |
| Speed lines | One instanced draw in screen space, redrawn 12 times a second. Sprint and lunge in full, a lane change and a tight chase in part. Hidden at rest; faint and still under reduced motion. | More trail particles: they cover the road ahead. |

## Tiers

| | lite | medium | max |
|---|---|---|---|
| Outlines | figures and boxes by a line in the shader; vehicles and bundles as hulls | same as lite, trams too | all of these as hulls, plus lamps, trees and street furniture |
| Speed line wedges | 28 | 44 | 64 |

## Lines within the triangle budget

The [runtime budget](../perf/budget.md) played only the Classic look until 2026-12-26. Measured in Comic, the hulls broke the
limits of lite and medium. Two shader lines took their place there, at no triangles:

- **Round figures** darken where the surface turns away from the camera, as the runner and the chaser of lite already did.
- **Boxes** get a line along each edge whose other side is out of sight, as wide as the hull's was.

| Peak of a pavement, triangles | Limit | Kyiv before | after | Lviv before | after |
|---|---:|---:|---:|---:|---:|
| Lite | 15,000 | 18,372 | 13,284 | 19,820 | 14,732 |
| Medium | 60,000 | 80,397 | 57,022 | 84,369 | 57,018 |

Max and Classic are drawn as before. On lite and medium a figure is thinner by the width of its line, which now lies inside it.

![Before and after on lite, then on medium](lines.webp)

To check on a phone: whether officers far ahead still stand out on lite and medium, and whether the lines of the block figures
flicker while they walk.

## Captures

`node tools/shots.mjs ../docs/visual/comic lite,medium,max style` captures every view in both styles at the same place
and tick (add `classic` or `comic` as a fourth argument for one of them). Kept here: `<tier>-<view>-<style>.jpg`.
