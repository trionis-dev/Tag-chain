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
Verification in progress. Initial suite ran into three timing failures under load and one governor assertion. The street now selects a bounded start-up policy separately from the continuous governor.
Added a governor test for locking after 180 eligible frames, including a single early drop. No existing assertions changed.
Added a wall test for a shaded lower corner, exposed upper storey and opening.
Added a shader test for water packing, reflection removal and vertex-only actor sampling.
## Assumptions and owner gate
The fixed crossing has straight rows at ±8.5 m. See decision.md for tile streaming options. No streamed bake ships here.
Phone 60 fps at 1.25×, sustained heat, 1% lows, variance and visual approval are **not verified**. Owner decision after preview and screenshot. No merge.
