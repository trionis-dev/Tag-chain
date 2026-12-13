# Skin upgrade prompt: photographic look, tiny payload

Run after the v1 patch (`prompts/patch-v1.md`) is merged. Branch from `main`.

Scope note: "photorealistic" and "super light" pull in opposite directions. This prompt targets a **photographic look** (real textures, believable light, colour grade) on **low-poly geometry**, not film-grade geometry. The current flat-colour look is kept as the "lite" tier, so slow devices lose nothing.

```
Upgrade the visual skin of "Tag Chain" (browser endless runner in `game/`, TypeScript, Vite, three.js) to a photographic look that still loads fast when published on GitHub Pages. The reader is the repository owner, who will open the published page on a phone.

# OUTCOME
- A new "photo" skin: realistic street of Kyiv (day) with believable materials, light and grading, plus realistic runner and chaser characters.
- The existing flat look stays as the "lite" tier. Tier is auto-detected (device memory, cores, a short frame-time probe) and can be changed in settings; the choice persists.
- Gameplay, simulation and recordings do not change: `simulation.ts`, `recordings.ts`, simulation values in `config.ts` and the recording format stay untouched; every existing test passes unchanged; same seed + inputs still give the same state.
- The 360-degree slow-motion orbit must look acceptable at 0, 90, 180 and 270 degrees. Nothing may reveal hollow backs, missing geometry or texture seams.
- The game is published to GitHub Pages at `https://trionis-dev.github.io/Tag-chain/` from `main`.

# HOW TO GET THE LOOK CHEAPLY (decide the details yourself, within these limits)
- Geometry stays low-poly. Realism comes from tiling PBR-style textures (asphalt, cobblestone, brick, plaster, glass, metal), a texture atlas for facades and props, baked ambient occlusion in vertex colours, fog tinted to the sky, one directional light plus a tiny environment map, ACES tone mapping and a cheap colour grade (one shader pass or LUT).
- No real-time shadow maps, SSAO or bloom on the medium and low tiers. Characters get a cheap blob or planar shadow.
- Distant skyline: 2-3 matte-painting billboard layers (compressed images), not geometry.
- Characters are seen mostly from behind and during the orbit: spend detail on silhouette, clothing and fabric texture, not on faces. Use a rigid-segment rig (head, torso, upper/lower arms, legs as separate textured meshes) animated procedurally. No skinned meshes.
- A theme changes art only. Since patch v1 the course (obstacle layout) does not depend on the theme, so a recording replays identically in any city. Do not reintroduce theme-dependent course generation, and do not add fields to the recording format.
- Keep the existing registries and attachment slots: the skin is a new MapTheme/Character look registered through them, not a fork of the render code.
- Compress what you ship: WebP or AVIF for images (pick by measured size), meshopt-compressed glTF only if it measurably beats plain, hashed file names. Use KTX2 only if size and decode cost win in measurement.

# BUDGETS (hard limits, enforced by a script)
- Critical path (HTML + JS + CSS, gzip): <= 220 KB.
- Kyiv photo theme, transferred: <= 1.2 MB. Both characters: <= 400 KB. Everything needed before the first playable frame in photo tier: <= 1.8 MB.
- Every other theme and extra loads lazily when needed.
- Whole published site: <= 10 MB.
- Decoded texture memory in medium tier: <= 64 MB. Tiling textures <= 512 px, atlases <= 1024 px, at most two normal maps.
- Medium tier on a mid-range phone: 60 fps target; on-screen triangles <= 100k; draw calls <= 120.
- Show a loading screen with progress; the lite skin must be playable without downloading any photo asset.

# ASSETS AND RIGHTS
- Use only assets you create (procedural or generated in code) or CC0 sources. Record every asset with source, licence and size in `game/ASSETS.md`.
- If a source host is unreachable from your environment, generate a procedural fallback texture, ship the game with it and list the missing real asset in `game/ASSETS.md` under "Needed".
- No real people's likeness, no real brand logos, no military insignia on characters. Owner decision from patch v1: the small blue-yellow sleeve patch on the chaser stays (see `docs/concept.md`); keep it as a stylised patch and add no other flags or insignia. Pixel-pattern uniform stays stylised. Street signs use generic Ukrainian text.

# GITHUB PAGES
- Vite `base` is `/Tag-chain/`, configurable by env for local runs.
- Add `.github/workflows/pages.yml`: on push to `main`, install, test, build, upload artifact, deploy with the official Pages actions (permissions: pages write, id-token write).
- GitHub Pages cannot set custom headers: rely on hashed file names for caching; do not depend on Brotli or service-worker features.
- If Pages is not enabled for the repository, say what the owner must switch on (Settings > Pages > Source: GitHub Actions).

# ACCEPTANCE
- `npm ci && npm test && npm run build` pass; `npm run budget` (you write it) fails when any budget above is exceeded and passes now.
- `git diff main` shows no change to simulation, recordings or their tests.
- Playwright screenshots at 390x780 and 1280x720 for: menu, run, orbit at four angles, result, in photo and lite tiers, saved under `docs/skin/`. Describe in the PR what looks wrong, if anything.
- Measured numbers in the PR: critical path gzip, photo-theme transfer, character transfer, total site size, frame time on the lite and photo tiers in headless Chromium (state clearly that this is not a phone).
- The README explains how to add a new city skin (max 4 steps) and how tiers work.

# DELIVERY
Decide the implementation yourself. If a requirement conflicts with another (for example a budget versus a visual goal), say so in the PR and choose the option that keeps the page light. Work on a branch from `main`, commit in small steps, open a draft PR. Do not guess: anything you could not measure or verify is listed as unverified.
```
