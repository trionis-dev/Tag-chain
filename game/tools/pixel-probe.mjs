// Pixel probe (docs/design/action-rules.md, F12): a known-colour image with translucent pixels and distinct top and bottom rows
// goes through the old image path and the new ImageBitmap path of src/skins/kit.ts in real Chromium (SwiftShader),
// as a colour (sRGB) and a data texture; the texture bytes drawn back must match within 1 and keep the image's top
// row at the top. Uses the ?debug hook `pixelProbe` (src/debug.ts). Exit code 1 on any mismatch.
// Usage: npm run build && node tools/pixel-probe.mjs
// With `frame <file.jpg> [tier]` it instead captures one fixed game frame (default medium, phone size, runner run,
// 300 m, minute 10, clear, heroes and traffic loaded) for before/after comparisons of the picture, and prints its stats.
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { preview } from 'vite'
import { play } from './play.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const { chromium } = createRequire(import.meta.url)('playwright')
// 4 x 4, rows from the top: red row, translucent row, mixed row, blue row (all RGBA).
const rows = [
  [[255, 0, 0, 255], [255, 0, 0, 255], [250, 10, 0, 255], [255, 0, 0, 255]],
  [[200, 100, 50, 128], [10, 20, 30, 64], [255, 255, 255, 1], [90, 180, 30, 200]],
  [[0, 255, 0, 255], [128, 128, 128, 255], [17, 34, 51, 255], [240, 200, 160, 255]],
  [[0, 0, 255, 255], [0, 0, 250, 255], [0, 10, 255, 255], [0, 0, 255, 255]],
]
const size = rows.length
const raw = Buffer.from(rows.flat(2))
const images = {
  png: { type: 'image/png', bytes: await sharp(raw, { raw: { width: size, height: size, channels: 4 } }).png().toBuffer() },
  'webp-lossless': { type: 'image/webp', bytes: await sharp(raw, { raw: { width: size, height: size, channels: 4 } }).webp({ lossless: true, exact: true }).toBuffer() },
}

const frameMode = process.argv[2] === 'frame'
const server = await preview({ root: join(here, '..'), preview: { port: Number(process.env.PORT ?? 4319), strictPort: true }, logLevel: 'warn' })
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
let failed = 0
if (frameMode) {
  try {
    const tier = process.argv[4] ?? 'medium'
    const page = await browser.newPage({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 1, locale: 'en-GB' })
    page.on('pageerror', (e) => console.error('page error:', e.message))
    await page.addInitScript(() => localStorage.setItem('tag-chain.hints', 'runner,chaser'))
    await page.goto(server.resolvedUrls.local[0] + '?tier=' + tier + '&debug')
    await play(page, 'runner', tier)
    await page.evaluate(() => (window.tagChain.paused = true))
    if (tier !== 'lite') await page.waitForFunction(() => window.tagChain.stats.heroes && window.tagChain.stats.traffic, null, { timeout: 240000 })
    const distance = 300
    const stats = await page.evaluate(async (o) => {
      Object.assign(window.tagChain, o)
      for (let i = 0; i < 24; i++) await new Promise(requestAnimationFrame)
      const { section, calls, triangles, textures, programs } = window.tagChain.stats
      return { set: window.tagChain.route.set, seed: window.tagChain.route.seed, section, calls, triangles, textures, programs }
    }, { distance, tick: Math.round(((distance - 6.5) * 60) / 11), minute: 10, weather: 'clear', angle: 0 })
    await page.screenshot({ path: process.argv[3], quality: 90, type: 'jpeg' })
    console.log(tier, 'frame', JSON.stringify(stats))
  } finally {
    await browser.close()
    await new Promise((done) => server.httpServer.close(done))
  }
  process.exit(0)
}
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 780 } })
  page.on('pageerror', (e) => console.error('page error:', e.message))
  await page.goto(server.resolvedUrls.local[0] + '?debug')
  await page.waitForFunction(() => typeof window.tagChain?.pixelProbe === 'function', null, { timeout: 60000 })
  console.log('renderer:', await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2')
    const info = gl?.getExtension('WEBGL_debug_renderer_info')
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown'
  }))
  /** Readback rows are bottom first: row y of the drawing is image row size - 1 - y. */
  const texel = (rgba, x, imageRow) => rgba.slice(((size - 1 - imageRow) * size + x) * 4, ((size - 1 - imageRow) * size + x) * 4 + 4)
  for (const [name, { type, bytes }] of Object.entries(images)) {
    const out = await page.evaluate(([b, t]) => window.tagChain.pixelProbe(b, t), [[...bytes], type])
    for (const kind of ['colour', 'data']) {
      const old = out[kind + '-image'],
        neu = out[kind + '-bitmap']
      let worst = 0
      for (let i = 0; i < old.rgba.length; i++) worst = Math.max(worst, Math.abs(old.rgba[i] - neu.rgba[i]))
      const top = (r) => JSON.stringify(texel(r.rgba, 0, 0)),
        bottom = (r) => JSON.stringify(texel(r.rgba, 0, size - 1)),
        alpha = (r) => JSON.stringify(texel(r.rgba, 0, 1))
      // Orientation: top row reddest, bottom row bluest, in both paths.
      const upright = (r) => {
        const t = texel(r.rgba, 0, 0),
          b = texel(r.rgba, 0, size - 1)
        return t[0] > 200 && t[2] < 30 && b[2] > 200 && b[0] < 30
      }
      // Data textures are not converted: the new path must give the file's own bytes (within 1).
      let fromFile = 0
      if (kind === 'data') for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) for (let c = 0; c < 4; c++) fromFile = Math.max(fromFile, Math.abs(texel(neu.rgba, x, y)[c] - rows[y][x][c]))
      const ok = worst <= 1 && upright(old) && upright(neu) && neu.closed && !neu.flipY && (kind !== 'data' || fromFile <= 1)
      if (!ok) failed++
      console.log(
        `${ok ? 'PASS' : 'FAIL'} ${name} ${kind}: max |old-new| ${worst} over ${old.rgba.length} bytes; top ${top(old)} / ${top(neu)}; translucent ${alpha(old)} / ${alpha(neu)}; bottom ${bottom(old)} / ${bottom(neu)}` +
          (kind === 'data' ? `; max |new-file| ${fromFile}` : '') +
          `; new path flipY ${neu.flipY}, bitmap closed after upload ${neu.closed}`,
      )
    }
  }
  const canvases = await page.evaluate(() => document.querySelectorAll('canvas').length)
  console.log('probe done; canvases in the page (the illustrated menu has none, the probe renderer is never attached):', canvases)
} finally {
  await browser.close()
  await new Promise((done) => server.httpServer.close(done))
}
console.log(failed ? `pixel probe: ${failed} FAIL` : 'pixel probe: all PASS')
process.exit(failed ? 1 : 0)
