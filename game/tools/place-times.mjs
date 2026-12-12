// Frame time per place (headless Chromium, SwiftShader: not a phone). Plays a runner run held at the start,
// puts the camera 40 m into the first section of each route type, advances the drawn tick so the crowd moves and
// reads 120 rAF intervals; prints the median over reps of the median and p95 interval, peak calls and triangles.
// Usage: npm run build && node tools/place-times.mjs [reps=3] [tier=medium] [extra query, e.g. "&off=crowd"]
// Needs Playwright with Chromium (not a project dependency), like tools/budget.mjs.
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { preview } from 'vite'
const dir = join(dirname(fileURLToPath(import.meta.url)), '..')
const [reps = '3', tier = 'medium', extra = ''] = process.argv.slice(2)
const port = Number(process.env.PORT ?? 4319)
const { chromium } = createRequire(import.meta.url)('playwright')
const server = await preview({ root: dir, preview: { port, strictPort: true }, logLevel: 'warn' })
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
const all = {}
try {
  for (let r = 0; r < +reps; r++) {
    const page = await browser.newPage({ viewport: { width: 390, height: 780 } })
    page.on('pageerror', (e) => console.error('pageerror', e.message))
    await page.goto(server.resolvedUrls.local[0] + '?tier=' + tier + '&debug' + extra)
    await page.waitForFunction((t) => window.tagChain?.stats.tier === t, tier, { timeout: 60000 })
    await page.evaluate(() => document.querySelector('#runner').click())
    await page.waitForSelector('aside')
    await page.waitForFunction(() => window.tagChain.endurance !== null && window.tagChain.stats.tick > 0)
    const res = await page.evaluate(async () => {
      const d = window.tagChain
      d.paused = true
      const r = d.route
      const first = {}
      for (let i = 1; i < 200; i++) {
        r.focus(i * 108)
        first[r.at(i).type.id] ??= i
      }
      r.focus(0)
      const out = {}
      const next = () => new Promise(requestAnimationFrame)
      for (const [name, i] of Object.entries(first)) {
        d.distance = i * 108 + 40
        d.tick = 600
        for (let k = 0; k < 15; k++) await next()
        d.stats.frames.length = 0
        let calls = 0, tris = 0
        for (let k = 0; k < 120; k++) {
          d.tick = 600 + k
          await next()
          calls = Math.max(calls, d.stats.calls)
          tris = Math.max(tris, d.stats.triangles)
        }
        const f = d.stats.frames.slice().sort((a, b) => a - b)
        out[name] = [f[f.length >> 1], f[Math.floor(f.length * 0.95)], calls, tris]
      }
      return out
    })
    for (const [k, v] of Object.entries(res)) (all[k] ??= []).push(v)
    await page.close()
  }
} finally {
  await browser.close()
  await server.close()
}
const mid = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1]
for (const [k, v] of Object.entries(all))
  console.log(`${k.padEnd(10)} med ${mid(v.map((x) => x[0])).toFixed(1)} p95 ${mid(v.map((x) => x[1])).toFixed(1)} calls ${v[0][2]} tris ${v[0][3]}`)
