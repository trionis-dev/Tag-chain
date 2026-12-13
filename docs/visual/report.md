# Visual overhaul: step 2, sixth pass (phone-driven: baked shade, governor, heroes, passers-by, vehicles)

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
- Fifth pass. The bench table was hidden by a stylesheet fade (fixed, `slice.ts`). A 2019 mid-range phone (Snapdragon 660 class, 4 GB; screen 2.75x, Medium at 1.5x, median frame): soft shadow map 50.0 ms, four-tap filter 33.3 ms, no map 16.7 ms. So the street shade is now drawn once into a ground texture and no shadow map runs per frame (`light.ts`, `rig.bake`); actors keep contact patches only, which the owner accepted. Measured after: 16.7 ms median, 33.4 ms p95 at 1.5x and at 1x. Passers-by on Medium and Max walk with heel strike and planted feet, stand with weight shifts, turn heads to the runner (`gait.ts`, `mh.ts`); grandmother's hair speckles fixed. `game/AGENTS.md` added on the owner's word.
- Heroes (`tools/make-humans.mjs`, `make-humans-bake.mjs`, `mh.ts`): baked fabric, skin and crease shading; runner has a saturated pink cap, blue hoodie with hood, jeans, white trainers; chaser a field uniform with a pixel pattern (owner's word), generated in code and printed at load, pockets, plain olive strips, the blue-yellow sleeve patch as the only insignia. Hair: plain alpha test, no dither. Vehicles (`vehicles.ts`): arches, wheels that roll with distance, lamps, glass, panel gaps, open van door shows a cargo bay; Medium shader lists marks per triangle; Max adds interior.

## Evidence
- Vitest 79/79 (8 files); `npx tsc --noEmit` clean; `npm run build` ok; `check:images`, `check:privacy` pass; `npm run check:budget` exit 0 (frame time informational). 5 tests added (walk contact, walk variation, hero Max triangle list, resolution governor, uniform pattern); 1 changed: the uniform-pattern test compares the two generated patterns byte for byte in a loop instead of the matcher (same assertion; the matcher took over 5 s on the CI runner and timed out). `balance.mjs` last run on f5973f8. 25 captures in `docs/visual/slice/` retaken on this tree (`node tools/shots.mjs ../docs/visual/slice lite,medium,max lookdev`).

| Tier (run view; seed 3, first crossing) | Calls (limit) | Triangles (limit) | Frame ms, SwiftShader at 2x, not a phone (median / p95) |
|---|---|---|---|
| lite | 21 (30) | 9,503 (15,000) | 16.7 / 16.7 |
| medium | 23 (80) | 41,370 (45,000) | 116.6 / 116.8 |
| max | 25 (150) | 70,036 (150,000) | 150.0 / 166.6 |

Medium and Max package 2,914.4 KB (limits 3,072 / 12,288 KB: Medium has 157 KB left); decoded textures 112 MB (192 / 512 MB) plus a 1.4 MB pattern texture built at load that the tool does not count; Max-tier characters 1,795.8 KB of 6,144 KB. Chaser 9,061 / 18,804 triangles (Medium / Max), runner 9,201 / 16,384.

## Not verified, not done
- Same phone later (frames over 25 ms of 240, van close view): 119 at 1.5x, 16 at 1x. It is pixel-bound, so a governor (`pace.ts`) steps the pixel ratio down by 0.25 to 1x when a 90-frame window has 14 slow frames; it never steps up. Seen on the phone: run, heroes and crowd views settle at 1.00x with 16.7 ms median; car and van close views went from 33 ms at 1.00x to 16.7 ms at 1.25x after the vehicle shader was cut; hair glitter gone. The pixel uniform and new cap are not yet seen on the phone.
- Max now differs by hero and vehicle detail; passers-by are the same on both. Hero textures pack shading into alpha and assume no premultiplied upload (unverified, Safari especially). Fall and rise lift not captured (unverified).
- Weak: run view holds only 1.00x on that phone, so distant puddle and shade edges are jagged (next: `prompts/street-pixel-cost.md`); stock shirt collar instead of a stand collar; hood flat; pattern seams where garment pieces meet; van bay flat grey; a shop sign on one facade is mirrored. Walk: grandmother loops every 14 m, hips dip 4 to 8 cm, skirt hem tears, no bag or phone, Lite keeps the old stroll.
