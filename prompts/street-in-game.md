# The lit street in the real game: baked sun and shade by tiles

```
GOAL
On medium and max the real game (not `?lookdev`) draws its straight sections with the look-dev street light: sun and
building shade baked per tile, dry asphalt and paving, facades with their own light, and the runner and chaser darkening
in shade. The owner will see: the game street looks like the look-dev crossing, and the game still runs at 60 fps at
1.25x on the test phone.

CONTEXT PACK
- Repository trionis-dev/Tag-chain, game in `game/` (TypeScript strict, Vite, three.js 0.180, Vitest).
- Read first, in this order: AGENTS.md, game/AGENTS.md (graphics contract, binding), docs/visual/decision.md
  (sections "Street pixel cost", "Streaming design only", "Street round two"), docs/visual/report.md,
  prompts/street-pixel-cost.md and prompts/street-pixel-cost-2.md (your own two rounds).
- Preview: https://tag-chain-lookdev.vercel.app (deployed by the reviewer, not by you; do not deploy).
- Test phone: a 2019 mid-range phone (Snapdragon 660 class, 4 GB). Lite and the first frame must not change.
- Branch: create `feat/street-in-game` from `visual-overhaul`, push only that branch, open a DRAFT pull request into
  `visual-overhaul`.

FACTS (visual-overhaul 57568e1; check before you start)
- The look-dev slice lights one fixed crossing: `stage()` and `relight()` in `game/src/visual/light.ts`, the R8 sun bake
  and `streetShade()` in `game/src/visual/street.ts`, wired in `game/src/visual/slice.ts`.
- The real game (`game/src/render.ts`, `scenery.ts`) still draws the unlit photo street. The runner and chaser are
  already the new heroes there (`game/src/visual/hero.ts`); with no baked shade they get a sky reflection map scaled by
  the place light and a contact patch.
- The design for streaming is chosen in decision.md: option B, three tiles (previous, current, ahead), prebuilt off the
  transition frame. Nothing of it is built.
- Budget headroom is thin: retained growth after warmup is 942.7 KB (medium) and 980.2 KB (max) of 1024 KB; medium
  package 2915.0 KB of 3072 KB. Peak game scene on medium: 28,648 triangles, 19 calls.
- The phone bench table is not reliable on the test phone (identical control rows differ by more than 100 slow frames).
  Do not spend this task on the bench.
- A gameplay change is being made in parallel on another branch from `main` (simulation.ts, routes.ts, world.ts,
  recordings.ts, playback.ts, main.ts `play()`, ui.ts, strings.ts, crowd.ts). Stay out of those files so the two
  merge cleanly; if you must touch one, keep the change to a few lines and name it in the report.

STEPS (smallest slice first; when a step cannot be finished, write what is left as "not done" and go on)
1. Plan. One page appended to docs/visual/decision.md: how tiles map to route sections, what is baked when, memory per
   tile, what happens when preparation falls behind, which section types are in and which keep today's look.
2. Straight sections first (street, pavement, crossing). Three-tile cache as in option B: R8 sun bake per tile, built
   over spare frames before the section becomes visible, nothing allocated and no bake draw on the frame the player
   crosses a seam, tiles and render targets reused, everything disposed at the end of a run.
3. Street materials in the game on those tiles: the lit dry asphalt, paving and facades of the slice (shared code, not
   a copy; the slice must keep working and look the same).
4. Heroes and crowd sample the tile shade in the vertex stage (as `streetShade` does in the slice). Where no tile
   exists the heroes keep today's lighting. The change between a lit tile and an unlit section must not pop: blend
   over a short distance.
5. Other section types (turn, courtyard, park, underpass) keep today's look in this task. Make the border to them
   acceptable (no black or blown-out frame at the seam) and list what each would need.
6. Memory. Show with the budget run that retained growth stays under 1024 KB on all tiers. If the tiles cannot fit,
   stop and report numbers; do not change the limit.
7. Report and captures.

PROOF
- In `game/`: npm ci && npx tsc --noEmit && npx vitest run && npm run build && npm run check:images &&
  npm run check:privacy && npm run check:report && BUDGET_FRAME=info npm run check:budget. Paste the real lines.
- Tests: tile keys and reuse (same section gives the same tile, three live at most), no bake on the seam frame, disposal
  at the end of a run, fallback when a tile is not ready, lite untouched.
- Real captures of the real game by `game/tools/shots.mjs` (medium and max): a street section, a crossing, a seam
  between a lit and an unlit section, heroes in shade and in sun. Update the look-dev captures only if they changed.
- docs/visual/report.md, at most 40 lines: what changed, tests (and each changed one with the reason), budget numbers
  before and after (triangles, calls, package, decoded textures, retained growth), bake time per tile in SwiftShader
  labelled as such, assumptions, not verified, owner decisions.
- Done means: on medium the real game shows lit straight sections with shade on the road and on the heroes, all hard
  gates pass, and the report says plainly what the phone must confirm.

RULES
- Draft PR only. Do not merge, approve, close or delete anything. No force-push, no history rewrite, no other branches.
- Commit author: only the project handle `trionis-dev`. No personal names, emails or account data anywhere (code,
  commits, PR text, image metadata). No model names in files or commits.
- Never delete or weaken a test, a budget or a limit to get green; one report line per changed test.
- game/AGENTS.md is binding: zero real-time shadow maps in the frame loop (the bake is a one-off draw per tile), mobile
  pixel ratio at most 1.5, no allocations in the frame loop, no GPU readback, no screen-space or planar reflections,
  draw-call caps 60/80/150, `compileAsync` and `initTexture` prewarm before anything new becomes visible.
- Do not edit `simulation.ts`, `package.json`, `tools/budget.mjs`, `assets-src/**`, `.github/**`. The simulation,
  route sets, fixtures and recordings must not change.
- No new downloaded assets. No puddles. Strip metadata from every image.
- Push once per finished piece of work, not per commit: every push to a pull request costs a full CI run.
- A claim you did not check is written as "unverified", not as done.

STOP AND REPORT INSTEAD OF GUESSING WHEN
- a budget or test passes only by loosening it; the tiles need more memory than the limits allow; the seam cannot be
  made free of allocation or bake draws; the change would alter the simulation or recordings; anything about licence,
  money, release or merge.
```
