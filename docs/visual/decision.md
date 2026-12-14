# Decision: how the game reaches a console-quality look (visual overhaul, step 1)

Goal: no box silhouettes, people, cars and streets that read as a modern third-person game on a phone browser, inside the unchanged budgets. Headroom today (docs/v3/route-feel.md, Medium): package 1,114 of 1,536 KB, decoded textures about 23 of 128 MB, 17,126 of 25,000 triangles, 21 of 50 calls. Max: about 1.9 MB of package left. Lite: 13,366 of 15,000 triangles.

## Options (M = measured here, E = estimate; frame times are SwiftShader at 390 x 780, not a phone)

| | A. Real-time skinned glTF, PBR, KTX2 | B. Offline render as sprite strips (heroes and crowd) | C. Hybrid as proposed: real-time traffic and crowd, strips for the two heroes, baked street light | C-rt (chosen). Real-time everything, built in code; strips only as a later optional tier |
|---|---|---|---|---|
| Download | +260 KB transcoder (M, game/ASSETS.md) + 0.6 to 2 MB models (E) | 3.7 to 7 MB per hero as WebP, about 0.6x as AVIF (E: 632 frames of 192 x 384 at the 0.08 to 0.15 bytes/px of our shipped sheets) | heroes as in B, rest as C-rt | +11.5 KB gzip code, 0 KB images (M: `slice-*.js`) |
| Decoded memory | +30 to 60 MB (E) | 186 MB per hero, 248 MB with mipmaps (E, same frame set) | about 370 MB for two heroes (E) | +0 MB textures; one shadow map 4 MB (Medium) or 16 MB (Max) (M) |
| Triangles, calls | 20 to 30k per hero (E): over Medium | 2 per sprite, 1 call | low | hero 2,590, person 2,560 to 2,590, sedan 1,320, van 1,200; slice total 17,382 and 21 calls on Medium (M) |
| Frame cost | skinning + PBR | alpha overdraw only | mixed | 66.7 ms median, of which shadow map about 17 and multisampling about 17; 33.4 with both off, equal to today's game at 33.5 p95 (M) |
| Effort, risk | needs licensed or hand-made models: money and licence | needs a film-quality source model first; flicker between angles | both of the above for heroes | 1 lazy chunk, no new asset; risk: people stay stylised without sculpted models |

## Five views

- Art: A or B with sculpted, scanned or licensed humans is the only road to real faces and cloth folds. Code-built bodies (C-rt) remove every box and give correct light, glass and wheels, but faces stay photo-projected and cloth stays smooth.
- Performance: B and C cannot ship on Medium or Max: one hero alone is over the 128 and 192 MB texture lines and over the 1.5 and 3 MB packages. A breaks the Medium triangle line with one hero. C-rt fits every line; its shadow pass is not counted by `npm run budget` (three.js resets its counters after the shadow pass), so the real GPU cost is higher than the table of calls says and must be judged on a phone.
- Gameplay: all options are visual only. C-rt poses its skeleton with the existing `skins/poses.ts`, a pure function of the simulation state, so recordings and fixtures cannot change. Strips would need clip timing tied to ticks.
- Player: the run is seen from behind at about a quarter of the screen height. Silhouette, light, shadow and wet ground carry the picture there; faces matter in the 1.6 s orbit and on the result screen.
- Rights and privacy: C-rt ships no new image and no third-party file. A, B and C need a source for human models; downloading one (even CC0) needs the owner's written word.

## Decision

C-rt now: everything real-time and built in code (`game/src/visual/`): lofted PBR vehicles, skinned people on the existing pose pivots, a relit wet street with one shadow map, haze and a colour grade in the tone-mapping slot. Lite gets the same shapes with flat colours and no shadow map. Sprite strips for the two heroes stay possible later as an optional "Cinematic" tier with its own budget (prompts/cinematic-heroes.md: 8 MB, 96 MB decoded), once a source model exists.

Rejected: A (breaks Medium triangles, needs licensed models, +260 KB before any model). B (4 to 7 MB and 186 MB decoded per hero). C as proposed (its hero strips carry B's numbers, so Medium and Max could not show the new heroes at all).

## What is honestly possible

Not possible in a phone browser inside these budgets: a PS5 picture, ray tracing, real reflections of buildings in puddles, film-quality skin and hair. The honest target of C-rt is clean mid-poly shapes with modern light: about a PS3-era silhouette with PS4-era lighting and grading. A PS4-level face or jacket needs sculpted or scanned models and normal maps, which is a licence and money decision for the owner (see report.md, owner decisions).

## Addendum after the owner gate (2026-12-12)

The owner saw the slice on a phone: the procedural people are too weak, and only Max matters. The owner approved MakeHuman (CC0) as the human base. Change to the decision, Max tier only:

- People: MakeHuman base mesh, clothes, hair and skin textures, converted offline by `game/tools/make-humans.mjs` into one skinned mesh (13 bones on the existing pose pivots), one colour atlas and one normal atlas per character. 7,431 to 9,730 triangles each, 1,253 KB for the four (limit set at 1.5 MB), max package 2,370 KB of 3,072 KB.
- Rejected again: sprite strips (same numbers as above). Rejected: glTF with a loader (about 50 KB of code for nothing the small own format does not do).
- Lite and Medium keep the procedural people and get no new work; nothing was removed.
- Cost: decoded textures on Max rise from 64 MB to 112 MB of 192 MB (two 2048 px hero atlases). Not measured on a phone.


## Addendum after the motion audit (2026-12-12)

The owner's audit of the MakeHuman pass: anatomy better, motion not approved (feet never on the road, steps not tied to distance, 13 bones, open hands). Order agreed: one runner's motion first, then anatomy, look, behaviour, integration. This pass is stage 1 without new third-party data:

- Skeleton 13 to 21 bones (chest, neck, collar bones, hands, toes); hands closed to a loose fist in the converter. No extra triangles or files.
- Run: `game/src/visual/gait.ts` places the feet and solves the legs to reach them (two-bone solve, heel-to-toe roll, hips rise, turn and tilt, trunk counter-turn, uneven arms). Phase follows distance, so a planted foot stays on its spot. Measured by a test on the skinned shoe vertices, not judged by eye.
- Options for natural motion data, owner decision (licence): (a) recorded human motion retargeted to this skeleton: needs a source whose written licence the owner approves; none was downloaded. (b) keep the computed run and refine it. (a) is the better look; the foot placement layer of this pass stays under either.
- Rejected for now: finger bones and face shapes (stage 2 and 3 of the audit), cloth simulation (cost), a separate rise animation (stage 4).


## Addendum: tiers moved up (2026-12-12)

Owner's word after the motion pass: "the run is okay"; the quality planned for Max becomes Medium, and Max is built for strong phones on a good connection. New limits in `game/tools/budget.mjs`: Medium 45,000 triangles, 80 calls, 3 MB package, 192 MB decoded textures; Max 150,000, 150, 12 MB, 512 MB; Max-tier characters 6 MB, hero atlas 4096 px. Lite and the first frame stay.

Limit change on the owner's word (2026-12-14): Medium scene triangles 45,000 -> 60,000 in `game/tools/budget.mjs`; Max unchanged at 150,000; calls unchanged. Why: the owner's rule is that the test phone (2019 mid-range, Snapdragon 660 class) should only just hold Medium. Measured on that phone with the look-dev load ladder (`?lookdev&tier=medium&view=run&load=N`, frame ms, slow frames of 300, pixel ratio): 45,434 tris 16.7 ms 13 1.50x; 60,224 tris 16.7 ms 18 1.25x; 88,486 tris 16.7 ms 84 1.25x; 116,780 tris 33.2 ms 149; 150,422 tris 33.3 ms 185. Battery was at 12 to 14%, and the added cars are instanced copies (2 draw calls), so real traffic of mixed types costs more calls.

- Clothes: the stock MakeHuman set stays the base; cap, hood, pockets and similar details are built in the converter. No community assets (no approved licence needed).
- Smoothness first: a `?bench` mode gives the owner a frame-time table from a real phone; the shadow map is kept or replaced by contact shadows on that number, not on SwiftShader.
- Risk: 512 MB of decoded textures may be refused by phone browsers; Max content is added in steps and measured.
- Not used from the research note: segment road and sprite stacks (the game is already real 3D).

## Street pixel cost
Baseline c63178c includes main. Measure the run view at fixed resolution, isolate each cost and keep character work separate. Phone validation remains open.

The original lateral sun slope of 0.34 puts the shadow of a 20 m roof just 6.8 m across the 17 m street. Use 0.92 (18.4 m reach) and aim more across the street to keep the crossing lit. The opposite row is sampled at facade corners, so the boundary there softens across a quad. Use the same light for the ground and cast. A second wall shadow atlas would add a texture read per facade pixel. The ground uses a reflected sky gradient, with wet coverage in the green channel of the existing sunlight bake. This trades fine normal highlights for two texture fetches. The paving albedo itself contains high contrast dots. A minimum mip level of 1.7 suppresses them without modifying the source image.

At 390 × 780, 1.25× with 4-sample AA stores about 1.90 million coverage samples versus 0.68 million at 1.5× single-sample. This is a bandwidth estimate, not the fragment invocation count. Use single-sample on Medium pending the paired phone measurement. Max retains AA. The player can compare using `&aa=1`. No new art or data collection. Gameplay and recordings are independent of this decision.

### Streaming design only
Option A would redraw one moving 128 m square on every transition. RGBA8 at 1024² costs 4 MiB plus depth. It reprocesses the visible street at the moment of crossing and can shift the puddles. Option B keeps three 128 m tiles, previous, current and ahead. Each uses 256 × 1024 texels over a 32 × 128 m corridor, preserving 12.5 cm spacing. Allow 4 texels of overlap per edge for filtering, or about 3.12 MiB total at RGBA8. Budget a shared 2048² temporary depth map at up to 16 MiB and a reusable tile depth buffer at about 1.04 MiB. A wide junction can use 512 columns for about one extra MiB.

Choose B. Key by route set, segment, neighbours, theme and sun. Include adjacent geometry out to the maximum projected roof length (about 40 m here). Evaluate water in continuous path coordinates with identical border samples. Prebuild the next tile after the route is known, splitting the depth and receiver passes over spare frames. At the seam rotate texture references and local transforms, with zero new allocation or bake draws on the transition frame. Each new straight tile costs one static caster pass and about 272k receiver texels. Milliseconds remain unmeasured. Keep the last valid overlap and contact patches if preparation falls behind. Curves need their own local projection and seam tests before gameplay adoption.

## Street round two
The owner prioritises runner and chaser image quality. Test street costs independently, keep all character assets and motion, remove puddles. Phone results on the old whole and flat road rows reversed between two runs (38 vs 173 slow frames, then 123 vs 10). Do not choose an AA mode from those rows.

Prior measurements on the phone were not paired. The old swap compiled a new program on entering flat road and two more on removing the sky reflection. A short browser trace observed 13 active programs on the normal street and 12 on flat ground. Road and wall swaps did not remove geometry. Camera distance, traffic and step phases depended on elapsed time. The reload recreated resources and restarted the scene. None of these observations isolates a thermal or GPU cause.

The new bench repeats one sequence of poses at 60 ticks per second of scene time. It discards 40 frames per row and times 240 intervals. Actual frame intervals still come from the browser. The antialias attribute is immutable, so the second context is loaded after saving only the table in tab storage. Both directions precompile the variants. A change to the cached program count within a sample invalidates that row and restarts its warmup. A first/last control difference above 20 slow frames marks the run unstable. Use the same viewport and battery state, let the phone cool and reverse the context order when comparing sessions.

Provisional visual choice for the two leads is native canvas antialiasing and a floor of 1.25× where supported. At a 390 × 780 viewport, single-sample 1.25× and 1.5× cost about 0.48 and 0.68 million pixels. At 1.25× with 4 samples the coverage count is about 1.90 million. These are counts, not frame times. Browser MSAA is requested, not forced to four samples. The panel prints the actual sample count. A fixed two-sample offscreen target would need a resolve and presentation path beyond our single scene draw, so it is excluded. Confirm quality at arm's length before settling defaults. Sustained bad windows may reduce resolution once after startup, but never below the floor. No lighter character mesh, texture, pose or shader is substituted.

Puddles are retired. The top-down bake now stores only direct sun in a single R8 target (1 MiB at 1024², excluding depth). A future three-tile cache at the dimensions above would need about 0.78 MiB for sunlight. No change to streamed gameplay. No new downloads or telemetry. A low battery warning is local to the bench.

## Gameplay street lighting · 220a1f9
Choose B with one 108 m section per slot. The route, theme and sun are fixed for a run,
so the absolute section number uniquely identifies a tile within that renderer.
Three 288 × 864 R8 targets cover 36 × 108 m each at 12.5 cm, 243 KiB per slot.
Project the existing left facade silhouettes along the slice sun onto flat ground.
A depthless pass avoids the temporary depth atlas and its precision cost. It ignores
small props and kerb height. Keep contact shadows and the original place lights.
Prepare the current, next and previous sections in that order on separate frames.
Use the previous scenery window for one frame at an adjacent seam, then refresh it.
Fade back to the original material near tile edges and while waiting for the first bake.
Unready slots have zero weight. No new downloads or changes to route generation.
Street, pavement and crossing qualify. Turns need curved coordinates, courtyards
need openings and overhangs, parks need foliage casters and underpasses need stepped
receivers and interior lights. Leave those four on their existing materials.
At d630fec, Max retained growth reached 1027.1 KB against 1024 KB.
After incorporating e2ba06a, all nine retained-growth readings passed.
See [report](report.md) for measurements and outstanding phone checks.
