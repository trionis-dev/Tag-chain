// In-game screenshots of the people in the way, on a phone on medium: from behind the runner (an officer ahead, a
// grandmother's and a woman's strike) and in the orbit, every officer, grandmother and woman of the cast once.
// Usage: npm run build && node tools/cast/game-shots.mjs <outDir>. It starts a run from the menu, stops its clock and
// puts the runner near people of that run's own route with the ?debug hooks, so the words over the picture (still at the
// start of the run) are hidden. Needs Playwright with Chromium.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer, preview } from 'vite'
import { play } from '../play.mjs'
const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
if (!process.argv[2]) {
  console.error('Usage: node tools/cast/game-shots.mjs <outDir>')
  process.exit(1)
}
const out = resolve(process.argv[2])
mkdirSync(out, { recursive: true })

/** The captures of a route: [name, runner's distance, tick, view angle]. */
async function plan(seed, set) {
  const vite = await createServer({ root, optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'warn' })
  try {
    const { Route, length } = await vite.ssrLoadModule('/src/routes.ts')
    const { pose } = await vite.ssrLoadModule('/src/world.ts')
    const { config: c } = await vite.ssrLoadModule('/src/config.ts')
    const route = new Route(seed, set)
    const pace = c.speed.runner / c.hz
    /** Tick at which an even run reaches a distance. */
    const reach = (z) => Math.round((z - c.lead) / pace)
    // The camera on the far side of the runner from a person in a side lane, slightly behind.
    const facing = (lane) => ((lane > 0 ? 300 : 60) * Math.PI) / 180
    // As far as a run of 30 minutes can go.
    const last = c.speed.runner * 1800
    const shots = new Map()
    const add = (name, z, tick, angle) => shots.has(name) || shots.set(name, [name, z, tick, angle])
    const wanted = 10
    /** Metres from the runner on to the person in the orbit, so that he does not hide them. */
    const beside = 2.4
    for (let i = 1; i * length < last && shots.size < wanted; i++) {
      route.focus(i * length)
      const s = route.at(i)
      // Open, straight places only: no bend, stairs or alley between the camera and the person.
      if (!['street', 'pavement'].includes(s.type.id)) continue
      for (const item of s.items) {
        if (item.obstacle.kind !== 'officer' || item.against || item.from || item.fork) continue
        // Nobody else in the lanes near by, who could stand in front.
        if (s.items.some((o) => o !== item && o.z > item.z - 10 && o.z < item.z + 3)) continue
        const id = item.obstacle.id
        if (item.strike === undefined) {
          const z = item.z - beside,
            { lane, open } = pose(item, reach(z))
          if (open || Math.abs(lane) !== 1) continue
          add(`officer-${id}-orbit`, z, reach(z), facing(lane))
          add('officers-behind', item.z - 9, reach(item.z - 9), 0)
          continue
        }
        const who = ['scarf', 'beret'].includes(item.helper.id) ? 'granny' : 'woman',
          { lane } = pose(item, item.strike)
        // She stands to the left of the officer she stops: to the right of the runner's lane she is in full view.
        if (lane !== 1) continue
        // Half a second after the strike the bag is still up.
        const tick = item.strike + 30
        add(`${who}-swing-behind`, item.z - 9, tick, 0)
        add(`${who}-${item.helper.id}-orbit`, item.z - beside, tick, facing(lane))
      }
    }
    if (shots.size < wanted) throw Error(`only ${[...shots.keys()]} on ${set} ${seed}`)
    return [...shots.values()].sort((a, b) => a[1] - b[1])
  } finally {
    await vite.close()
  }
}

const { chromium } = createRequire(import.meta.url)('playwright')
const server = await preview({ root, preview: { port: Number(process.env.PORT ?? 4322), strictPort: true }, logLevel: 'warn' })
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const errors = []
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2 })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(server.resolvedUrls.local[0] + '?tier=medium&debug')
  await play(page, 'runner', 'medium')
  const { seed, set } = await page.evaluate(() => {
    window.tagChain.paused = true
    return { seed: window.tagChain.route.seed, set: window.tagChain.route.set }
  })
  const shots = await plan(seed, set)
  console.log('route', set, seed)
  await page.addStyleTag({ content: 'main > :not(canvas) { visibility: hidden }' })
  await page.waitForFunction(() => window.tagChain.stats.traffic && window.tagChain.stats.heroes, null, { timeout: 180000 })
  for (const [name, distance, tick, angle] of shots) {
    await page.evaluate(async (at) => {
      Object.assign(window.tagChain, at)
      for (let i = 0; i < 18; i++) await new Promise(requestAnimationFrame)
    }, { distance, tick, angle })
    await page.screenshot({ path: join(out, name + '.jpg'), type: 'jpeg', quality: 82 })
    console.log(name, 'at', Math.round(distance), 'm, tick', tick)
  }
} finally {
  await browser.close()
  await server.close()
}
if (errors.length) {
  console.error('page errors', errors)
  process.exit(1)
}
