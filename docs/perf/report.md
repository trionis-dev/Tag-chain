# Perf and tooling · Draft
All frame times: headless Chromium, SwiftShader, not a phone; medium tier, 390 × 780; one 4-core container; base aea978d (v3), main afddce2.
## Task 1 · Medium frame time (cause measured, not fixed)
| Measure | aea978d | main | this branch |
|---|---:|---:|---:|
| `npm run budget` medium median / p95 (one run each) | 21.1 / 26.4 ms | 24.6 / 28.4 ms | 25.2 / 28.1 ms |
| Same procedure repeated (scratch probe), median of p95 | 29.0 ms (5 runs) | 26.5 ms (7) | 29.2 ms (7) |
| `tools/place-times.mjs`, 3 reps, median ms: street / crossing / park / underpass | 18.5 / 18.3 / 18.8 / 16.7 | 23.9 / 24.4 / 24.3 / 26.3 | 22.2 / 21.7 / 19.9 / 20.0 |
| Peak triangles at the budget's run start | 14,108 | 15,344 | 15,344 |
- The 25.5 → 33.5 ms jump in `docs/v3/route-feel.md` did not reproduce: here main is about 2 ms worse at run start, inside the run-to-run spread (p95 23 to 31 ms over 5 identical runs). Inside the new places main is 3 to 9 ms slower than aea978d (row 3).
- Contributions on main (`place-times.mjs` with the toggles of `docs/perf/bisect.patch`, uncommitted copy, 2 reps, median per place): scenery surfaces off -4 to -9 ms (pavement 20.4 → 16.7, underpass 26.3 → 20.2, crossing 24.4 → 17.2); crowd off (people, cross traffic, van, runners) -1 to -6 (park 24.3 → 18.5); sky dome and skyline off -2 to -7 (unchanged since aea978d); props instances about 0 (±1); per-frame light/fog/camera 0. Draw calls 16 to 19 in every place, triangles 11k to 15k.
- CPU profile (240 frames, street): JS 1.33 ms per frame, GC 8 ms in total; the rest is waiting for SwiftShader rasterisation. The cost is pixel fill of the v3.1 place geometry and crowd, not JS, draw calls or triangles.
- Changed, look and simulation identical (`compare.mjs` of `docs/perf/look-baseline/` vs this branch: 12/12 same SHA-256; tests unchanged): `Route.typeAt` caches its pure seed result (64 entries; it is called per instance through `ground()`), `game/src/routes.ts`; per-frame `flatMap` over all items removed, `game/src/crowd.ts`. Effect on frame time: none measurable (rows 1 to 3 within noise).
- Not done: a fill-rate fix. Options that keep the look need an art decision (fewer hidden layers per place) or touch the skins (draw the sky last), which belong to the visual overhaul.
## Task 2 · Look reference set
- `node tools/shots.mjs <dir> <tiers> look` (`game/tools/shots.mjs`): runner, chaser, crossing car, van (doors open), crowd, seven places; 390 × 780 at 2x; first scripted chain, run held at tick 0, fixed drawn tick per shot, CSS animations stopped. Two runs of one build: 12/12 identical SHA-256.
- `node tools/compare.mjs <before> <after> [sheet.jpg]` (`game/tools/compare.mjs`): side-by-side sheet, SHA-256 per image, same/changed/new/missing, DUPLICATE flag (exit 1).
- Baseline `docs/perf/look-baseline/`: 12 medium captures of main afddce2 (JFIF, no metadata). Usage in `game/README.md`.
## Task 3 · Phone telemetry
- `?stats`: overlay with tier, fps, frame p50/p95 and dropped frames over 5 s, calls, triangles, JS heap (only with `performance.memory`), pixel ratio, viewport, browser/OS family; "Copy report" copies plain text; no network (`game/src/stats.ts`, hook in `game/src/render.ts`).
- Off by default: its 1.56 KB gzip chunk is not requested without `?stats` (Playwright check: no request, no overlay; with `?stats` the overlay shows and the copied text reads back from the clipboard). Critical path 158.5 KB gzip.
- Tests: 5 new in `game/tests/stats.test.ts` (percentiles, dropped frames, 5 s window, user-agent family, report text).
## Verification (fresh run on this branch)
npm ci ok; `npx tsc --noEmit` ok; `npm test`: Vitest 71/71, 8 files; `npm run build` ok; `npm run check:images` passes; `npm run check:privacy` passes (50 commits, 463 files); `npm run budget` exit 1 on medium and max p95 frame time only (medium 28.1 ms, max 31.1 ms, limit 16.7), every other row passes (medium calls 21, triangles 17,126, JS+GPU 117.1 MiB); `node tools/balance.mjs`: 500 seeds, bundles median 3, 132.5 s per 1,000, first bribe after 4 windows.
Changed tests: none.
## Unverified
Real phone, Telegram in-app browser (clipboard there), GPU frame times; whether the fill cost matters on a phone GPU at all.
## Proposed budget changes (owner decides; not applied)
- Frame time per place (`place-times.mjs`), median of 3 runs, since one run varies by ±4 ms.
- Keep SwiftShader frame time informational (as `check-budget.mjs` does); use the `?stats` phone report as the frame-time evidence.
- Optional new limit: covered pixels (overdraw) per place, to catch fill regressions that calls and triangles miss.
