# Visual overhaul: steps 1 and 2, second pass (characters on a MakeHuman base)

**Owner gate: approve the look on a real phone.** Steps 3 to 7 have not started. Preview (manual deploy; the deployed commit is named in the pull request): https://tag-chain-lookdev.vercel.app/?lookdev&tier=max (tap changes the view, drag orbits; without `?lookdev` it is the unchanged game).

## What changed since the first pass
- Owner feedback at the gate: procedural people too weak; only Max matters. The owner approved MakeHuman (CC0). Recorded in `docs/visual/decision.md` (addendum).
- Max tier of the slice now shows four characters built from MakeHuman data: runner, chaser, grandmother, woman. Real body, face, hands, clothes with folds, hair, skin and normal maps. `game/tools/make-humans.mjs` converts the sources offline into `game/src/visual/humans/` (`.bin` mesh with 13 bones on the existing pose pivots, colour atlas, normal atlas); `game/src/visual/mh.ts` loads them.
- Sources and licence: `game/assets-src/visual/makehuman/SOURCES.md` (not committed, 440 MB), table in `game/ASSETS.md`. The printed logo on one shirt and the striped trainers were repainted plain; the only insignia is the chaser's sleeve patch.
- Lite and Medium: procedural people as before, no new work, nothing removed. Fix for all tiers: the two crowd people now stand on the pavement (0.15 m), not at road level inside it.
- `game/tools/budget.mjs`: new rows for the max-tier characters (see below); `vite.config.ts`: `.bin` is an asset; dev dependency `meshoptimizer` (MIT) for mesh simplification.

## Evidence
- 25 real captures in `docs/visual/slice/` retaken on this build (`node tools/shots.mjs ../docs/visual/slice lite,medium,max lookdev`); characters: `max-slice-heroes.jpg`, `max-slice-crowd.jpg`, `max-slice-run.jpg`.
- Tests: Vitest 72/72 (8 files). Two new tests in `game/tests/visual.test.ts`: every character file decodes to 13 bones with full weights, hips at 0.94 m, feet on the ground; the four together stay under 35,000 triangles. No existing test changed.
- `npx tsc --noEmit` clean; `npm run build` ok; `npm run check:images` and `npm run check:privacy` pass; `node tools/balance.mjs` ran to the end.
- `npm run check:budget` exits 0: every size, memory, triangle and call row passes. Frame time rows (medium 20.1 ms, max 29.8 ms p95 against 16.7) are SwiftShader, not a phone, informational as before; plain `npm run budget` exits 1 on them, as on main.

## Numbers (run view; current set, seed 3, first crossing)
| Tier | Calls (limit) | Triangles (limit) | Frame ms, SwiftShader, not a phone (median / p95 at 2x) |
|---|---|---|---|
| lite | 21 (30) | 9,503 (15,000) | 16.7 / 16.8 |
| medium | 21 (50) | 17,382 (25,000) | 133.3 / 166.7 |
| max | 23 (80) | 43,752 (45,000); worst view 43,780 | 183.4 / 200.1 |

Max characters: runner 9,730, chaser 9,484, grandmother 7,431, woman 7,431 triangles. Files: 1,252.8 KB for the four (new limit 1,536 KB). Max package 2,369.9 KB of 3,072 KB. Decoded textures on Max 112 MB of 192 MB (was 64 MB).

## Budget tool changes
- New rows, nothing loosened: "Max-tier characters, transferred" (limit 1.5 MB, new), "Texture size mh-*" (limit 2048 px, new, max tier only); the max package and max texture rows now add these files. All older limits are unchanged.

## Not verified, not done
- No real phone or Telegram measurement of this build. The counters exclude the shadow pass (three.js resets them after it). Max sits 1,220 triangles under its limit in the worst view: the game's own crowd will not fit at this detail without a distance swap (not built).
- People still run in place with the old procedural poses (no motion capture); fingers do not move; the grandmother's hair covers one eye; faces have no expressions.
- Street props unchanged (thin lamp posts, flat facades); no swap in the real game. The CC0 licence was read from the MakeHuman repository and pack page; no lawyer checked it.

## Assumptions
- "Only Max" means new character work targets Max; Lite and Medium stay as they are. The preview is a new Vercel project `tag-chain-lookdev` (free tier, owner's account, approved in chat).

## Owner decisions
1. Approve or reject the characters on a phone at the preview address.
2. If approved: which comes first in step 3, the swap into the real game or better motion.
