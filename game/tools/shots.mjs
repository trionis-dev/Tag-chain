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
// With "light" as the third argument it captures every route type with the street lighting tiles (phone size,
// runner after the heroes and traffic load): files <outDir>/<tier>-<type>[-view].jpg, calls and triangles printed.
// With "crowd" as the third argument it captures the near street crowd on a phone (chaser run, every tier given):
// files <outDir>/<tier>-<name>.jpg for each [name, distance, tick, angle] of the default plan below or of a JSON
// list given as the fourth argument; it waits for the warmed crowd batch and the heroes before the first capture.
// With "rules6" as the third argument only the gameplay v6 set is captured on a phone, into <outDir> (files
// <tier>-*.jpg): a rules 6 crossing with a car from each side in the lanes at once, and a grandmother or woman
// warning and then standing in the chaser's lane ahead of him (and the same person seen by the runner).
// With "load" as the third argument it captures the triangle load ladder (?lookdev&load=, see the block below).
// With "scenery" as the third argument it captures the scenery props on a phone (files <outDir>/<tier>-*.jpg): a
// crossing with its corners from the pavement and from the zebra, the park entrance and the pavement's shop fronts,
// and prints the calls and triangles of each view.
// With "underground" as the third argument it captures the underground variants (arcade, underpass-turn, concourse)
// on a phone through the capture-only route override (debug.preview): the approach from the street, the stairs down,
// the middle (or the bend) and the way out per type; files <outDir>/<tier>-<type>-<view>.jpg, calls and triangles printed.
// With "city6" as the third argument it captures the city-6 content on a phone (files <outDir>/<tier>-*.jpg) from the
// run's own route, no override: each type with stairs entered from the street (approach, stairs down, middle, stairs
// up), the first van ambush with the rules 6 timing (runner at his nominal distance for each tick), and on max two
// crossing frames over the eight-car cap where a far cross car in the portrait view angle is not drawn.
// With "ux" as the third argument it captures the touch UX set (docs/visual/ux, first tier given): menu settings,
// first-run hints of both roles in English and Ukrainian, the HUD, the result and one tap on Retry, on a tall
// 412 x 892 phone with emulated safe-area insets and on 390 x 780 (see the block below).
// With "loading" as the third argument it captures the loading screens before the menu and before a run on a phone
// (files <outDir>/<tier>-menu.jpg, <tier>-run.jpg, max-menu-uk.jpg; each held at a step by delaying a file) and prints each loading screen's step times and
// whether the first 120 run frames add a shader program or a texture (see the block below).
// With "perf" as the third argument it captures the ?perf overlay on a touch phone (files <outDir>/<tier>-perf-menu.jpg,
// <tier>-perf-run.jpg 8 s into a runner run, <tier>-perf-result.jpg with the summary panel) and prints the
// summary text. Frame numbers in it are headless software rendering (SwiftShader), not a phone.
// With "daytime" as the third argument it captures the time of day and weather (docs/visual/daytime) on a phone, runner
// run after the heroes and traffic load: the same street view at minutes 0, 10, 20 and 28 in clear weather (every tier
// given; lite is one row), and on medium and max also overcast and haze at minute 10, an underpass exit at dusk and a
// crossing with traffic at night. Files <outDir>/<tier>-<name>.jpg; prints calls, triangles, live textures, shader
// programs and the mean luma (0..255) of the lower half of each capture (the road). Uses debug.minute/weather.
// With "metro" as the third argument it captures the city-8 metro run on a phone through the playtest address
// (?debug&set=city-8&metro: the set's own route, a seed whose descent comes a few seconds after the stage start, no
// override): approach, escalator down, station, tunnel, escalator up and the exit (files <outDir>/<tier>-metro-*.jpg),
// the station and the tunnel at minutes 0 and 28 (not saved; mean luma and a hash of each capture printed), and the calls, triangles, live
// textures and shader programs at five points of every metro section (entry to exit), with the peak per section.
// With "style" as the third argument it captures the visual styles side by side (docs/visual/comic) on a phone, city-8 metro
// run: street, crossing, park, metro station, tunnel and a sprint, each at the same distance and tick in classic and in
// comic; files <outDir>/<tier>-<view>-<style>.jpg. Prints calls, triangles, live geometries, textures and programs.
// With "extras" as the third argument it captures the street extras of city-16 (docs/street-extras, docs/first-seconds) on a phone: the first
// cash trail, road works, scooter and courtyard car with cash of the opponent's seed (the first three on a street or pavement), from 18 m and close by, files
// <outDir>/<tier>-<name>.jpg, calls and triangles printed; the fourth argument is the style (default classic).
// With "lviv" as the third argument it captures Lviv's streets (docs/lviv) on a phone: the menu with the city chosen, then
// views of a runner run at [name, distance, orbit angle, minute] of the default plan below or of a JSON list given as the
// fourth argument, in the style given as the fifth; files <outDir>/<tier>-<name>.jpg, calls and triangles printed (VIEW=desktop: a wide window, closer to the landmarks).
// Needs Playwright with Chromium (not a project dependency). Uses the ?debug hooks from src/debug.ts.
import { createRequire } from 'node:module'
import { createHash } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createServer, preview } from 'vite'

const here = dirname(fileURLToPath(import.meta.url))
const out = resolve(process.argv[2] ?? join(here, '../../docs/v3'))
const tiers = (process.argv[3] ?? 'lite,medium,max').split(',')
// street captures the live chase after the tile fade, with both heroes visible.
const vehicles = process.argv[4] === 'vehicles'
// light captures each route type's sun and shade on medium and max (see routeFeel).
const light = process.argv[4] === 'light'
const crowdShots = process.argv[4] === 'crowd'
/** Near crowd captures on the seed-56 chaser run: [file name, distance, tick, orbit angle, only this tier]. The
 * boundary pairs put the waiting officer at 378 m just outside and just inside the near range (14 m, Max 25 m). */
const crowdPlan = [
  ['officer', 370, 1500, 0.12],
  ['officer-close', 374.5, 1500, 0.35],
  ['boundary-far', 363.8, 1500, 0, 'medium'],
  ['boundary-near', 364.2, 1500, 0, 'medium'],
  ['boundary-far', 352.8, 1500, 0, 'max'],
  ['boundary-near', 353.2, 1500, 0, 'max'],
  ['grandmother', 407.4, 2188, 0.48],
  ['pavement', 1104, 100, 5.74],
  ['jogger', 1104, 382, 5.74],
]
const street = vehicles || light || crowdShots || process.argv[4] === 'street'
const feel = process.argv[4] === 'feel'
const polish = process.argv[4] === 'polish'
const lookdev = process.argv[4] === 'lookdev'
const rules5 = process.argv[4] === 'rules5'
const sceneryShots = process.argv[4] === 'scenery'
const rules6 = process.argv[4] === 'rules6'
const city6Shots = process.argv[4] === 'city6'
const { chromium } = createRequire(import.meta.url)('playwright')
mkdirSync(out, { recursive: true })

const server = await preview({ root: join(here, '..'), preview: { port: Number(process.env.PORT ?? 4317), strictPort: true }, logLevel: 'warn' })
const base = server.resolvedUrls.local[0]
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const viewports = [
  { name: 'phone', width: 390, height: 780 },
  { name: 'desktop', width: 1280, height: 720 },
]
// perf-opt: lossless parity captures, including a redraw at the same tick on a high-refresh display.
const parity = process.argv[4] === 'perf-opt'
if (parity || process.argv[4] === 'chase-fx') {
  // Exercise the real renderer and simulation without the result screen covering the final catch frame.
  // Seed 4, full starting meter, one sprint, then hands off. Render the lead-in to each event at 60 Hz.
  const dev = await createServer({ root: join(here, '..'), server: { host: '127.0.0.1' }, logLevel: 'warn' })
  await dev.listen()
  try {
    for (const tier of tiers) {
      const viewport = viewports[parity && process.argv[5] === 'desktop' ? 1 : 0]
      const page = await browser.newPage({ viewport })
      page.on('pageerror', e => console.error(e.message))
      await page.route('**/?debug', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><main></main>' }))
      await page.goto(dev.resolvedUrls.local[0] + '?debug')
      await page.evaluate(async tier => {
        const get = name => import(new URL('src/' + name, location.href).href)
        await get('style.css')
        const { render } = await get('render.ts')
        const { create, load } = await get('recordings.ts')
        const { Route } = await get('routes.ts')
        const { initial, step } = await get('simulation.ts')
        const { loadLooks } = await get('photo.ts')
        const { runSteps } = await get('loading.ts')
        await get('visual/particles.ts')
        const route = new Route(4, 'city-9')
        const runner = load(create('runner')), chaser = load(create('chaser'))
        const looks = await loadLooks(runner.theme.id)
        if (tier === 'max') await looks.street.extras?.()
        const view = render({runner, chaser}, route, runner.theme, tier, looks)
        let state = initial()
        state.runner.dashE = route.dash.max
        const ready = await runSteps(view.steps({ state, role: 'runner' }), () => {})
        if (!ready.ok) throw Error(ready.failed)
        window.redraw = () => {
          const gl = document.querySelector('canvas').getContext('webgl2')
          const draw = gl.drawElements
          let calls = 0, triangles = 0
          gl.drawElements = function (mode, count, type, offset) {
            if (gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING)) {
              calls++
              triangles += count / 3
            }
            draw.call(gl, mode, count, type, offset)
          }
          try {
            view.frame(state, 'runner', 0)
          } finally {
            gl.drawElements = draw
          }
          return { calls, triangles }
        }
        window.advanceTo = (end, angle) => {
          window.tagChain.angle = angle
          while (state.tick < end) {
            if (state.result) throw Error('Run ended before capture')
            route.focus(state.runner.z)
            state = step(state, route, {runner: state.tick ? [] : ['S'], chaser: []}).state
            if (state.tick > end - 24) view.frame(state, 'runner', 1 / 60)
          }
          const { calls, triangles } = window.tagChain.stats
          return [state.tick, state.runner.dashT, state.runner.hit, state.runner.wallet, state.result, calls, triangles]
        }
      }, tier)
      for (const [name, tick, angle] of [['dash',24,0.65],['speed',48,0],['dust',250,0.4],['cash',746,0.4],['catch',1258,0]]) {
        const stats = await page.evaluate(([t,a]) => window.advanceTo(t,a), [tick,angle])
        console.log(tier, name, ...stats)
        if (parity) {
          const id = [viewport.name, tier, name].join('-')
          await page.screenshot({ path: join(out, id + '.png') })
          console.log(id, 'repeat offscreen', await page.evaluate(() => window.redraw()))
          await page.screenshot({ path: join(out, id + '-repeat.png') })
        } else await page.screenshot({path:join(out, tier + '-' + name + '.jpg'), quality:92})
      }
      await page.close()
    }
  } finally {
    await dev.close()
    await browser.close()
    await server.close()
  }
  process.exit(0)
}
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
if (process.argv[4] === 'daytime') {
  const sharp = (await import('sharp')).default
  for (const tier of tiers) {
    const page = await browser.newPage({ viewport: viewports[0], deviceScaleFactor: 2, locale: 'en-GB' })
    page.on('pageerror', (e) => console.error(e.message))
    await page.goto(base + '?tier=' + tier + '&debug')
    await page.waitForFunction((t) => window.tagChain?.stats.tier === t, tier, { timeout: 60000 })
    await page.evaluate(() => document.querySelector('#runner').click())
    await page.waitForSelector('aside')
    await page.waitForFunction(() => window.tagChain.endurance !== null && window.tagChain.stats.tick > 0 && window.tagChain.route)
    await page.evaluate(() => (window.tagChain.paused = true))
    if (tier !== 'lite') await page.waitForFunction(() => window.tagChain.stats.heroes && window.tagChain.stats.traffic, null, { timeout: 180000 })
    const plan = await page.evaluate(() => {
      const r = window.tagChain.route
      const first = {}
      let crossing
      for (let i = 1; i < 200; i++) {
        r.focus(i * 108)
        const s = r.at(i)
        first[s.type.id] ??= i
        const car = s.items.find((a) => a.vehicle || a.flow)
        if (!crossing && s.type.id === 'crossing' && car) crossing = { z: car.z }
      }
      r.focus(0)
      return { first, crossing }
    })
    const street = plan.first.street * 108 + 10
    const views = [
      ['m00-clear', street, 20, 0, 'clear'],
      ['m10-clear', street, 20, 10, 'clear'],
      ['m20-clear', street, 20, 20, 'clear'],
      ['m28-clear', street, 20, 28, 'clear'],
    ]
    if (tier !== 'lite') {
      views.push(['m10-overcast', street, 20, 10, 'overcast'], ['m10-haze', street, 20, 10, 'haze'])
      const under = ['underpass', 'underpass-turn', 'arcade', 'concourse'].find((k) => plan.first[k])
      if (under) views.push(['m20-underpass-exit', plan.first[under] * 108 + 100, 20, 20, 'clear'])
      if (plan.crossing) {
        // The tick with the most cross traffic in view (most triangles) within the first 20 s.
        const busy = await page.evaluate(async (z) => {
          const hook = window.tagChain
          let best = [0, 0]
          for (let tick = 0; tick < 1200; tick += 10) {
            Object.assign(hook, { distance: z, tick, angle: -0.25 })
            await new Promise(requestAnimationFrame)
            await new Promise(requestAnimationFrame)
            if (hook.stats.triangles > best[1]) best = [tick, hook.stats.triangles]
          }
          return best[0]
        }, plan.crossing.z - 4)
        views.push(['m28-crossing', plan.crossing.z - 4, busy, 28, 'clear', -0.25])
      }
    }
    for (const [name, distance, tick, minute, weather, angle = 0] of views) {
      const stats = await page.evaluate(async (o) => {
        Object.assign(window.tagChain, o)
        for (let i = 0; i < 24; i++) await new Promise(requestAnimationFrame)
        const { calls, triangles, textures, programs, section } = window.tagChain.stats
        return { section, calls, triangles, textures, programs }
      }, { distance, tick, minute, weather, angle })
      const file = join(out, tier + '-' + name + '.jpg')
      const shot = await page.screenshot({ path: file, quality: 84 })
      const { data, info } = await sharp(shot).greyscale().raw().toBuffer({ resolveWithObject: true })
      let sum = 0
      const from = Math.floor(info.height / 2) * info.width
      for (let i = from; i < data.length; i++) sum += data[i]
      console.log(tier, name, JSON.stringify({ ...stats, roadLuma: Math.round(sum / (data.length - from)) }))
    }
    await page.close()
  }
  await browser.close()
  await server.close()
  process.exit(0)
}
if (process.argv[4] === 'ux') {
  // UX quick wins on touch phones (docs/visual/ux): a Pixel-6-Pro-like tall viewport (412 x 892, safe-area insets
  // emulated: 36 px top for the status bar and camera hole, 24 px bottom for the gesture bar) and the 390 x 780 phone
  // without insets. Per page: the menu with the settings, the first-run hints of the role (a real touch flick
  // dismisses the control hint), the HUD after the hints, the result screen and one tap on Retry (the loading screen).
  // Prints tap targets under 44 CSS px and fixed UI inside the insets.
  const tall = { name: 'tall', width: 412, height: 892, insets: { top: 36, bottom: 24 } }
  const plan = [
    [tall, 'en-GB', 'runner', true],
    [tall, 'en-GB', 'chaser'],
    [tall, 'uk-UA', 'runner'],
    [tall, 'uk-UA', 'chaser', true],
    [viewports[0], 'en-GB', 'runner', true],
    [viewports[0], 'uk-UA', 'chaser'],
  ]
  const audit = (page, what, insets = {}) =>
    page.evaluate(
      ([what, insets]) => {
        const bad = []
        for (const el of document.querySelectorAll('main button, main label, main select')) {
          const r = el.getBoundingClientRect()
          if (!r.width) continue
          if (r.height < 44 || r.width < 44) bad.push(`${el.id || el.tagName.toLowerCase()} ${Math.round(r.width)}x${Math.round(r.height)}`)
          if (r.top < (insets.top ?? 0) || r.bottom > innerHeight - (insets.bottom ?? 0)) bad.push(`${el.id || el.tagName} in inset`)
        }
        for (const el of document.querySelectorAll('aside, header, #sound, small, #hint')) {
          const r = el.getBoundingClientRect()
          if (r.width && (r.top < (insets.top ?? 0) || r.bottom > innerHeight - (insets.bottom ?? 0))) bad.push(`${el.id || el.tagName} in inset`)
        }
        return `${what}: ${bad.length ? bad.join(', ') : 'all targets >= 44 px, none in the insets'}`
      },
      [what, insets],
    )
  for (const [vp, locale, role, full] of plan) {
    const tier = tiers[0]
    const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 2, locale, hasTouch: true, isMobile: true })
    page.on('pageerror', (e) => console.error(e.message))
    const cdp = await page.context().newCDPSession(page)
    if (vp.insets) await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: vp.insets })
    const name = (n) => join(out, `${vp.name}-${locale.slice(0, 2)}-${n}.jpg`)
    const shot = (n) => page.screenshot({ path: name(n), quality: 82 })
    const frames = () => page.evaluate(async () => { for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame) })
    await page.goto(base + '?tier=' + tier + '&debug')
    await page.waitForSelector('#' + role, { timeout: 120000 })
    await page.waitForTimeout(500)
    if (role === 'runner') await shot('menu')
    console.log(await audit(page, `${vp.name} ${locale} menu`, vp.insets))
    await page.tap('#' + role)
    await page.waitForSelector('#hint', { timeout: 120000 })
    await page.evaluate(() => (window.tagChain.paused = true))
    await frames()
    await shot(role + '-hint-1')
    // A short flick (16 px in 80 ms, under the 22 px swipe threshold) through CDP touch events: it must count.
    const before = await page.textContent('#hint')
    const x = vp.width / 2, y = vp.height * 0.6
    // Explicit timestamps 40 ms apart: software rendering would otherwise space the events by its slow frames.
    const t0 = Date.now() / 1000
    const touch = (type, px, i) =>
      cdp.send('Input.dispatchTouchEvent', { type, timestamp: t0 + i * 0.04, touchPoints: type === 'touchEnd' ? [] : [{ x: px, y }] })
    await touch('touchStart', x, 0)
    await touch('touchMove', x + 8, 1)
    await touch('touchMove', x + 16, 2)
    await touch('touchEnd', 0, 3)
    await frames()
    const after = await page.textContent('#hint')
    console.log(`${vp.name} ${locale} ${role} flick 16 px: hint ${before === after ? 'NOT dismissed' : 'dismissed'} ("${before}" -> "${after}")`)
    await shot(role + '-hint-2')
    if (!full) {
      await page.close()
      continue
    }
    await page.evaluate(() => (window.tagChain.paused = false))
    await page.waitForSelector('#hint', { state: 'detached', timeout: 60000 })
    await page.waitForTimeout(600)
    await page.evaluate(() => (window.tagChain.paused = true))
    await frames()
    await shot(role + '-hud')
    console.log(await audit(page, `${vp.name} ${locale} hud`, vp.insets))
    await page.evaluate(() => Object.assign(window.tagChain, { paused: false, timeScale: 40 }))
    await page.waitForSelector('article h2', { timeout: 180000 })
    await page.waitForTimeout(500)
    await shot(role + '-result')
    console.log(await audit(page, `${vp.name} ${locale} result`, vp.insets))
    const r = await page.evaluate(() => {
      const b = document.querySelector('#retry').getBoundingClientRect()
      return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: innerHeight }
    })
    console.log(`${vp.name} ${locale} retry button ${r.top}-${r.bottom} of ${r.height} px (lower half: ${r.top > r.height / 2})`)
    await page.tap('#retry')
    await page.waitForSelector('article.loading', { timeout: 10000 })
    await shot(role + '-retry-loading')
    await page.waitForSelector('aside', { timeout: 120000 })
    console.log(`${vp.name} ${locale} one tap on Retry started a ${role} run; hints shown again: ${(await page.$('#hint')) !== null}`)
    await page.close()
  }
  // Landscape phone and tablet: the menu must still fit (no capture of a run).
  for (const vp of [{ name: 'landscape', width: 892, height: 412 }, { name: 'tablet', width: 820, height: 1180 }]) {
    const page = await browser.newPage({ viewport: vp, deviceScaleFactor: 2, locale: 'en-GB', hasTouch: true, isMobile: true })
    page.on('pageerror', (e) => console.error(e.message))
    await page.goto(base + '?tier=' + tiers[0] + '&debug')
    await page.waitForSelector('#runner', { timeout: 120000 })
    await page.waitForTimeout(500)
    await page.screenshot({ path: join(out, vp.name + '-en-menu.jpg'), quality: 82 })
    console.log(await audit(page, vp.name + ' menu'))
    console.log(vp.name, 'menu fits:', await page.evaluate(() => document.querySelector('footer').getBoundingClientRect().top >= 0))
    await page.close()
  }
  await browser.close()
  await server.close()
  process.exit(0)
}
if (process.argv[4] === 'loading') {
  // Loading screens on a phone (docs/visual/loading): files <outDir>/<tier>-menu.jpg (before the menu, held at the
  // heroes step by delaying one hero file) and <tier>-run.jpg (before the run, held at the music step by delaying the
  // music files); <tier>-menu-uk.jpg in Ukrainian. A second, undelayed page load prints each loading screen's step
  // times (debug.loaded) and checks that the first 120 run frames add no shader program and no texture.
  const hold = async (page, pattern) => {
    let release
    const gate = new Promise((r) => (release = r))
    await page.route(pattern, async (route) => {
      await gate
      await route.continue().catch(() => {})
    })
    return () => release()
  }
  const shot = async (page, name, step) => {
    await page.waitForFunction((s) => document.querySelector('.loading .step')?.textContent === s, step, { timeout: 60000 })
    await page.waitForTimeout(300)
    await page.screenshot({ path: join(out, name + '.jpg'), quality: 84 })
    console.log(name, await page.evaluate(() => document.querySelector('.loading').innerText.replace(/\s+/g, ' ')))
  }
  for (const tier of tiers) {
    for (const locale of tier === 'max' ? ['en-GB', 'uk-UA'] : ['en-GB']) {
      const uk = locale === 'uk-UA'
      const page = await browser.newPage({ viewport: viewports[0], deviceScaleFactor: 2, locale })
      page.on('pageerror', (e) => console.error(e.message))
      // The menu no longer downloads street photos. Hold a hero to expose its first-paint cutout.
      const before = await hold(page, '**/mh-chaser-*.bin')
      await page.goto(base + '?tier=' + tier + '&debug')
      if (tier !== 'lite') {
        await page.waitForFunction(() => [...document.querySelectorAll('.cast img')].filter(i => i.naturalWidth).length === 2)
        await page.screenshot({ path: join(out, tier + '-menu' + (uk ? '-uk' : '') + '.jpg'), quality: 84 })
      }
      before()
      await page.waitForSelector('.cast img', { state: 'detached', timeout: 120000 })
      await page.waitForSelector('#runner', { timeout: 120000 })
      if (!uk) {
        const sheets = tier === 'medium'
        const release = await hold(page, sheets ? '**/shops-*.webp' : '**/*.mid')
        await page.evaluate(() => document.querySelector('#runner').click())
        await shot(page, tier + '-run', sheets ? 'Courtyards, park and underpasses' : 'Music')
        release()
        await page.waitForSelector('aside', { timeout: 120000 })
      }
      await page.close()
    }
    const page = await browser.newPage({ viewport: viewports[0], deviceScaleFactor: 2, locale: 'en-GB' })
    page.on('pageerror', (e) => console.error(e.message))
    await page.goto(base + '?tier=' + tier + '&debug')
    await page.waitForSelector('#runner', { timeout: 120000 })
    await page.waitForSelector('.cast img', { state: 'detached', timeout: 120000 })
    const menu = await page.evaluate(() => window.tagChain.loaded)
    await page.evaluate(() => document.querySelector('#runner').click())
    await page.waitForSelector('aside', { timeout: 120000 })
    const run = await page.evaluate(() => window.tagChain.loaded)
    const first = await page.evaluate(async () => {
      const d = window.tagChain
      let programs = 0,
        textures = 0
      for (let i = 0; i < 120; i++) {
        await new Promise(requestAnimationFrame)
        programs = Math.max(programs, d.stats.programs)
        textures = Math.max(textures, d.stats.textures)
      }
      return { warm: d.warm, programs, textures }
    })
    console.log(tier, 'SwiftShader, not a phone: loading ms', JSON.stringify({ menu, run }))
    console.log(tier, 'first 120 run frames', JSON.stringify(first), first.programs === first.warm.programs && first.textures === first.warm.textures ? 'nothing new' : 'NEW PROGRAMS OR TEXTURES')
    await page.close()
  }
  await browser.close()
  await server.close()
  process.exit(0)
}
if (process.argv[4] === 'dash') {
  // Rules 9 HUD (docs/design/action-rules.md): a city-9 runner run on the autopilot at 4x time, the dash meter ring after about 40 s.
  const page = await browser.newPage({ viewport: viewports[0], deviceScaleFactor: 1, locale: 'en-GB', hasTouch: true, isMobile: true })
  page.on('pageerror', (e) => console.error(e.message))
  await page.addInitScript(() => localStorage.setItem('tag-chain.hints', 'runner,chaser'))
  await page.goto(base + '?tier=' + tiers[0] + '&debug&set=city-9')
  await page.waitForSelector('#runner', { timeout: 120000 })
  await page.evaluate(() => document.querySelector('#runner').click())
  await page.waitForSelector('#dash', { timeout: 120000 })
  await page.evaluate(() => Object.assign(window.tagChain, { auto: true, timeScale: 4 }))
  await page.waitForFunction(() => window.tagChain.stats.tick >= 2400 || document.querySelector('article'), null, { timeout: 300000 })
  await page.evaluate(() => (window.tagChain.paused = true))
  await page.waitForTimeout(300)
  await page.screenshot({ path: join(out, tiers[0] + '-dash-hud.jpg'), quality: 70 })
  console.log(tiers[0], 'tick', await page.evaluate(() => window.tagChain.stats.tick), 'hud', await page.evaluate(() => document.querySelector('#dash').outerHTML))
  await browser.close()
  await server.close()
  process.exit(0)
}
if (process.argv[4] === 'daily') {
  // Daily run button (docs/design/action-rules.md) on a 390 x 780 phone: the menu with a stored streak, then the button pressed.
  const page = await browser.newPage({ viewport: viewports[0], deviceScaleFactor: 1, locale: 'en-GB', hasTouch: true, isMobile: true })
  page.on('pageerror', (e) => console.error(e.message))
  await page.addInitScript(() => {
    const d = new Date(Date.now() - 864e5), p = (n) => String(n).padStart(2, '0')
    localStorage.setItem('tag-chain.daily.v1', JSON.stringify({ last: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`, streak: 3, best: 5 }))
  })
  await page.goto(base + '?tier=' + tiers[0])
  await page.waitForSelector('#daily', { timeout: 120000 })
  await page.waitForTimeout(500)
  await page.screenshot({ path: join(out, tiers[0] + '-daily-menu.jpg'), quality: 70 })
  await page.evaluate(() => document.querySelector('#daily').click())
  await page.screenshot({ path: join(out, tiers[0] + '-daily-pressed.jpg'), quality: 70 })
  console.log(tiers[0], await page.evaluate(() => document.querySelector('#daily').outerHTML))
  await browser.close()
  await server.close()
  process.exit(0)
}
if (process.argv[4] === 'perf') {
  for (const tier of tiers) {
    const page = await browser.newPage({ viewport: viewports[0], deviceScaleFactor: 2, locale: 'en-GB', hasTouch: true, isMobile: true })
    page.on('pageerror', (e) => console.error(e.message))
    await page.goto(base + '?perf=1&tier=' + tier + '&debug')
    await page.waitForSelector('#runner', { timeout: 120000 })
    await page.waitForTimeout(4000)
    await page.screenshot({ path: join(out, tier + '-perf-menu.jpg'), quality: 84 })
    // The runner never steers: 8 s into the run (before the catch), then at 6x time until caught.
    await page.evaluate(() => document.querySelector('#runner').click())
    await page.waitForSelector('aside', { timeout: 120000 })
    await page.waitForTimeout(8000)
    await page.screenshot({ path: join(out, tier + '-perf-run.jpg'), quality: 84 })
    console.log(tier, 'live overlay:', await page.evaluate(() => document.querySelector('#perf').textContent))
    await page.evaluate(() => (window.tagChain.timeScale = 6))
    await page.waitForSelector('#perf-sum', { timeout: 300000 })
    await page.waitForTimeout(600)
    await page.screenshot({ path: join(out, tier + '-perf-result.jpg'), quality: 84 })
    console.log(tier, 'summary (SwiftShader, not a phone):\n' + (await page.evaluate(() => document.querySelector('#perf-sum pre').textContent)))
    await page.close()
  }
  await browser.close()
  await server.close()
  process.exit(0)
}
if (process.argv[4] === 'metro') {
  const sharp = (await import('sharp')).default
  const luma = async (shot) => {
    const { data } = await sharp(shot).greyscale().raw().toBuffer({ resolveWithObject: true })
    let sum = 0
    for (let i = 0; i < data.length; i++) sum += data[i]
    return Math.round((10 * sum) / data.length) / 10
  }
  for (const tier of tiers) {
    const page = await browser.newPage({ viewport: viewports[0], deviceScaleFactor: 2, locale: 'en-GB' })
    page.on('pageerror', (e) => console.error(e.message))
    // First-run hints already seen, so they do not cover the view.
    await page.addInitScript(() => localStorage.setItem('tag-chain.hints', 'runner,chaser'))
    await page.goto(base + '?tier=' + tier + '&debug&set=city-8&metro')
    await page.waitForFunction((t) => window.tagChain?.stats.tier === t, tier, { timeout: 60000 })
    await page.evaluate(() => document.querySelector('#runner').click())
    await page.waitForSelector('aside')
    await page.waitForFunction(() => window.tagChain.endurance !== null && window.tagChain.stats.tick > 0 && window.tagChain.route)
    await page.evaluate(() => (window.tagChain.paused = true))
    if (tier !== 'lite') await page.waitForFunction(() => window.tagChain.stats.heroes && window.tagChain.stats.traffic, null, { timeout: 180000 })
    const run = await page.evaluate(() => {
      const r = window.tagChain.route
      for (let i = 1; i < 400; i++) {
        const m = r.metro(i)
        if (m && m.k === 0) return { set: r.set, seed: r.seed, start: i, length: m.length, tick: window.tagChain.stats.tick }
      }
    })
    console.log(tier, 'run', JSON.stringify(run))
    const S = run.start * 108,
      up = (run.start + run.length - 1) * 108
    const at = (d) => Math.max(0, Math.round(((d - 6.5) * 60) / 11))
    const views = [
      ['approach', S - 10, 10],
      ['descent-top', S + 5, 10],
      ['descent', S + 52, 10],
      ['station', S + 108 + 26, 10],
      ['station-far', S + 108 + 70, 10, 0.5],
      ['tunnel', S + 216 + 40, 10],
      ['ascent', up + 50, 10],
      ['exit', up + 101, 10],
      ['station-m00', S + 108 + 26, 0],
      ['station-m28', S + 108 + 26, 28],
      ['tunnel-m00', S + 216 + 40, 0],
      ['tunnel-m28', S + 216 + 40, 28],
    ]
    for (const [name, distance, minute, angle = 0] of views) {
      const stats = await page.evaluate(async (o) => {
        Object.assign(window.tagChain, o)
        for (let i = 0; i < 24; i++) await new Promise(requestAnimationFrame)
        const { section, calls, triangles, textures, programs } = window.tagChain.stats
        return { section, calls, triangles, textures, programs }
      }, { distance, tick: at(distance), minute, weather: 'clear', angle })
      // The minute 0 and 28 views are not kept as files (the image gate refuses identical copies): their hash shows it.
      const keep = !/-m\d\d$/.test(name)
      const shot = await page.screenshot({ ...(keep ? { path: join(out, tier + '-metro-' + name + '.jpg') } : {}), quality: 84, type: 'jpeg' })
      const hash = createHash('sha1').update(shot).digest('hex').slice(0, 12)
      console.log(tier, name, JSON.stringify({ ...stats, luma: await luma(shot), hash }))
    }
    // Peak calls and triangles per metro section: entry, three middle points and exit, run camera.
    const peaks = await page.evaluate(async ({ S, n }) => {
      const hook = window.tagChain,
        out = {}
      for (let k = -1; k <= n; k++)
        for (const l of [3, 30, 54, 80, 101]) {
          const d = S + k * 108 + l
          Object.assign(hook, { distance: d, tick: Math.round(((d - 6.5) * 60) / 11), angle: 0, minute: 10 })
          for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
          const { section, calls, triangles, textures, programs } = hook.stats
          const p = (out[section] ??= { calls: 0, triangles: 0, textures: 0, programs: 0, samples: 0 })
          p.calls = Math.max(p.calls, calls)
          p.triangles = Math.max(p.triangles, triangles)
          p.textures = Math.max(p.textures, textures)
          p.programs = Math.max(p.programs, programs)
          p.samples++
        }
      return out
    }, { S, n: run.length })
    for (const [section, p] of Object.entries(peaks)) console.log(tier, 'peak', section, JSON.stringify(p))
    await page.close()
  }
  await browser.close()
  await server.close()
  process.exit(0)
}
if (process.argv[4] === 'lviv') {
  // First and number of sections of each street and metres to its landmark (src/cities/lviv.ts): the default plan stands
  // 44 to 60 m before the landmark in the first section of the street that has a building line for it.
  const round = 25,
    marks = { rynok: [0, 3, 48], doroshenka: [3, 3, 72], pekarska: [6, 3, 60], kalyny: [9, 3, 48], sykhivska: [12, 2, 60], horodotska: [14, 3, 60], svobody: [17, 3, 48], virmenska: [20, 2, 60], ruska: [22, 3, 60] }
  const given = process.argv[5] ? JSON.parse(process.argv[5]) : null
  await Promise.all(
    tiers.map(async (tier) => {
      const page = await browser.newPage({ viewport: viewports[process.env.VIEW === 'desktop' ? 1 : 0], deviceScaleFactor: Number(process.env.SCALE ?? 2), locale: 'uk-UA' })
      page.on('pageerror', (e) => console.error(tier, e.message))
      await page.addInitScript(() => {
        localStorage.setItem('tag-chain.hints', 'runner,chaser')
        localStorage.setItem('tag-chain.city.v1', 'lviv-day')
      })
      await page.goto(base + '?tier=' + tier + '&style=' + (process.argv[6] ?? 'classic') + '&debug')
      await page.waitForFunction((t) => window.tagChain?.stats.tier === t, tier, { timeout: 60000 })
      await page.waitForFunction(() => window.tagChain.loaded?.kind === 'menu')
      await page.waitForTimeout(2500)
      await page.screenshot({ path: join(out, tier + '-menu.jpg'), quality: 86, type: 'jpeg' })
      await page.evaluate(() => document.querySelector('#runner').click())
      await page.waitForSelector('aside')
      await page.waitForFunction(() => window.tagChain.endurance !== null && window.tagChain.stats.tick > 0 && window.tagChain.route)
      await page.evaluate(() => (window.tagChain.paused = true))
      // The street's name in the HUD follows the run's clock, which is stopped here, not the fixed view.
      await page.addStyleTag({ content: '#sign { visibility: hidden }' })
      if (tier !== 'lite') await page.waitForFunction(() => window.tagChain.stats.heroes && window.tagChain.stats.traffic, null, { timeout: 180000 })
      const types = await page.evaluate(() => Array.from({ length: 100 }, (_, i) => window.tagChain.route.typeAt(i).id))
      if (tier === tiers[0]) console.log(types.map((t, i) => i + ':' + t).join(' '))
      const plan =
        given ??
        Object.entries(marks).flatMap(([name, [from, n, at]]) => {
          for (let i = from; i < types.length; i += round)
            for (let k = i; k < i + n; k++) if (types[k] === 'street' || types[k] === 'pavement') return [[name, Math.max(k * 108 + 2, k * 108 + at - (process.env.VIEW === 'desktop' ? 24 : types[k] === 'street' ? 44 : 60))]]
          return []
        })
      for (const [name, distance, angle = 0, minute = 10] of plan) {
        const stats = await page.evaluate(
          async (o) => {
            Object.assign(window.tagChain, o)
            for (let i = 0; i < 12; i++) await new Promise(requestAnimationFrame)
            const { section, calls, triangles, textures } = window.tagChain.stats
            return { section, calls, triangles, textures }
          },
          { distance, angle, minute, weather: 'clear', tick: Math.max(0, Math.round(((distance - 6.5) * 60) / 11)) },
        )
        await page.screenshot({ path: join(out, tier + '-' + name + '.jpg'), quality: 84, type: 'jpeg' })
        console.log(tier, name, JSON.stringify(stats))
      }
      await page.close()
    }),
  )
  await browser.close()
  await server.httpServer.close()
  process.exit()
}
if (process.argv[4] === 'extras') {
  const style = process.argv[5] ?? 'classic'
  await Promise.all(
    tiers.map(async (tier) => {
      const page = await browser.newPage({ viewport: viewports[0], deviceScaleFactor: 2, locale: 'en-GB' })
      page.on('pageerror', (e) => console.error(e.message))
      page.on('console', (m) => m.type() === 'error' && console.error(m.text()))
      await page.addInitScript(() => localStorage.setItem('tag-chain.hints', 'runner,chaser'))
      await page.goto(base + '?tier=' + tier + '&style=' + style + '&debug&set=city-16')
      await page.waitForFunction((t) => window.tagChain?.stats.tier === t && document.querySelector('#runner'), tier, { timeout: 120000 })
      await page.evaluate(() => document.querySelector('#runner').click())
      await page.waitForFunction(() => window.tagChain.endurance && window.tagChain.stats.tick > 0 && window.tagChain.route, null, { timeout: 120000 })
      await page.evaluate(() => (window.tagChain.paused = true))
      if (tier !== 'lite') await page.waitForFunction(() => window.tagChain.stats.heroes && window.tagChain.stats.traffic, null, { timeout: 120000 })
      const views = await page.evaluate(() => {
        const r = window.tagChain.route
        const found = {}
        for (let i = 1; i < 60; i++) {
          r.focus(i * 108)
          const yard = r.typeAt(i).id === 'courtyard'
          if (!yard && !['street', 'pavement'].includes(r.typeAt(i).id)) continue
          for (const a of r.at(i).items) {
            const name = a.trail === 0 ? 'trail' : a.wide ? 'works' : a.ride !== undefined ? 'scooter' : yard && a.share ? 'yard' : ''
            // A scooter in the middle lane on its way across: 42 ticks after it set off.
            if (name) found[name] ??= { z: a.z, tick: a.ride === undefined ? Math.round(((a.z - 25) * 60) / 11) : a.ride + 40 }
          }
        }
        return Object.entries(found).flatMap(([name, { z, tick }]) => [[name, z - 18, tick], [name + '-close', z - 7, tick]])
      })
      for (const [name, distance, tick] of views) {
        const stats = await page.evaluate(async (o) => {
          Object.assign(window.tagChain, o)
          for (let i = 0; i < 14; i++) await new Promise(requestAnimationFrame)
          const { calls, triangles } = window.tagChain.stats
          return { calls, triangles }
        }, { distance, tick, minute: 5, weather: 'clear' })
        console.log(tier, style, name, JSON.stringify(stats))
        await page.screenshot({ path: join(out, `${tier}-${name}.jpg`), quality: 84 })
      }
      await page.close()
    }),
  )
  await browser.close()
  await server.close()
  process.exit(0)
}
if (process.argv[4] === 'style') {
  // Fourth argument: styles to capture (default both). The tiers and styles are drawn one after the other.
  const styles = (process.argv[5] ?? 'classic,comic').split(',')
  for (const tier of tiers)
    for (const style of styles) {
      const page = await browser.newPage({ viewport: viewports[0], deviceScaleFactor: 2, locale: 'en-GB' })
      page.on('pageerror', (e) => console.error(e.message))
      page.on('console', (m) => m.type() === 'error' && console.error(m.text()))
      await page.addInitScript(() => localStorage.setItem('tag-chain.hints', 'runner,chaser'))
      await page.goto(base + '?tier=' + tier + '&style=' + style + '&debug&set=city-8&metro')
      await page.waitForFunction((t) => window.tagChain?.stats.tier === t && document.querySelector('#runner'), tier, { timeout: 120000 })
      await page.evaluate(() => document.querySelector('#runner').click())
      await page.waitForFunction(() => window.tagChain.endurance && window.tagChain.stats.tick > 0 && window.tagChain.route, null, { timeout: 120000 })
      await page.evaluate(() => (window.tagChain.paused = true))
      if (tier !== 'lite') await page.waitForFunction(() => window.tagChain.stats.heroes && window.tagChain.stats.traffic, null, { timeout: 120000 })
      const views = await page.evaluate(() => {
        const r = window.tagChain.route
        const first = (id) => {
          for (let i = 1; i < 400; i++) if (r.typeAt(i).id === id) return i * 108
        }
        let metro = 1
        while (!r.metro(metro)) metro++
        const S = metro * 108
        return [['street', first('street') + 40], ['chase', first('street') + 40, 2.6], ['crossing', first('crossing') + 30], ['park', first('park') + 40], ['station', S + 134], ['tunnel', S + 256], ['night', first('street') + 40, 0, 28]]
      })
      for (const [name, distance, angle = 0, minute = 5] of views) {
        const stats = await page.evaluate(async (o) => {
          Object.assign(window.tagChain, o)
          for (let i = 0; i < 14; i++) await new Promise(requestAnimationFrame)
          const { calls, triangles, geometries, textures, programs } = window.tagChain.stats
          return { calls, triangles, geometries, textures, programs }
        }, { distance, tick: Math.round(((distance - 6.5) * 60) / 11), minute, weather: 'clear', angle })
        console.log(tier, style, name, JSON.stringify(stats))
        await page.screenshot({ path: join(out, `${tier}-${name}-${style}.jpg`), quality: 84 })
      }
      // A real sprint (rules 9): the autopilot fills the meter at 8x time, then the key, 0.35 s later the picture.
      await page.goto(base + '?tier=' + tier + '&style=' + style + '&debug&set=city-9')
      await page.waitForSelector('#runner', { timeout: 120000 })
      await page.evaluate(() => document.querySelector('#runner').click())
      await page.waitForFunction(() => window.tagChain.stats.tick > 0 && document.querySelector('#dash'), null, { timeout: 120000 })
      await page.evaluate(() => Object.assign(window.tagChain, { auto: true, timeScale: 8, minute: 5, weather: 'clear' }))
      await page.waitForSelector('#dash.ready', { timeout: 120000 })
      await page.evaluate(() => Object.assign(window.tagChain, { auto: false, timeScale: 1 }))
      await page.keyboard.press('Space')
      await page.waitForSelector('#dash.on', { timeout: 20000 })
      await page.waitForTimeout(350)
      await page.evaluate(() => (window.tagChain.paused = true))
      await page.waitForTimeout(200)
      console.log(tier, style, 'sprint', JSON.stringify(await page.evaluate(() => ({ calls: window.tagChain.stats.calls, tick: window.tagChain.stats.tick }))))
      await page.screenshot({ path: join(out, `${tier}-sprint-${style}.jpg`), quality: 84 })
      await page.close()
    }
  await browser.close()
  await server.close()
  process.exit(0)
}
if (process.argv[4] === 'underground') {
  for (const tier of tiers) {
    const page = await browser.newPage({ viewport: viewports[0], deviceScaleFactor: 2, locale: 'en-GB' })
    page.on('pageerror', (e) => console.error(e.message))
    await page.goto(base + '?tier=' + tier + '&debug')
    await page.waitForFunction((t) => window.tagChain?.stats.tier === t, tier, { timeout: 60000 })
    await page.evaluate(() => document.querySelector('#runner').click())
    await page.waitForSelector('aside')
    await page.waitForFunction(() => window.tagChain.endurance !== null && window.tagChain.stats.tick > 0 && window.tagChain.route)
    if (tier !== 'lite') await page.waitForFunction(() => window.tagChain.stats.heroes && window.tagChain.stats.traffic, null, { timeout: 120000 })
    await page.evaluate(() => (window.tagChain.paused = true))
    const at = Object.fromEntries(await page.evaluate(() => window.tagChain.preview()))
    const views = {
      arcade: [['approach', -9], ['entry', 3], ['middle', 46], ['exit', 92]],
      'underpass-turn': [['approach', -9], ['entry', 3], ['bend', 40], ['bend-late', 66], ['exit', 92]],
      concourse: [['approach', -9], ['entry', 3], ['middle', 40], ['exit', 84]],
    }
    for (const [kind, list] of Object.entries(views))
      for (const [name, l] of list) {
        const stats = await page.evaluate(async (d) => {
          Object.assign(window.tagChain, { distance: d, angle: 0, tick: 20 })
          for (let i = 0; i < 24; i++) await new Promise(requestAnimationFrame)
          const { section, calls, triangles } = window.tagChain.stats
          return { section, calls, triangles }
        }, at[kind] * 108 + l)
        console.log(tier, kind, name, JSON.stringify(stats))
        await page.screenshot({ path: join(out, tier + '-' + kind + '-' + name + '.jpg'), quality: 84 })
      }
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
for (const tier of rules6 ? tiers : []) await sixth(tier)
for (const tier of city6Shots ? tiers : []) await content6(tier)
for (const tier of polish || rules5 || rules6 || city6Shots ? [] : tiers)
  for (const role of ['runner', 'chaser']) {
    if (role === 'chaser' && tier !== 'medium') continue
    if (street) {
      if (role === 'runner') await routeFeel(tier, 'chaser')
      continue
    }
    if (feel || sceneryShots) {
      if (sceneryShots && role === 'chaser') continue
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
  const plan = await page.evaluate((withVehicles) => {
    const r = window.tagChain.route
    const types = []
    const vans = {}
    let crossing
    const parked = []
    const cross = {}
    for (let i = 0; i < 400; i++) {
      r.focus(i * 108)
      const s = r.at(i)
      types.push(s.type.id)
      if (s.van && !vans[s.type.id]) vans[s.type.id] = { ...s.van, officers: s.van.officers.map((o) => ({ z: o.z, enter: o.enter })) }
      if (withVehicles && parked.length < 8 && s.type.id === 'courtyard') {
        const cars = s.items.filter(a=>a.obstacle.id==='car')
        for (const car of cars) parked.push(car.z)
      }
      const car = s.items.find((a) => a.vehicle)
      if (!crossing && s.type.id === 'crossing' && car) crossing = { z: car.z, traffic: car.traffic, dir: car.dir }
      // One crossing car per direction on a crossing without a van, for the two-frame heading pairs.
      if (withVehicles && s.type.id === 'crossing' && !s.van)
        for (const a of s.items) if (a.vehicle && a.traffic !== undefined) cross[a.dir ?? 1] ??= { z: a.z, traffic: a.traffic, dir: a.dir ?? 1 }
    }
    r.focus(0)
    return { types, vans, crossing, parked, cross }
  }, vehicles)
  if (crowdShots) {
    await page.waitForFunction(() => window.tagChain.stats.traffic && window.tagChain.stats.heroes, null, { timeout: 180000 })
    const list = process.argv[5] ? JSON.parse(process.argv[5]) : crowdPlan
    for (const [name, distance, tick, angle, only] of list) {
      if (only && only !== tier) continue
      const stats = await page.evaluate(async (opts) => {
        Object.assign(window.tagChain, opts)
        for (let i = 0; i < 18; i++) await new Promise(requestAnimationFrame)
        const { calls, triangles, section } = window.tagChain.stats
        return { calls, triangles, section }
      }, { distance, tick, angle })
      console.log(tier, name, JSON.stringify(stats))
      await page.screenshot({ path: join(out, tier + '-' + name + '.jpg'), quality: 90 })
    }
    await page.close()
    return
  }
  if (vehicles) {
    await page.waitForFunction(() => window.tagChain.stats.traffic && window.tagChain.stats.heroes)
    const v = plan.vans.crossing
    const cross = plan.crossing
    if (!v || !cross || plan.parked.length < 6) throw Error('Missing vehicle witnesses')
    const pavement = plan.types.indexOf('pavement') * 108
    if (!plan.cross[1] || !plan.cross[-1]) throw Error('Missing a crossing car in each direction')
    const streets = plan.types.map((t, i) => (t === 'street' && i > 0 ? i : -1)).filter((i) => i > 0)
    for (const [name,distance,tick,angle] of [
      // Kerb-parked cars along two streets, from the run camera and turned towards the right kerb.
      ['kerb', streets[0] * 108 + 20, 40, 0],
      ['kerb-side', streets[1] * 108 + 10, 40, 0.5],
      // Two frames six ticks apart per direction: the car moves towards its own bonnet and head lamps.
      ...[1, -1].flatMap((dir) => [0, 6].map((dt, k) => ['cross-' + (dir > 0 ? 'right' : 'left') + '-' + 'ab'[k],
        plan.cross[dir].z - 6, plan.cross[dir].traffic + 60 + dt, 0])),
      ...([0,2,3,5].map(i=>['parked-'+i,plan.parked[i]-3,20,0.53])),
      ['crossing',cross.z-4,cross.traffic+75,0.18],
      ['van',v.z-6,v.open+40,2*Math.PI-Math.atan2(v.side*6.6,6)],
      ['shade',pavement+22,50,0.54],
      ['sun',cross.z-4,cross.traffic+91,-0.29*(cross.dir??1)]
    ]) {
      await page.evaluate(async opts=>{
        Object.assign(window.tagChain,opts)
        for(let i=0;i<18;i++) await new Promise(requestAnimationFrame)
      },{distance,tick,angle})
      console.log(tier,name,await page.evaluate(()=>window.tagChain.stats.triangles))
      await page.screenshot({path:join(out,tier+'-'+name+'.jpg'),quality:92})
    }
    await page.close()
    return
  }
  if (light) {
    // Every route type in sun and shade, its section borders, and the underpass entry, middle and exit.
    if (tier !== 'lite') await page.waitForFunction(() => window.tagChain.stats.heroes && window.tagChain.stats.traffic, null, { timeout: 120000 })
    const first = {}
    plan.types.slice(1, 200).forEach((name, i) => (first[name] ??= i + 1))
    const at = (kind, l) => first[kind] * 108 + l
    const views = [
      ['street', at('street', 10)],
      ['pavement', at('pavement', 20)],
      ['crossing', plan.crossing ? plan.crossing.z - 6 : at('crossing', 3)],
      ['crossing-seam', at('crossing', -6)],
      ['turn-entry', at('turn', -6)],
      ['turn-bend', at('turn', 48)],
      ['turn-exit', at('turn', 100)],
      ['courtyard', at('courtyard', 20)],
      ['courtyard-gate', at('courtyard', 84)],
      ['park', at('park', 26)],
      ['park-seam', at('park', -6)],
      ['underpass-entry', at('underpass', 3)],
      ['underpass-middle', at('underpass', 50)],
      ['underpass-exit', at('underpass', 92)],
    ]
    // Optional: ONLY=park,courtyard keeps the views whose name starts with one of them; MINUTE=28 fixes the clock
    // (files get an m28- prefix). Live textures are printed with each view.
    const only = process.env.ONLY?.split(','),
      minute = process.env.MINUTE ? Number(process.env.MINUTE) : null
    for (const [name, distance] of views) {
      if (only && !only.some((o) => name.startsWith(o))) continue
      const stats = await page.evaluate(async ([d, minute]) => {
        const hook = window.tagChain
        Object.assign(hook, { distance: d, angle: 0, tick: 20, minute })
        for (let i = 0; i < 24; i++) await new Promise(requestAnimationFrame)
        const { bakes, section, calls, triangles, textures } = hook.stats
        return { bakes, section, calls, triangles, textures }
      }, [distance, minute])
      console.log(tier, name, Math.round(distance), JSON.stringify(stats))
      await page.screenshot({ path: join(out, tier + '-' + (minute === null ? '' : 'm' + minute + '-') + name + '.jpg'), quality: 86 })
    }
    await page.close()
    return
  }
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
  if (sceneryShots) {
    if (tier !== 'lite') await page.waitForFunction(() => window.tagChain.stats.heroes)
    const first = {}
    plan.types.slice(1, 120).forEach((name, i) => (first[name] ??= i + 1))
    const pave = plan.types.findIndex((t, i) => i > 0 && t === 'crossing' && plan.types[i - 1] === 'pavement')
    const views = [
      ['crossing-zebra', first.crossing * 108 + 3, 0],
      ['crossing-corner', first.crossing * 108 - 12, 0],
      ['park-entrance', first.park * 108 - 12, 0],
      ['park-inside', first.park * 108 + 20, 0],
      ['pavement', first.pavement * 108 + 20, 0],
      ['pavement-shops', first.pavement * 108 + 40, -0.5],
    ]
    if (pave > 0) views.push(['pavement-to-crossing', pave * 108 - 16, 0])
    for (const [name, distance, angle] of views) {
      const stats = await page.evaluate(async (o) => {
        Object.assign(window.tagChain, o)
        for (let i = 0; i < 15; i++) await new Promise(requestAnimationFrame)
        const { calls, triangles, section } = window.tagChain.stats
        return { calls, triangles, section }
      }, { distance, angle, tick: 20 })
      console.log(tier, name, distance, JSON.stringify(stats))
      await page.screenshot({ path: join(out, tier + '-' + name + '.jpg'), quality: 88 })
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

/** Gameplay v6 captures for one tier (see the usage line). */
async function sixth(tier) {
  for (const role of ['chaser', 'runner']) {
    const page = await browser.newPage({ viewport: viewports[0], deviceScaleFactor: 2, locale: 'uk-UA' })
    page.on('pageerror', (e) => console.error(e.message))
    await page.goto(base + '?tier=' + tier + '&debug')
    await page.waitForFunction((t) => window.tagChain?.stats.tier === t, tier, { timeout: 60000 })
    await page.evaluate((role) => document.querySelector('#' + role).click(), role)
    await page.waitForSelector('aside')
    await page.waitForFunction(() => window.tagChain.route && window.tagChain.stats.tick > 0)
    await page.evaluate(() => (window.tagChain.paused = true))
    const shot = async (name, options) => {
      await page.evaluate(async (opts) => {
        Object.assign(window.tagChain, { angle: 0, tick: null }, opts)
        for (let i = 0; i < 6; i++) await new Promise(requestAnimationFrame)
      }, options)
      await page.screenshot({ path: join(out, tier + '-' + name + '.jpg'), quality: 82 })
      console.log(tier + '-' + name)
    }
    // From the run's route (rebuilt here from its seed and set): the first cross road without a van with a car of
    // each carriageway in different lanes at one tick (by the simulation's pose), and the first person against the
    // chaser past the first 20 s.
    const { seed, set } = await page.evaluate(() => ({ seed: window.tagChain.route.seed, set: window.tagChain.route.set }))
    const plan = await witnesses(seed, set)
    if (!plan.cross || !plan.person) throw Error('Missing rules 6 witnesses on ' + set)
    if (role === 'chaser') {
      console.log('crossing', JSON.stringify(plan.cross))
      await shot('crossing-both-sides', { distance: plan.cross.road - 16, tick: plan.cross.tick })
      await shot('crossing-both-sides-approach', { distance: plan.cross.road - 16, tick: plan.cross.tick - 25 })
      // Turned towards the cross road: the cars coming along it before they reach the lanes.
      await shot('crossing-cross-road', { distance: plan.cross.road - 8, tick: plan.cross.tick - 70, angle: 1.1 })
    }
    const p = plan.person
    console.log(role, 'person', JSON.stringify(p))
    const d = role === 'chaser' ? p.z - 9 : p.z - 14
    await shot(role + '-person-1-warning', { distance: d, tick: p.tick - 12 })
    await shot(role + '-person-2-stepped-in', { distance: d, tick: p.tick + 30 })
    if (role === 'chaser') await shot(role + '-person-3-in-his-lane', { distance: p.z - 4, tick: p.centre })
    await page.close()
  }
}

/** Rules 6 capture witnesses of a route, from the sources (the same modules the build ships). */
async function witnesses(seed, set) {
  const { createServer } = await import('vite')
  const vite = await createServer({ root: join(here, '..'), optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'warn' })
  try {
    const { Route, length } = await vite.ssrLoadModule('/src/routes.ts')
    const { pose } = await vite.ssrLoadModule('/src/world.ts')
    const r = new Route(seed, set)
    if (r.rules < 6) throw Error('not a rules 6 route: ' + set)
    let cross, person
    for (let i = 2; i < 200 && !(cross && person); i++) {
      r.focus(i * length)
      const s = r.at(i)
      const a = s.items.find((x) => x.against === 'chaser' && x.z > 230)
      // centre: a tick when she stands in the middle lane, the chaser's lane in the captures.
      if (!person && a) person = { z: a.z, tick: a.moves[0].tick, centre: a.moves.find((m) => m.lane === 0).tick + 15, look: a.obstacle.id }
      if (cross || s.van) continue
      const pair = s.items.filter((x) => x.flow)
      if (pair.length < 2) continue
      const road = pair[0].road,
        both = pair.filter((x) => x.road === road)
      const start = Math.round((road / 11) * 60)
      for (let t = start; t < start + 6000 && !cross; t++) {
        const [p, q] = both.map((x) => pose(x, t))
        if (!p.open && !q.open && p.lane !== q.lane && Math.abs(p.slide) < 0.2 && Math.abs(q.slide) < 0.2) cross = { road, tick: t, lanes: [p.lane, q.lane] }
      }
    }
    return { cross, person }
  } finally {
    await vite.close()
  }
}

/** City-6 content captures for one tier (see the usage line). */
async function content6(tier) {
  const page = await browser.newPage({ viewport: viewports[0], deviceScaleFactor: 2, locale: 'en-GB' })
  page.on('pageerror', (e) => console.error(e.message))
  await page.goto(base + '?tier=' + tier + '&debug')
  await page.waitForFunction((t) => window.tagChain?.stats.tier === t, tier, { timeout: 60000 })
  await page.evaluate(() => document.querySelector('#runner').click())
  await page.waitForSelector('aside')
  await page.waitForFunction(() => window.tagChain.endurance !== null && window.tagChain.stats.tick > 0 && window.tagChain.route)
  if (tier !== 'lite') await page.waitForFunction(() => window.tagChain.stats.heroes && window.tagChain.stats.traffic, null, { timeout: 120000 })
  await page.evaluate(() => (window.tagChain.paused = true))
  const shot = async (name, options) => {
    const stats = await page.evaluate(async (opts) => {
      Object.assign(window.tagChain, { angle: 0 }, opts)
      for (let i = 0; i < 18; i++) await new Promise(requestAnimationFrame)
      const { section, calls, triangles } = window.tagChain.stats
      return { section, calls, triangles }
    }, options)
    await page.screenshot({ path: join(out, tier + '-' + name + '.jpg'), quality: 84 })
    console.log(tier + '-' + name, JSON.stringify(options), JSON.stringify(stats))
  }
  const { seed, set } = await page.evaluate(() => ({ seed: window.tagChain.route.seed, set: window.tagChain.route.set }))
  const plan = await plan6(seed, set)
  console.log(tier, set, 'seed', seed, JSON.stringify({ first: plan.first, van: plan.van && { kind: plan.van.kind, z: plan.van.z } }))
  // Nominal runner distance at a tick, so the van and officers are seen as a runner at full speed sees them.
  const nominal = (t) => 6.5 + (t * 11) / 60
  const views = {
    underpass: [['approach', -9], ['entry', 3], ['middle', 50], ['exit', 92]],
    arcade: [['approach', -9], ['entry', 3], ['middle', 46], ['exit', 92]],
    'underpass-turn': [['approach', -9], ['entry', 3], ['bend', 40], ['exit', 92]],
    concourse: [['approach', -9], ['entry', 3], ['middle', 40], ['exit', 84]],
  }
  for (const [kind, [i, before]] of Object.entries(plan.first))
    for (const [name, l] of views[kind]) await shot(kind + '-' + name + '-from-' + before, { distance: i * 108 + l, tick: 20 })
  const v = plan.van
  if (!v) throw Error('No van on ' + set)
  const last = v.officers[v.officers.length - 1]
  for (const [name, t] of [
    ['1-stopped', v.stop + 20],
    ['2-doors-open', v.open + 8],
    ['3-first-out', v.open + 22],
    ['4-running', v.open + 45],
    ['5-running', v.open + 70],
    ['6-last-posted', last.enter + 4],
    ['7-at-posts', last.enter + 40],
  ])
    await shot('van-' + v.kind + '-' + name, { distance: nominal(t), tick: t })
  if (tier === 'max')
    for (const [k, f] of plan.crossings.entries())
      await shot('crossing-cap-' + (k + 1), { distance: f.z, tick: f.tick })
  await page.close()
}

/** City-6 capture plan of a route, from the sources: first section of each type with stairs, first van, capped crossing frames. */
async function plan6(seed, set) {
  const { createServer } = await import('vite')
  const vite = await createServer({ root: join(here, '..'), optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'warn' })
  try {
    const { Route, length } = await vite.ssrLoadModule('/src/routes.ts')
    const { cars } = await vite.ssrLoadModule('/src/world.ts')
    const { flowReach, flowX } = await vite.ssrLoadModule('/src/crowd.ts')
    const { width } = await vite.ssrLoadModule('/src/path.ts')
    const r = new Route(seed, set)
    const first = {}
    let van
    for (let i = 2; i < 300; i++) {
      const t = r.typeAt(i)
      if (t.stairs && !first[t.id]) first[t.id] = [i, r.typeAt(i - 1).id]
      if (!van && r.van(i)) {
        r.focus(i * length)
        const s = r.at(i)
        if (s.van.officers.length >= 3) van = { kind: s.type.id, ...s.van, officers: s.van.officers.map((o) => ({ z: o.z, enter: o.enter })) }
      }
    }
    // Crossing frames (runner at nominal pace) with more than eight cross cars where a far one in the portrait view
    // angle is left out by the cap (the crowd's order: cars within 12 m of the path, then the rest by road).
    const crossings = []
    const buf = new Float64Array(24)
    for (let i = 2; i < 60 && crossings.length < 2; i++) {
      if (r.typeAt(i).id !== 'crossing') continue
      for (let z = i * length - 60; z < (i + 1) * length - 20 && crossings.length < 2; z += 1) {
        r.focus(z)
        const tick = Math.round(((z - 6.5) * 60) / 11)
        const list = []
        for (const pass of [0, 1])
          for (const s of r.slots)
            for (const item of s.items) {
              if (!item.flow || item.z - z < -7 || item.z - z > 80) continue
              const w = width(r, item.z)
              const n = cars(item, tick, buf, flowReach(w))
              for (let k = 0; k < n; k++) {
                const cx = flowX(item, buf[2 * k], w)
                if (Math.abs(cx) < 40 && (Math.abs(cx) <= 12) === (pass === 0)) list.push({ cx, dz: item.z - z })
              }
            }
        const lost = list.slice(8).filter((a) => Math.abs(a.cx) <= 0.32 * (a.dz + 5.7) && a.dz < 60)
        if (lost.length) {
          crossings.push({ z, tick, lost: lost.length })
          z += 30
        }
      }
    }
    return { first, van, crossings }
  } finally {
    await vite.close()
  }
}
