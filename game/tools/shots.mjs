// Screenshots of menu, run, orbit at 0/90/180/270 degrees and result, per tier and viewport.
// Usage: npm run build && node tools/shots.mjs [outDir] [tiers] [feel|polish]   (default ../docs/v3, "lite,medium,max")
// With "polish" as the third argument it only plays one runner run per tier on a touch phone and captures menu,
// first hit, chaser within 2.6 m, the result screen and the screen after pressing Enter there (files feel/<tier>-*.jpg).
// With "feel" as the third argument only the route-feel set is captured (phone size, every tier): each place,
// its transitions, the crossing with cross traffic, the van before and after the doors open (both roles) and
// the background runners. Files go to <outDir>/<tier>-*.jpg and <outDir>/transitions/.
// With "look" as the third argument only the look reference set is captured: for each tier, at phone size
// 390x780 at 2x, the runner, the chaser, a crossing car, the van, the crowd and each of the seven places, from the
// first scripted chain (fixed seed) with the simulation held at tick 0 and the drawn tick fixed per shot. Files go to
// <outDir>/<tier>-<name>.jpg. Compare two such directories with tools/compare.mjs.
// Needs Playwright with Chromium (not a project dependency). Uses the ?debug hooks from src/debug.ts.
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { preview } from 'vite'

const here = dirname(fileURLToPath(import.meta.url))
const out = resolve(process.argv[2] ?? join(here, '../../docs/v3'))
const tiers = (process.argv[3] ?? 'lite,medium,max').split(',')
const feel = process.argv[4] === 'feel'
const polish = process.argv[4] === 'polish'
const look = process.argv[4] === 'look'
const { chromium } = createRequire(import.meta.url)('playwright')
mkdirSync(out, { recursive: true })

const server = await preview({ root: join(here, '..'), preview: { port: Number(process.env.PORT ?? 4317), strictPort: true }, logLevel: 'warn' })
const base = server.resolvedUrls.local[0]
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const viewports = [
  { name: 'phone', width: 390, height: 780 },
  { name: 'desktop', width: 1280, height: 720 },
]
if (!look) mkdirSync(join(out, 'characters'), { recursive: true })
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
for (const tier of look ? tiers : []) await lookSet(tier)
for (const tier of polish || look ? [] : tiers)
  for (const role of ['runner', 'chaser']) {
    if (role === 'chaser' && tier !== 'medium') continue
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

/**
 * Look reference set for one tier (see the usage line). The run is paused before it starts, so the state is the
 * seeded initial state and every shot pins distance, drawn tick, orbit angle and pose: same build, same pictures.
 */
async function lookSet(tier) {
  const open = async (role) => {
    const page = await browser.newPage({ viewport: viewports[0], deviceScaleFactor: 2, locale: 'en-GB' })
    page.on('pageerror', (e) => console.error(e.message))
    await page.goto(base + '?tier=' + tier + '&debug')
    await page.waitForFunction((t) => window.tagChain?.stats.tier === t, tier, { timeout: 60000 })
    await page.evaluate((role) => {
      window.tagChain.paused = true
      document.querySelector('#' + role).click()
    }, role)
    await page.waitForSelector('aside')
    await page.waitForFunction(() => window.tagChain.endurance !== null && window.tagChain.route)
    // HUD hints fade on the wall clock: stop CSS animations so every capture shows the same HUD.
    await page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important}' })
    return page
  }
  const shot = async (page, name, options) => {
    await page.evaluate(async (opts) => {
      Object.assign(window.tagChain, { angle: 0, tick: 600, pose: null, distance: null }, opts)
      for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
    }, options)
    // Route sheets load the first time a type is drawn: give them time, then draw again.
    await page.waitForTimeout(400)
    await page.evaluate(async () => {
      for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame)
    })
    await page.screenshot({ path: join(out, tier + '-' + name + '.jpg'), quality: 80 })
    console.log(tier + '-' + name)
  }
  const runner = await open('runner')
  const plan = await runner.evaluate(() => {
    const r = window.tagChain.route
    const first = {}
    let van, car, crowd
    for (let i = 1; i < 400; i++) {
      r.focus(i * 108)
      const s = r.at(i)
      first[s.type.id] ??= i
      if (!van && s.van) van = { z: s.van.z, open: s.van.open }
      const c = s.items.find((a) => a.vehicle)
      if (!car && s.type.id === 'crossing' && c && !s.van) car = { z: c.z, traffic: c.traffic }
      const people = s.items.filter((a) => a.obstacle.kind === 'pedestrian' || a.obstacle.kind === 'officer')
      if (!crowd && s.type.id === 'street' && people.length >= 2) crowd = { z: people[0].z }
    }
    r.focus(0)
    return { first, van, car, crowd }
  })
  if (Object.keys(plan.first).length !== 7) throw Error('Missing place: ' + Object.keys(plan.first))
  await shot(runner, 'runner', { distance: 14, pose: 'run', angle: 2.78 })
  if (plan.car) {
    const t = plan.car.traffic + 75 + 210 * Math.ceil((40 - plan.car.traffic) / 210)
    await shot(runner, 'car', { distance: plan.car.z - 14, tick: t - 30 })
  }
  if (plan.van) await shot(runner, 'van', { distance: plan.van.z - 10, tick: plan.van.open + 40 })
  if (plan.crowd) await shot(runner, 'crowd', { distance: plan.crowd.z - 5 })
  const local = { crossing: 3, underpass: 40, turn: 44, pavement: 20 }
  for (const name of ['street', 'pavement', 'turn', 'crossing', 'courtyard', 'park', 'underpass'])
    await shot(runner, 'place-' + name, { distance: plan.first[name] * 108 + (local[name] ?? 26) })
  await runner.close()
  const chaser = await open('chaser')
  await shot(chaser, 'chaser', { distance: 14, pose: 'run', angle: 2.78 })
  await chaser.close()
}
