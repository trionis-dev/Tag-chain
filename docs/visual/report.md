# Street pixel cost · crossing · seed 3
Based on visual-overhaul a5788e6, street baseline c63178c. Main afddce2 was already an ancestor. No gameplay, recording, character, vehicle or asset changes.
After deployment open https://tag-chain-lookdev.vercel.app/?lookdev&tier=medium&view=run&bench and wait through one automatic reload for the final table.
The preview address is for the existing manual deployment. This branch is not deployed there.
Each row discards 40 frames, then reports median ms and frames over 25 ms out of 240. +/− indicates actual MSAA. The first five rows target 1.25×. The last two compare resolution without MSAA.
## Changes
One static pass packs sunlight and water. Asphalt and paving use sky colour at the reflected elevation, without fine normal highlights. Puddles have softer edges.
The sun crosses the street more diagonally. Actor vertices sample shade. Wall vertices use the opposite roof line. Sky follows opaque draws. Contact patches and haze remain.
Corrected sign UVs on both street axes. Filtered visible source grain on the pavement using existing mip levels.
Medium defaults to no MSAA. At 1.5× single-sample, coverage storage is about 36% of 1.25× with 4 samples. This estimate needs the phone comparison. Max retains MSAA.
## Source proxy
Run node tools/street-cost.mjs in game with Playwright and cpp. Compare with the same tool on c63178c. It preprocesses captured fragment source and expands calls from main, counting vector expressions once, both branches and loop bodies once. Counts are approximate and exclude vertex work.
| Material | Reads before → after | Arithmetic before → after |
|---|---:|---:|
| Asphalt | 5 → 2 | 288 → 74 |
| Facades | 1 → 1 | 69 → 50 |
| Pavement | 5 → 2 | 288 → 79 |
The old ground programs shared one shader cache key. The new programs separate road, paving and reflection modes.
## Checks
[GitHub Actions 752ce72](https://github.com/trionis-dev/Tag-chain/actions/runs/49122903302) · game pass, budget-runtime pass. CI ran npm ci, image and privacy checks, tsc, Vitest 81/81 across 9 files, report check, production build and both budget checks.
The first local test run had three timeouts under load and a governor conflict. The continuous governor is preserved. Only the street preview opts into the two-window policy.
All hard limits passed. CI game SwiftShader p95 ms Lite / Medium / Max = 17.4 / 44.5 / 68.4. Medium and Max exceeded the informational 16.7 ms line.
Package KB Lite / Medium / Max = 162.7 / 2897.2 / 2897.2. Decoded textures KB = 1024 / 114705.3 / 114705.3. The shared 1024² RGBA bake uses 4 MiB separately.
A synthetic seven-row test verified warmup, counters and reload state. The earlier full browser bench exceeded the 14 min local timeout under concurrent software rendering. End-to-end phone table unverified.
Only the screenshot capture timeout was extended, after Chromium exceeded 30 seconds. No test timeout or budget changed.
Added a governor test for locking after 180 eligible frames, including a single early drop. No existing assertions changed.
Added a wall test for a shaded lower corner, exposed upper storey and opening.
Added a shader test for water packing, reflection removal and vertex-only actor sampling.
## Evidence
Reviewed all 25 [captures](slice/) from node tools/shots.mjs ../docs/visual/slice lite,medium,max lookdev. Desktop emulation at 390 × 780, screen DPR 2.
| Run view | Calls / cap | Triangles / cap | Highest captured triangles |
|---|---:|---:|---:|
| Lite | 21 / 30 | 9503 / 15000 | 9503 |
| Medium | 23 / 80 | 41057 / 45000 | 41077 |
| Max | 25 / 150 | 69522 / 150000 | 69542 |
## Assumptions and owner gate
The fixed crossing has straight rows at ±8.5 m. See decision.md for tile streaming options. No streamed bake ships here.
Phone 60 fps at 1.25×, sustained heat, 1% lows, variance and visual approval are **not verified**. Owner decision after preview and screenshot. No merge.
