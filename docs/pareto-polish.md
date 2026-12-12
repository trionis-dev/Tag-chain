# Pareto polish: cheap fixes with the most felt quality (outside route code)
Scope: menu, HUD, result screen. Route, segment, scenery, traffic, ambush and background-runner code untouched (another branch).
## Candidates (* = implemented)
| # | Change | Effort | Impact | Risk | Files |
|---|---|---|---|---|---|
| 1* | Result screen: last frame of the run behind the result, big distance; drop the magenta caught strip | S | High: the only caught visual showed raw magenta sprite sheets | Low: one `toDataURL` per run | `main.ts`, `ui.ts`, `style.css` |
| 2* | Red screen edge: flash on a hit; for the runner it grows as the unseen chaser closes (gap < 5.2 m) | S | High: hits and danger were only a 0.3 s colour change of the top panel | Low: one composited layer, opacity only | `ui.ts`, `style.css` |
| 3* | Result: Retry has focus, Enter or Space starts the next run; visible focus ring | S | Medium (keyboard players) | Low | `ui.ts`, `style.css` |
| 4* | Menu: graphics line no longer repeats the tier the select shows | S | Low-medium (clutter) | Low | `ui.ts` |
| 5* | Buttons: pressed-edge shadow visible on the navy backgrounds (was navy on navy) | S | Low-medium | Low | `style.css` |
| 6 | Haptics on hit, bribe, caught (`navigator.vibrate`, Telegram haptics) | S | Medium-high on Android | Low | `ui.ts` |
| 7 | `-webkit-tap-highlight-color: transparent` on buttons | S | Low | Low | `style.css` |
| 8 | Lite pixel ratio is 1.6 (`config.maxPixelRatio`), higher than medium's 1.5; lower it for weak phones | S | Medium (fill rate) | Medium: needs phone numbers | `tier.ts`, `config.ts` |
| 9 | People passing through the camera near plane (big face, black box at screen bottom in `after/feel/medium-hit.jpg`) | M | High | Medium | `crowd.ts` |
| 10 | Keep the swipe hint until the first lane change, not a 5 s timer | S | Medium (first 30 s) | Low | `ui.ts`, `main.ts` |
| 11 | Wallet line reads "Bribe $1000" as a price; show progress "$0 / $1000" | S | Medium | Low | `strings.ts`, `ui.ts` |
| 12 | `seq-caught-*.webp` still ship through the skins asset glob (about 9.5 KB) and are not in `ASSETS.md` | S | Low | Low | skins glob, `budget.mjs` |
Not chosen: 6, 7 have no visual and could not be captured; 8 needs a phone; 9, 11 and 10 touch files the route branch edits (`crowd.ts`, `strings.ts`, `main.ts` sign line); 12 needs a gate tool edit.
## Evidence (real captures: `game/tools/shots.mjs docs/pareto/<before|after> medium polish`, 390 x 780 at 2x, touch phone, headless Chromium SwiftShader; before = origin/main 196371b)
- 1: `docs/pareto/before/feel/medium-result.jpg` (magenta strip) vs `docs/pareto/after/feel/medium-result.jpg` (frame of the catch at the crossing, 111 m large).
- 2: `before/feel/medium-hit.jpg` vs `after/feel/medium-hit.jpg` (first hit); `before/feel/medium-danger.jpg` vs `after/feel/medium-danger.jpg` (chaser 0.2 m, no hit).
- 3: before, Enter on the result screen changes nothing (state stays as `before/feel/medium-result.jpg`; that identical capture was not committed); after, `after/feel/medium-after-enter.jpg` shows the next run.
- 4, 5: `before/feel/medium-menu.jpg` (extra "Середня" line, flat buttons) vs `after/feel/medium-menu.jpg`.
- New `polish` mode of `shots.mjs` (one runner run per tier: menu, first hit, danger, result, Enter); optional `PORT` for parallel runs.
## Verification (fresh run on this branch's head, `game/`)
npm ci; `tsc --noEmit` exit 0; Vitest 50/50; build exit 0; `check:images`, `check:privacy` pass. `npm run budget` exit 1 on the two SwiftShader frame rows only, as on main (informational, not a phone): p95 medium 27.1 ms, max 41.0 ms (limit 16.7); lite 19.3 ms (limit 33.3). All size, draw-call, triangle and memory rows pass: critical path 152.4 KB gzip (main 152.3), first photo frame 1,108.0 KB, site 1,841.5 KB, medium 21 calls / 14,096 triangles. Budget ran from a copy on port 4394 because another session held 4318. No test, limit or check changed.
## Later (bigger or in route code)
- Crowd near-plane clipping (9); haptics with an owner phone test (6); lite pixel ratio measured on a phone (8).
- Signs for courtyard, park, underpass and per-place light and fog are being done on `route-feel-v3-1`.
- Hint until first lane change (10) and wallet progress (11) once the route branch has merged.
