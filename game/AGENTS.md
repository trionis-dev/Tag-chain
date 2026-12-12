---
doc_id: tag-chain-graphics-agents
role: supplemental-agent-contract
parent: ../AGENTS.md
precedence: subordinate-to-root
scope:
  allowed_write:
    - game/src/render.ts
    - game/src/camera.ts
    - game/src/tier.ts
    - game/src/look.ts
    - game/src/photo.ts
    - game/src/config.ts
    - game/src/street.ts
    - game/src/world.ts
    - game/src/scenery.ts
    - game/src/models.ts
    - game/src/crowd.ts
    - game/src/skins/**
    - game/src/visual/**
  forbidden_write:
    - game/src/simulation.ts
    - game/tools/budget.mjs
    - game/package.json
    - game/assets-src/**
stack:
  language: TypeScript (strict)
  engine: three@0.180.0
  bundler: vite@7.2.2
  tests: vitest@4.0.8
  images: sharp
tiers: [lite, medium, max]
verification_commands:
  - npm run build
  - npm test
  - npm run budget
  - npm run shots
  - npm run orbit
  - npm run assets
  - npm run balance
---

# `game/AGENTS.md` — Graphics, Lookdev & Mobile WebGL Performance Contract

> **Supplemental contract subordinate to root `AGENTS.md`.** Applies to every agent modifying rendering, lighting, shadows, shaders, materials, camera, animation, atmosphere, visual assets, or WebGL performance under `game/`. Any conflict with root `AGENTS.md` is an automatic **REJECT**.

---

## 1. Scope & Authority (`MUST` / `MUST NOT`)

### Allowed Write Scope (Visual & Render Layer Only)
- `game/src/render.ts`, `camera.ts`, `tier.ts`, `look.ts`, `photo.ts`, `config.ts`, `street.ts`, `world.ts`, `scenery.ts`, `models.ts`, `crowd.ts`
- `game/src/visual/**` (look-dev slice, characters, vehicles, light rig, gait)
- `game/src/skins/**` (`atmosphere.ts`, `batch.ts`, `cast.ts`, `kit.ts`, `kyiv-geometry.ts`, `kyiv.ts`, `people.ts`, `poses.ts`, `anatomy.ts`, `layout.json`, `assets/*`)
- Shaders, materials, instancing/batching, lightweight post-processing, and asset conversion (`WebP` / `AVIF`)

### Forbidden Actions (Automatic `REJECT` + `REVERT`)
- `MUST NOT` modify `game/src/simulation.ts` (fixed `60 Hz` deterministic simulation; zero `Date.now`; zero `Math.random`; recordings store inputs only). Visuals read simulation output state only.
- `MUST NOT` weaken or edit budgets, `game/tools/budget.mjs` thresholds, test assertions, `package.json` scripts, or recording schemas. The only exception is a limit changed on the owner's explicit word, with one report line (old value, new value, why), as root `AGENTS.md` section 4 requires.
- `MUST NOT` include owner personal data, AI model identifiers, real brand names, logos, police emblems, or banknote designs in code, comments, commits, PRs, or docs. Only the small blue-yellow sleeve patch on `chaser` is permitted.
- `MUST` use canonical terminology only: `recording`, `opponent`, `runner`, `chaser`, `chain`, `cash`, `bundle`, `bribe`, `wallet`. `MUST NOT` use `"ghost"` or `"coin"`.
- `MUST NOT` ship raw sources from `game/assets-src/`. Shipped assets `MUST` be converted to `WebP`/`AVIF` and registered in `game/ASSETS.md`.
- `MUST` work on a dedicated branch (`feat|fix|chore/tNN-slug`) and open a **Draft PR**. The existing `visual-overhaul` branch keeps its name. `MUST NOT` merge without explicit `"go"` from the owner.

---

## 2. Module Ownership Map (`game/src/`)

| Module | Responsibility | Tiers |
| :--- | :--- | :---: |
| `tier.ts` | Quality tier resolution (`lite` / `medium` / `max`), DPR caps, draw-call caps, feature flags | All |
| `render.ts` | WebGL renderer setup, `compileAsync`, `initTexture`, `opaque-first` sorting, `visibilitychange` pause | All |
| `camera.ts` | Critically damped spring, dynamic FOV, lean/pitch, render interpolation | All |
| `look.ts` | Rim/Fresnel, hemisphere + fake bounce lighting, `ACESFilmic`/`AgX`, grain/vignette | `medium+` |
| `photo.ts` | Photo skyline backdrop, height/distance fog color matching | All |
| `street.ts` / `world.ts` / `scenery.ts` | Segmented street corridor, parallax layers, static geometry, mesh merging | All |
| `models.ts` / `crowd.ts` | `InstancedMesh`, object pooling, billboards/impostors | All |
| `skins/atmosphere.ts` | Distance/height fog, lighting ratio, hard sun/shade split | All |
| `skins/batch.ts` | Instancing, static geometry merge, texture atlases | All |
| `skins/cast.ts` / `people.ts` / `poses.ts` / `anatomy.ts` | Character visuals, squash & stretch, secondary motion, contact shadows | All |
| `skins/kit.ts` / `kyiv*.ts` | Wet asphalt & puddle materials, baked/projected architectural shadows | `medium+` |
| `config.ts` | Numeric constants (read-only for weakening; never relax hard limits) | — |
| `simulation.ts` | **READ-ONLY / FORBIDDEN TO MODIFY.** Deterministic 60 Hz simulation state source | — |

---

## 3. Hard Performance & Frame-Pacing Budgets (Non-Negotiable)

### Universal Invariants (All Tiers)
- `frame_time_variance_ms < 2–3`
- `fps_1_percent_low >= 50–55` (at `60 Hz` target; consistency overrides average FPS)
- `simulation_loop`: fixed timestep `1/60` + render interpolation (`alpha = acc / step`) + `dt = Math.min(clock.getDelta(), 0.05)`
- `raf_hot_loop_allocations = 0`: enforce object pooling and pre-allocated temp `Vector3` / `Matrix4` / `Quaternion` / `Float32Array`
- `shader_prewarm`: `await renderer.compileAsync(scene, camera)` + `renderer.initTexture` before first playable frame
- `draw_calls <= tier cap` (see the matrix below; target `< 50–80`)
- `dpr_cap`: `<= 1.5` mobile, `<= 2.0` desktop
- `render_order`: `opaque-first` to minimize mobile TBDR overdraw
- `fragment_precision`: `mediump` on mobile GPUs (`Adreno` / `Mali`)
- `background_handling`: pause rendering completely on `visibilitychange`
- `camera_smoothing`: critically damped spring (`zeta ≈ 1`)
- `texture_filtering`: `mipmaps` enabled + `anisotropy 2–4` on road and facade surfaces

### Per-Tier Budget Matrix

| Metric | `lite` | `medium` | `max` |
| :--- | :---: | :---: | :---: |
| Target frame time | `<= 16.67 ms` | `<= 16.67 ms` | `<= 16.67 ms` |
| Draw calls hard cap | `60` | `80` | `150` |
| Mobile DPR | `1.0–1.25` | `1.25–1.5` | `1.5` |
| Real-time shadow maps | `0` | `0` | `0` |
| Post-processing | `none` | `grain + vignette` | `grain + vignette + light bloom` |
| Particles | `billboard only` | `billboard + trail` | `billboard + trail + sparks` |
| Wet asphalt | `albedo darken` | `+ roughness mask` | `+ env reflection (no SSR)` |

---

## 4. Visual Hierarchy Contract (Strict Priority Order)

Target: portrait mobile street runner. Priority order is binding (violating priority = **REJECT**):

1. **Contact / blob shadows** — instanced soft ellipse/disk under `runner`/`chaser` feet and vehicle wheels (`opacity 0.4–0.7`, height-based fade). Zero real-time shadow maps.
2. **Silhouettes + Rim / Fresnel** — `pow(1.0 - max(dot(N, V), 0.0), power)` on characters for instant readability on small mobile screens.
3. **Hard warm-sun / cool-shade street split** — high lighting ratio + directional fake bounce (`15–30%` energy, shadowless) + baked/projected building & arch shadows.
4. **Wet asphalt & puddles (no SSR)** — wet `albedo * 0.5–0.7`, `roughness` mask (`0.05–0.15` puddles, `0.3–0.5` wet asphalt), sky/env reflection, scrolling normal inside puddle mask.
5. **Atmosphere & tone mapping** — distance/height fog color-matched to the lower edge of the photo skyline backdrop + `ACESFilmic`/`AgX` + subtle `film grain` and vignette.
6. **Motion juice** — dynamic FOV (`+5..15 deg`), squash & stretch, billboard dust/splashes, hitstop (`2–6` frames), critically damped camera.

**Core Lookdev Rule:** `Hard sunlight + Soft contact shadows`. Uniformly soft lighting reads as cheap CG and triggers **REJECT**.

---

## 5. Forbidden Anti-Patterns (Automatic `REJECT`)

- `new THREE.Vector3()`, `new THREE.Matrix4()`, `new THREE.Object3D()`, `Array.push`, `filter`, `map`, `slice`, or per-frame closures inside `rAF`.
- `gl.readPixels`, `renderer.readRenderTargetPixels`, or any synchronous GPU readback.
- Screen-space reflections (SSR), full-screen planar reflectors, `PointLight` shadows, or dynamic character shadow maps.
- Mobile `DPR > 1.5` or uncapped `3x` pixel ratio.
- Modifying `simulation.ts` for visual effects, or calling `Date.now` / `Math.random` in hot loops.
- Weakening tests, budgets, `tools/budget.mjs`, or `1% low` FPS thresholds.
- Runtime decoding of large `PNG`/`JPEG` assets during gameplay.
- `DOM` / `innerHTML` mutations per frame or heavy multi-pass post-processing stacks.
- Real brands, logos, police emblems, banknote art, or forbidden terms (`"ghost"`, `"coin"`).
- Editing `game/assets-src/` without converting to `WebP`/`AVIF` and updating `game/ASSETS.md`.

---

## 6. Sequential Execution Protocol (Strict 6-Step Loop)

1. **Step 1 — Baseline:** Run `npm run build && npm test && npm run budget && npm run shots && npm run orbit`. Record baseline `1% low` FPS, `draw calls`, and `frame time variance` (reference: mid-range Android / iPhone 12–13, `2–5 min` sustained run where available).
2. **Step 2 — Atomic Vertical Slice:** Scope one PR to one concrete visual or performance slice inside allowed files only. Zero edits to `simulation.ts`.
3. **Step 3 — 3-Tier Implementation:** Implement across `lite -> medium -> max` using `tier.ts` feature flags, object pooling, and temp object reuse.
4. **Step 4 — Verification Pass:** Run `npm run build`, `npm test`, `npm run budget`, `npm run shots`, `npm run orbit`, `npm run assets`, and `npm run balance`. All commands `MUST` exit green.
5. **Step 5 — Smoothness & Honest Limits Audit:** Verify `frame time variance < 2–3 ms`, `1% low >= 50–55 FPS`, `draw calls <= tier cap`, zero hot-loop GC spikes, `compileAsync` warm-up, and DPR cap. Explicitly list unverified checks (e.g., real-phone thermal throttling).
6. **Step 6 — Draft PR Report (`<= 40` lines):** Provide baseline vs. after metrics, 3-tier budget table, commands run, screenshots under `docs/<step>/`, assumptions (`<= 10` lines), and explicit `Not verified` list.

---

## 7. Gate Checklist (Binary Pass / Fail)

Every item `MUST` pass. Any unchecked item = automatic **REJECT**.

- [ ] `tsc --noEmit && vite build` green
- [ ] `vitest run` green
- [ ] `npm run budget` green (zero weakened thresholds)
- [ ] `npm run shots` and `npm run orbit` green; screenshots saved in `docs/<step>/`
- [ ] `1% low >= 50–55 FPS` and `frame time variance < 2–3 ms` verified (or explicitly listed under `Not verified` if no physical device run)
- [ ] Zero allocations in `rAF`; object pooling and temp reuse verified
- [ ] `draw calls <= tier cap` (`60` / `80` / `150`)
- [ ] Contact shadows, rim light, sun/shade split, and fog matching intact
- [ ] Zero SSR, zero `PointLight` shadows, DPR cap enforced
- [ ] `game/src/simulation.ts` untouched
- [ ] Assets converted (`WebP`/`AVIF`) and registered in `game/ASSETS.md`; `game/assets-src/` unshipped
- [ ] Terminology and brand/insignia rules enforced
- [ ] Dedicated branch + Draft PR with concise report (`<= 40` lines)
