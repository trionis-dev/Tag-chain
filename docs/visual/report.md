# Street pixel cost · round two · PR #31
Runner and chaser quality takes priority. No edits to character or vehicle assets, shaders, poses, simulation or recordings in this round.
## Phone check after this revision is deployed
[Bench](https://tag-chain-lookdev.vercel.app/?lookdev&tier=medium&view=run&bench) · [Run at 1.25×](https://tag-chain-lookdev.vercel.app/?lookdev&tier=medium&view=run&dpr=1.25&auto=0)
Deployment is separate. Identify this version by the AA sample count, repeated whole rows and lack of a reflection row. Wait for one reload and the screenshot prompt.
Repeat on a cool phone with &order=reverse to invert context order. Use &probe for ground filtering, shade and grade isolation. Use &aa=0 on the run link to compare outlines.
The earlier phone runs reversed the ranking of full vs flat ground (38 vs 173, then 123 vs 10 slow frames out of 240). No reliable performance conclusion from those rows.
## Measurements and decisions
A short instrumented browser run saw 13 active programs on whole, 12 on flat road and 13 on flat walls. Old swaps linked new programs and motion depended on elapsed time. The exact phone slowdown cause is unknown.
The new bench repeats identical animation frames, precompiles swaps and restarts the warmup if program count changes. A shortened browser smoke test completed both contexts, with 26 calls per stage and no new links in the sampled intervals. Its frame times are not performance evidence.
Each real row warms up for 40 frames and measures 240. C/P is peak calls / cached programs. Drift above 20 slow frames triggers an unstable warning. Low battery is flagged when available.
Provisional native MSAA protects outlines. The phone must confirm sample count and visual quality. Browser defaults cannot force 2 samples without a separate presentation path. See decision.md.
Two early windows, then at most one late drop after 30 slow frames in 90. Photo tiers stay at or above 1.25× when the screen allows.
Sunlight alone uses a 1 MiB R8 bake. Dry ground retains albedo texture and cool shade. Shop walls now face the street and suppress reversed backs. The previous fixed car shot already showed two readable signs.
## Fragment source proxy · tools/street-cost.mjs · 37f35ec → this revision
| Material | Reads | Approximate arithmetic |
|---|---:|---:|
| Asphalt | 2 → 2 | 74 → 56 |
| Paving | 2 → 2 | 79 → 61 |
| Facades | 1 → 1 | 50 → 50 |
## Verification
Clean install, type check, Vitest 111/111, build and budgets passed on the merged tree with the heroes in the game. No budget or timeout changed.
Heroes in the real game (medium, max): `src/visual/hero.ts`, `tests/hero.test.ts` (2 tests added, none changed). Retained growth after warmup 719.6 / 942.7 / 980.2 KB of 1024 (Lite / Medium / Max, SwiftShader): close to the limit. Phone check of the game itself is not done.
Music (`src/audio/`, 8 tests added in `tests/music.test.ts`): seven CC0 pieces, sources and licences in `game/ASSETS.md`; its duplicate-id check now uses the id `movin-on` because the placeholder id it used was removed. Retained growth with music 570.0 / 437.0 / 570.6 KB, medium package 2916.9 of 3072 KB (SwiftShader run). Sound quality is not verified: it needs the owner's ears on a phone.
Changed the combined street shader test to check dry sunlight and actor vertex sampling. Retired the water channel assertion.
Changed the preview governor test to check late windows and the clarity floor. The continuous governor test remains.
Added the four-orientation wall winding and U direction test.
Added paired control, reverse order and instability threshold tests.
Reviewed 25 [captures](slice/) from tools/shots.mjs at 390 × 780, screen DPR 2, seed 3. No visible puddles. Contact patches, haze, uniform and cap remain.
| Run view | Calls / cap | Triangles / cap | Peak captured | Package KB / cap |
|---|---:|---:|---:|---:|
| Lite | 21 / 30 | 9503 / 15000 | 9503 | 162.7 / 1024 |
| Medium | 23 / 80 | 41370 / 60000 | 41390 | 2914.4 / 3072 |
| Max | 25 / 150 | 70036 / 150000 | 70056 | 2914.4 / 12288 |
Prior Max retained growth on 37f35ec was 1193.1 KB locally, 686 KB in CI and 811.1 KB in review against 1024 KB. The first result was not reproduced.
[CI f797351](https://github.com/trionis-dev/Tag-chain/actions/runs/49153102515) passed both jobs. Growth after GC (runs 5 to 50) was 528.3 / 632.5 / 655.7 KB for Lite / Medium / Max.
Local npm run budget exited 1. Growth was 647.6 / 1071.9 / 755.3 KB. Medium exceeded 1024 KB by 47.9 KB. The cause is unverified. These runs exercise ordinary gameplay without the look-dev module.
SwiftShader p95 ms (informational) was 16.9 / 33.3 / 50.7 in CI and 125.6 / 399 / 385.4 locally. Image, privacy and report checks passed.
Unverified until phone review: sustained 60 fps at 1.25×, heat, edge quality, readability across all angles and final AA choice. No merge.
Limit changed on the owner's word: Medium scene triangles 45000 -> 60000 (phone load ladder: 60 fps holds at 60,224 triangles, 84 slow frames of 300 at 88,486); see decision.md.
