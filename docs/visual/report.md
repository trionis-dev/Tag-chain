# Visual overhaul: step 2, fifth pass (phone bench, baked street shade, passers-by walk)

**Owner gate: play the preview on a phone.** Preview (manual deploy; the deployed commit is named in the pull request): https://tag-chain-lookdev.vercel.app/?lookdev&tier=medium and `&tier=max`, `&view=crowd`; bench: add `&bench` (about 10 s, prints frame times at two pixel ratios, sends nothing anywhere).

## Owner feedback this pass answers
- "The run is okay." Skins, fabric, heads, crowd behaviour and vehicles are not; smoothness is bad, sharpness too high. Plan agreed in six passes: 1 smoothness and sharpness (this one), 2 runner skin and head, 3 chaser, 4 crowd, 5 vehicles, 6 street light; then the real game. Tiers: what was Max becomes Medium; Max is for strong phones on a good connection. Clothes stay the stock MakeHuman set; cap, hood, pockets are coded here.

## Limits changed (owner's word; `game/tools/budget.mjs`)
| Limit | Old | New | Why |
|---|---|---|---|
| Medium triangles / calls | 25,000 / 50 | 45,000 / 80 | yesterday's Max is today's Medium |
| Medium package / decoded textures | 1.5 MB / 128 MB | 3 MB / 192 MB | same |
| Max triangles / calls | 45,000 / 80 | 150,000 / 150 | Max is for strong phones |
| Max package / decoded textures | 3 MB / 192 MB | 12 MB / 512 MB | same |
| Max-tier characters / hero atlas | 1.5 MB / 2048 px | 6 MB / 4096 px | same |
| Estimated script + GPU memory, Medium / Max | 200 / 256 MB | 256 / 640 MB | derived from the texture limits above, not named by the owner |

Lite and the first frame are unchanged. The scene-wide caps (100,000 triangles, 120 calls) are unchanged and lower than the new Max; they need the owner's word before Max content passes them.

## What changed
- Medium now shows the MakeHuman characters (`game/src/visual/slice.ts`); Lite keeps the procedural people. Smoothness: shaders and textures are prepared before the first frame (`compileAsync`, `initTexture`); `?bench` mode measures frame time.
- Sharpness: film grain only on Max and weaker (0.055 to 0.03, off with `&grain=0`); softer contrast curve (0.3 to 0.18) and soft shadow edges (`light.ts`); hair edges blended instead of cut, skin and hair relief 0.7 (`mh.ts`).
- Fifth pass. The bench table was hidden by a stylesheet fade (fixed, `slice.ts`). Owner's phone (screen 2.75x, Medium at 1.5x, median frame): soft shadow map 50.0 ms, four-tap filter 33.3 ms, no map 16.7 ms. So the street shade is now drawn once into a ground texture and no shadow map runs per frame (`light.ts`, `rig.bake`); actors keep contact patches only, which the owner accepted. Measured after: 16.7 ms median, 33.4 ms p95 at 1.5x and at 1x. Passers-by on Medium and Max walk with heel strike and planted feet, stand with weight shifts, turn heads to the runner (`gait.ts`, `mh.ts`); grandmother's hair speckles fixed. `game/AGENTS.md` added on the owner's word.

## Evidence
- Vitest 76/76 (8 files); `npx tsc --noEmit` clean; `npm run build` ok. 2 tests added (walk contact, walk variation), none changed. `check:images`, `check:privacy`, `balance.mjs` and `check:budget` were last run on the fourth pass (f5973f8), not on this tree.
- The 25 captures in `docs/visual/slice/` and the table below are from the fourth pass: they still show the live shadow map and the old stroll. Retake pending.

| Tier (run view; seed 3, first crossing) | Calls (limit) | Triangles (limit) | Frame ms, SwiftShader at 2x, not a phone (median / p95) |
|---|---|---|---|
| lite | 21 (30) | 9,503 (15,000) | 16.7 / 16.7 |
| medium | 23 (80) | 42,168 (45,000); worst view 42,196 | 150.0 / 166.7 |
| max | 23 (150) | 43,752 (150,000); worst view 43,780 | 200.0 / 216.7 |

Medium and Max package 2,370.6 KB (limits 3,072 / 12,288 KB); decoded textures 112 MB (192 / 512 MB); Max-tier characters 1,253.5 KB of 6,144 KB. Bench in SwiftShader on Medium at 1x: shadow on 83.3 ms median, off 50.0 ms (not a phone; shows the mode works).

## Not verified, not done
- One phone measured (owner's, numbers above). The 33.4 ms p95 means dropped frames that do not depend on resolution; the cause (per-frame allocations suspected) is unverified. Actors do not darken inside building shade; the bake covers this one scene, not the streamed street. 512 MB of textures may not hold in phone browsers (estimate, unverified).
- Max has no content of its own yet: it differs from Medium by pixel ratio and grain only. Passes 2 to 6 not started. Fall and rise lift not captured (unverified). Counters exclude the shadow pass.
- Walk: grandmother loops every 14 m, hips dip 4 to 8 cm, skirt hem tears on long steps, no bag or phone, Lite keeps the old stroll. Hero and vehicle passes in progress.
