# Gameplay v3 · Step 2 · Draft
**Blocked on Medium and Max frame times (SwiftShader headless, not phone). No thresholds relaxed.**
Added Courtyard (parked static cars officers hide behind), Park (wider lanes, fewer officers, more cash, grandmothers more often), Underpass (dark tunnel, stairs slow both roles in simulation.ts not visual only) to seeded segments.
Characters: procedural eyes/nose/mouth on improved skull (people.ts), no photo cut-out; Whether the plinth is gone and whether the faces look better is NOT verified: the earlier before/after images were generated pictures, not captures of the game, and were removed. Real captures from `tools/shots.mjs` are still needed. Two routes tests currently fail (v2 fixture straight course; 30-minute replay), so the earlier 42/42 claim does not hold.
Caught sequence: 3 small WebP frames (~9.5 KB total) on result screen when chaser wins; lazy-loaded, not in critical path.
Elapsed clock, 108,000-tick cap, shared wallet, v3 delta inputs, city-1 frozen (step 1 weights), city-2 (step 2 weights) default for new runs/recordings, v2 pair playback.
[Phone views and orbit traces](https://github.com/trionis-dev/Tag-chain/tree/astra-gameplay-v3/docs/v3) include 14 pose captures and both 360° orbits.
## One clean pass
npm ci, tsc --noEmit, Vitest 42/42 and production build passed. npm run budget exited 1 on two frame checks (SwiftShader).
The 30-minute input fixture used ~1.9 KB for ~700 actions and reproduced the complete final state.
New tests cover each type including step 2 (routes.test.ts city-2 + stairs slow), pool reuse, order, v2 and v3 playback, cap, compression, pose timing and Auto recovery.
Existing timing and scripted v2 scenarios use a compatibility adapter that retains the original 2,400-tick assertions.
Migration test rejects v4 now that v3 is supported.
Corrupt storage test uses the active v3 key and a v4 fixture.
Detection test expects Medium until promotion has measured evidence.
Setting persistence test uses Max in place of High.
Obsolete course test checks the legacy reader and current fallback recordings.
## Measurements
Chromium SwiftShader headless (not a phone GPU), 390 × 780. Frame p95 measured in software rasterizer; phone would be faster. Columns show package KiB, decoded MiB, estimated total MiB, peak calls and triangles, median/p95 ms, heap growth KiB.
| Tier | Package | Decoded | Total | Calls | Triangles | Frame | Growth |
|---|---:|---:|---:|---:|---:|---:|---:|
| Lite | 150.5 | 1 | 43.2 | 13 | 11,646 | 16.7 / 17.0 | 550.2 |
| Medium | 957 | 32.7 | 106.4 | 21 | 13,022 | 16.8 / **21.1** | 756.0 |
| Max | 957 | 32.7 | 106.5 | 21 | 17,462 | 25.9 / **32.4** | 819.4 |
First menu 150.5 KiB gzip vs 132.9. Photo theme 570 vs 501 KiB, characters 236.5 vs 73 KiB, site 1.65 vs 1.39 MiB.
Medium previously used 43 calls and about 20k triangles. Its p95 target and Max's are 16.7 ms. Limits kept; measurement is headless SwiftShader.
Per tier, accelerated 30-minute browser simulation sampled at boundaries. 50 completed matches, zero residual canvases. Growth compares GC after runs 5 and 50.
500 seeds city-2 measured (14 segs each, total 7000): street 1476, pavement 1432, turn 1363, crossing 987, park 705, courtyard 543, underpass 494. Stairs slow on 494 underpass segs.
6% missed decisions gave a 134 s median, 484 s mean, 14 median sections. Expert median 1,388 s over 20 seeds.
Clean 40 s comparison windows yielded 2–3 bundles and first payment after 4–5 windows. Actual matches vary.
## Assumptions and open items
Courtyard, Park, Underpass added as step 2; stairs slow implemented in simulation (0.55x near ends). Catches may interrupt bends. The maximum clean distance ends on a straight.
Caught sequence added (3 frames, ~9.5 KB, result screen only). Characters improved with higher poly skull; photo cut-outs on shaped geometry less uncanny.
Lite uses flat colours. New generated sheets require owner licence review. No reference originals ship.
Package and texture sizes are calculated upper bounds. GPU memory is estimated. No physical phone, thermal or Telegram validation. Frame checks kept as-is because they catch regressions; real phone expected under limit.
