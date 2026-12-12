# Cinematic heroes: film-quality runner and chaser (for the strongest available model, high effort)

Run after gameplay v3 is merged to `main` and the phone and Telegram frame test (see `docs/roadmap.md`) has real numbers. Owner decision: the two heroes get a real 3D model made by the agent, rendered offline to film quality and shipped as a "Cinematic" quality tier. Everything else keeps the existing tiers.

```
Make the runner (man in blue hoodie and pink cap) and the chaser (man in pixel-pattern camouflage uniform, small blue-yellow sleeve patch, no other insignia) of "Tag Chain" (repository trionis-dev/Tag-chain, `game/`, TypeScript strict, Vite, three.js, Vitest) look film-quality at phone size. Read first: AGENTS.md, docs/concept.md, docs/roadmap.md, prompts/gameplay-v3-routes.md, game/ASSETS.md, docs/v3/report.md and docs/v3/decision.md if present, and the owner references in game/assets-src/ (ref-*, ref-actions*, seq-caught-*, fabric-*). Terminology: recording, opponent, runner, chaser, chain; never "ghost" or "coin".

# DECISION FIRST (one page, docs/cinematic/decision.md)
In 30 minutes: understand the current rigs, camera views (behind view in play, 360 degree orbit at the catch) and budgets. Compare these ways to ship the heroes and choose one with numbers (MB, decoded memory, draw calls, frame cost, effort, risk), written as a short debate between art, performance, gameplay, player and rights/privacy roles:
 A. real-time skinned glTF models (about 20-30k triangles per hero, KTX2 textures, mocap-like clips);
 B. offline film-quality render shipped as pre-rendered sprite strips (several camera angles, 24 frames per clip), drawn as billboards in the existing scene;
 C. hybrid: strips for the gameplay view, a real-time model only for the catch orbit.
Default expectation: B or C, because play uses a behind view. Change it only with evidence.

# MAKING THE MODELS (agent work, reproducible)
- Create the two characters from scratch as invented people. No scans, photos or likeness of any real person; no purchased or downloaded character assets unless the owner approved the licence in writing (stop and ask).
- Tools: use what runs in the sandbox, in this order: Blender in background mode (`pip install bpy` or the distro package), else a script-driven three.js offline renderer. Everything is scripted in `game/tools/cinematic/` and reproducible from a seed; sources and heavy files go to `game/assets-src/cinematic/` and never ship.
- Quality bar: believable head with eyes, brows, nose, mouth, ears and hair shaped by light; skin with subsurface look; hands with fingers; clothing with real fabric texture and folds (use the owner `fabric-*` and `ref-*` sheets for hoodie, cap, uniform pattern); natural proportions and weight shift in the run. Check at 390 x 780 phone size and on a 2x phone screenshot.
- Clips for both roles (timing from `ref-actions*`): run, lean left and right on lane change, stumble, fall, get up, stop, caught (neutral, non-graphic). Optional: the owner `seq-caught-*` storyboard as a result-screen sequence.
- Angles: the behind view needs the most (at least 5 angles around it for lane leans); the orbit needs 16 angles around. Choose frame counts by the budget.

# SHIPPING
- New quality tier "Cinematic" next to Lite, Medium, Max, chosen automatically only on devices that prove they can take it (same measurement logic as Max: fast download, steady frames, memory headroom) and as a manual setting with a warning. Demote at once on frame drops or memory warnings; never change tier during a run.
- Heroes load after the first frame, in parts. Budget for Cinematic (tune with the phone test numbers, never weaken): first frame unchanged; hero package at most 8 MB total; decoded textures at most 96 MB; memory estimate at most 320 MB; 60 fps target on phones that qualify; others stay on Max or below.
- Formats: AVIF with WebP fallback, atlas per clip and angle set, power-of-two where it helps GPU use. Strip all metadata from images (Exif, XMP, provenance).
- Drawing: billboard sprites in the existing scene, driven only by simulation state and the existing camera (visual only; recordings and replays stay identical); match lighting, add contact shadow, blend between angles during orbit and lane changes.
- Fallback: when the tier is not Cinematic the current rigs stay. Both paths tested.

# PROOF
- Screenshots only as real captures of the running game made by `tools/shots.mjs` (extend it if needed): every clip for both heroes, all tiers, phone size, plus orbit. Never generated or edited pictures; if a picture is not a capture, it does not go in.
- `npm run budget` extended with the Cinematic limits; tests for tier choice, fallback and determinism. Frame numbers measured only in headless SwiftShader are reported as such; the owner judges on a real phone.
- Report in docs/cinematic/report.md, at most 40 lines: what changed, real numbers, what is unverified (real phone, Telegram), what was not done. Every claim points to a file, test or screenshot.

# CONSTRAINTS
Work on a branch `cinematic-heroes` and a draft pull request into main; do not merge. Add commits, never rewrite history. Author name `trionis-dev` only; no owner personal details or email anywhere, including image metadata. No real brands, police emblems or banknote designs. Owner decisions (licence, money, release, paid tools) stop the work and are listed. One clean verification run: npm ci, tsc --noEmit, npm test, npm run build, npm run budget, node tools/balance.mjs.
```
