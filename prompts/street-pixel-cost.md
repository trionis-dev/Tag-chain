# Street pixel cost: Medium must hold its resolution on a weak phone (medium effort)

Run from the latest `visual-overhaul` (draft PR #29: look-dev slice with converted characters, vehicles, baked street shade, resolution governor). One slice: make the street cheap per pixel and fix four street flaws. Do not touch characters or vehicles; other work is in flight there.

```
GOAL
On a 2019 mid-range phone (Snapdragon 660 class, Adreno 512, 4 GB, 2.75x screen, Android Chrome) the look-dev slice on Medium must hold 60 frames a second at a pixel ratio of 1.25x or more in the run view, with the same look: hard warm sun, cool building shade, wet asphalt with puddles, haze. Today it only holds 1.00x, and the picture is visibly soft and jagged there. The owner will open one link on that phone, wait for a table and send one screenshot.

CONTEXT PACK (outside agents do not know this repo)
- Repository trionis-dev/Tag-chain, game in `game/` (TypeScript strict, Vite 7, three.js 0.180, Vitest 4). Read first, in this order: AGENTS.md, game/AGENTS.md (binding graphics contract), docs/visual/report.md, docs/visual/decision.md, then the code named under FACTS.
- Words: recording, opponent, runner, chaser, chain; cash, bundle, bribe, wallet. Never "ghost", never "coin".
- Branch: create `fix/t01-street-pixel-cost` from `visual-overhaul`, push only that branch, open a DRAFT pull request into `visual-overhaul` (not into `main`). If you cannot push: reply with every changed file in full as `### path` plus one code block.
- The slice opens with `?lookdev&tier=lite|medium|max`; `&view=run|heroes|car|van|crowd`; `&bench` runs a timed table; `&auto=0` switches the resolution governor off; `&debug` is for the capture tools. Entry: `game/src/visual/slice.ts`.

FACTS (check them against the code before you start; all phone numbers are from the one phone above, Medium)
- A live shadow map cost 50.0 ms a frame (soft filter) or 33.3 ms (four-tap filter) against 16.7 ms without one. It is gone: `stage().bake()` in `game/src/visual/light.ts` draws the static street shade once into a top-down texture that the ground samples. No shadow map may come back.
- Bench, frames over 25 ms out of 240: 119 at 1.5x, 67 with vehicles hidden, 82 with people hidden, 16 at 1.00x. Scripts are about 2% of a frame (CPU profile), so the frame is bound by fragment work and resolution.
- `game/src/visual/pace.ts` lowers the pixel ratio by 0.25 when 14 of 90 frames are slow, down to 1x, never up. On the phone it settles at 1.00x; there the `heroes` and `crowd` views run at 16.7 ms.
- What fills the screen in the run view: the ground (`wetMaterial` in `light.ts`: MeshStandardMaterial with environment reflection, a normal map, two calls of value noise per pixel for the puddle mask, the shade texture), the facades (MeshLambertMaterial with a photo atlas, made by `relight`), the sky dome and skyline. Multisampling is on for Medium and Max. Tone mapping and the colour grade run inside every material (`installGrade`).
- Tier pixel ratios live in `game/src/tier.ts` (Medium 1.5, Max 1.65). The contract caps mobile at 1.5.
- Limits (`game/tools/budget.mjs`, do not edit): Medium 45,000 triangles, 80 calls, 3 MB package (2,964.7 KB used: no new downloaded bytes), 192 MB decoded textures (112 MB used).
- Not your files (others are changing them now): `game/src/visual/vehicles.ts`, `shape.ts`, `mh.ts`, `gait.ts`, `human.ts`, `game/tools/make-humans*.mjs`, `game/src/visual/humans/**`. In `slice.ts` touch only street, light, bench and governor lines.

STEPS (in order; when a time box runs out, stop that step, write what is left as "not done", go on)
1. MEASURE FIRST (30 min). Extend `?bench` so one run on the phone separates the street's costs: the whole scene, then one step each with (a) the ground drawn by a flat unlit material, (b) the facades unlit, (c) multisampling off (needs a second renderer or a reload step: pick the cheaper honest way), (d) the environment reflection off. Keep "slow frames of 240" and the median. Also print a proxy you can compute yourself for each street material: texture reads per pixel and a rough count of arithmetic in the final fragment source, before and after. SwiftShader frame time is informational only.
2. CHEAPER GROUND (60 min). Reach the same picture with far less work per pixel. Candidates, choose by the proxy: bake the puddle mask into a spare channel of the baked shade texture (same top-down pass, no noise per pixel); one environment read instead of the full PBR path, or a small custom lit shader (sun term times shade, sky fill, one reflection read scaled by the wet mask); drop the normal map beyond a few metres or fold it into the bake; `mediump` where the look survives. Puddles must still mirror the sky and darken the asphalt.
3. CHEAPER REST (30 min). Facades, pavement, sky: draw opaque first and the sky last, no blending where it is not needed, no per-pixel work that a vertex or a baked texel can carry. Decide with numbers whether Medium should trade multisampling for pixel ratio.
4. FOUR STREET FLAWS (45 min). (a) Actors do not darken inside building shade: sample the baked shade once per object or per vertex (never per pixel, no readback) and scale their sun term; give `light.ts` a small hook the character and vehicle materials can adopt later, and wire it only where it needs no edit in the files that are not yours. (b) The street-facing wall of the right row gets no shade from the left row. (c) A shop sign on one facade is mirrored: fix it at the source (`game/src/scenery.ts` or the skins); this is a shared file, so merge fresh `main` first. (d) Pavement tiles show coarse dark speckles in close views: find the cause (texture grain under magnification, missing mipmaps or filtering) and fix it without new bytes.
5. GOVERNOR (20 min). A change of pixel ratio resizes the buffers and hitches once. Make the governor decide during the first seconds after load and then stay; keep "never up". Add or adjust its test, one report line per changed test.
6. DESIGN NOTE ONLY (20 min, no code). The bake covers one fixed scene. In the real game the street streams in segments. Write half a page in `docs/visual/decision.md` (addendum): how the shade and puddle bake should work per segment or per place, its memory, when it runs, what it costs at a segment change. Options with numbers, one choice.
7. PROOF AND REPORT (30 min), one clean verification run.

PROOF (what counts as done)
- In `game/`: npm ci && npx tsc --noEmit && npm test && npm run build && npm run check:images && npm run check:privacy && npm run check:report && BUDGET_FRAME=info npm run check:budget. Paste the real result lines.
- Retake the slice captures: `node tools/shots.mjs ../docs/visual/slice lite,medium,max lookdev`. Look at them. Sun and shade split, puddles, haze and contact patches must be intact; say what changed in the picture, if anything.
- A before and after table of the proxy from step 1 for the ground, the facades and the pavement.
- The phone result is the owner's: write the exact link for the bench and say that the 1.25x target is "not verified" until the owner's screenshot. Never write a phone number you did not get from the owner.
- Update `docs/visual/report.md` (at most 40 lines) and the draft PR text: what changed, tests (and which changed), budget numbers, assumptions (at most 10 lines), not verified, owner decisions.

RULES
- Draft PR only. Do not merge, approve, close or delete anything. No force-push, no history rewrite, no other branches.
- Commit author: only the project handle `trionis-dev`. No personal names, emails or account data anywhere (code, commits, PR text, image metadata). No model names in files or commits.
- Visual only: the 60 Hz simulation, recordings, route sets and fixtures must not change. Do not edit `game/src/simulation.ts`, `game/tools/budget.mjs`, `game/package.json`, `game/assets-src/**`.
- No real-time shadow maps, no screen-space reflections, no planar reflectors, no GPU readback, no allocations in the frame loop, mobile pixel ratio at most 1.5, Lite no worse and no heavier than today.
- Never delete or weaken a test, a budget or a limit to get green. No new downloaded assets; nothing third-party.
- A claim you did not check is written as "unverified", not as done.

STOP CONDITIONS (stop and report instead of guessing)
- The 1.25x target looks unreachable without changing the look (say what the look would lose and the gain you expect), or without touching a file that is not yours.
- A budget or test can only pass by loosening it. Anything about licence, money, release or merge.
- A visual change would alter the simulation or the recordings.
```
