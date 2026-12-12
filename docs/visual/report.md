# Visual overhaul: steps 1 and 2 (decision and look-dev slice)

**Owner gate: approve the look on a real phone.** Steps 3 to 7 have not started. Preview of commit ad4d8fa (manual deploy, not updated by later pushes): https://tag-chain-lookdev.vercel.app/?lookdev&tier=medium (also `tier=lite`, `tier=max`; without `?lookdev` it is the unchanged game). Checked: answers 200 without a login from an outside fetch; not opened on a phone.

## What changed
- Decision: `docs/visual/decision.md`. Real-time, built in code, no downloaded asset; sprite strips for heroes rejected for Medium and Max (about 186 MB decoded and 4 to 7 MB per hero, estimate).
- Slice: `game/src/visual/` (`shape`, `vehicles`, `human`, `light`, `slice`), a lazy chunk opened with `?lookdev&tier=lite|medium|max` (tap changes the view, drag orbits). One crossing street, runner, chaser, sedan, unmarked van with a sliding door, two crowd people, sun with one shadow map, wet asphalt, haze, colour grade, film grain on Max.
- The game itself is unchanged: `scenery.ts`, `crowd.ts`, `render.ts` untouched. `main.ts` +1 line (the switch), `debug.ts` +1 field, `skins/poses.ts` rig type widened from Group to Object3D so bones can be posed (same maths).
- `game/tools/shots.mjs` gained a `lookdev` mode. `docs/visual/owner-prompts.md`: ten image generator prompts.

## Evidence
- After: 25 real captures in `docs/visual/slice/` (`<tier>-slice-<view>.jpg`, 390 x 780 at 2x, by `node tools/shots.mjs ../docs/visual/slice lite,medium,max lookdev`). Before: `docs/v3/route-feel/` (crossing captures of the current game).
- Tests: Vitest 70/70 (8 files). New `game/tests/visual.test.ts` (4 tests): vehicle and people shapes are not axis-aligned boxes, normals face out, 13 bones with weights summing to 1, triangle caps, pose determinism. No existing test changed.
- `npx tsc --noEmit` clean; `npm run build` ok (slice chunk 26.74 kB, 11.56 kB gzip; entry 162.20 kB gzip, was 158.2).
- `npm run check:images`: "Image hygiene passes". `npm run check:privacy`: "Privacy gate passes: 50 commits, 445 tracked files" (run before the commit).
- `npm run check:budget` (as CI runs it): every size, memory, triangle and call row passes; lite package 158.3 KB, medium and max 1113.9 KB. Plain `npm run budget` exits 1 on "medium p95 frame time; max p95 frame time" only; unmodified main does the same in this container (211 and 312 against this branch's 248 and 327, in 0.1 ms). `node tools/balance.mjs` ran to the end.

## Slice numbers (run view; current set, seed 3, first crossing)
| Tier | Calls (limit) | Triangles (limit) | Frame ms, SwiftShader, not a phone (median / p95 at 2x) |
|---|---|---|---|
| lite | 21 (30) | 9,503 (15,000) | 16.7 / 16.7 |
| medium | 21 (50) | 17,382 (25,000) | 133.3 / 150 |
| max | 21 (80) | 18,966 (45,000) | 166.7 / 200 |

Per part: person 2,560 to 2,592 (lite 1,110 to 1,185), sedan 1,320 (612), van 1,200 (544). Medium at 1x in SwiftShader: 66.7 ms median; without the shadow map and multisampling 33.4 (`?shadow=0&aa=0`).

## Not verified, not done
- Any real phone or Telegram measurement; the slice is not covered by `npm run budget` (it measures the game).
- The counters above exclude the shadow pass (three.js resets them after it): the real cost is roughly double for shadow casters.
- Faces are still projected photos; lamp posts, signs and the arch are still thin boxes; facades are flat planes; heroes run in place; the crowd is not instanced; no baked occlusion, no window glow, no automatic downgrade, no swap in the real game.
- Honest level: clean mid-poly with modern light, not PS4 or PS5 (see decision.md).

## Assumptions
- Blender or other offline tools were not used; nothing was downloaded. Caps in the new tests are this step's own, set to the measured shapes.

## Owner decisions
1. Approve or reject the look on a phone at the preview address above.
2. Whether to allow a licensed or CC0 human base model later (licence and money) for sculpted faces and cloth.
