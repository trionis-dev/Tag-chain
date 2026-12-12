# Visual overhaul: step 2, fourth pass (smoothness, sharpness, new tier limits)

**Owner gate: open the bench link on a phone and send one screenshot of the table.** Preview (manual deploy; the deployed commit is named in the pull request): https://tag-chain-lookdev.vercel.app/?lookdev&tier=medium and `&tier=max`; bench: add `&bench` (about 20 s, prints frame times with the shadow on and off at two pixel ratios, sends nothing anywhere).

## Owner feedback this pass answers
- "The run is okay." Skins, fabric, heads, crowd behaviour and vehicles are not; smoothness is bad, sharpness too high. Plan agreed in six passes: 1 smoothness and sharpness (this one), 2 runner skin and head, 3 chaser, 4 crowd, 5 vehicles, 6 street light; then the real game.
- Tiers: what was Max becomes Medium; Max is for strong phones on a good connection. Clothes stay the stock MakeHuman set; cap, hood, pockets are coded here.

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
- Medium now shows the MakeHuman characters (`game/src/visual/slice.ts`); Lite keeps the procedural people.
- Smoothness: shaders and textures are prepared before the first frame (`compileAsync`, `initTexture`); `?bench` mode measures frame time.
- Sharpness: film grain only on Max and weaker (0.055 to 0.03, off with `&grain=0`); softer contrast curve (0.3 to 0.18) and soft shadow edges (`light.ts`); hair edges blended instead of cut, skin and hair relief 0.7 (`mh.ts`).

## Evidence
- Vitest 74/74 (8 files); `npx tsc --noEmit` clean; `npm run build` ok; `check:images`, `check:privacy` pass; `node tools/balance.mjs` exit 0; `npm run check:budget` exit 0 (frame time informational). No test changed.
- 25 captures in `docs/visual/slice/` retaken (`node tools/shots.mjs ../docs/visual/slice lite,medium,max lookdev`).

| Tier (run view; seed 3, first crossing) | Calls (limit) | Triangles (limit) | Frame ms, SwiftShader at 2x, not a phone (median / p95) |
|---|---|---|---|
| lite | 21 (30) | 9,503 (15,000) | 16.7 / 16.7 |
| medium | 23 (80) | 42,168 (45,000); worst view 42,196 | 150.0 / 166.7 |
| max | 23 (150) | 43,752 (150,000); worst view 43,780 | 200.0 / 216.7 |

Medium and Max package 2,370.6 KB (limits 3,072 / 12,288 KB); decoded textures 112 MB (192 / 512 MB); Max-tier characters 1,253.5 KB of 6,144 KB. Bench in SwiftShader on Medium at 1x: shadow on 83.3 ms median, off 50.0 ms (not a phone; shows the mode works).

## Not verified, not done
- Nothing measured on a phone; whether the picture is smoother and softer there is the owner's call. 512 MB of textures may not hold in phone browsers (estimate, unverified).
- Max has no content of its own yet: it differs from Medium by pixel ratio and grain only. Passes 2 to 6 not started. Fall and rise lift not captured (unverified). Counters exclude the shadow pass.
- Assumption: "smoothness" is read as frame pacing and hitches; the bench table from a phone decides whether the shadow map stays or is replaced by contact shadows.
