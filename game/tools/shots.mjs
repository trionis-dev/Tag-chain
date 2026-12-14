// Screenshots of menu, run, orbit at 0/90/180/270 degrees and result, per tier and viewport.
// Usage: npm run build && node tools/shots.mjs [outDir] [tiers] [feel|polish]   (default ../docs/v3, "lite,medium,max")
// With "polish" as the third argument it only plays one runner run per tier on a touch phone and captures menu,
// first hit, chaser within 2.6 m, the result screen and the screen after pressing Enter there (files feel/<tier>-*.jpg).
// With "feel" as the third argument only the route-feel set is captured (phone size, every tier): each place,
// its transitions, the crossing with cross traffic, the van before and after the doors open (both roles) and
// the background runners. Files go to <outDir>/<tier>-*.jpg and <outDir>/transitions/.
// With "lookdev" as the third argument it captures the look-dev slice of the visual overhaul (?lookdev, phone size,
// every tier): the run camera, its orbit and a close view of each subject; files <outDir>/<tier>-slice-*.jpg, and
// the draw calls and triangles of each capture are printed.
// With "rules5" as the third argument only the gameplay v5 set is captured on a phone (files rules5/<tier>-*.jpg):
// a grandmother warning and stepping in front of the chaser (seen as the chaser and as the runner), and the
// 30 minute ending: the runner, driven by the debug autopilot with a large wallet for bribes, runs at a debug time
// scale of 300 (then 20, then 1 for the last 5 s), stops, turns to look back (camera held behind him), and the
// result screen.
// With "load" as the third argument it captures the triangle load ladder (?lookdev&load=, see the block below).
// Needs Playwright with Chromium (not a project dependency). Uses the ?debug hooks from src/debug.ts.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { preview } from 'vite'

const here = dirname(fileURLToPath(import.meta.url))
const out = resolve(process.argv[2] ?? join(here, '../../docs/v3'))
const tiers = (process.argv[3] ?? 'lite,medium,max').split(',')
// street captures the live chase after the tile fade, with both heroes visible.
const street = process.argv[4] === 'street'
const feel = process.argv[4] === 'feel'
const polish = process.argv[4] === 'polish'
const lookdev = process.argv[4] === 'lookdev'
const rules5 = process.argv[4] === 'rules5'
const { chromium } = createRequire(import.meta.url)('playwright')
mkdirSync(out, { recursive: true })

const server = await preview({ root: join(here, '..'), preview: { port: Number(process.env.PORT ?? 4317), strictPort: true }, logLevel: 'warn' })
const base = server.resolvedUrls.local[0]
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const viewports = [
  { name: 'phone', width: 390, height: 780 },
  { name: 'desktop', width: 1280, height: 720 },
]
if (lookdev) {
  // [file name, view, orbit angle in degrees, tick]
  // Medium captures every view; lite and max the six that show each subject once.
  const plan = [
    ['run', 'run', 0, 0, true],
    ['run-traffic', 'run', 0, 96],
    ['orbit-90', 'run', 90, 30],
    ['orbit-180', 'run', 180, 30, true],
    ['orbit-270', 'run', 270, 30],
    ['heroes', 'heroes', 0, 12, true],
    ['heroes-back', 'heroes', 150, 40],
    ['car', 'car', 0, 0, true],
    ['car-rear', 'car', 150, 0],
    ['van', 'van', 0, 150, true],
    ['van-rear', 'van', 250, 150],
    ['crowd', 'crowd', 0, 20, true],
    ['crowd-back', 'crowd', 170, 50],
  ]
  for (const tier of tiers) {
    const page = await browser.newPage({ viewport: viewports[0], deviceScaleFactor: 2, locale: 'en-GB' })
    page.on('pageerror', (e) => console.error(e.message))
    page.on('console', (m) => m.type() === 'error' && console.error(m.text()))
    await page.goto(base + '?lookdev&tier=' + tier + '&debug')
    await page.waitForFunction((t) => window.tagChain?.stats.section === 'lookdev' && window.tagChain.stats.tier === t, tier, { timeout: 90000 })
    console.log(tier, 'triangles per part', JSON.stringify(await page.evaluate(() => window.tagChain.stats.parts)))
    for (const [name, view, deg, tick, every] of plan) {
      if (tier !== 'medium' && !every) continue
      const stats = await page.evaluate(async (o) => {
        Object.assign(window.tagChain, o)
        for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame)
        return { calls: window.tagChain.stats.calls, triangles: window.tagChain.stats.triangles }
      }, { view, angle: (deg * Math.PI) / 180, tick })
      await page.screenshot({ path: join(out, tier + '-slice-' + name + '.jpg'), quality: 82, timeout: 180000 })
      console.log(tier, name, JSON.stringify(stats))
    }
    // Frame time of the run view on this renderer (headless software rendering at 2x: not a phone).
    const ms = await page.evaluate(async () => {
      Object.assign(window.tagChain, { view: 'run', angle: 0, tick: null })
      const f = window.tagChain.stats.frames
      for (let i = 0; i < 10; i++) await new Promise(requestAnimationFrame)
      f.length = 0
      for (let i = 0; i < 60; i++) await new Promise(requestAnimationFrame)
      const s = f.slice().sort((a, b) => a - b)
      return { median: s[s.length >> 1], p95: s[Math.floor(s.length * 0.95)] }
    })
    console.log(tier, 'SwiftShader at 2x, not a phone: frame ms', JSON.stringify(ms))
    await page.close()
  }
  await browser.close()
  await server.close()
  process.exit(0)
}
if (process.argv[4] === 'load') {
  // Triangle load ladder of the look-dev slice: run view per tier and load (fifth argument, default 45000,150000);
  // files <outDir>/<tier>-load-<n>.jpg; prints the plan, calls, triangles and SwiftShader frame ms (not a phone).
  for (const tier of tiers)
    for (const load of (process.argv[5] ?? '45000,150000').split(',')) {
      const page = await browser.newPage({ viewport: viewports[0], deviceScaleFactor: 2, locale: 'en-GB' })
      page.on('pageerror', (e) => console.error(e.message))
      await page.goto(base + '?lookdev&view=run&tier=' + tier + '&load=' + load + '&debug')
      await page.waitForFunction((t) => window.tagChain?.stats.section === 'lookdev' && window.tagChain.stats.tier === t, tier, { timeout: 90000 })
      const stats = await page.evaluate(async () => {
        Object.assign(window.tagChain, { view: 'run', angle: 0, tick: 0 })
        const f = window.tagChain.stats.frames
        for (let i = 0; i < 10; i++) await new Promise(requestAnimationFrame)
        f.length = 0
        for (let i = 0; i < 60; i++) await new Promise(requestAnimationFrame)
        await new Promise((r) => setTimeout(r, 600))
        await new Promise(requestAnimationFrame)
        const s = f.slice().sort((a, b) => a - b)
        const { calls, triangles, load } = window.tagChain.stats
        return { calls, triangles, load, median: s[s.length >> 1], p95: s[Math.floor(s.length * 0.95)] }
      })
      await page.screenshot({ path: join(out, tier + '-load-' + load + '.jpg'), quality: 82, timeout: 180000 })
      console.log(tier, 'load', load, JSON.stringify(stats), '(frame ms: SwiftShader at 2x, not a phone)')
      await page.close()
    }
  await browser.close()
  await server.close()
  process.exit(0)
}
mkdirSync(join(out, 'characters'), { recursive: true })
for (const tier of polish ? tiers : []) {
  const page = await browser.newPage({ viewport: viewports[0], deviceScaleFactor: 2, locale: 'uk-UA', hasTouch: true, isMobile: true })
  page.on('pageerror', (e) => console.error(e.message))
  await page.goto(base + '?tier=' + tier + '&debug')
  await page.waitForFunction((t) => window.tagChain?.stats.tier === t, tier, { timeout: 60000 })
  const frames = () => page.evaluate(async () => { for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame) })
  const shot = (name) => page.screenshot({ path: join(out, 'feel', tier + '-' + name + '.jpg'), quality: 80 })
  mkdirSync(join(out, 'feel'), { recursive: true })
  await frames()
  await shot('menu')
  await page.evaluate(() => document.querySelector('#runner').click())
  await page.waitForSelector('aside')
  // The runner never steers. Pause at the first hit, then when the chaser is within 2.6 m without a hit.
  await page.evaluate(() => {
    const gap = document.querySelector('#gap'), aside = document.querySelector('aside'), seen = (window.seen = {})
    const pause = (name) => !seen[name] && (seen[name] = window.tagChain.paused = true)
    new MutationObserver(() => aside.classList.contains('hit') && pause('hit')).observe(aside, { attributes: true })
    new MutationObserver(() => parseFloat(gap.textContent) < 2.6 && !aside.classList.contains('hit') && pause('danger'))
      .observe(gap, { childList: true, characterData: true, subtree: true })
  })
  for (const name of ['hit', 'danger']) {
    await page.evaluate(() => (window.tagChain.paused = false))
    await page.waitForFunction((n) => window.seen[n], name, { timeout: 120000 })
    await frames()
    await page.waitForTimeout(350)
    await shot(name)
  }
  await page.evaluate(() => Object.assign(window.tagChain, { paused: false, timeScale: 6 }))
  await page.waitForSelector('article h2', { timeout: 120000 })
  await page.waitForTimeout(400)
  await shot('result')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(1500)
  await shot('after-enter')
  await page.close()
}
for (const tier of rules5 ? tiers : []) await ending(tier)
for (const tier of polish || rules5 ? [] : tiers)
  for (const role of ['runner', 'chaser']) {
    if (role === 'chaser' && tier !== 'medium') continue
    if (street) {
      if (role === 'runner') await routeFeel(tier, 'chaser')
      continue
    }
    if (feel) {
      await routeFeel(tier, role)
      continue
    }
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

/** Route-feel captures for one tier and role (see the usage line). */
async function routeFeel(tier, role) {
  const page = await browser.newPage({ viewport: viewports[0], deviceScaleFactor: 2, locale: 'en-GB' })
  if (street) page.on('console', m => ['warning','error'].includes(m.type()) && console.log(m.text()))
  page.on('pageerror', (e) => console.error(e.message))
  await page.goto(base + '?tier=' + tier + '&debug')
  await page.waitForFunction((t) => window.tagChain?.stats.tier === t, tier, { timeout: 60000 })
  await page.evaluate((role) => document.querySelector('#' + role).click(), role)
  await page.waitForSelector('aside')
  await page.waitForFunction(() => window.tagChain.endurance !== null && window.tagChain.stats.tick > 0 && window.tagChain.route)
  await page.evaluate(() => (window.tagChain.paused = true))
  mkdirSync(join(out, 'transitions'), { recursive: true })
  const shot = async (name, options) => {
    await page.evaluate(async (opts) => {
      Object.assign(window.tagChain, { angle: 0, tick: null }, opts)
      for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
    }, options)
    await page.screenshot({ path: join(out, name + '.jpg'), quality: 80 })
    console.log(name)
  }
  // Section types, the first van of each kind and the first crossing car without a van, from the run's route.
  const plan = await page.evaluate(() => {
    const r = window.tagChain.route
    const types = []
    const vans = {}
    let crossing
    for (let i = 0; i < 400; i++) {
      r.focus(i * 108)
      const s = r.at(i)
      types.push(s.type.id)
      if (s.van && !vans[s.type.id]) vans[s.type.id] = { ...s.van, officers: s.van.officers.map((o) => ({ z: o.z, enter: o.enter })) }
      const car = s.items.find((a) => a.vehicle)
      if (!crossing && s.type.id === 'crossing' && car) crossing = { z: car.z, traffic: car.traffic }
    }
    r.focus(0)
    return { types, vans, crossing }
  })
  if (street) {
    await page.waitForFunction(() => window.tagChain.stats.heroes)
    const types = plan.types
    const seam = types.findIndex((kind, i) => i > 0 && types[i-1] === 'street' && ['park','courtyard','underpass','turn'].includes(kind))
    if (seam < 0 || !plan.crossing) throw Error('Missing street capture locations')
    for (const [name, distance] of [
      ['street-shade', types.indexOf('street') * 108 + 10],
      ['crossing-sun', plan.crossing.z - 6],
      ['seam', seam * 108 - 6],
    ]) {
      const stats = await page.evaluate(async d => {
        const hook = window.tagChain
        Object.assign(hook, { distance: d, angle: 0, tick: 20 })
        for (let i = 0; i < 15; i++) await new Promise(requestAnimationFrame)
        const { bakes, bakeMs, section, calls, triangles } = hook.stats
        return { bakes, bakeMs, section, calls, triangles }
      }, distance)
      console.log(tier, name, distance, stats)
      if (!stats.bakes) throw Error('No tile baked')
      await page.screenshot({ path: join(out, tier + '-' + name + '.jpg'), quality: 90 })
    }
    await page.close()
    return
  }
  if (role === 'runner') {
    const first = {}
    const local = { crossing: 3, underpass: 40, turn: 44, pavement: 20 }
    plan.types.slice(1, 120).forEach((name, i) => (first[name] ??= i + 1))
    for (const [name, i] of Object.entries(first)) await shot(tier + '-' + name, { distance: i * 108 + (local[name] ?? 26) })
    const u = first.underpass
    if (u !== undefined) {
      await shot(tier + '-underpass-stairs-down', { distance: u * 108 + 3 })
      await shot(tier + '-underpass-stairs-up', { distance: u * 108 + 101 })
    }
    // Transitions: medium every ordered pair met, the other tiers one entry and one exit per type.
    const pairs = new Set(),
      into = new Set(),
      from = new Set()
    for (let i = 1; i < 120; i++) {
      const a = plan.types[i - 1],
        b = plan.types[i],
        pair = a + '-to-' + b
      if (pairs.has(pair)) continue
      if (tier !== 'medium' && into.has(b) && from.has(a)) continue
      pairs.add(pair)
      into.add(b)
      from.add(a)
      await shot('transitions/' + tier + '-' + pair, { distance: i * 108 - 10 })
    }
    if (plan.crossing) {
      // The cross road's car in the middle lane, seen from 18 m before the zebra.
      const t = plan.crossing.traffic + 75 + 210 * Math.ceil((40 - plan.crossing.traffic) / 210)
      await shot(tier + '-crossing-traffic', { distance: plan.crossing.z - 18, tick: t })
      await shot(tier + '-crossing-traffic-side', { distance: plan.crossing.z - 18, tick: t - 50 })
    }
  }
  for (const [kind, v] of Object.entries(plan.vans)) {
    if (role === 'chaser' && kind !== 'crossing') continue
    const prefix = tier + (role === 'chaser' ? '-chaser' : '') + '-van-' + kind
    await shot(prefix + '-1-rolling', { distance: v.z - 30, tick: Math.round((v.roll + v.stop) / 2) })
    await shot(prefix + '-2-stopped', { distance: v.z - 20, tick: v.stop + 20 })
    await shot(prefix + '-3-doors-open', { distance: v.z - 16, tick: v.open + 40 })
    await shot(prefix + '-4-runners-flee', { distance: v.z - 12, tick: v.open + 110 })
    const last = v.officers[v.officers.length - 1]
    await shot(prefix + '-5-posted', { distance: v.z + 4, tick: last.enter + 30 })
  }
  await page.close()
}

/** Gameplay v5 captures for one tier (see the usage line). */
async function ending(tier) {
  mkdirSync(join(out, 'rules5'), { recursive: true })
  const open = async (role, setup) => {
    const page = await browser.newPage({ viewport: viewports[0], deviceScaleFactor: 2, locale: 'uk-UA' })
    page.on('pageerror', (e) => console.error(e.message))
    await page.goto(base + '?tier=' + tier + '&debug')
    await page.waitForFunction((t) => window.tagChain?.stats.tier === t, tier, { timeout: 60000 })
    await page.evaluate(setup ?? (() => {}))
    await page.evaluate((role) => document.querySelector('#' + role).click(), role)
    await page.waitForSelector('aside')
    await page.waitForFunction(() => window.tagChain.route && window.tagChain.stats.tick > 0)
    return page
  }
  const shot = async (page, name, options) => {
    if (options)
      await page.evaluate(async (opts) => {
        Object.assign(window.tagChain, { angle: 0, tick: null }, opts)
        for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
      }, options)
    await page.screenshot({ path: join(out, 'rules5', tier + '-' + name + '.jpg'), quality: 80 })
    console.log('rules5/' + tier + '-' + name)
  }
  for (const role of ['chaser', 'runner']) {
    const page = await open(role)
    await page.evaluate(() => (window.tagChain.paused = true))
    // First grandmother against the chaser on this run's route, on a section without a van.
    const g = await page.evaluate(() => {
      const r = window.tagChain.route
      for (let i = 2; i < 200; i++) {
        r.focus(i * 108)
        const item = r.at(i).items.find((a) => a.against === 'chaser')
        if (item) {
          r.focus(0)
          return { z: item.z, tick: item.moves[0].tick }
        }
      }
    })
    // The local player's own distance: the chaser 8 m before her, the runner just past her (she faces the chaser).
    const d = role === 'chaser' ? g.z - 8 : g.z + 2
    await shot(page, role + '-grandmother-1-warning', { distance: d, tick: g.tick - 12 })
    await shot(page, role + '-grandmother-2-stepped-in', { distance: d, tick: g.tick + 30 })
    if (role === 'chaser') await shot(page, role + '-grandmother-3-orbit', { distance: d, tick: g.tick + 30, angle: 1.2 })
    await page.close()
  }
  const page = await open('runner', () => {
    localStorage.setItem('tag-chain.wallet.v2', String(1e12))
    window.tagChain.auto = true
  })
  for (const [scale, until] of [[300, 105000], [20, 107700]]) {
    await page.evaluate((s) => (window.tagChain.timeScale = s), scale)
    await page.waitForFunction((t) => window.tagChain.stats.tick >= t || document.querySelector('article'), until, { timeout: 600000, polling: 100 })
  }
  await page.evaluate(() => (window.tagChain.timeScale = 1))
  await page.waitForFunction(() => document.querySelector('output')?.textContent === 'Вітаю, нарешті відірвався' || document.querySelector('article'), null, { timeout: 120000, polling: 50 })
  console.log('ended at tick', await page.evaluate(() => window.tagChain.stats.tick))
  // Hold the camera behind the runner (the chaser's side) so his turn towards the chaser reads.
  await page.evaluate(() => (window.tagChain.angle = 0))
  await page.waitForTimeout(700)
  await shot(page, 'ending-1-look-back')
  await page.waitForSelector('article h2', { timeout: 60000 })
  await page.waitForTimeout(400)
  await shot(page, 'ending-2-result')
  await page.close()
}
