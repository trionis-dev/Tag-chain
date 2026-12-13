import './style.css'
import { Bus, type Role, type Action, type RunRecording } from './types'
import { config as c } from './config'
import { Route, current } from './routes'
import {endurance} from './endurance'
import { initial, step } from './simulation'
import { autopilot, steer } from './bot'
import { create, load, reader, opponent as follow, LocalRecordingStore, type RecordingStore } from './recordings'
import { render } from './render'
import { CameraDirector } from './camera'
import { controls } from './input'
import { home } from './content'
import { loadLooks, loaded, progress, type Looks } from './photo'
import { Quality, throughput, readSetting, writeSetting, type Setting } from './tier'
import { debug } from './debug'
import type { Tier } from './look'
import * as ui from './ui'
import { cue } from './audio/control'

const store: RecordingStore = new LocalRecordingStore(localStorage)
let busy = false
let closeMenu = () => {}
let onTitle = false
let setting: Setting = readSetting(localStorage, location.search)
const nav = navigator as Navigator & {
  deviceMemory?: number
  connection?: { effectiveType?: string; saveData?: boolean; downlink?: number }
}
const quality = new Quality(setting, {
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
function pressure() {
  quality.pressure()
}
for (const event of ['memorypressure', 'memorywarning', 'thermalpressure']) window.addEventListener(event, pressure)
function gpu(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl2')
  if (!gl) return ''
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  return String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER))
}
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
/** Start downloading the home city's photo looks if the tier wants them; redraw the title when they arrive. */
function prepare() {
  if (tier() === 'lite' || failed || loaded.has(home.theme)) return
  const pending = loadLooks(home.theme)
  const poll = () => {
    if (loaded.has(home.theme) || failed) return
    ui.progress(progress())
    requestAnimationFrame(poll)
  }
  poll()
  pending.then(
    () => onTitle && title(),
    (error) => {
      console.warn('Photo look unavailable, using lite', error)
      failed = true
      if (onTitle) title()
    },
  )
}
function title() {
  closeMenu()
  const designs = { runner: load(create('runner')), chaser: load(create('chaser')) }
  const looks = loaded.get(home.theme)
  if (tier() === 'max' && looks) void looks.street?.extras?.().catch(pressure)
  const view = render(designs, new Route(3, current), designs.runner.theme, looks ? tier() : 'lite', looks)
  if (/swiftshader|llvmpipe|software/i.test(gpu(view.canvas)) && !quality.hints.gpu) {
    quality.hints.gpu = 'software'
    quality.choose(setting)
  }
  let id = 0
  function loop(now: number) {
    view.title(now / 1000)
    id = requestAnimationFrame(loop)
  }
  loop(performance.now())
  onTitle = true
  cue('menu')
  closeMenu = () => {
    onTitle = false
    cancelAnimationFrame(id)
    view.dispose()
  }
  ui.menu(start, false, graphics())
  prepare()
}
/** Photo looks for a run's theme, showing the loading screen while they download. Undefined means lite. */
async function photoFor(themeId: string): Promise<Looks | undefined> {
  if (tier() === 'lite') return undefined
  const ready = loaded.get(themeId)
  if (ready || failed) return ready
  let done = false
  const pending = loadLooks(themeId).finally(() => (done = true))
  const poll = () => {
    if (done) return
    ui.loading(progress())
    requestAnimationFrame(poll)
  }
  poll()
  try {
    return await pending
  } catch (error) {
    console.warn('Photo look unavailable, using lite', error)
    failed = true
    return undefined
  }
}
async function start(role: Role) {
  if (busy) return
  busy = true
  try {
    const opponent = await store.pickOpponent(role, c.rating)
    const recording = create(role, opponent)
    const balance = Number(localStorage.getItem('tag-chain.wallet.v2'))
    recording.startWallet = Number.isSafeInteger(balance) && balance >= 0 ? balance : 0
    const author = load(recording),
      other = load(opponent)
    const designs = role === 'runner' ? { runner: author, chaser: other } : { runner: other, chaser: author }
    const items = new Route(opponent.seed, opponent.setId ?? 'city-1')
    const looks = await photoFor(other.theme.id)
    if (tier() === 'max' && looks) await looks.street?.extras?.().catch(pressure)
    closeMenu()
    closeMenu = () => {}
    play(recording, opponent, render(designs, items, other.theme, looks ? tier() : 'lite', looks), items)
  } catch (error) {
    console.error(error)
    ui.menu(start, true, graphics())
  } finally {
    busy = false
  }
}
function play(recording: RunRecording, opponent: RunRecording, view: ReturnType<typeof render>, items: Route) {
  const rate = throughput(),
    activeTier = tier()
  const { role } = recording
  cue('chase')
  view.canvas.addEventListener('webglcontextlost', pressure, { once: true })
  const bus = new Bus()
  const director = new CameraDirector(bus, role, ui.reduceMotion())
  ui.hud(bus, role)
  const pending: Action[] = []
  const detach = controls(view.canvas, (action) => pending.push(action))
  // Rules 5: the opponent follows its recording, then the autopilot; only a catch or the cap ends the run.
  const fresh = items.rules >= 5
  const recorded = reader(opponent)
  const read = fresh ? follow(opponent, items) : (s: ReturnType<typeof initial>) => recorded(s.tick)
  const accounts = role === 'runner' ? [recording, opponent] : [opponent, recording]
  let state = initial(accounts[0].startWallet, accounts[1].startWallet),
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
    if (state.result) {
      detach()
      recording.durationTicks = state.tick
      recording.result = state.result
      if (activeTier === tier())
        try {
          localStorage.setItem('tag-chain.good.v3', activeTier)
        } catch {}
      saving = store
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
    director.update(dt)
    accumulator += dt * c.hz * director.scale
    while (accumulator >= 1 && !state.result) {
      tick()
      accumulator--
    }
    if (debug.on) {
      debug.stats.tick = state.tick
      debug.stats.angle = director.angle
      debug.stats.scale = director.scale
      debug.stats.active = director.active
    }
    ui.sign(items, state[role].z, state.tick)
    view.frame(state, role, director.angle, dt)
    if (state.result) ended += real
    // A runner who got away gets time to turn and look back even without the final orbit (reduced motion).
    if (!state.result || director.active || (state.result === 'runner' && ended < 0.6)) requestAnimationFrame(frame)
    else {
      // The frame was drawn in this task, so the drawing buffer still holds it: keep it for the result screen.
      let still = ''
      try {
        still = view.canvas.toDataURL('image/webp', 0.8)
      } catch {}
      debug.endurance = null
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
          () => start(role),
          title,
          still,
          state.chaser.taken,
        ),
      )
    }
  }
  requestAnimationFrame(frame)
}
// Look-dev slice of the visual overhaul (docs/visual): a separate chunk, opened only with ?lookdev.
if (new URLSearchParams(location.search).has('lookdev')) void import('./visual/slice').then((m) => m.start())
else title()
