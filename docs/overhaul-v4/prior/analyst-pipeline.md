# Render + memory pipeline map (analyst, read-only). Paths relative to game/. Status: PARTIAL on baseline logs.

Baseline logs: /tmp/tc4/base-test.log exists but was still running (vitest mid-run, one visible "×" on a gait foot-strike test, unfinished, not a verdict). base-build.log and base-budget.log did not exist when I finished. Not quoted. No dist/ present.

## 1. Texture inventory
All images are loaded by `texture()` (src/skins/kit.ts:31-64): fetch -> Blob -> `Image.decode()` -> `new T.Texture(image)`; the Texture keeps the HTMLImageElement. Nothing nulls `.image` or sets `onUpdate` (grep: no `onUpdate`, no `image = null`). Defaults apply: mipmaps ON (generateMipmaps/LinearMipmapLinear; only mh.ts:189 sets them explicitly), flipY true, RGBA8 on GPU even for opaque images. Colour space: sRGB when `color` is true (kit.ts:55); NoColorSpace only for normal maps (kyiv.ts:29-30). The module cache `textures` Map (kit.ts:29) is never cleared, so decoded images live for the page's life. `dispose()` frees only the GPU copy (kyiv.ts:62-64, people.ts:170-176).
Sizes below are measured from the webp headers. GPU bytes = w*h*16/3 (RGBA8 + mips).

| Texture | px | GPU MB | When loaded | Tier | aniso |
|---|---|---|---|---|---|
| asphalt | 512 | 1.33 | first photo run/menu (kyiv.ts:14-16, repeat) | med+max | 4/max 2 (kyiv.ts:41-46; light.ts:204 sets 4 if relight used) |
| paving | 512 | 1.33 | same | med+max | same |
| facades | 1024 | 5.33 | same (kyiv.ts:19) | med+max | same |
| skyline | 1024 | 5.33 | same (kyiv.ts:21) | med+max | 1 |
| cash | 512 | 1.33 | same | med+max | same |
| cast | 512 | 1.33 | same | med+max | same |
| faces | 768 | 3.0 | same, shared with people.ts:30 | med+max | same |
| runner, chaser | 512 each | 2.67 | people.ts:26 `look()` | med+max | 2 (people.ts:176) |
| cloth | 512 | 1.33 | people.ts:26 | med+max | default 1 |
| shops, courtyard, park, underpass | 512 each | 5.33 | `city.prepare()` on the loading screen (scenery.ts:166-174, render.ts:381-388); park/courtyard/underpass aniso 4 (scenery.ts:177) | med+max | |
| shops (2nd material) | shared | 0 | `shopsLit()` reuses the cached texture | | |
| asphalt_n 256, paving_n 256 | | 0.67 | only `extras()` when tier==='max' (main.ts:102, kyiv.ts:28-31) | max only | |
| mh-runner, mh-chaser colour | **2048** each | **42.67** | `bringHeroes()` (render.ts:296-314), medium AND max (tiers.ts:7) | med+max | 4 (hero.ts:97) |
| mh-runner_n, mh-chaser_n | 1024 each | 10.67 | same | med+max | default |
| camo DataTexture | 512 | 1.33 | mh.ts:182-193, chaser only, mipmapped | med+max | 2 |
| pedestrian bone palette DataTexture (Float32 RGBA, size*4 x capacity) | tiny | <0.1 | pedestrians.ts:198, per outfit | med+max | none |
| blob canvas 64 | | ~0.02 | light.ts:71, people.ts:44-54 | | |
| street.ts:4 1x1 | | 0 | | | |
| Render targets: street tiles 3 x R8 288 x 864 | | 0.75 | tiles.ts:83-85 (no mips, no depth) | med+max | |
| PMREM env size 64 (+ scratch) | | ~1 | atmosphere.ts:50-51, render.ts:302 | med+max | |
| mh-grandmother, mh-woman | 1024 | 21.3 | **only in ?lookdev slice** (slice.ts:105-106), never in the game | none | |
| props 1024 (5.33), junction 512, seq-caught-1..3 280x160 | | 7.7 | **never loaded by the game** (grep src: no `texture('props')`, no 'junction' detail, no 'seq-caught') | none | |

Totals (my arithmetic; E = estimate):
- Lite: no image textures (render.ts:31 takes the flat path; people.ts `flat()` passes null maps). About 0. Rendering needs only canvas and fog.
- Medium: kyiv 18.98 + characters 4.0 (cloth plus runner and chaser; faces shared) + sheets 5.33 + heroes 53.3 + camo 1.3 + env/targets ~2 = **about 85 MB** GPU textures.
- Max: the same plus normal maps 0.67 = about 86 MB. Max differs from medium by the extra normal maps, the pedestrian capacity (5 vs 7, pedestrians.ts:179), the hero `detail` index list (mh.ts:250) and fog far (kyiv.ts:50). There is NO per-tier texture resolution today.
- A CPU-side copy of every decoded image is also held (browser-managed HTMLImageElement bitmap, about w*h*4 without mips, E; Chrome may discard and re-decode): about 60 MB on medium, mostly the two 2048 atlases (33.6 MB) (E).

How budget.mjs counts (tools/budget.mjs):
- 'Decoded texture memory, medium' (:132, limit 64 MB): sums `themeImages + characterImages` plus 1 MB (:94-96, :119-126). That adds up to about 37.3 MB (my arithmetic). It includes props/junction/seq-caught, which are never loaded (over-count, about 8 MB). It leaves out the heroes' 2048 atlases (about 53 MB), which medium really loads (under-count).
- Per tier 'textures' (:141-145): medium and max both use memory + maxMemory, about 112 MB (my arithmetic) against limits 192 and 512 MB. That figure counts grandmother/woman (21 MB), which the game never loads, and props/junction/seq, and it ignores lite-vs-medium differences. So it is not a measure of what a tier uses.
- Not counted: tile render targets 0.75 MB, PMREM, canvas textures (the 1 MB `runtimeTextures` flat allowance covers them), bone/palette textures, camo, light/shadow maps (not used in the game, see 5), the swapchain (about 0.83 MP x 4 B x 2 at ratio 1.5).
- AVIF vs WebP: GPU cost is identical; budget uses WebP dimensions (:121) and the larger of the two files for transfer (:77), so transfer is slightly over-counted for AVIF browsers.
- 'estimated JS+GPU' (:208-209): live JS heap + 2 x `memory` (about 37 MB, so 75 MB) + 32 MB, compared with 150/256/640 MB. 2x memory is only a CPU+GPU doubling of the **wrong** base (it omits the heroes). Real medium: heap + about 85 GPU + about 60 CPU bitmaps + 32 is more like +140 MB than +107 MB (E). The check is a heuristic, not a measurement. The headless numbers are SwiftShader; no GPU memory is read anywhere.
- ASSETS.md:20 says "medium tier is at about 23 MB" and that KTX2 would not pay back. That was measured before the heroes were added (2048 atlases); the assumption is stale.

## 2. Compression candidates (largest first, medium/max GPU MB now -> ASTC 6x6 / ETC2-BC7-like, 8 bpp ~ 4x, ~1.33 bpp... use 4x as planning ratio; mips included)
1. mh-runner / mh-chaser colour 2048 (21.3 each). BUT colour alpha = baked AO (assets/ASSETS.md:106, mh.ts:105 reads `.a`), so it needs an RGBA codec (ETC1S-with-alpha / UASTC 4x4 / ASTC 4x4), not a colour-only format; AO in alpha is smooth, so it compresses well. Cheaper first lever: drop these to 1024 on medium (21.3 MB -> 10.7 MB total for two, a 4x cut of 42.7) with no codec.
2. facades / skyline / props atlases 1024 (5.3 each; props unused). Photographic, sRGB: good for UASTC or ETC1S. Skyline is a soft matte painting with alpha: ETC1S or half size is fine. Facades have fine window/cornice detail: keep UASTC or 1024 ASTC 6x6.
3. faces 768 (3.0): portraits, but only about 9 small faces: halving it is nearly free.
4. 512 tiles/sheets (runner, chaser, cast, cloth, cash, asphalt, paving, 4 route sheets, 1.33 each, about 17 MB total): ETC1S/UASTC OK. Asphalt/paving repeat with aniso: UASTC.
5. mh normal maps 1024 (5.33 each) and asphalt_n/paving_n 256: normal quality matters; normal alpha = roughness (ASSETS.md:106). Keep RGBA8 uncompressed, or use UASTC RG with a separate roughness. Do NOT use ETC1S for normals.
Must stay uncompressed: DataTextures (camo, bone palette Float32 pedestrians.ts:198), R8 tile targets, canvas blob textures (tiny), the PMREM target, and any texture whose alpha holds data (AO/roughness) unless the format keeps alpha.
Decode side: three's KTX2Loader picks ASTC/ETC2/BC7 by the device's extensions; the Mali-G78 in a Pixel 6 Pro supports ASTC and ETC2. Planning only; not measured.

## 3. Geometry
- Meshes are built in code (ASSETS.md:21, kit.ts `Mesher` :75-141, quad/box/prism) as Float32 position, normal, uv and colour, indexed. No glTF.
- Only the 4 character files are .bin: format 'TCH1' (mh.ts:35-60): header JSON, Uint16 quantised positions, Int8 normals, Uint16 uvs, Uint8 joints and weights, Uint16 indices. Sizes: runner 366,812 B, chaser 416,648, grandmother 155,140, woman 153,848 (ASSETS.md:105-108). They are already quantised, then expanded to Float32 position+normal on the CPU (mh.ts:56-60, :254-255; 24 B/vertex on the GPU). meshopt would give little (maybe 20-30% on 400 KB, E); the bigger costs are the skinning data, and two simplified index lists (medium 9.2k / max 16.4k tris). Not a priority. `meshoptimizer` in devDependencies is only used by tools/make-humans.mjs for simplification; three's `meshopt_decoder.module.js` is in node_modules/three/examples/jsm/libs.
- Live geometry count budget: 64 (budget.mjs:200). Draw call limits: lite 30, medium 80, max 150 per profile (budget.mjs:139-142, tuple index 5); budget scene cap 120 (limits.calls). Triangle caps 15k/60k/150k and scene 100k.
- Instancing/batching: InstancedMesh for props (900), rods (1100), crowns (900) (scenery.ts:130-140), pedestrians (pedestrians.ts:187-190, one InstancedMesh per outfit + palette texture, capacity 7 medium/5 max), crowd (crowd.ts, 3 draws), fleet cars (fleet.ts, batched); `BatchedMesh` in skins/batch.ts:6-31 for rigid-segment characters. The street is merged per section into a few draws.

## 4. Lifecycle
- A **new WebGLRenderer is created per run and per title screen** (render.ts:33) and torn down by `dispose()` (render.ts:429-452): disposes tiles/targets, heroes, pedestrians, scenery, `release(scene)` (geometries, materials, `.map` only; not normalMap/envMap/palette textures, render.ts:485-500), then `renderer.dispose()` + `forceContextLoss()`. Every run therefore re-uploads all textures to a new GL context (`upload()` render.ts:351-368; loading screen steps :377-428). Upload and compile cost every run is the price of the cached CPU images.
- Persistent across runs for the page's life: kit.ts texture cache (CPU images), mh.ts `downloads` (ArrayBuffer + 2 decoded HTMLImageElements per hero, mh.ts:228-239), shared camo is ref-counted (mh.ts:194-201), prefetch once (hero.ts:92-94).
- Pooling: none beyond cached assets and instanced batches; the street tile cache is per run, 3 slots (tiles.ts:83).
- Leak risks: (a) the cached textures keep `.image`; (b) `release` skips normalMap/env/DataTexture palettes (pedestrians.dispose/heroes dispose handle theirs; `retired` list render.ts:60,449); (c) result screen keeps a handle until dispose (render.ts:460-478, mitigated); (d) a run started while `warming` defers `releaseScene` (:435). The endurance gate (budget.mjs:212-236) measures JS heap growth after 50 runs on SwiftShader (limit 1 MB), not GPU memory or decoded image memory.
- Service worker (src/sw/worker.ts, src/offline.ts, tools/offline-worker.mjs): the file list = everything in `dist/assets` (offline-worker.mjs:~35 `readdirSync(dist/assets)`); hashed files are cache-first and cached on fetch if listed (worker.ts:108-116); other same-site files network-first. So Vite-emitted `.ktx2` and `.wasm` in `assets/` WOULD be cached automatically if they have hashed names (check `hashed` regex at offline.ts, not read in detail by me) and are imported via `?url`. Files copied from public/ (unhashed) are network-first with cache fallback (offline-capable but not precached). Range requests bypass the cache. Non-cached: `?debug`, `?lookdev`, `?nosw` pages.

## 5. Render path
- Renderer (render.ts:33): `antialias:false` (tier.ts:75), `alpha:true`, `powerPreference:'high-performance'`, default sRGB output. Pixel ratio = min(devicePixelRatio, tier profile, 1.5 on phones) (render.ts:197, tier.ts:68-79): lite uses config.maxPixelRatio 1.6, medium 1.5, max 1.65 (capped to 1.5 on phones). So medium and max are the SAME on a phone. Aniso: max min(8, device, 2) = 2; medium 1 in kyiv.ts:41-46 (the second min caps it hard; this overrides the tier profile). No resolution governor in render path (the tier governor `Quality` in tier.ts:116-195 only changes tier; 'resolution governor' appears in tests; src grep found no dynamic setPixelRatio).
- Tone mapping: `CustomToneMapping` installed through a ShaderChunk replacement (atmosphere.ts:110-123): ACES + saturation + warm/cool split, exposure 1.12 (kyiv.ts:47-48). No post pass, no EffectComposer, no render-to-texture for the main view.
- Shadows: **no shadow map in the game.** Shadows come from the baked street tiles (R8 slots) and blob contact patches. Shadow map code is only in light.ts `stage()` used by the ?lookdev slice (slice.ts:79).
- Fog/haze: linear Fog (haze 0xc4d0db, 22..78, or 104 on max) (kyiv.ts:50); fog and light are modulated per frame by place/daytime (render.ts:146-192); sky dome + skyline matte (atmosphere.ts:160-198).
- Lights: Directional + Hemisphere; the tiles supply the lamp pools and shade (tiles.ts, `attach(material, kind)`).
- Cheapest hooks per tier:
  - Speed lines / FOV kick: `frame()` in render.ts:237-290 owns `camera.fov` (set in resize() :195 only), so a per-frame fov kick is one line; speed lines as a camera-parented additive InstancedMesh or a single fullscreen quad in `scene` (layer 0), gated `tier!=='lite'`.
  - Particles: use an InstancedMesh like scenery rods/crowns; the model `slots.fx` (people.ts:166, hero.ts:52-56) is a ready attach point on every character.
  - Wet road / lamp pools: `asphalt` material is wired through tiles `attach(road,'road')` (scenery.ts:150) and the shader chunk hooks in tiles.ts; `day.*` uniforms (render.ts:163-167) are the per-frame channel; the cheapest wet look is a uniform used by the existing road shader (roughness/env or a darkened albedo) rather than a new pass. Lamp pools already exist as R8 tile light (tiles.ts:80-82).
  - Budget headroom: draw calls max 150 on max tier but scene cap 120; triangles 100k; textures 32 live; geometries 64 (budget.mjs:200-203); medium is the tightest on a phone.

## 6. Constraints
- KTX2: not used (ASSETS.md:22). three@0.180 `examples/jsm/libs/basis/basis_transcoder.{js,wasm}` exist locally: js 57,529 B + wasm 527,333 B raw (README of ASSETS says 245 KB wasm + 15 KB js gzip). No `meshopt`/`draco` decoders in the game.
- Lazy-load site: `bringHeroes()` (render.ts:296-298) is already a lazy chunk (`import('./visual/hero')`); `kyiv.ts load()` (kyiv.ts:13-25) is the other entry. Both are dynamic imports (content.ts:29,37,60). A `ktx2` helper beside `texture()` in kit.ts is the single choke point for the street/cast/sheets; mh.ts `source()` is the one for heroes.
- No CSP in index.html (read: only viewport, manifest, icon links); I found no `_headers` file. WebAssembly instantiation is therefore allowed. The SW does not intercept `?debug/?lookdev`.
- Vite config (vite.config.ts): `assetsInclude: ['**/*.bin', '**/*.mid']`; `assetsInlineLimit: 0`; `base:'/Tag-chain/'`. `.wasm` and `.ktx2` are NOT in assetsInclude; `.wasm?url` is supported by Vite natively, but `.ktx2` needs adding to `assetsInclude` (or an `import.meta.glob` with `?url` as in kit.ts:4). The budget's `images` filter (budget.mjs:75-76) classifies `.webp/.avif` only; a `.ktx2` would be "unclassified" only if it matched that regex (it does not), but the whole-site 10 MB gate and `check-images` hygiene would see it.
- Encoder availability: `which toktx basisu ktx` -> none found. node_modules has sharp (no KTX2 output) and meshoptimizer (simplifier only), no basis/ktx package. No install was attempted. A KTX2 encode step needs a new tool (npm libs allowed if MIT/Apache/BSD, e.g. a wasm basis encoder; I did not check any).

## 7. Top-5 memory risks on a Pixel 6 Pro-class phone browser
1. M/E: Hero atlases mh-runner and mh-chaser at 2048 with mips (42.7 MB) + normals 10.7 MB = 53 MB, loaded on medium too, absent from the 'medium textures' gate (arithmetic from file sizes: M; effect on device: E).
2. E: Decoded CPU images retained forever (kit.ts:29 cache, mh.ts:228 downloads, no `.image` release): about 60 MB bitmaps on top of the GPU copy; AVIF/WebP bitmaps are re-decodable by Chrome but not guaranteed (E).
3. E: A fresh WebGLRenderer plus full re-upload every run/title (render.ts:33,429-452): a context-loss/GC timing spike; the old context's memory may not be freed until GC (budget gate measures JS heap only).
4. M: Budget blind spots: no GPU-memory number is measured anywhere; the 'estimated JS+GPU' check uses 2x a 37 MB base (budget.mjs:208). Tier 'textures' limit uses never-loaded assets. So green gates do not mean device-safe (M, from code).
5. E: Tier does not reduce texture size on phones: medium and max share the 1.5 pixel cap, the same atlases and the same hero atlases; only the lite tier saves texture memory, and the auto governor drops to lite only on frame drops or `memorypressure` events (tier.ts:166-176, main.ts:62-65), not on GPU memory.
(Not a risk now: shadow maps (none in game), render targets (0.75 MB), swapchain at about 0.83 MP.)

## Not verified
No runtime numbers (no build, no Chrome, per the instructions). Pixel sizes come from webp headers; GPU bytes are arithmetic. `hashed` regex in offline.ts not inspected. Compression ratios are rules of thumb. The baseline logs were incomplete.

Addendum: src/offline.ts:35 `hashed = /^assets\/[^/]+-[A-Za-z0-9_-]{8}\.[A-Za-z0-9]+$/` accepts any extension. A Vite-hashed `.ktx2` or `.wasm` in dist/assets is cache-first and in the SW file list. Files in public/ are unhashed, so they are network-first and not precached.
