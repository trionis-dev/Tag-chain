# Mobile WebGL Runner Graphics & Smoothness Reference

Technical reference backing [`game/AGENTS.md`](../game/AGENTS.md). Covers pseudo-3D depth & motion juice, low-cost street lighting/shadows/wet-asphalt realism, and 60/120 FPS mobile WebGL frame pacing.

---

## Part I — Pseudo-3D Depth, Low-Cost Animation & Speed Juice

### Depth & Geometry Illusions
- **Segmented road & parallax:** Perspective road scaling + 3–7 layered parallax backdrop bands deliver strong depth and speed perception at near-zero polygon cost.
- **Instancing, billboards & impostors:** Use `InstancedMesh` for repeating roadside geometry and billboards/impostors for particles, distant foliage, and props.
- **Contact/fake shadows & atmospheric perspective:** Grounded oval contact shadows + z-based desaturation/fog separation establish scale without real-time shadow maps.

### Low-Budget Character & World Animation
- **Procedural & secondary motion:** Sine/noise-driven stride bounce, lean, and subtle secondary follow-through keep characters lively without heavy skeletal rigs.
- **Squash & stretch + smear + hitstop:** Volume-preserving squash/stretch on jump/land/impact, brief smear cues on sudden motion, and `2–6` frame hitstop on collision amplify physical weight.
- **Silhouette first:** On portrait mobile screens, high-contrast silhouette readability and 2–4 clean key poses beat micro-texture detail.

### Speed Perception & Juice
- **Dynamic FOV (`+5..15 deg`)** and subtle camera `roll/lean` on lane shifts or turns.
- **Regular roadside rhythm** (poles, arches, signs) plus billboard dust/splashes and subtle edge vignette/micro-shake tied to speed events.

---

## Part II — Street Shadow Design, Mobile Lighting & Cheap Photorealism

Target scene: portrait mobile street corridor, wet asphalt with puddles, warm sun vs. cool shadow, photo skyline backdrop, runner and chaser viewed from behind, crossing traffic.

### Shadows Without Heavy Shadow Maps
- **Contact / blob shadows:** Instanced soft dark ellipse under feet and vehicle wheels (`opacity 0.4–0.7`, fading with height). Prevents floating objects at near-zero GPU cost.
- **Baked / projected architectural shadows:** Bake or project static building/arch shadows onto the street plane instead of dynamic shadow maps.
- **Hard sun / cool shade street split:** High lighting ratio with a crisp shadow edge reads immediately as real sunlight; uniformly soft lighting reads as cheap CG.

### Forward Mobile Lighting Tricks
- **Hemisphere + shadowless fake bounce:** Primary warm sun `DirectionalLight` (shadowless) + opposing cool sky/asphalt bounce `DirectionalLight` (`15–30%` energy, shadowless).
- **Character Rim / Fresnel:** Cheap shader term `pow(1.0 - max(dot(N, V), 0.0), power)` keeps runner and chaser silhouettes crisp against busy streets.
- **Backdrop-matched distance/height fog:** Match fog color to the bottom horizon of the photo skyline backdrop so the 3D street blends seamlessly into the photo.

### Cheap Wet-Asphalt Realism (No SSR)
- Darken wet asphalt `albedo * 0.5–0.7`.
- Drive `roughness` with a puddle mask (`0.05–0.15` in puddles, `0.3–0.5` on damp asphalt).
- Flatten puddle normals with subtle scrolling ripple normals; reflect via sky gradient / envmap (never SSR).
- Apply `ACESFilmic` or `AgX` tone mapping plus subtle `film grain` and vignette to eliminate sterile CG flatness.

---

## Part III — 60/120 FPS Frame Pacing & Zero-Stutter Mobile WebGL

### Frame Pacing & Timestep
- **Consistency beats average FPS:** Stable `60 FPS` (`16.67 ms`, variance `< 2–3 ms`, `1% low >= 50–55 FPS`) looks smoother than erratic `90–120 FPS`.
- **Fixed timestep + render interpolation:** Run simulation at fixed `1/60` step (`while (acc >= step) { update(step); acc -= step; }`) and interpolate render transforms by `alpha = acc / step`.
- **Delta clamping:** Clamp `dt = Math.min(clock.getDelta(), 0.05)` to prevent death spirals after tab switches, GC pauses, or throttling.
- **High-refresh nuances:** iOS Safari ProMotion often defaults `rAF`/touch to `~60 Hz`; Android Chrome exposes native refresh rates but drops under thermal load.

### Zero JS/WebGL Hitches
- **Zero `rAF` allocations:** Pre-allocate object pools (obstacles, vehicles, particles, pedestrians) and reuse module-level `Vector3`, `Matrix4`, `Quaternion`, and `Float32Array` temps. Avoid `new`, `push`, `filter`, `map`, `slice`, and closures in hot loops.
- **Pre-warm shaders & textures:** Run `await renderer.compileAsync(scene, camera)` and `renderer.initTexture` before the first playable frame; use `WebP`/`AVIF` or `KTX2/Basis` and avoid runtime PNG/JPEG decoding during runs.
- **Zero GPU stalls:** Never call `gl.readPixels` or `readRenderTargetPixels` in the render loop; minimize material/program switches.

### Mobile TBDR GPU Budget & Thermal Control
- **Fill-rate & bandwidth are the bottlenecks** on tile-based mobile GPUs (`Mali`, `Adreno`, `Apple`).
- **Draw calls:** Keep comfortably `< 100` (`60` lite / `80` medium / `100` max) via `InstancedMesh`, static merging, texture atlases, and shared materials.
- **DPR cap:** Clamp to `<= 1.5` on mobile (`<= 2.0` desktop); optionally add hysteretic dynamic resolution scaling if `1% low` drops.
- **Overdraw & precision:** Render `opaque-first`, minimize large alpha-blended overlays, and use `mediump` in mobile fragment shaders.
- **Thermal throttling:** Sustained loads throttle within `1–3 min`; pause rendering on `visibilitychange` and avoid heavy post-processing stacks.

### Visual Comfort & Profiling
- **Camera:** Use a critically damped spring (`zeta ≈ 1`) to eliminate overshoot and lane-change jitter.
- **Anti-shimmer:** Enable `mipmaps` and `anisotropy (2–4)` on road/facade textures; use `{ passive: true }` on pointer events.
- **Profiling checklist:** Track frame-time graph, `1% low` / `0.1% low`, frame-time variance, `renderer.info` every second, Chrome Performance with `4–6x` CPU throttle, `Long tasks > 50 ms`, GC timeline, and `2–5 min` sustained runs on mid-range physical phones.
