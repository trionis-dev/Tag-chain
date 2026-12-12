// Enforces the size, texture and scene budgets on the production build. Usage: npm run budget [-- --static-only]
// Static part: reads dist/ and its Vite manifest. Runtime part: serves dist/ and plays a medium-tier run in
// headless Chromium (Playwright, not a project dependency) to read draw calls and triangles from three.js.
// Frame times are enforced on this browser. Report the renderer separately from phone results.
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
const limits = {
  critical: 220 * KB,
  theme: 1.2 * MB,
  characters: 400 * KB,
  firstPhoto: 1.8 * MB,
  site: 10 * MB,
  textureMemory: 64 * MB,
  tiling: 512,
  atlas: 1024,
  normals: 2,
  triangles: 100_000,
  calls: 120,
  maxCharacters: 1.5 * MB,
  maxAtlas: 2048,
}
/** Images of the Kyiv photo theme and of the two characters (names before the hash). Atlases may be 1024 px. */
const themeImages = [
  'asphalt',
  'asphalt_n',
  'paving',
  'paving_n',
  'facades',
  'props',
  'skyline',
  'cash',
  'shops',
  'junction',
  'courtyard',
  'park',
  'underpass',
]
/** `cast` is the officers' and pedestrians' fabric atlas: counted with the characters. */
const characterImages = ['runner', 'chaser', 'cast', 'faces', 'cloth', 'seq-caught-1', 'seq-caught-2', 'seq-caught-3']
/** Max-tier characters (src/visual/humans, built by tools/make-humans.mjs): atlases up to 2048 px, plus their .bin meshes. */
const maxImages = ['runner', 'chaser', 'grandmother', 'woman'].flatMap((n) => ['mh-' + n, 'mh-' + n + '_n'])
const atlases = ['faces', 'facades', 'props', 'skyline', 'runner', 'chaser', 'courtyard', 'park', 'underpass']
/** Runtime textures made in code on the photo tiers: blob shadow 64x64 and a 64 px PMREM environment (upper bound). */
const runtimeTextures = 1 * MB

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
const unknown = images.filter((f) => ![...themeImages, ...characterImages, ...maxImages].includes(imageName(f)))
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
const maxCharacters = imageBytes(maxImages) + assets.filter((f) => /^mh-[\w-]+\.bin$/.test(f)).reduce((s, f) => s + size(join('assets', f)), 0)
check('Max-tier characters, transferred', maxCharacters, limits.maxCharacters)
check('New gameplay art', imageBytes(['cash', 'shops', 'junction', 'faces', 'cloth']), 300 * KB)
// Per route type photographic sheet, loaded the first time the type is needed.
for (const t of ['shops', 'junction', 'courtyard', 'park', 'underpass']) check('Route sheet ' + t, imageBytes([t]), 80 * KB)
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

let memory = runtimeTextures
let normals = 0
for (const n of [...themeImages, ...characterImages]) {
  const file = images.find((f) => imageName(f) === n && f.endsWith('.webp'))
  const { width, height } = await sharp(join(dist, 'assets', file)).metadata()
  memory += (width * height * 4 * 4) / 3
  const cap = atlases.includes(n) ? limits.atlas : limits.tiling
  check(`Texture size ${n} (px)`, Math.max(width, height), cap, 'count')
  if (n.endsWith('_n')) normals++
}
let maxMemory = 0
for (const n of maxImages) {
  const file = images.find((f) => imageName(f) === n && f.endsWith('.webp'))
  const { width, height } = await sharp(join(dist, 'assets', file)).metadata()
  maxMemory += (width * height * 4 * 4) / 3
  check(`Texture size ${n} (px)`, Math.max(width, height), limits.maxAtlas, 'count')
}
check('Decoded texture memory, medium tier (with mipmaps)', memory, limits.textureMemory)
check('Normal maps', normals, limits.normals, 'count')

const profiles = {
  lite: [0.5, 1, 64, 150, 15000, 30, 30],
  medium: [0.7, 1.5, 128, 200, 25000, 50, 60],
  max: [1, 3, 192, 256, 45000, 80, 60],
}
for (const [tier, [first, whole, decoded]] of Object.entries(profiles)) {
  // The first painted menu uses only the static closure. Count both photo groups against either photo package.
  check(tier + ' first frame', criticalBytes, first * MB)
  check(tier + ' package', criticalBytes + (tier === 'lite' ? 0 : theme + characters) + (tier === 'max' ? maxCharacters : 0), whole * MB)
  check(tier + ' textures', (tier === 'lite' ? runtimeTextures : memory) + (tier === 'max' ? maxMemory : 0), decoded * MB)
}
if (!process.argv.includes('--static-only')) {
  const { chromium } = createRequire(import.meta.url)('playwright')
  const { preview } = await import('vite')
  const server = await preview({ root: join(here, '..'), preview: { port: 4318, strictPort: true }, logLevel: 'warn' })
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  try {
    for (const [tier, [, , , ram, tris, calls, fps]] of Object.entries(profiles)) {
      const page = await browser.newPage({ viewport: { width: 390, height: 780 } })
      const cdp = await page.context().newCDPSession(page)
      page.on('pageerror', (e) => failures.push(e.message))
      await page.goto(server.resolvedUrls.local[0] + '?tier=' + tier + '&debug')
      await page.waitForFunction((t) => window.tagChain?.stats.tier === t, tier, { timeout: 60000 })
      console.log(
        tier,
        await page.evaluate(() => {
          const gl = document.querySelector('canvas').getContext('webgl2')
          const info = gl.getExtension('WEBGL_debug_renderer_info')
          return gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)
        }),
      )
      const heap = async () => {
        await cdp.send('HeapProfiler.collectGarbage')
        const m = await cdp.send('Runtime.getHeapUsage')
        return m.usedSize + m.embedderHeapUsedSize + m.backingStorageSize
      }
      await page.evaluate(() => document.querySelector('#chaser').click())
      await page.waitForSelector('aside')
      await page.waitForFunction(() => window.tagChain.endurance !== null)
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
      check(tier + ' p95 frame time (0.1ms)', Math.round(p95 * 10), Math.round(10000 / fps), 'count')
      const samples = await page.evaluate(async () => {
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
        return [...frames, ...long.samples]
      })
      for (const name of ['street', 'pavement', 'turn', 'crossing', 'courtyard', 'park', 'underpass']) {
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
      const max = (key) => Math.max(...samples.map((s) => s[key]))
      check(tier + ' scene calls', max('calls'), limits.calls, 'count')
      check(tier + ' scene triangles', max('triangles'), limits.triangles, 'count')
      check(tier + ' live geometries', max('geometries'), 64, 'count')
      check(tier + ' live textures', max('textures'), 32, 'count')
      const live = await heap()
      // Include decoded CPU and GPU copies, plus a conservative allowance for geometry, buffers and compositor.
      check(tier + ' estimated JS+GPU', live + 2 * (tier === 'lite' ? runtimeTextures : memory) + 32 * MB, ram * MB)
      let warm = 0
      for (let i = 1; i <= 50; i++) {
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
        if (i === 5) warm = await heap()
      }
      const after = await heap()
      console.log(tier, '50 runs bytes after GC (5,50)', warm, after)
      check(tier + ' retained growth after warmup', after - warm, MB)
      check(tier + ' residual canvases', await page.locator('canvas').count(), 0, 'count')
      await page.close()
    }
  } finally {
    await browser.close()
    await server.close()
  }
}
console.table(rows)
if (failures.length) {
  console.error('Budget exceeded:', failures.join('; '))
  process.exit(1)
}
console.log('All budgets pass.')
