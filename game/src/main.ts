import './style.css'
import { Bus, type Role, type Action, type RunRecording } from './types'
import { config as c } from './config'
import { Route, current, length } from './routes'
import {endurance} from './endurance'
import { initial, step } from './simulation'
import { autopilot, steer } from './bot'
import { create, load, reader, opponent as follow, dailyOpponent, LocalRecordingStore, type RecordingStore } from './recordings'
import { dailyOn, markDaily, readDaily, seedOf, shownStreak, today } from './daily'
import { render } from './render'
import { admit, controls, dashRules } from './input'
import { home } from './content'
import { loadLooks, loaded, progress, type Looks } from './photo'
import { Quality, throughput, readSetting, writeSetting, type Setting } from './tier'
import { runSteps, type Step } from './loading'
import { debug } from './debug'
import { probe as perf } from './probe'
import type { Tier } from './look'
import * as ui from './ui'
import { cue, prepareMusic } from './audio/control'
import { offline } from './offline'
import { trial } from './trial'
import { prefetch } from './skins/kit'

const store: RecordingStore = new LocalRecordingStore(localStorage)
let busy = false
let closeMenu = () => {}
let onTitle = false
let setting: Setting = readSetting(localStorage, location.search)
const nav = navigator as Navigator & {
  deviceMemory?: number
  connection?: { effectiveType?: string; saveData?: boolean; downlink?: number }
}
/** Once at start: is there WebGL2, and which renderer (software rendering counts as weak)? */
function probe(): { webgl: boolean; gpu?: string } {
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    if (!gl) return { webgl: false }
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    const gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return { webgl: true, gpu: /swiftshader|llvmpipe|software|basic render/i.test(gpu) ? 'software' : undefined }
  } catch {
    return { webgl: false }
  }
}
const quality = new Quality(setting, {
  ...probe(),
  memory: nav.deviceMemory,
  cores: nav.hardwareConcurrency,
  saveData: nav.connection?.saveData,
  downlink: nav.connection?.downlink,
  effectiveType: nav.connection?.effectiveType,
})
const app = (window as Window & { Telegram?: { WebApp?: { platform?: string; colorScheme?: string } } }).Telegram?.WebApp
if (app) {
  document.body.dataset.platform = app.platform
  document.body.dataset.scheme = app.colorScheme
}
let failed = false
function tier(): Tier {
  return failed ? 'lite' : quality.selected
}
function pressure(e?: unknown) {
  quality.pressure(e instanceof Event ? e.type : 'extras failed')
}
for (const event of ['memorypressure', 'memorywarning', 'thermalpressure']) window.addEventListener(event, pressure)
function graphics(): ui.Graphics {
  return {
    setting,
    reason: quality.reason,
    tier: tier(),
    failed,
    change(next) {
      setting = next
      quality.choose(next)
      writeSetting(localStorage, next)
      if (onTitle) title()
    },
  }
}
/** Longest wait of a loading screen (ms). Past it the menu or the run starts with what is ready; the rest goes on in the background. */
const deadline = 20000
/** Longest wait for the run's music file (ms); without it the run starts and the music joins when it arrives. */
const musicWait = 4000
/**
 * Photo looks of a theme (and max's normal maps), reporting download progress. Undefined means lite: the tier is
 * lite, or the download failed (then the session stays on lite, as before).
 */
async function looksFor(themeId: string, report: (f: number) => void): Promise<Looks | undefined> {
  if (tier() === 'lite') return undefined
  let looks = loaded.get(themeId)
  if (!looks && !failed) {
    const id = setInterval(() => report(progress()), 100)
    try {
      looks = await loadLooks(themeId)
    } catch (error) {
      console.warn('Photo look unavailable, using lite', error)
      failed = true
    } finally {
      clearInterval(id)
    }
  }
  if (looks && tier() === 'max') await looks.street?.extras?.().catch(pressure)
  return looks
}
/**
 * Show the loading screen and run its steps in two phases: downloads (photo looks), then the render's own steps
 * (render.ts `steps`) and any extra ones. Progress is the share of the steps' weighted work; it never hangs: the
 * whole screen waits at most `deadline` ms. Returns the view, built with the looks that arrived in time.
 */
async function loadScreen(
  themeId: string,
  build: (looks: Looks | undefined) => ReturnType<typeof render>,
  run?: { state: ReturnType<typeof initial>; role: Role },
  extra: Step[] = [],
) {
  const begin = performance.now()
  perf.phase = 'loading'
  const ms: Record<string, number> = {}
  // Photo looks: 0..40% of the bar when they still have to download.
  const fetching = tier() !== 'lite' && !failed && !loaded.has(themeId)
  ui.loading(0, fetching ? 'street' : 'scene')
  const share = fetching ? 0.4 : 0
  const first = await runSteps([{ id: 'street', weight: 1, run: (r) => looksFor(themeId, r) }], (f, id) => ui.loading(f * share, id), deadline)
  Object.assign(ms, first.ms)
  const looks = loaded.get(themeId)
  ui.loading(share, 'scene')
  let at = performance.now()
  const view = build(looks)
  ms.scene = Math.round(performance.now() - at)
  const second = await runSteps(
    [...view.steps(run), ...extra],
    (f, id) => ui.loading(share + f * (1 - share), id),
    deadline - (performance.now() - begin),
  )
  Object.assign(ms, second.ms)
  at = performance.now()
  const report = { kind: run ? 'run' : 'menu', tier: looks ? tier() : 'lite', ms, total: Math.round(at - begin), timedOut: first.timedOut || second.timedOut, skipped: second.skipped }
  if (debug.on) debug.loaded = report
  if (perf.on) perf.loaded[report.kind] = report
  if (report.timedOut) console.warn('Loading took too long, starting with what is ready', report)
  return view
}
/** Loading screen, then the title scene and menu. `error` shows the save error line in the menu. */
async function title(error = false) {
  closeMenu()
  closeMenu = () => {}
  const designs = { runner: load(create('runner')), chaser: load(create('chaser')) }
  const view = await loadScreen(home.theme, (looks) => render(designs, new Route(3, current), designs.runner.theme, looks ? tier() : 'lite', looks))
  let id = 0
  function loop(now: number) {
    view.title(now / 1000)
    id = requestAnimationFrame(loop)
  }
  loop(performance.now())
  perf.phase = 'menu'
  onTitle = true
  cue('menu')
  closeMenu = () => {
    onTitle = false
    cancelAnimationFrame(id)
    view.dispose()
  }
  ui.menu(start, error, graphics(), dailyOn ? shownStreak(readDaily(localStorage), today()) : undefined)
  // Offline cache for repeat visits (docs/visual/offline): registered once the menu is up, never before first paint.
  offline()
  // While the menu shows: download the run-only route sheets (compressed, skins/kit.ts), so the loading screen before
  // a run only decodes and uploads them. Not decoded here: the title's textures end with the title view.
  const street = loaded.get(home.theme)?.street
  if (street?.detail) for (const n of ['shops', 'courtyard', 'park', 'underpass']) prefetch(n)
}
/** `daily`: today's daily run (city-9, the day's seed, the scripted daily opponent) instead of matchmaking. */
async function start(role: Role, daily = false) {
  if (busy) return
  busy = true
  // One WebGL context at a time: the title scene goes before the run's is built behind the loading screen.
  closeMenu()
  closeMenu = () => {}
  perf.phase = 'loading'
  ui.loading(0)
  const music = prepareMusic('chase').catch(() => false)
  try {
    const day = today()
    const opponent = daily ? dailyOpponent(role === 'runner' ? 'chaser' : 'runner', seedOf(day)) : await store.pickOpponent(role, c.rating)
    const recording = create(role, opponent)
    const balance = Number(localStorage.getItem('tag-chain.wallet.v2'))
    recording.startWallet = Number.isSafeInteger(balance) && balance >= 0 ? balance : 0
    const author = load(recording),
      other = load(opponent)
    const designs = role === 'runner' ? { runner: author, chaser: other } : { runner: other, chaser: author }
    // Debug set run (`?debug&set=city-8[&metro]`): the set and seed of the playtest; otherwise the opponent's.
    const test = debug.on && debug.set ? trial(debug.set, opponent.seed, debug.stage, debug.metro) : null
    if (test) debug.stage = test.stage
    const items = new Route(test?.seed ?? opponent.seed, test?.set ?? opponent.setId ?? 'city-1')
    const accounts = role === 'runner' ? [recording, opponent] : [opponent, recording]
    const state = staged(items, initial(accounts[0].startWallet, accounts[1].startWallet))
    const view = await loadScreen(
      other.theme.id,
      (looks) => render(designs, items, other.theme, looks ? tier() : 'lite', looks),
      { state, role },
      [{ id: 'music', weight: 1, optional: true, timeout: musicWait, run: () => music }],
    )
    play(recording, opponent, view, items, daily ? day : undefined)
  } catch (error) {
    console.error(error)
    void title(true)
  } finally {
    busy = false
  }
}
function play(recording: RunRecording, opponent: RunRecording, view: ReturnType<typeof render>, items: Route, day?: string) {
  const rate = throughput(),
    activeTier = tier()
  const { role } = recording
  perf.phase = 'run'
  cue('chase')
  view.canvas.addEventListener('webglcontextlost', pressure, { once: true })
  const bus = new Bus()
  // Rules 9: the dash meter in the HUD and `S` on swipe up / Space / ArrowUp / W; older sets never record `S` (F11).
  const dash = items.rules >= dashRules
  const acted = ui.hud(bus, role, dash ? items.dash : undefined)
  const pending: Action[] = []
  const detach = controls(
    view.canvas,
    (action) => {
      if (!admit(action, items.rules)) return
      pending.push(action)
      acted()
    },
    dash,
  )
  // Rules 5: the opponent follows its recording, then the autopilot; only a catch or the cap ends the run.
  const fresh = items.rules >= 5
  const recorded = reader(opponent)
  const accounts = role === 'runner' ? [recording, opponent] : [opponent, recording]
  const start0 = initial(accounts[0].startWallet, accounts[1].startWallet)
  // Debug stage start or set run (owner playtest): the opponent's recording does not fit a later start or another
  // set, so it plays on the autopilot (and the run stores no recording and leaves the wallet, see below).
  const test = staged(items, start0) !== start0 || (debug.on && !!debug.set && items.set === debug.set)
  const read = test
    ? (s: ReturnType<typeof initial>) => autopilot(s, opponent.role, items)
    : fresh
      ? follow(opponent, items)
      : (s: ReturnType<typeof initial>) => recorded(s.tick)
  let state = staged(items, start0),
    last = performance.now(),
    accumulator = 0,
    ended = 0
  if(debug.on){endurance(view);debug.route=items}
  let saving: Promise<boolean> | undefined
  function tick() {
    const actions = pending.splice(0)
    // Debug only (tools/shots.mjs): the local role plays itself with the autopilot, recorded as its inputs.
    if (debug.on && debug.auto)
      actions.push(...(role === 'runner' ? steer(state.runner, role, items, state.tick + 1) : autopilot(state, role, items)))
    for (const action of actions) recording.inputs.push([state.tick, action])
    const other = read(state)
    const inputs = role === 'runner' ? { runner: actions, chaser: other } : { runner: other, chaser: actions }
    const next = step(
      state,
      items,
      inputs,
      role,
      !fresh && opponent.result === 'chaser' ? opponent.durationTicks : undefined,
      'chaser',
    )
    state = next.state
    for (const dispatch of next.events) dispatch(bus.emit.bind(bus))
    // Rules 6: a grandmother or woman who stops the chaser is announced to both roles (read from the state).
    if (items.rules >= 6 && state.chaser.hit === c.hitTicks)
      for (const s of items.slots)
        for (const item of s.items)
          if (item.against && item.z === state.chaser.lastZ) bus.emit('stopped', item.obstacle.id === 'scarf' || item.obstacle.id === 'beret')
    if (state.result) {
      detach()
      recording.durationTicks = state.tick
      recording.result = state.result
      if (activeTier === tier())
        try {
          localStorage.setItem('tag-chain.good.v3', activeTier)
        } catch {}
      // A finished daily run counts for its day's streak (the day it started).
      if (day && !test) markDaily(localStorage, day)
      // A debug stage start is a test: no recording, the wallet stays as it was.
      saving = test
        ? Promise.resolve(false)
        : store
            .save(recording)
            .then(() => {
              localStorage.setItem('tag-chain.wallet.v2', String(state[role].wallet))
            })
            .then(
              () => true,
              () => false,
            )
    }
  }
  function frame(now: number) {
    const real = Math.max(0, Math.min(c.frameLimit, (now - last) / 1000))
    const dt = debug.paused ? 0 : real * debug.timeScale
    if (!debug.on && !document.hidden) quality.sample(now - last, rate)
    last = now
    accumulator += dt * c.hz
    while (accumulator >= 1 && !state.result) {
      tick()
      accumulator--
    }
    if (debug.on) debug.stats.tick = state.tick
    ui.sign(items, state[role].z, state.tick)
    // The cars glide between ticks: the share of the next tick already elapsed (the clock runs ahead of the state).
    view.frame(state, role, dt, Math.min(1, Math.max(0, accumulator)))
    if (state.result) ended += real
    // A runner who got away gets time to turn and look back before the result screen.
    if (!state.result || (state.result === 'runner' && ended < 0.6)) requestAnimationFrame(frame)
    else {
      // The frame was drawn in this task, so the drawing buffer still holds it: keep it for the result screen.
      let still = ''
      try {
        still = view.canvas.toDataURL('image/webp', 0.8)
      } catch {}
      debug.endurance = null
      perf.phase = 'result'
      cue('result')
      view.canvas.removeEventListener('webglcontextlost', pressure)
      view.dispose()
      const a = state[role]
      saving!.then((saved) =>
        ui.result(
          role,
          recording.result,
          a.wallet,
          a.z - (role === 'runner' ? c.lead : 0),
          recording.meta.depth,
          saved,
          () => start(role, !!day),
          () => title(),
          still,
          state.chaser.taken,
          state.price,
          recording.durationTicks,
          day ? shownStreak(readDaily(localStorage), day).streak : undefined,
        ),
      )
    }
  }
  requestAnimationFrame(frame)
}
/**
 * Debug only (`?debug&stage=N`) on a set with stages (rules 7): the state at the first section of stage N, at the
 * runner's nominal tick there (traffic, vans and officers keep their absolute timing). Otherwise the state as given.
 */
function staged(items: Route, state: ReturnType<typeof initial>) {
  const n = debug.on ? debug.stage : null
  if (!n || !items.stages || n > items.stages.length) return state
  const z = items.stages[n - 1].from * length
  return {
    ...state,
    runner: { ...state.runner, z: z + c.lead },
    chaser: { ...state.chaser, z },
    tick: Math.round((z * c.hz) / c.speed.runner),
    // Pressure counts from the staged start, as from a run's start.
    free: Math.round((z * c.hz) / c.speed.runner),
  }
}
// Look-dev slice of the visual overhaul (docs/visual): a separate chunk, opened only with ?lookdev.
if (new URLSearchParams(location.search).has('lookdev')) void import('./visual/slice').then((m) => m.start())
else title()
// Phone performance overlay (docs/visual/perf): a separate chunk, opened only with ?perf.
if (perf.on) void import('./perf').then((m) => m.start(quality))
