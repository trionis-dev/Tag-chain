# Vehicles in the real game: the look-dev car and van first, then a type registry

```
GOAL
On medium and max the real game (not `?lookdev`) draws parked cars, cross traffic and the unmarked van with the
look-dev vehicle look (body with arches, rolling wheels, lamps, glass, contact shadow) instead of today's boxes, and
at least four different car types with several paint schemes appear on the street. The owner will see: the street
reads as a city with real traffic, and the game still holds 60 fps at 1.25x on the test phone.

CONTEXT PACK
- Repository trionis-dev/Tag-chain, game in `game/` (TypeScript strict, Vite, three.js 0.180, Vitest).
- Read first, in this order: AGENTS.md, game/AGENTS.md (graphics contract, binding), docs/visual/decision.md,
  docs/visual/report.md, docs/visual/street-lighting-report.md, docs/v5/report.md (gameplay rules),
  game/assets-src/vehicles/README.md.
- Preview: https://tag-chain-lookdev.vercel.app (deployed by the reviewer, not by you; do not deploy).
- Test phone: a 2019 mid-range phone (Snapdragon 660 class, 4 GB). Lite and the first frame must not change.
- Branch: create `feat/vehicles-in-game` from `visual-overhaul`, push only that branch, open a DRAFT pull request
  into `visual-overhaul`.

FACTS (visual-overhaul 8325e17; check before you start)
- Look-dev vehicles exist only in the slice: `sedan()`, `van()`, `vanDoorPanel()`, `underShadow()`,
  `vehicleMaterial()`, `footprint()` in `game/src/visual/vehicles.ts`, shown by `?lookdev&view=car|van`.
- The real game draws vehicles as boxes in `game/src/crowd.ts`: `car(...)` for parked cars and cross traffic
  (`item.vehicle || item.obstacle.id === 'car'`), `van(v, tick)` with `vanState()` for the unmarked van and its door.
- Gameplay v5: vehicles and parked cars block both roles. Positions, sizes and timing come from the simulation and
  routes and must not change: a drawn vehicle must stay inside the footprint the simulation collides with.
- Street lighting tiles are in the game (`game/src/visual/tiles.ts`): actors sample tile shade with
  `attach(material, 'actor')`. Vehicles must take the same shade.
- Owner reference sheets: `game/assets-src/vehicles/` (12 of 38 types: hatch, micro, sedan, boxy-sedan, estate,
  coupe, cabrio, suv, crossover, offroader, pickup, long-sedan; `ref-`, `lite-`, `skins-` sheets, a detail atlas and
  max close-ups). They are guides for shape and colour only: nothing from them is wrapped onto a mesh or shipped.
- Headroom: medium package 2,917.6 of 3,072 KB (about 150 KB left); peak medium scene 32,326 triangles of 60,000 and
  20 draw calls of 80; max 55,300 of 150,000 and 21 of 150; lite 14,398 of 15,000 per section. Retained growth
  229.7 to 824.1 KB of 1,024 KB across three runs.
- SwiftShader p95 frame time rose with the street tiles (medium 33 to 45 ms). Treat pixel cost as tight.

STEPS (smallest slice first; when a step cannot be finished, write what is left as "not done" and go on)
1. Plan. Half a page appended to docs/visual/decision.md: triangle and draw-call budget per vehicle and per visible
   street on each tier, how types are instanced, what lite keeps.
2. The look-dev sedan and van in the real game on medium and max, through shared code (not a copy; the slice keeps
   working and looks the same): parked car, cross traffic with rolling wheels and the right heading, the van with its
   sliding door following `vanState()`. Contact shadow under each. Tile shade on the body. Lite keeps today's boxes.
3. A vehicle type registry (follow the existing registries in `game/src/registry.ts` and `content.ts`): id, class,
   length, width, height, wheelbase, body profile, paint schemes. Bodies are built in code from profiles; one shared
   material per tier; instanced so that all vehicles of a street cost a fixed small number of draw calls.
4. Four types from the sheets: hatch, sedan, estate, suv. Four paint schemes each, read from the `skins-` sheets as
   plain colours. Which type and scheme a vehicle gets is a pure function of the route seed and the item (no
   `Math.random`, no change to the simulation or recordings; the same run always shows the same cars).
5. If budgets allow, four more: micro, boxy-sedan, pickup, crossover. Stop adding types when any budget is within
   10 percent of its limit and say so.
6. Max only: the interior and lamp detail already in the slice. Nothing new for max beyond that in this task.
7. Report and captures.

PROOF
- In `game/`: npm ci && npx tsc --noEmit && npm test && npm run build && npm run check:images &&
  npm run check:privacy && npm run check:report && npm run check:budget. Run check:budget three times and give the
  retained-growth numbers of each run. Paste the real lines.
- Tests: every registered type fits inside the simulation footprint of its item; type and scheme are deterministic for
  a seed; draw calls for vehicles do not grow with the number of vehicles; lite untouched; disposal at the end of a
  run; the van door follows `vanState()`.
- Real captures of the real game by `game/tools/shots.mjs` (medium and max), retaken on the final commit: a street with
  parked cars of several types, cross traffic at a crossing, the van with the door open, one vehicle in shade and one
  in sun. Save under `docs/visual/vehicles/`.
- `docs/visual/vehicles-report.md`, at most 40 lines: what changed, tests (and each changed one with the reason),
  budget numbers before and after (triangles, calls, package, decoded textures, retained growth), triangles per type
  and tier, assumptions, not verified, owner decisions. Update the test count in docs/visual/report.md so that
  check:report passes.
- Done means: on medium the real game shows at least four recognisable car types with rolling wheels and tile shade,
  all hard gates pass, and the report says plainly what the phone must confirm.

RULES
- Draft PR only. Do not merge, approve, close or delete anything. No force-push, no history rewrite, no other branches.
- Commit author and committer: exactly `trionis-dev <trionis-dev@users.noreply.github.com>`. Set it before the first
  commit (`git config user.name trionis-dev`, `git config user.email trionis-dev@users.noreply.github.com`) and check
  it with `git log --format='%an <%ae> %cn <%ce>'` before every push. No personal names, emails or account data
  anywhere (code, commits, PR text, image metadata). No model or tool names in files or commits.
- Generic vehicles only: no badge, logo, lettering, real model name or recognisable grille; blank plates. Type ids are
  the neutral ones above. No police, army or emergency markings.
- Never delete or weaken a test, a budget or a limit to get green; one report line per changed test.
- game/AGENTS.md is binding: zero real-time shadow maps, mobile pixel ratio at most 1.5, no allocations in the frame
  loop, no GPU readback, no screen-space or planar reflections, draw-call caps 60/80/150, `compileAsync` and
  `initTexture` prewarm before anything new becomes visible.
- Do not edit `simulation.ts`, `routes.ts`, `recordings.ts`, `playback.ts`, `src/audio/**`, `package.json`,
  `tools/budget.mjs`, `assets-src/**`, `.github/**`. In `crowd.ts` change only how vehicles are drawn.
- No new downloaded assets and no new shipped textures unless the package budget still has 50 KB left afterwards.
  Strip metadata from every image.
- Push once per finished piece of work, not per commit: every push to a pull request costs a full CI run.
- A claim you did not check is written as "unverified", not as done.

STOP AND REPORT INSTEAD OF GUESSING WHEN
- a budget or test passes only by loosening it; a vehicle cannot fit the simulation footprint without changing the
  simulation; draw calls or triangles cannot stay under the caps; GitHub access fails (report the exact error, do not
  retry more than once); anything about licence, money, release or merge.
```
