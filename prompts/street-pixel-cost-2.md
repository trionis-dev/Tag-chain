# Street pixel cost, round two: trustworthy bench, edges, no puddles, the last mirrored sign (medium effort)

Continue on the existing branch `fix/t01-street-pixel-cost` and draft PR #31 (into `visual-overhaul`). Do not open a new PR. Read `prompts/street-pixel-cost.md` first: its context pack, forbidden files and stop conditions all still apply.

```
GOAL
PR #31 becomes mergeable on the owner's word: the phone table can be trusted, Medium keeps 60 frames a second at 1.25x on the 2019 mid-range phone (Snapdragon 660 class, 4 GB, 2.75x screen) without visibly jagged edges, the street has no puddles (owner's decision), and no shop sign is mirrored. The owner will open the same two links and send screenshots.

FACTS (owner's phone, PR head 37f35ec, Medium; battery at 13%, which may itself throttle)
- Normal views: run, heroes, car, van and crowd all show 16.7 ms at 1.25x. Before the PR three of them only held 1.00x. This is the gain to keep.
- Bench table (stage, MSAA, ratio, median ms, frames over 25 ms of 240):
  whole +1.25 16.7 38 | flat road +1.25 33.3 173 | flat walls +1.25 16.7 49 | no reflection +1.25 16.7 29 | no MSAA -1.25 33.3 185 | whole -1.50 33.3 171 | whole -1.00 33.3 209.
- The table contradicts itself and the normal views: a flat unlit road is slower than the full one; everything after the reload is 33 ms, even 1.00x without MSAA, while the normal run view (no MSAA, 1.25x) holds 16.7 ms. So the bench measures stage order, heat, the reload or its own material swap, not the street. Nothing may be decided from it yet (including "Medium without MSAA").
- Edges are visibly stair-stepped in every normal view at 1.25x without MSAA (building corners, vehicles, lane marks, the crossing).
- Puddles now read as dark stains: no sky in them from the run camera. The owner decided to remove puddles altogether.
- The car view shows a mirrored shop sign on the facade behind the car, next to a correct one further along. The first fix covered only some walls.
- The street governor stops after 180 frames. A phone that heats up later gets slow frames with no reaction.
- `docs/visual/report.md` line 20 says "Blocked on Max retained memory" (1193.1 KB locally). The same head measured 686 KB in CI and 811.1 KB in a clean review run; the base branch measures 765 to 828 KB. The check passes; the line is wrong as written.

STEPS (in order; when a time box runs out, stop, write what is left as "not done", go on)
1. BENCH YOU CAN TRUST (45 min). Find why the table is inconsistent before changing anything else: check that the flat swap really draws a cheaper program (count draw calls and programs per stage), that nothing compiles inside a measured window, and what the reload changes besides the context attribute. Then make order effects visible: run "whole" again as the last row of each half (same settings as the first row) and print both; if the two differ by more than 20 slow frames, print "unstable: repeat on a cool phone" instead of a verdict. Keep one screenshot as the only thing the owner has to do. Put a note on the panel when the battery API reports under 20% and not charging.
2. EDGES (45 min). Decide with the repaired table between: MSAA 4x at 1.25x; MSAA 2x at 1.25x (render target samples); no MSAA at 1.5x; no MSAA at 1.25x. Pick the cheapest one that holds 60 and has no stair-steps the owner can see at arm's length; state the choice and the numbers. No post-process pass that reads the frame back or adds a full-screen draw beyond the contract.
3. NO PUDDLES (30 min). Owner's decision: remove puddles altogether. Take out the wet mask, its channel in the bake, the reflection branch and the puddle darkening from the ground materials and from the bench (the "no reflection" row goes too); dry asphalt and paving with the baked sun and shade only. Delete code and tests that exist only for puddles and name each removed or changed test in the report (one line each). Report the ground's texture reads and arithmetic before and after with `tools/street-cost.mjs`. The asphalt must not look flat: keep its texture detail and the sun/shade contrast.
4. MIRRORED SIGN (20 min). Find every wall builder that places the shop strip (street rows, side streets, corners) and fix the remaining mirrored case at the source. Add a test that checks the sign's U direction against the wall's facing for all four orientations.
5. GOVERNOR (20 min). Keep the early decision, but allow one late step down when a later window is badly slow (for example 30 of 90). Never up. Update its test; one report line per changed test.
6. REPORT (15 min). Correct line 20 with the three measurements above and what you measure now; keep the report at 40 lines or fewer; retake the 25 captures; quote test counts from a fresh run.

PROOF
- `npm ci`, `npx tsc --noEmit`, `npm test`, `npm run build`, `npm run budget` in `game/` on the head commit; CI green.
- Captures from `game/tools/shots.mjs` only. Phone numbers are the owner's; anything you did not measure is "unverified".

STOP CONDITIONS
- Anything in `prompts/street-pixel-cost.md` under stop conditions; a limit or test that passes only by loosening; any merge, approve, close or force-push.
```
