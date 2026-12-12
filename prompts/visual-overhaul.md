# Visual overhaul: from boxes to a console-quality look (strongest available model, medium effort)

Run from the latest `main` (the v3.1 checkpoint: places, cross traffic, van ambush, polish, zebra fix). It replaces the box-built people, cars and vans and lifts the whole picture. It contains and extends `prompts/cinematic-heroes.md` (heroes only); if you run this one, do not run that one separately.

```
GOAL
Make "Tag Chain" look like a modern third-person console game (think the picture quality of a good PlayStation 4 era runner or chase game) instead of boxes with photo textures, on a phone browser and in the Telegram frame. The owner will see on the phone: people with real faces, hands, clothes and a natural run; cars and vans with believable bodies, glass, wheels and lights; streets with depth, grounded light, shadows, wet asphalt, haze and colour grading; no box silhouettes anywhere on screen.

CONTEXT PACK (outside agents do not know this repo)
- Repository trionis-dev/Tag-chain, game in `game/` (TypeScript strict, Vite, three.js, Vitest). Live build of `main`: https://trionis-dev.github.io/Tag-chain/
- Read first, in this order: AGENTS.md, docs/concept.md, docs/roadmap.md, docs/v3/route-feel.md, docs/v3/report.md, docs/pareto-polish.md, game/ASSETS.md, prompts/cinematic-heroes.md, docs/review-checklist.md, docs/playtest.md.
- Words: recording, opponent, runner, chaser, chain; cash, bundle, bribe, wallet. Never "ghost", never "coin".
- Branch: create `visual-overhaul` from `main`, push only that branch, open a DRAFT pull request into `main`. If you cannot push: reply with every changed file in full as `### path` plus one code block.

FACTS (check them against the code before you start)
- Boxes today: people and the van are box-built (`game/src/models.ts`, `crowd.ts`, `pixel.ts`), cars are boxes (`crowd.ts`), heroes are capsule bodies with photo faces (docs/v3/report.md). Streets use photo tiles on flat planes (`game/src/scenery.ts`, `places.ts`).
- Visual only: recordings store inputs; the 60 Hz simulation, route sets (city-1..city-4) and fixtures must not change. Tiers: Lite, Medium, Max, with limits in `game/tools/budget.mjs` (first frame <= 0.5/0.7/1 MB, package <= 1/1.5/3 MB, decoded textures <= 64/128/192 MB, memory <= 150/200/256 MB, triangles <= 15k/25k/45k, calls <= 30/50/80).
- The owner plays on a real phone (Android Chrome) and in the Telegram frame. Headless SwiftShader frame time is not a phone number. Earlier work failed because evidence did not match the phone: do not repeat that.
- Known open: media people look wrong at hit moment (big close shapes), frame time on Medium got worse in v3.1, no real-phone or Telegram measurement yet.

STEPS (in order; when a time box runs out, stop that step, write what is left as "not done", go on)
1. DECISION (one page, docs/visual/decision.md, 40 min). Compare ways to reach console look inside the budgets, with numbers (MB, decoded memory, calls, frame cost, effort, risk), as a short debate of art, performance, gameplay, player and rights/privacy roles: (A) real-time skinned glTF with PBR and KTX2 textures for cars, people and props, (B) offline film-quality render shipped as sprite strips for heroes and crowd, (C) hybrid: real-time low-poly-plus-normal-map for crowd and traffic, offline strips for the two heroes, baked lighting for streets. Choose with evidence; default expectation C. Say plainly what is not possible in a phone browser (a PS5 picture, ray tracing) and what the target honestly is.
2. LOOK-DEV SLICE (2 h). One crossing street, the runner, one chaser, one car, one van, two crowd people, in the chosen method, with lighting, shadows, fog and grading. Capture the slice with `game/tools/shots.mjs` (phone size, 2x) for every tier. STOP here and list "Owner gate: approve the look on a real phone" in the PR description; continue only after the PR has an owner comment, otherwise finish with what is done.
3. HEROES (after the gate). Runner (blue hoodie, pink cap) and chaser (pixel-pattern uniform, small blue-yellow sleeve patch only): faces with eyes, brows, nose, mouth, hair shaped by light; hands; fabric; clips run, lean left/right, stumble, fall, get up, stop, caught (non-graphic). Behind view needs the most angles; orbit view 16 angles.
4. TRAFFIC AND CROWD. A small kit of cars (sedan, hatchback, minibus, unmarked van, no brand, no emblem, no plates readable), glass, lights, wheels; crowd types (grandmother with bag, woman, man, runner in hoodie, officer in pixel uniform), shared skeleton or strip, few materials, instanced.
5. STREET LOOK. Baked light and AO per place, window glow, wet-asphalt feel, haze with depth, colour grading, light film grain; keep the place identities from v3.1 (underpass, courtyard, park, pavement, crossing, turn).
6. TIERS AND BUDGETS. Lite stays cheap (flat shading allowed, no worse than today); Medium and Max carry the new look; optional "Cinematic" tier only if the numbers allow. Automatic downgrade on frame drops, never change tier during a run. Stay inside every budget line; do not loosen any.
7. TESTS, PROOF, REPORT (60 min), one clean verification run.

PROOF (what counts as done)
- In `game/`: npm ci && npx tsc --noEmit && npm test && npm run build && npm run check:images && npm run check:privacy && npm run budget && node tools/balance.mjs. Paste the real result lines. Frame-time rows from SwiftShader are labelled "SwiftShader, not a phone".
- Screenshots only as real captures of the running game by `tools/shots.mjs` or `tools/orbit.mjs`, saved in `docs/visual/`, before and after, every image different. Never generated, drawn or edited pictures.
- Tests: fixtures still replay (city-1..city-4), tier choice and fallback, no box-silhouette regression in a pixel check of the captures (define the check), determinism.
- Done means: before/after captures of runner, chaser, car, van, crowd and each of the seven places on Lite, Medium, Max; all budget lines inside; the owner gate passed on a real phone or listed as "not done".

RULES
- Draft PR only. Do not merge, approve, close or delete anything. No force-push, no history rewrite, no other branches.
- Commit author: only the project handle `trionis-dev`. No personal names, emails or account data anywhere (code, commits, PR text, image metadata). No model names in files or commits.
- Invented people only. No scans or likeness of real people; no real brands, police or army emblems, number plates or banknote designs.
- Sources and heavy files in `game/assets-src/visual/` never ship. Textures come from the owner's image generator: produce a numbered list of ready image-generator prompts the owner can paste (docs/visual/owner-prompts.md); the owner generates them and checks the generator terms. Do not download third-party assets without a written licence the owner approved.
- Never delete or weaken a test, a budget or a limit to get green; one report line per changed test.
- Strip metadata from every image (Exif, XMP, provenance); `npm run check:images` must pass.
- A claim you did not check is written as "unverified", not as done.

STOP CONDITIONS (stop, list the question, wait for the owner)
- The owner gate after the look-dev slice.
- Anything about licence, money, paid tools, generator terms or a release or merge decision.
- A budget or test can only pass by loosening it, or a visual change would alter the simulation or recordings.

REPORT (in `docs/visual/report.md` and the PR, at most 40 lines)
- What changed (each line points to a file, test or screenshot), the chosen method and why.
- Verification: commands and real results, budget numbers next to the baseline of docs/v3/route-feel.md.
- Changed tests (one line each), assumptions (max 10 lines).
- Unverified: real phone, Telegram, feel. Not done. Owner decisions and the owner prompts list.
```

Reviewers check the result with `docs/review-checklist.md`; the owner plays it with `docs/playtest.md`.
