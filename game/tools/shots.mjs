// Screenshots of menu, run, orbit at 0/90/180/270 degrees and result, per tier and viewport.
// Usage: npm run build && node tools/shots.mjs [outDir] [tiers]   (default ../docs/v3, "lite,medium,max")
// Needs Playwright with Chromium (not a project dependency). Uses the ?debug hooks from src/debug.ts.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { preview } from 'vite'

const here = dirname(fileURLToPath(import.meta.url))
const out = resolve(process.argv[2] ?? join(here, '../../docs/v3'))
const tiers = (process.argv[3] ?? 'lite,medium,max').split(',')
const { chromium } = createRequire(import.meta.url)('playwright')
mkdirSync(out, { recursive: true })

const server = await preview({ root: join(here, '..'), preview: { port: 4317, strictPort: true }, logLevel: 'warn' })
const base = server.resolvedUrls.local[0]
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const viewports = [
  { name: 'phone', width: 390, height: 780 },
  { name: 'desktop', width: 1280, height: 720 },
]
mkdirSync(join(out, 'characters'), { recursive: true })
for (const tier of tiers)
  for (const role of ['runner', 'chaser']) {
    if (role === 'chaser' && tier !== 'medium') continue
    const page = await browser.newPage({ viewport: viewports[0], deviceScaleFactor: 2, locale: 'uk-UA' })
    page.on('pageerror', (e) => console.error(e.message))
    await page.goto(base + '?tier=' + tier + '&debug')
    await page.waitForFunction((t) => window.tagChain?.stats.tier === t, tier, { timeout: 60000 })
    const shot = async (name, options = {}) => {
      await page.evaluate(async (opts) => {
        Object.assign(window.tagChain, opts)
        for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
      }, options)
      await page.screenshot({ path: join(out, name + '.jpg'), quality: 80 })
    }
    if (role === 'runner') await shot(tier + '-menu')
    await page.evaluate((role) => {
      document.querySelector('#' + role).click()
    }, role)
    await page.waitForSelector('aside')
    await page.waitForFunction(() => window.tagChain.endurance !== null && window.tagChain.stats.tick > 0)
    await page.evaluate(() => (window.tagChain.paused = true))
    if (role === 'runner') {
      // Every route type of the current set, then (medium) the first view of each ordered type pair, looking
      // from 10 m before the boundary into the next section. Files go to routes/ and routes/transitions/.
      mkdirSync(join(out, 'routes', 'transitions'), { recursive: true })
      const names = []
      const seen = new Set()
      for (let i = 0; i < 90; i++) {
        const name = await page.evaluate(async (d) => {
          Object.assign(window.tagChain, { distance: d, angle: 0 })
          await new Promise(requestAnimationFrame)
          await new Promise(requestAnimationFrame)
          return window.tagChain.stats.section
        }, i * 108 + 26)
        names.push(name)
        if (seen.has(name)) continue
        seen.add(name)
        await shot('routes/' + tier + '-' + name, { distance: i * 108 + (name === 'crossing' ? 5 : 26) })
        if (name === 'turn' && tier === 'medium')
          for (const deg of [0, 90, 180, 270])
            await shot('bend-' + deg, { distance: i * 108 + 54, angle: (deg * Math.PI) / 180 })
        if (name === 'underpass' && tier === 'medium')
          for (const deg of [0, 180]) await shot('routes/underpass-orbit-' + deg, { distance: i * 108 + 40, angle: (deg * Math.PI) / 180 })
      }
      if (seen.size !== 7) throw Error('Missing segment type: ' + [...seen])
      if (tier === 'medium') {
        const pairs = new Set()
        for (let i = 1; i < names.length; i++) {
          const pair = names[i - 1] + '-to-' + names[i]
          if (pairs.has(pair)) continue
          pairs.add(pair)
          await shot('routes/transitions/' + pair, { distance: i * 108 - 10, angle: 0 })
        }
        console.log('transition pairs captured', pairs.size)
      }
      await page.evaluate(() => (window.tagChain.distance = null))
    }
    if (tier === 'medium')
      for (const pose of ['run', 'lean', 'stumble', 'fall', 'rise', 'stop', 'caught'])
        await shot('characters/' + role + '-' + pose, {
          distance: 14,
          pose,
          angle: ['fall', 'rise'].includes(pose) ? 1.9 : 2.78,
        })
    await page.close()
  }
await browser.close()
await server.close()
