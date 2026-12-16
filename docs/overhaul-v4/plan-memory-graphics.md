# Tag Chain v4: memory strategy and graphics steps (planner, 20 min, read-only apart from this file)

Labels: **M** = measured (file sizes, encoder runs in /tmp/tc4-mem on this laptop); **E** = estimate or arithmetic from pixel sizes.
GPU bytes = w*h*bpp/8 * 4/3 (mips). MiB throughout. No browser, no `npm test` and no `npm run budget` were run.
The texture inventory and lifecycle come from `prior/analyst-pipeline.md` and are not repeated here.

## 1. Decisions

| # | Question | Decision | Numbers |
|---|---|---|---|
| D1 | Build-time KTX2 encoder under an allowed licence? | **Yes**: `ktx2-encoder@0.6.0`, **MIT** (wraps the Apache-2.0 basis_universal wasm), updated 2026, 3.4 MB unpacked, runs in Node with `sharp` as the decoder. Worked first try, no binaries needed. Add it as a devDependency and list it in ASSETS.md | M (`npm view`, install, encodes below) |
| D2 | KTX2 go or no-go | **GO, narrow:** **ETC1S** for the two **max-tier 2048 hero colour atlases** only. **NO-GO for UASTC** (transfer cost too high). **NO-GO for normal maps** for now | see the measurements below |
| D3 | Per-tier hero resolution | **Medium heroes: colour 1024, normals 512** (WebP, made at build time). Max: 2048 colour (KTX2), 1024 normals RGBA8 | saves 40 MiB on medium (E) |
| D4 | CPU-side decoded images | Cache the **compressed bytes (Blob)**, not decoded images. Each renderer decodes with `createImageBitmap` and calls `bitmap.close()` in `texture.onUpdate`. **Keep one renderer per run** (lifecycle and endurance gate already proven) | CPU about 60 -> about 3 MiB held (E) |
| D5 | Reuse the WebGLRenderer across runs | **Rejected**: it saves upload time, not memory, and puts the endurance and residual-canvas gates at risk | - |
| D6 | Drop mips / RGB instead of RGBA | **Rejected**: mips save at most 25% and bring aliasing on minified repeat textures; drivers often store RGB padded to RGBA (E) | - |
| D7 | budget.mjs | Count what each tier **really loads**, in **true bytes per format**, heroes included and never-loaded files excluded. Medium limit unchanged (64 MiB), so in real bytes the gate gets **stricter** | section 4 |

Encoder measurements (M; ETC1S q128 with mips; UASTC level 1, RDO and zstd; `node enc.mjs`, nice 19):

| Source (current) | WebP / AVIF B | ETC1S .ktx2 B | UASTC .ktx2 B | Encode s (ETC1S / UASTC) |
|---|---|---|---|---|
| paving 512 | 42,442 / 33,945 | 45,934 | 216,365 | 2.3 / 5.8 |
| facades 1024 | 131,550 / 97,801 | 174,197 | 959,260 | 7.4 / 23.0 |
| mh-runner 2048 RGBA (A = AO) | 282,548 / - | 578,086 | 2,500,901 | 20.1 / 74.4 |
| mh-runner_n 1024 (normal map mode) | 38,218 / - | - | 388,371 | - / 15.4 |

GPU bytes per texture by format (E, arithmetic): ETC2 RGBA, BC7 and ASTC 4x4 are 8 bpp. 2048: RGBA8 21.33 -> 5.33 MiB. 1024: 5.33 -> 1.33. 512: 1.33 -> 0.33.
In three 0.180, KTX2Loader transcodes ETC1S-with-alpha to ETC2 RGBA8 on Mali (Pixel 6) or BC7/BC3 on desktop. All of these are 8 bpp.
If the device supports none of them, it falls back to RGBA32: the same as today, so no regression.

Transfer check against the budget.mjs limits (E):
- Max-tier characters today: about 1.84 MB (sum of the files in src/visual/humans, M).
- Planned additions: the runner and chaser ETC1S files (+578 KB measured, +about 460 KB estimated for the chaser) and the medium 1024/512 WebP variants (about +200 KB).
- That gives about **3.1 MB against the 6 MB limit**.
- The transcoder adds 57 KB JS + 527 KB wasm raw (M), about 260 KB gzip (E). It goes into the max package (12 MB limit) and the site (10 MB limit).
- The site's source assets are about 3.2 MB today (M, `du`).
- UASTC would add about 4.5 MB for the two heroes alone. That is why D2 says no.
- Theme KTX2 (facades and others) costs about +35% transfer against the 1.2 MB theme limit, for 14 MiB GPU saved. It is listed as **optional M6, not planned**.

## 2. Expected memory per tier (stored GPU texture bytes + CPU-held images; all E, arithmetic from pixel sizes)

| Tier | GPU today (real) | GPU after M1-M4 | CPU images today | CPU after M3 | Old budget gate reading |
|---|---|---|---|---|---|
| lite | about 1 (canvas, fog) | about 1 | about 0 | about 0 | 1 |
| medium | 28.3 street/cast + 53.3 heroes + 1.3 camo + 1 runtime = **about 84** | 28.3 + 13.3 heroes (1024 colour, 512 normals) + 2.3 = **about 44** | about 60 | about 3 (Blobs) + one image in flight while uploading | 37.3 (missed heroes, counted never-loaded files) |
| max | 84 + 0.7 normals_n = **about 85** | 28.3 + 0.7 + 10.7 (2048 ETC1S colour) + 10.7 (1024 normals) + 2.3 = **about 53** | about 60 | about 3 | 112 (counted grandmother/woman) |

Headroom for graphics: max goes from about 85 to about 53 MiB real. Every G step below adds at most 2 MiB.

## 3. Ordered steps (one PR each)

**M1 [HARD] Medium-tier hero atlases at 1024 colour / 512 normals**
- Files: `game/tools/make-humans.mjs` (or a small sharp step in `tools/make-assets.mjs`) writes `mh-runner-1k.webp`, `mh-runner_n-512.webp` and the same for the chaser, metadata stripped. `game/src/visual/mh.ts` (`source(name, tier)` picks the files by tier; cache key = name+tier). `game/src/visual/hero.ts` passes the tier through. `game/ASSETS.md` gets the rows.
- Acceptance: on medium the network panel/`transfer` shows only the -1k files. Captures from `tools/shots.mjs` (medium, runner and chaser close-up) before/after in `docs/overhaul-v4/`. `check:images` green.
- Test: `mh.test` (or a new one): source('runner','medium') resolves the 1k URLs, and max resolves 2048.
- Risk: faces get softer on medium; texel margins at half size can bleed (atlas gutter G is halved). Rollback: revert the PR (old files stay).

**M2 [HARD] budget.mjs truth fix (needs M1 first, or medium goes red at about 84 MiB)**
- File: `game/tools/budget.mjs` only.
- Add `loads = { lite: [], medium: [...street11, 'facades','skyline','faces', 'mh-runner-1k','mh-runner_n-512', chaser same], max: [...medium street, 'asphalt_n','paving_n', 'mh-runner'(ktx2 after M4), 'mh-runner_n', chaser same] }`.
- Per tier, `gpuBytes(file)`: for .webp/.avif, w*h*4*4/3. For .ktx2, read the KTX2 header (pixelWidth/Height, levelCount, DFD alpha bit) and count 8 bpp with alpha or 4 bpp without (worst target format), times mips. Plus the camo 512 RGBA8 (1.33) and runtime 1 MiB.
- Props, junction, seq-caught-*, grandmother and woman stay *classified* and keep their size and transfer checks, but drop out of the tier memory sums.
- 'Decoded texture memory, medium' becomes the real medium sum (limit 64 unchanged).
- New row 'Decoded texture memory, max (real)': limit = **112 MiB**, the number the old gate reported for max, so it cannot get looser.
- New info row 'max fallback RGBA8 worst case' (printed, not enforced).
- 'estimated JS+GPU' uses `heap + realGpu(tier) + cpuHeld(tier) + 32 MiB`, where cpuHeld = decoded image bytes until M3 lands and the Blob bytes after it.
- Acceptance: `npm run budget -- --static-only` prints medium about 44 and max about 75 (before M4) or about 53 (after). All green.
- Test: a small unit test of the KTX2 header parser on a fixture made by the encoder. Rollback: revert.

**M3 [HARD] Release CPU-side decoded images after upload**
- Files: `game/src/skins/kit.ts` (the cache holds `Promise<Blob>`; `texture()` makes a new Texture per call from `createImageBitmap(blob, {imageOrientation:'flipY', premultiplyAlpha:'none', colorSpaceConversion: color?'default':'none'})` with `onUpdate = () => { bitmap.close() }`). `game/src/visual/mh.ts` (`downloads` holds ArrayBuffer + Blobs). Callers in `skins/kyiv.ts`, `skins/people.ts`, `scenery.ts` get a texture per renderer (check every `texture(` call site).
- Why it is safe: one renderer per run uploads once, so `.image` is never needed again. The next run decodes again from the Blob (about 15-60 ms for 1024-2048 on a phone, E), during the loading screen.
- Acceptance: the endurance gate (retained growth after warm-up at most 1 MB, residual canvases 0) stays green. A CDP heap snapshot of a medium run shows no HTMLImageElement/ImageBitmap left after upload. Captures are identical (flipY and premultiply are correct).
- Test: a vitest that mocks createImageBitmap and checks that close() is called on onUpdate and that two calls give two Textures from one fetch.
- Risk: **premultiplyAlpha must be 'none'**, otherwise the hero RGB gets darkened by the AO in the alpha channel. flipY is ignored for ImageBitmap, which is why imageOrientation is set. Shared textures (faces in people.ts:30) need per-renderer sharing. Rollback: revert.

**M4 [HARD] KTX2 (ETC1S) for the max-tier 2048 hero colour atlases, with a lazy transcoder**
- Files:
  - `game/tools/make-ktx2.mjs` (new, about 40 lines, copies /tmp/tc4-mem/enc.mjs): ETC1S q128 with mips, sRGB, no y-flip. Output `mh-runner.ktx2` and `mh-chaser.ktx2` committed under `src/visual/humans/`.
  - `game/package.json`: devDependency ktx2-encoder, script `make:ktx2`.
  - `game/vite.config.ts`: `assetsInclude` gains `'**/*.ktx2'`.
  - `game/src/visual/mh.ts`: on max, `KTX2Loader` from three/examples. `setTranscoderPath` points at the hashed copies of `basis_transcoder.{js,wasm}` (import `?url` from node_modules/three/examples/jsm/libs/basis, so the service worker caches them, see offline.ts:35). Call `detectSupport(renderer)` per renderer and `texture.onUpdate` to drop the mip data. **Fallback:** if the transcoder or the .ktx2 fails, use the 2048 WebP (still shipped).
  - `game/src/visual/hero.ts`: the dynamic import is already lazy, and the transcoder loads only on max.
  - `game/ASSETS.md`: the licence rows.
- The KTX2 path also needs flipY handled: compressed textures ignore flipY, so either encode with `isYFlip:true` or flip the UV v in mh.ts for KTX2. Decide this in the PR and test it with a capture.
- Acceptance: on max, captures of the hero close-up show WebP vs KTX2 with no visible block artefacts on the face (owner judges on the phone). Budget max real texture memory about 53 MiB, Max-tier characters at most 3.2 MB (limit 6), site under 10 MB, `?nosw` and offline still load.
- Test: unit test that a failed KTX2 load resolves to the WebP texture.
- Risk: ETC1S quality on faces (about q128; q255 costs more bytes). KTX2Loader keeps a worker pool per loader, so call dispose() on renderer teardown (endurance gate). check:images does not parse .ktx2, so add an allow entry or a parser. Rollback: delete the ktx2 branch in mh.ts; the WebP path is unchanged.

**M5 [ROUTINE] ASSETS.md refresh** (one paragraph): line 20 ("medium about 23 MB, KTX2 would not pay back") is stale. Replace it with the measured table above and the licences (ktx2-encoder MIT, basis Apache-2.0).

*(Optional M6, only if the step budget allows: ETC1S for facades and skyline, saving about 8 MiB GPU at about +120 KB transfer.)*

**G steps.** Each one has a `tier !== 'lite'` switch or a per-tier constant in `game/src/tier.ts` profiles (register new fields, for example `fx: 0|1|2`). Lite is untouched. Each step needs: shots.mjs captures before/after in `docs/overhaul-v4/`, `npm run budget` green, and the SwiftShader p95 labelled as such.

| Step | What (files) | Tier switch | Cost (E) | Acceptance / tests | Risk / rollback |
|---|---|---|---|---|---|
| **G1 [ROUTINE]** Speed feel: FOV kick (+4..8 deg with speed, eased) and speed lines (one camera-parented additive InstancedMesh, 48 quads) | `render.ts` frame() (camera.fov plus updateProjectionMatrix only when the change exceeds 0.05), new `visual/speedfx.ts` | medium: FOV only; max: FOV + lines | +1 call, +96 tris, 0 MiB | capture at sprint; a test that the fov is clamped and goes back to base at rest | Motion sickness, so keep the kick at 8 deg or less. Revert the file. |
| **G2 [ROUTINE]** Particles: dust at the feet, sparks on a catch, splashes in puddles; one InstancedMesh pool of 64 (medium 24); render-side only, driven by sim events (no RNG in the sim) | new `visual/particles.ts`, attach at `slots.fx` (hero.ts:52-56, people.ts:166), `render.ts` | lite off, medium 24, max 64 | +1 call, at most 128 tris, 64x64 canvas sprite 0.02 MiB | captures; a test that the pool never allocates after warm-up (endurance) | Overdraw on phones, so keep sprites small. Revert. |
| **G3 [ROUTINE]** Wet-road look: `wet` uniform on the existing road shader (darker albedo, lower roughness, env reflection gain) driven by place/daytime through the `day.*` channel | `visual/tiles.ts` (road chunk), `render.ts:146-192` | lite off, medium albedo+roughness, max + env | 0 calls, 0 MiB | rain/night capture; a test that the uniform exists and wet=0 matches today's output | Over-shiny road. Default wet=0 for released sets. |
| **G4 [ROUTINE]** Night lamp glow without a post pass: additive camera-facing billboards over the lamp heads (instanced, from the existing lamp positions in tiles/scenery), fading with the daytime | `visual/scenery.ts`, `atmosphere.ts` | lite off, medium 12, max 24 | +1 call, at most 48 tris, 128 px radial canvas 0.08 MiB | night capture; budget calls | Draw order with fog, so set depthWrite false. Revert. |
| **G5 [ROUTINE]** Hero rim light and material quality on max: a rim term in hero onBeforeCompile (fresnel times the hemisphere sky colour), roughness from the normal alpha already loaded | `visual/mh.ts` / `hero.ts` material | max only (medium keeps today's material) | 0 calls, 0 MiB, a few ALU | close-up capture at day and night | Shader compile time on the loading screen, so measure the load step. Revert. |
| **G6 [ROUTINE]** Colour grade and haze per tier: exposure/saturation/split values and the fog colour curve per place, plus height haze on the skyline material | `visual/atmosphere.ts:110-123`, `skins/kyiv.ts:47-50` | medium and max (max far fog stays 104) | 0 | captures of all 10 sections; the 2-second route recognisability check is the owner's | Taste call. Values sit in a table, so reverting is one line. |

Dropped:
- Real shadow map for heroes on max: a 1024² depth map is about 4 MiB, but it adds a second pass over the hero draws (about +2-4 calls) and adds SwiftShader frame risk. The blob shadows plus baked tile shade read well enough. Revisit after G5.
- Bloom: needs a post pass and a render target. G4 gives most of the look for nothing.
- Menu/UI polish: belongs to the UI/gameplay stream, not memory/graphics.

## 4. Limit changes (one line each; all in M2)
- 'Decoded texture memory, medium tier' 64 MiB -> **64 MiB unchanged**. It now counts the real medium load (heroes included, never-loaded files excluded), so in real bytes it is stricter.
- New 'Decoded texture memory, max tier (real)' -> **112 MiB**, the value the old gate reported for max. Measurement correction; real use after M4 is about 53 (E).
- '<tier> textures' rows (64/192/512 MiB): **values unchanged**. Their input changes from memory+maxMemory (never-loaded files included) to the per-tier real sum. Measurement correction.
- 'estimated JS+GPU' (150/256/640): **unchanged**. The input changes from 2 x a wrong base to real GPU + real CPU-held bytes.
- No triangle or call limit changes are planned. G1-G6 add about +4 calls on max and stay under the 120 scene cap; the margin is unverified.

## 5. Not verified
- No build, no browser, no budget run: every GPU and CPU MiB number is arithmetic (E).
- Medium/max after-numbers depend on M1-M4 landing as written.
- Not measured: the chaser ETC1S size, ETC1S visual quality on faces and AO-in-alpha (no captures), and createImageBitmap decode time on a phone.
- Not checked: KTX2Loader's chosen format on a Pixel 6 Pro (planning assumption: ETC2 RGBA8), and the worker cleanup of KTX2Loader against the endurance gate.
- Not checked: check-images handling of .ktx2, the current values of the theme, firstPhoto and site transfer rows (the baseline budget log failed: no Chromium, `prior/base-budget.log`), and whether `faces` sharing in people.ts survives a per-renderer texture.
- Frame cost of G1-G6 is estimated. The SwiftShader p95 must be measured per step and labelled; phone feel is for the owner.
