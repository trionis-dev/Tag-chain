// The four officers of a run at growing distances, on a phone: from far off, just outside and just inside the range of the
// detailed models, and close by. The same places on every build, so two builds can be compared.
// Usage: npm run build && node tools/cast/far-shots.mjs <outDir> [tiers] [styles]
// Example: node tools/cast/far-shots.mjs /tmp/far medium,max classic,comic
// Files <outDir>/<tier>-<style>-<officer>-<metres>.png: the part of the screen round the officer. Prints the scene's draw
// calls and triangles. Needs Playwright with Chromium.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer, preview } from 'vite'
import { play } from '../play.mjs'
const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
if (!process.argv[2]) {
  console.error('Usage: node tools/cast/far-shots.mjs <outDir> [tiers] [styles]')
  process.exit(1)
}
const out = resolve(process.argv[2])
const tiers = (process.argv[3] ?? 'medium,max').split(','),
  styles = (process.argv[4] ?? 'classic').split(',')
mkdirSync(out, { recursive: true })
const officers = ['cap', 'pixel', 'navy', 'leather']
/** Metres from the runner to the officer. The range of the models ends at 14 m on Medium and at 25 m on Max (crowd.ts). */
const away = { medium: [44, 24, 14.4, 13.6, 7], max: [44, 32, 25.4, 24.6, 7] }

/** Where each officer stands on an open street with nobody else in the 14 m before them: [id, path distance, lane, tick]. */
async function plan(seed, set) {
  const vite = await createServer({ root, optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'warn' })
  try {
    const { Route, length } = await vite.ssrLoadModule('/src/routes.ts')
    const { pose } = await vite.ssrLoadModule('/src/world.ts')
    const { config: c } = await vite.ssrLoadModule('/src/config.ts')
    const route = new Route(seed, set)
    const found = new Map()
    for (let i = 2; i * length < c.speed.runner * 1800 && found.size < officers.length; i++) {
      route.focus(i * length)
      const s = route.at(i)
      // Vans stop at crossings; everyone else is taken on a street.
      if (!['street', 'pavement', 'crossing'].includes(s.type.id) || !['street', 'pavement', 'crossing'].includes(route.typeAt(i - 1).id)) continue
      for (const item of s.items) {
        const id = item.obstacle.id
        if (!officers.includes(id) || found.has(id) || item.against || item.fork || item.strike !== undefined) continue
        if (!item.from && s.items.some((o) => o !== item && o.obstacle.kind !== 'cash' && o.z > item.z - 14 && o.z < item.z + 2)) continue
        // Standing in a side lane, where the runner in the middle does not hide him; a soldier out of a van once he is at his post.
        const from = Math.max(Math.round(((item.z - 14 - c.lead) * c.hz) / c.speed.runner), (item.enter ?? 0) + 30)
        const aside = (t) => (({ lane, open, slide, lean }) => !open && !slide && !lean && Math.abs(lane) === 1)(pose(item, t))
        const tick = Array.from({ length: 300 }, (_, k) => from + k).find(aside)
        if (tick === undefined) continue
        const { lane } = pose(item, tick)
        found.set(id, [id, item.z, lane, tick])
      }
    }
    if (found.size < officers.length) throw Error(`only ${[...found.keys()]} on ${set} ${seed}`)
    return [...found.values()]
  } finally {
    await vite.close()
  }
}

const { chromium } = createRequire(import.meta.url)('playwright')
const server = await preview({ root, preview: { port: Number(process.env.PORT ?? 4323), strictPort: true }, logLevel: 'warn' })
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const errors = []
try {
  for (const tier of tiers)
    for (const style of styles) {
      const page = await browser.newPage({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 3 })
      page.on('pageerror', (e) => errors.push(e.message))
      // The same route every time.
      await page.addInitScript(() => (Math.random = () => 0.42))
      await page.goto(`${server.resolvedUrls.local[0]}?tier=${tier}&debug&style=${style}`)
      await play(page, 'runner', tier)
      const { seed, set } = await page.evaluate(() => {
        Object.assign(window.tagChain, { paused: true, minute: 4, weather: 'clear' })
        return { seed: window.tagChain.route.seed, set: window.tagChain.route.set }
      })
      const places = await plan(seed, set)
      console.log(tier, style, 'route', set, seed)
      await page.addStyleTag({ content: 'main > :not(canvas) { visibility: hidden }' })
      await page.waitForFunction(() => window.tagChain.stats.traffic && window.tagChain.stats.heroes, null, { timeout: 180000 })
      for (const [id, z, lane, tick] of places)
        for (const metres of away[tier]) {
          const stats = await page.evaluate(async (at) => {
            Object.assign(window.tagChain, at)
            for (let i = 0; i < 12; i++) await new Promise(requestAnimationFrame)
            const { calls, triangles } = window.tagChain.stats
            return { calls, triangles }
          }, { distance: z - metres, tick, angle: 0 })
          await page.screenshot({ path: join(out, `${tier}-${style}-${id}-${metres}.png`) })
          console.log(tier, style, id, 'lane', lane, 'at', metres, 'm', JSON.stringify(stats))
        }
      await page.close()
    }
} finally {
  await browser.close()
  await server.close()
}
if (errors.length) {
  console.error('page errors', errors)
  process.exit(1)
}
