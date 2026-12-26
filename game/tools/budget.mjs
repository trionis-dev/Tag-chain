// Enforces the size, texture and scene budgets on the production build. Usage: npm run budget [-- --static-only]
// Static part: reads dist/ and its Vite manifest. Runtime part: serves dist/ and plays a medium-tier run in
// headless Chromium (Playwright, not a project dependency) to read draw calls and triangles from three.js.
// Frame times are enforced on this browser. Report the renderer separately from phone results.
// Options of the runtime part: `--city lviv` plays in that city (default kyiv), `--tier lite` measures one tier, and
// `--scene` stops after calls, triangles, geometries and textures (about a minute instead of a quarter of an hour).
// `--style comic` plays in the Comic look. `--dawn` measures the end of a runner's 30 minutes instead of a chaser's run: the
// scene over whole dawns, then memory over 50 of them. Without these options nothing of the default run changes.
import { createRequire } from 'node:module'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const here = dirname(fileURLToPath(import.meta.url))
const dist = join(here, '../dist')
const KB = 1024,
  MB = 1024 * 1024
// Max-tier caps are raised for richer graphics while staying inside mobile browser
// WebGL bounds (iOS Safari kills tabs near ~250-300 MB JS+GPU; Lite, Medium, critical path, and the
// 1 MB retained-growth leak detector stay unchanged).
const limits = {
  critical: 240 * KB,
  theme: 1.2 * MB,
  characters: 400 * KB,
  firstPhoto: 1.8 * MB,
  site: 20 * MB,
  textureMemory: 64 * MB,
  maxTextureMemory: 160 * MB,
  tiling: 512,
  atlas: 1024,
  normals: 2,
  triangles: 100_000,
  maxTriangles: 180_000,
  calls: 120,
  maxCalls: 150,
  maxGeometries: 96,
  maxTextures: 48,
  maxCharacters: 12 * MB,
  maxAtlas: 4096,
}
/** Images of the Kyiv photo theme and of the two characters (names before the hash). Atlases may be 1024 px. */
const themeImages = [
  'asphalt',
  'asphalt_n',
  'paving',
  'paving_n',
  'facades',
  'skyline',
  'cash',
  'shops',
  'courtyard',
  'park',
  'underpass',
]
/** Lviv's own sheets, in place of Kyiv's houses and skyline when that city is chosen (skins/lviv.ts); never by default. */
const cityImages = ['lviv-facades', 'lviv-skyline', 'lviv-setts']
/** `cast` is the officers' and pedestrians' fabric atlas: counted with the characters. */
const characterImages = ['runner', 'chaser', 'cast', 'faces', 'cloth']
/** Max-tier characters (src/visual/humans, built by tools/make-humans.mjs): atlases up to 2048 px, plus their .bin meshes. */
const maxImages = ['runner', 'chaser', 'grandmother', 'woman'].flatMap((n) => ['mh-' + n, 'mh-' + n + '_n'])
/** Medium-tier copies of the two heroes' atlases (colour 1024, normals 512): checked against the 1024 atlas cap. */
const mediumHeroImages = ['runner', 'chaser'].flatMap((n) => ['mh-' + n + '-1k', 'mh-' + n + '_n-512'])
/** The people in the way (src/visual/people, built by tools/make-people.mjs): one atlas per tier and one file of meshes. */
const peopleImages = { medium: 'people-1k', max: 'people' }
const atlases = ['faces', 'facades', 'skyline', 'runner', 'chaser', 'courtyard', 'park', 'underpass', 'lviv-facades', 'lviv-skyline']
/** Runtime textures made in code on the photo tiers: blob shadow 64x64 and a 64 px PMREM environment (upper bound). */
const runtimeTextures = 1 * MB
/** The chaser's pixel pattern (mh.ts `camo`): a 512 px RGBA8 DataTexture with mipmaps, made at load on medium and max. */
const camo = (512 * 512 * 4 * 4) / 3
/**
 * Images each tier really requests (docs/design/action-rules.md, F16: the Chromium pass fails when a page requests an image missing here, or
 * never requests one listed here). Street: skins/kyiv.ts load(); figures: skins/people.ts look() (faces shared);
 * route sheets: main.ts title() and scenery.ts prepare(); max only: kyiv.ts extras() normal maps; heroes: visual/mh.ts
 * humanFiles(). Grandmother and woman are shipped for the look-dev page but loaded by no tier of the game:
 * they keep their size and transfer checks and stay out of the memory sums.
 */
const street = ['asphalt', 'paving', 'facades', 'skyline', 'cash', 'cast', 'faces']
const figures = ['runner', 'chaser', 'cloth']
const sheets = ['shops', 'courtyard', 'park', 'underpass']
const loads = {
  lite: [],
  medium: [...street, ...figures, ...sheets, ...mediumHeroImages, peopleImages.medium],
  max: [...street, ...figures, ...sheets, 'asphalt_n', 'paving_n', ...maxImages.filter((n) => /^mh-(runner|chaser)/.test(n)), peopleImages.max],
}
/** Hero meshes each tier fetches (the same .bin on medium and max). */
const loadsMeshes = { lite: [], medium: ['mh-runner', 'mh-chaser', 'people'], max: ['mh-runner', 'mh-chaser', 'people'] }

const failures = []
const rows = []
function check(name, value, limit, unit = 'bytes') {
  const ok = value <= limit
  if (!ok) failures.push(name)
  const fmt = (v) => (unit === 'bytes' ? `${(v / KB).toFixed(1)} KB` : String(Math.round(v)))
  rows.push({ budget: name, measured: fmt(value), limit: fmt(limit), ok: ok ? 'yes' : 'NO' })
}
const size = (f) => statSync(join(dist, f)).size
const gz = (f) => gzipSync(readFileSync(join(dist, f)), { level: 9 }).length
const manifest = JSON.parse(readFileSync(join(dist, '.vite/manifest.json'), 'utf8'))
const entryKey = Object.keys(manifest).find((k) => manifest[k].isEntry)
function staticClosure(key, seen = new Set()) {
  if (seen.has(key)) return seen
  seen.add(key)
  for (const k of manifest[key].imports ?? []) staticClosure(k, seen)
  return seen
}
const critical = staticClosure(entryKey)
const criticalFiles = ['index.html', ...[...critical].flatMap((k) => [manifest[k].file, ...(manifest[k].css ?? [])])]
check(
  'Critical path (HTML+JS+CSS, gzip)',
  criticalFiles.reduce((s, f) => s + gz(f), 0),
  limits.critical,
)

// Lazy chunks reached from the entry's dynamic imports, minus the critical path.
const lazy = (match) => {
  const keys = new Set()
  for (const k of manifest[entryKey].dynamicImports ?? []) if (match.test(k)) staticClosure(k, keys)
  return [...keys].filter((k) => !critical.has(k))
}
const themeChunks = lazy(/skins\/kyiv\.ts$/)
const characterChunks = lazy(/skins\/people\.ts$/).filter((k) => !themeChunks.includes(k))
const assets = readdirSync(join(dist, 'assets'))
const imageName = (f) => basename(f).replace(/-[\w-]{8}\.(webp|avif)$/, '')
const images = assets.filter((f) => /\.(webp|avif)$/.test(f))
const unknown = images.filter((f) => ![...themeImages, ...cityImages, ...characterImages, ...maxImages, ...mediumHeroImages, ...Object.values(peopleImages)].includes(imageName(f)))
if (unknown.length) failures.push(`Unclassified images: ${unknown.join(', ')}`)
/** Worst case per image: the larger of its WebP and AVIF files (the browser downloads one). */
function imageBytes(names) {
  return names.reduce((sum, n) => {
    const files = images.filter((f) => imageName(f) === n)
    if (!files.length) failures.push(`Missing image ${n}`)
    return sum + Math.max(0, ...files.map((f) => size(join('assets', f))))
  }, 0)
}
const jsBytes = (keys) => keys.reduce((s, k) => s + gz(manifest[k].file), 0)
const theme = jsBytes(themeChunks) + imageBytes(themeImages)
const characters = jsBytes(characterChunks) + imageBytes(characterImages)
const meshFiles = assets.filter((f) => /^(mh-|people-)[\w-]+\.bin$/.test(f))
const meshBytes = (names) =>
  names.reduce((sum, n) => {
    const file = meshFiles.find((f) => f.replace(/-[\w-]{8}\.bin$/, '') === n)
    if (!file) failures.push(`Missing mesh ${n}`)
    return sum + (file ? size(join('assets', file)) : 0)
  }, 0)
// Every shipped MakeHuman file (both atlas sizes of the heroes, the two lookdev figures, all meshes).
const maxCharacters = imageBytes([...maxImages, ...mediumHeroImages, ...Object.values(peopleImages)]) + meshFiles.reduce((s, f) => s + size(join('assets', f)), 0)
check('Max-tier characters, transferred', maxCharacters, limits.maxCharacters)
/**
 * Hero files in a tier's package. Medium: what it requests (the 1k/512 atlases and the two meshes). Max: every
 * max-size MakeHuman atlas and every mesh, as before (the lookdev figures stay in, an upper bound).
 */
const heroPackage = {
  lite: 0,
  medium: imageBytes([...mediumHeroImages, peopleImages.medium]) + meshBytes(loadsMeshes.medium),
  max: imageBytes([...maxImages, peopleImages.max]) + meshFiles.reduce((s, f) => s + size(join('assets', f)), 0),
}
check('New gameplay art', imageBytes(['cash', 'shops', 'faces', 'cloth']), 300 * KB)
// Per route type image sheet, loaded the first time the type is needed.
for (const t of ['shops', 'courtyard', 'park', 'underpass']) check('Route sheet ' + t, imageBytes([t]), 80 * KB)
const criticalBytes = criticalFiles.reduce((s, f) => s + gz(f), 0)
check('Kyiv photo theme, transferred', theme, limits.theme)
check('Both characters, transferred', characters, limits.characters)
check('Before first playable photo frame', criticalBytes + theme + characters, limits.firstPhoto)
const walk = (d) =>
  readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [statSync(join(d, f)).size]))
check(
  'Whole published site',
  walk(dist).reduce((a, b) => a + b, 0),
  limits.site,
)

/**
 * Stored bytes of one shipped image file on the GPU, in true bytes per format, with mipmaps (4/3). WebP and AVIF
 * decode to RGBA8: 4 bytes per pixel. Any other format fails until it has a rule (a .ktx2 header reader lands with
 * the KTX2 step, if it lands).
 */
const dims = new Map()
async function pixels(file) {
  if (!dims.has(file)) dims.set(file, await sharp(join(dist, 'assets', file)).metadata())
  return dims.get(file)
}
async function gpuBytes(file) {
  if (!/\.(webp|avif)$/.test(file)) throw Error(`gpuBytes: no rule for ${file}`)
  const { width, height } = await pixels(file)
  return (width * height * 4 * 4) / 3
}
/** Worst case per image name: the larger of its WebP and AVIF on the GPU (the browser keeps one). */
async function nameGpu(n) {
  let most = 0
  for (const f of images.filter((f) => imageName(f) === n)) most = Math.max(most, await gpuBytes(f))
  if (!most && !failures.includes(`Missing image ${n}`)) failures.push(`Missing image ${n}`)
  return most
}
/** Decoded images a tier keeps on the CPU (kit.ts and mh.ts caches hold the decoded image): RGBA8, no mipmaps. */
const cpuBytes = async (n) => ((await nameGpu(n)) * 3) / 4
const realGpu = {},
  cpuHeld = {}
for (const [tier, names] of Object.entries(loads)) {
  let gpu = runtimeTextures + (tier === 'lite' ? 0 : camo),
    cpu = runtimeTextures + (tier === 'lite' ? 0 : (camo * 3) / 4)
  for (const n of names) {
    gpu += await nameGpu(n)
    cpu += await cpuBytes(n)
  }
  realGpu[tier] = gpu
  cpuHeld[tier] = cpu
}
let normals = 0
for (const n of [...themeImages, ...characterImages]) {
  const { width, height } = await pixels(images.find((f) => imageName(f) === n && f.endsWith('.webp')))
  const cap = atlases.includes(n) ? limits.atlas : limits.tiling
  check(`Texture size ${n} (px)`, Math.max(width, height), cap, 'count')
  if (n.endsWith('_n')) normals++
}
for (const n of [...maxImages, peopleImages.max]) {
  const { width, height } = await pixels(images.find((f) => imageName(f) === n && f.endsWith('.webp')))
  check(`Texture size ${n} (px)`, Math.max(width, height), limits.maxAtlas, 'count')
}
for (const n of [...mediumHeroImages, peopleImages.medium]) {
  const { width, height } = await pixels(images.find((f) => imageName(f) === n && f.endsWith('.webp')))
  check(`Texture size ${n} (px)`, Math.max(width, height), limits.atlas, 'count')
}
check('Decoded texture memory, medium tier (with mipmaps)', realGpu.medium, limits.textureMemory)
check('Decoded texture memory, max (real)', realGpu.max, limits.maxTextureMemory)
check('Normal maps', normals, limits.normals, 'count')
// Printed, not enforced: every shipped image on the GPU at once, plus the pattern and runtime textures.
let everything = runtimeTextures + camo
for (const n of [...themeImages, ...characterImages, ...maxImages, ...mediumHeroImages, ...Object.values(peopleImages)]) everything += await nameGpu(n)
rows.push({ budget: 'Worst case, all shipped (info, not enforced)', measured: `${(everything / KB).toFixed(1)} KB`, limit: '-', ok: 'info' })
console.log('Real decoded texture memory per tier, MiB:', Object.entries(realGpu).map(([t, b]) => `${t} ${(b / MB).toFixed(2)}`).join(', '))

const profiles = {
  lite: [0.5, 1, 64, 150, 15000, 30, 30],
  medium: [0.7, 3, 192, 256, 60000, 80, 60],
  max: [1, 16, 512, 640, 180000, 150, 60],
}
for (const [tier, [first, whole, decoded]] of Object.entries(profiles)) {
  // The first painted menu uses only the static closure. Count both photo groups against either photo package.
  check(tier + ' first frame', criticalBytes, first * MB)
  check(tier + ' package', criticalBytes + (tier === 'lite' ? 0 : theme + characters + heroPackage[tier]), whole * MB)
  check(tier + ' textures', realGpu[tier], decoded * MB)
}
if (!process.argv.includes('--static-only')) {
  const { chromium } = createRequire(import.meta.url)('playwright')
  const option = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : undefined)
  const city = option('--city') ?? 'kyiv',
    only = option('--tier'),
    style = option('--style') ?? 'classic',
    sceneOnly = process.argv.includes('--scene'),
    dawn = process.argv.includes('--dawn')
  // Lviv has no metro: what is underground in Kyiv is drawn as streets there, and its own section is the narrow street.
  const open = ['street', 'pavement', 'turn', 'crossing', 'courtyard', 'park', 'fork']
  const sections = { kyiv: [...open, 'bridge', 'underpass', 'arcade', 'underpass-turn', 'concourse'], lviv: [...open, 'lane'] }[city]
  if (!sections) throw Error(`--city: ${city} is not one of kyiv, lviv`)
  if (only && !profiles[only]) throw Error(`--tier: ${only} is not one of ${Object.keys(profiles).join(', ')}`)
  if (!['classic', 'comic'].includes(style)) throw Error(`--style: ${style} is not one of classic, comic`)
  const { preview } = await import('vite')
  const server = await preview({ root: join(here, '..'), preview: { port: Number(process.env.PORT ?? 4318), strictPort: true }, logLevel: 'warn' })
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  try {
    for (const [tier, [, , , ram, tris, calls, fps]] of Object.entries(profiles).filter(([t]) => !only || t === only)) {
      const page = await browser.newPage({ viewport: { width: 390, height: 780 } })
      await page.addInitScript((city) => localStorage.setItem('tag-chain.city.v1', city + '-day'), city)
      const cdp = await page.context().newCDPSession(page)
      page.on('pageerror', (e) => failures.push(e.message))
      // F16: every image file this page requests, by name (hash and format stripped), checked against `loads`.
      const requested = new Set()
      page.on('request', (r) => {
        const path = new URL(r.url()).pathname
        if (/\/assets\/[^/]+\.(webp|avif|ktx2)$/.test(path)) requested.add(imageName(path).replace(/\.ktx2$/, ''))
      })
      await page.goto(server.resolvedUrls.local[0] + '?tier=' + tier + '&debug' + (style === 'classic' ? '' : '&style=' + style) + (dawn ? '&dawn' : ''))
      const heap = async () => {
        await cdp.send('HeapProfiler.collectGarbage')
        const m = await cdp.send('Runtime.getHeapUsage')
        return m.usedSize + m.embedderHeapUsedSize + m.backingStorageSize
      }
      // Retained-growth sample (measurement method changed; limit unchanged). Old method: one
      // forced GC straight after the run ended. Its reading jumped 0.15-0.6 MB on the same page (Blink heap while the
      // finished run is torn down and Web Audio notes are scheduled), so gate runs spread about 180-1,060 KB on the
      // same code. New method: let the page settle 1.5 s, force GC three times and keep the lowest reading, the same at
      // warm-up run and at run 50, so only memory that really stays is counted.
      // Warm-up run (changed; limit unchanged at 1 MB): old value run 5, new value run 10. Why:
      // heap snapshots at runs 5, 10, 50 and 80 found no game object growing run after run; what grows between runs 5
      // and 10 is the browser's own (script code compiled as runs repeat, capped performance timeline buffers; see
      // docs/visual/report.md), which left the gate 36-50 KB of headroom on medium with no leak. Growth is now counted
      // over 40 runs instead of 45: a leak of 26 KB per run or more fails it (was 23 KB; estimate).
      const settled = async () => {
        await page.waitForTimeout(1500)
        let low = Infinity
        for (let k = 0; k < 3; k++) low = Math.min(low, await heap())
        return low
      }
      // The menu is illustrated and opens no WebGL context: the tier, the renderer and the canvas exist only in a run.
      // Play as the chaser through the menu's own controls: its start button shows once the role is picked. The dawn is the runner's.
      const role = dawn ? 'runner' : 'chaser'
      await page.click(`[data-pick=${role}]`, { timeout: 60000 })
      await page.click('#' + role)
      await page.waitForSelector('aside', { timeout: 120000 })
      await page.waitForFunction((t) => window.tagChain.endurance !== null && window.tagChain.stats.tier === t, tier, { timeout: 120000 })
      // Half a minute is left before the dawn: hold it while the rest of the scene arrives.
      if (dawn) await page.evaluate(() => void (window.tagChain.paused = true))
      // The detailed heroes and cars may join after the start: measure the full scene, never the one without them.
      if (tier !== 'lite') await page.waitForFunction(() => window.tagChain.stats.heroes && window.tagChain.stats.traffic, null, { timeout: 180000 })
      console.log(
        tier,
        await page.evaluate(() => {
          const gl = document.querySelector('canvas').getContext('webgl2')
          const info = gl.getExtension('WEBGL_debug_renderer_info')
          return gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)
        }),
      )
      let samples = []
      if (dawn) {
        // Whole dawns on streets of their own: each ends on another bridge, landmark or street.
        for (let i = 0; i < 4; i++) samples.push(...(await playDawn(page, true)))
        for (const [key, limit] of [
          ['calls', calls],
          ['triangles', tris],
        ])
          check(tier + ' dawn ' + key, Math.max(...samples.map((s) => s[key])), limit, 'count')
      } else {
        const frames = await page.evaluate(async () => {
          const s = window.tagChain.stats
          for (let i = 0; i < 20; i++) await new Promise(requestAnimationFrame)
          s.frames.length = 0
          for (let i = 0; i < 120; i++) await new Promise(requestAnimationFrame)
          window.tagChain.paused = true
          return s.frames.slice().sort((a, b) => a - b)
        })
        const med = frames[frames.length >> 1],
          p95 = frames[Math.floor(frames.length * 0.95)]
        console.log(tier, 'Chromium ms median/p95', med, p95)
        // Frame budget in tenths of a millisecond to account for rAF timestamp precision.
        if (!sceneOnly) check(tier + ' p95 frame time (0.1ms)', Math.round(p95 * 10), Math.round(10000 / fps), 'count')
        samples = await page.evaluate(async () => {
          const d = window.tagChain
          const frames = []
          const next = () => new Promise(requestAnimationFrame)
          for (const angle of [0, Math.PI / 2, Math.PI, 1.5 * Math.PI]) {
            d.angle = angle
            await next()
            await next()
            frames.push({ ...d.stats, frames: [] })
          }
          d.angle = null
          const long = d.endurance()
          if (long.tick !== 108000 || long.slots !== 3) throw Error('endurance')
          // The underground variants are in no released set yet: sample them through the capture-only override.
          return [...frames, ...long.samples, ...d.underground()]
        })
        for (const name of sections) {
          const subset = samples.filter((s) => s.section === name)
          if (!subset.length) failures.push(tier + ' missing ' + name)
          for (const [key, limit] of [
            ['calls', calls],
            ['triangles', tris],
          ]) {
            const peak = Math.max(...subset.map((s) => s[key]))
            check(tier + ' ' + name + ' ' + key, peak, limit, 'count')
          }
        }
      }
      const max = (key) => Math.max(...samples.map((s) => s[key]))
      check(tier + ' scene calls', max('calls'), tier === 'max' ? limits.maxCalls : limits.calls, 'count')
      check(tier + ' scene triangles', max('triangles'), tier === 'max' ? limits.maxTriangles : limits.triangles, 'count')
      check(tier + ' live geometries', max('geometries'), tier === 'max' ? limits.maxGeometries : 64, 'count')
      check(tier + ' live textures', max('textures'), tier === 'max' ? limits.maxTextures : 32, 'count')
      if (sceneOnly) {
        await page.close()
        continue
      }
      // A dawn cannot be held, so its memory is read while one plays.
      const playing = dawn ? playDawn(page, true) : undefined
      if (dawn) await page.waitForSelector('.dawn', { timeout: 120000 })
      const live = await heap()
      await playing
      // Include decoded CPU and GPU copies, plus a conservative allowance for geometry, buffers and compositor.
      check(tier + ' estimated JS+GPU', live + realGpu[tier] + cpuHeld[tier] + 32 * MB, ram * MB)
      let warm = 0
      const warmup = 10
      for (let i = 1; i <= 50; i++) {
        if (dawn) await playDawn(page)
        else {
          await page.evaluate(() => {
            Object.assign(window.tagChain, { paused: false, timeScale: 100000 })
            document.querySelector('#retry')?.click()
          })
          await page.waitForFunction(
            (n) =>
              document.querySelector('#retry') &&
              window.tagChain.endurance === null &&
              JSON.parse(localStorage.getItem('tag-chain.v3') || '[]').length === n,
            i,
          )
        }
        if (i === warmup) warm = await settled()
      }
      const after = await settled()
      console.log(tier, '50 runs bytes after GC (' + warmup + ',50)', warm, after)
      check(tier + ' retained growth after warmup', after - warm, MB)
      check(tier + ' residual canvases', await page.locator('canvas').count(), 0, 'count')
      // After the 50 runs every listed image has had its chance to load (route sheets, max extras).
      // Another city brings sheets of its own in place of Kyiv's: `loads` lists the city a new player starts in.
      const own = city === 'kyiv' ? [] : [...requested].filter((n) => cityImages.includes(n))
      const want = new Set([...loads[tier], ...own])
      const extra = [...requested].filter((n) => !want.has(n)).sort()
      const never = city === 'kyiv' && !dawn ? loads[tier].filter((n) => !requested.has(n)) : []
      console.log(tier, 'requested images:', [...requested].sort().join(' ') || '(none)')
      check(tier + ' requested images missing from loads', extra.length, 0, 'count')
      check(tier + ' listed images never requested', never.length, 0, 'count')
      if (extra.length) failures.push(`${tier} requested but not in loads: ${extra.join(', ')}`)
      if (never.length) failures.push(`${tier} in loads but never requested: ${never.join(', ')}`)
      await page.close()
    }
  } finally {
    await browser.close()
    await server.close()
  }
}
/**
 * From a run held or finished near its 30 minutes (`?debug&dawn`): play to the dawn, then on to the result. Returns what each
 * frame of the dawn drew. `whole`: all of it; otherwise it is skipped with a tap after a second, as a player may.
 */
async function playDawn(page, whole = false) {
  await page.evaluate(() => {
    Object.assign(window.tagChain, { paused: false, timeScale: 1, auto: true })
    document.querySelector('#retry')?.click()
  })
  await page.waitForFunction(() => !document.querySelector('#retry') && window.tagChain.endurance && window.tagChain.stats.tick > 0, null, { timeout: 120000 })
  // The dawn is its own file, asked for in the last minute: let it arrive before the clock runs.
  await page.waitForTimeout(300)
  const seen = await page.evaluate(async (whole) => {
    const d = window.tagChain,
      seen = [],
      start = performance.now()
    d.timeScale = 100000
    let from = 0
    while (!document.querySelector('#retry') || d.endurance) {
      await new Promise(requestAnimationFrame)
      if (performance.now() - start > 120000) throw Error('dawn: no result screen')
      if (!document.querySelector('.dawn')) continue
      from ||= performance.now()
      seen.push({ ...d.stats, frames: [] })
      if (!whole && performance.now() - from > 1000) dispatchEvent(new Event('pointerdown'))
    }
    return seen
  }, whole)
  if (!seen.length) throw Error('dawn: the run ended without one')
  return seen
}
console.table(rows)
if (failures.length) {
  console.error('Budget exceeded:', failures.join('; '))
  process.exit(1)
}
console.log('All budgets pass.')
