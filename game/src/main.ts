import './shelf'
import './style.css'
import { challengeUrl, readChallenge, type Challenge } from './challenge'
import type { Duel, Track } from './duel'
import { Bus, type Role, type Action, type RunRecording } from './types'
import { capTicks, config as c } from './config'
import { Route, current, length, tempoAt } from './routes'
import { initial, step } from './simulation'
import { autopilot, steer } from './bot'
import { create, load, reader, opponent as follow, dailyOpponent, scriptedWallet, LocalRecordingStore, type RecordingStore } from './recordings'
import { dailyOn, dailyWallet, markDaily, readDaily, readDay, seedOf, shownStreak, today } from './daily'
import { runScenery } from './scenery'
import { render } from './render'
import { admit, controls, dashRules } from './input'
import { content, readCity } from './content'
import { loadLooks, loaded, progress, type Looks } from './photo'
import { Quality, throughput, chosenSetting, readSetting, writeSetting, type Setting } from './tier'
import { runSteps, type Step } from './loading'
import { debug } from './debug'
import { probe as perf } from './probe'
import type { Tier } from './look'
import * as ui from './ui'
import { Countdown, Picture } from './picture'
import { cue, prepareMusic } from './audio/control'
import { camFeel } from './visual/chasecam'
import { texture } from './skins/kit'
import { heroesFor } from './visual/tiers'
import { readStyle, writeStyle, type Style } from './visual/style'
import { nextTurn } from './visual/daytime'
import { worn } from './wear'

readCity(localStorage)
const store: RecordingStore = new LocalRecordingStore(localStorage, Math.random)
let busy = false
let closeMenu = () => {}
let onTitle = false
let setting: Setting = readSetting(localStorage, location.search)
let style: Style = readStyle(localStorage, location.search)
/** The comic style's code (its own chunk), loaded behind the loading screen; undefined draws classic. */
let comic: typeof import('./visual/comic').comic | undefined
/** Debug hooks of a run (`?debug` only, its own chunk). */
let hooks: typeof import('./endurance') | undefined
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
}, !chosenSetting(localStorage, location.search))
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
    style,
    restyle(next) {
      style = next
      writeStyle(localStorage, next)
      if (onTitle) title()
    },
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
/** Seconds the last picture plays on before the result screen: the getaway's look back, and the impact of a catch. */
const endBeat = { runner: 0.6, chaser: 0.4 } as const
/**
 * Photo looks of a theme (and max's normal maps), reporting download progress. Undefined means lite: the tier is
 * lite, or the download failed (then the session stays on lite, as before).
 */
async function looksFor(themeId: string, report: (f: number) => void): Promise<Looks | undefined> {
  if (tier() === 'lite') return undefined
  let looks = loaded.get(themeId)
  if (!looks && !failed) {
    // The shop windows and max's normal maps load beside the street's pictures, not after them.
    texture('shops').catch(() => {})
    if (tier() === 'max') for (const n of ['asphalt_n', 'paving_n']) texture(n, false, true).catch(() => {})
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
/** Fetch the code of the chosen style. A failed download draws classic this time and is tried again by the next screen. */
async function styleCode() {
  if (style === 'comic')
    comic ??= await import('./visual/comic').then(
      (m) => m.comic,
      (error) => void console.warn('Comic style unavailable, using classic', error),
    )
}
/** Streets of a city that brings its own (city.ts), on every tier. Without them the city is drawn with the usual houses. */
async function cityOf(themeId: string) {
  const theme = content.themes.get(themeId)
  if (theme.city && !theme.built) theme.built = await theme.city().catch((error) => void console.warn('City streets unavailable', error))
}
const styled = () => (style === 'comic' ? comic : undefined)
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
  const photo = !!content.themes.get(themeId).photo
  const fetching = photo && tier() !== 'lite' && !failed && !loaded.has(themeId)
  ui.loading(0, fetching ? 'street' : 'scene')
  const share = fetching ? 0.4 : 0
  // The heroes' files download and decode beside the street's, not after them.
  if (photo && heroesFor(tier(), !failed)) import('./visual/hero').then((m) => m.readyHeroes(tier()), () => {})
  const first = await runSteps([{ id: 'street', weight: 1, run: (r) => Promise.all([photo && looksFor(themeId, r), photo && styleCode(), cityOf(themeId)]) }], (f, id) => ui.loading(f * share, id), deadline)
  Object.assign(ms, first.ms)
  const theme = content.themes.get(themeId)
  if (theme.city && !photo && !theme.built) throw Error(theme.id)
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
/** Show the city and character menu. `error` says there why the run or the opened link did not start. */
async function title(error: ui.Trouble | null = null) {
  closeMenu()
  closeMenu = () => {}
  if (debug.on) debug.stats.tier = ''
  let dispose: () => void
  try {
    const { openMenu } = await import('./menu')
    dispose = openMenu(start, enter, error, graphics(), dailyOn ? { ...shownStreak(readDaily(localStorage), today()), day: readDay(localStorage, today()) } : undefined)
  } catch (problem) {
    console.error(problem)
    return ui.broken()
  }
  perf.phase = 'menu'
  onTitle = true
  cue('menu')
  closeMenu = () => {
    onTitle = false
    dispose()
  }
  void import('./offline').then((m) => m.offline()).catch(() => {})
}
/** The state a run starts with: a playtest may ask for a later moment (endurance.ts). */
const staged = (items: Route, state: ReturnType<typeof initial>) => hooks?.staged(items, state) ?? state
/**
 * `daily`: today's daily run (`dailySet`, the day's seed, the scripted daily opponent) instead of matchmaking. `again`: the
 * same street against this opponent of the last run, on the player's word.
 */
async function start(role: Role, daily = false, challengeSeed?: number, duel?: Duel, again?: RunRecording) {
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
    const otherRole = role === 'runner' ? 'chaser' : 'runner'
    // With no recorded inputs, follow() drives the opponent on autopilot from tick zero.
    const opponent = challengeSeed !== undefined
      ? (duel?.other ?? create(otherRole, undefined, challengeSeed))
      : daily ? dailyOpponent(otherRole, seedOf(day)) : (again ?? (await store.pickOpponent(role, c.rating)))
    if (challengeSeed !== undefined && !duel && otherRole === 'runner') opponent.startWallet = scriptedWallet
    const recording = create(role, opponent)
    recording.cosmetics = worn(localStorage, role)
    const balance = duel ? duel.goal.wallet : challengeSeed !== undefined ? 0 : daily ? (role === 'runner' ? dailyWallet : 0) : Number(localStorage.getItem('tag-chain.wallet.v2'))
    recording.startWallet = Number.isSafeInteger(balance) && balance >= 0 ? balance : 0
    const author = load(recording),
      other = load(opponent)
    const designs = role === 'runner' ? { runner: author, chaser: other } : { runner: other, chaser: author }
    // Debug set run (`?debug&set=city-8[&metro]`): the set and seed of the playtest; otherwise the opponent's.
    const test = challengeSeed === undefined && debug.on && debug.set ? (await import('./trial')).trial(debug.set, opponent.seed, debug.stage, debug.metro) : null
    if (test) debug.stage = test.stage
    const items = new Route(test?.seed ?? opponent.seed, test?.set ?? opponent.setId ?? 'city-1')
    if (debug.on) hooks ??= await import('./endurance')
    const accounts = role === 'runner' ? [recording, opponent] : [opponent, recording]
    const state = staged(items, initial(accounts[0].startWallet, accounts[1].startWallet))
    const [race, screen] = await Promise.all([duel && raceFor(duel), import('./hud'), runScenery()])
    const view = await loadScreen(
      author.theme.id,
      (looks) => render(designs, items, author.theme, looks ? tier() : 'lite', looks, race && ((scene) => race.rival(scene, items, author, role, race.track, race.end)), author.theme.built?.river ? undefined : styled(), daily || challengeSeed !== undefined ? undefined : nextTurn(localStorage)),
      { state, role },
      [{ id: 'music', weight: 1, optional: true, timeout: musicWait, run: () => music }],
    )
    play(recording, opponent, view, items, daily ? day : undefined, screen, challengeSeed, duel, race)
  } catch (error) {
    console.error(error)
    void title('start')
  } finally {
    busy = false
  }
}
/** A duel's lazy parts: the replayed recording (null: only the numbers are raced), the HUD line and the street figure. */
async function raceFor(duel: Duel) {
  const [m, hud, street] = await Promise.all([import('./duel'), import('./duel-view'), import('./visual/rival')])
  const track: Track | null = (duel.track ??= await m.trace(duel))
  return { track, hud: hud.duelHud, rival: street.rival, end: street.endOf(duel.role, duel.goal.metres) }
}
function play(
  recording: RunRecording,
  opponent: RunRecording,
  view: ReturnType<typeof render>,
  items: Route,
  day: string | undefined,
  screen: typeof import('./hud'),
  challengeSeed?: number,
  duel?: Duel,
  race?: Awaited<ReturnType<typeof raceFor>>,
) {
  // Packs this run into its challenge link at the end; asked for now, so the result screen never waits for it.
  const links = import('./duel').catch(() => null)
  const screens = import('./result').catch(() => null)
  const rate = throughput(),
    activeTier = tier()
  const { role } = recording
  perf.phase = 'run'
  cue('chase')
  view.canvas.addEventListener('webglcontextlost', pressure, { once: true })
  // Without a picture nobody can steer: the simulation stands still until the context is back.
  const picture = new Picture()
  view.canvas.addEventListener('webglcontextlost', () => {
    picture.lost(performance.now())
    ui.restoring()
  })
  view.canvas.addEventListener('webglcontextrestored', () => {
    picture.back()
    drawn = ''
    if (!held) count.start(performance.now())
  })
  // Back from a call or another tab: 3, 2, 1 before the run goes on.
  const count = new Countdown()
  const returned = () => {
    drawn = ''
    if (!document.hidden && !state.result && !held) count.start(performance.now())
  }
  // Paused by the player (pause.ts): the run stands still. `drawn`: size of the window its last picture was drawn for.
  let held = false,
    drawn = '',
    left = false
  /** The player drops the run: nothing of it is kept. */
  const quit = (next: () => void) => {
    left = true
    detach()
    unpause()
    document.removeEventListener('visibilitychange', returned)
    view.canvas.removeEventListener('webglcontextlost', pressure)
    view.dispose()
    next()
  }
  const bus = new Bus()
  // Rules 9: the dash meter in the HUD and `S` on swipe up / Space / ArrowUp / W; older sets never record `S` (F11).
  const dash = items.rules >= dashRules
  const acted = screen.hud(bus, role, dash ? items.dash : undefined, items, () => state[role])
  const steered = camFeel(bus, role, view.cam)
  const pending: Action[] = []
  const detach = controls(
    view.canvas,
    (action) => {
      // Swipes made before the run goes on would all land in its first tick.
      if (held || count.at(performance.now()) || !admit(action, items.rules)) return
      pending.push(action)
      acted()
      steered()
    },
    dash,
  )
  const unpause = screen.pausing(ui.language(), {
    hold() {
      held = true
      drawn = ''
    },
    resume() {
      held = false
      count.start(performance.now())
    },
    again: () => quit(() => void start(role, !!day, challengeSeed, duel, day || challengeSeed !== undefined ? undefined : opponent)),
    leave: () => quit(() => void title()),
  })
  document.addEventListener('visibilitychange', returned)
  // Rules 5: the opponent follows its recording, then the autopilot; only a catch or the cap ends the run.
  const fresh = items.rules >= 5
  const recorded = reader(opponent)
  const accounts = role === 'runner' ? [recording, opponent] : [opponent, recording]
  const start0 = initial(accounts[0].startWallet, accounts[1].startWallet)
  // Debug stage start or set run (playtest): the opponent's recording does not fit a later start or another
  // set, so it plays on the autopilot (and the run stores no recording and leaves the wallet, see below).
  const test = staged(items, start0) !== start0 || (debug.on && !!debug.set && items.set === debug.set)
  const read = test
    ? (s: ReturnType<typeof initial>) => autopilot(s, opponent.role, items)
    : fresh
      ? follow(opponent, items)
      : (s: ReturnType<typeof initial>) => recorded(s.tick)
  let state = staged(items, start0),
    before = state,
    last = performance.now(),
    accumulator = 0,
    ended = 0
  if (debug.on) {
    hooks?.endurance(view)
    debug.route = items
  }
  if (duel && race) race.hud(ui.language(), bus, duel, race.track)
  let saving: Promise<boolean> | undefined
  // The runner nobody caught sees the dawn over the city (dawn.ts, fetched in the last minute).
  let dawn: Promise<void> | undefined,
    sunrise: typeof import('./dawn') | undefined,
    finale: import('./dawn').Finale | undefined
  function tick() {
    const actions = pending.splice(0)
    // Debug only (tools/shots.mjs): the local role plays itself with the autopilot, recorded as its inputs.
    if (debug.on && debug.auto)
      actions.push(...(role === 'runner' ? steer(state.runner, role, items, state.tick + 1) : autopilot(state, role, items)))
    for (const action of actions) recording.inputs.push([state.tick, action])
    const other = read(state)
    const inputs = role === 'runner' ? { runner: actions, chaser: other } : { runner: other, chaser: actions }
    before = state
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
    if (role === 'runner' && state.tick > capTicks - 60 * c.hz) dawn ??= import('./dawn').then((m) => void (sunrise = m), () => {})
    if (state.result) {
      if (state.result === 'runner') finale = sunrise?.finale(ui.language(), items, state, content.themes.get(recording.mapThemeId).built, view.cam)
      detach()
      unpause()
      document.removeEventListener('visibilitychange', returned)
      recording.durationTicks = state.tick
      recording.result = state.result
      if (activeTier === tier())
        try {
          localStorage.setItem('tag-chain.good.v3', activeTier)
        } catch {}
      // A finished daily run counts for its day's streak (the day it started).
      if (day && !test) markDaily(localStorage, day)
      // Challenges and debug runs leave the chain and the saved wallet alone; a daily run only the wallet.
      saving = test || challengeSeed !== undefined
        ? Promise.resolve(false)
        : store
            .save(recording)
            .then(() => {
              if (!day) localStorage.setItem('tag-chain.wallet.v2', String(state[role].wallet))
            })
            .then(
              () => true,
              () => false,
            )
    }
  }
  function frame(now: number) {
    if (left) return
    const real = Math.max(0, Math.min(c.frameLimit, (now - last) / 1000))
    const sight = picture.at(performance.now()),
      blind = sight !== 'seen'
    if (sight === 'gone' && !state.result) {
      return quit(() => void title('graphics'))
    }
    const wait = blind || held || state.result ? 0 : count.at(performance.now())
    ui.countdown(wait)
    const dt = debug.paused || blind || held || wait ? 0 : real * debug.timeScale
    // What this run draws is judged, never a lower tier it already asked for (that one starts with the next run).
    if (!debug.on && !blind && !held && !wait && !document.hidden && quality.selected === activeTier) quality.sample(now - last, rate)
    last = now
    // A paused run keeps its picture: one frame is enough until the window changes.
    if (held && !blind) {
      const size = `${innerWidth}x${innerHeight}`
      if (size === drawn) return void requestAnimationFrame(frame)
      drawn = size
    }
    accumulator += dt * c.hz * tempoAt(items.tempo, state.tick)
    while (accumulator >= 1 && !state.result) {
      tick()
      accumulator--
    }
    if (debug.on) debug.stats.tick = state.tick
    screen.sign(items, state[role].z, state.tick, content.themes.get(recording.mapThemeId).built, state[role].lane)
    // The cars glide between ticks: the share of the next tick already elapsed (the clock runs ahead of the state).
    const sub = Math.min(1, Math.max(0, accumulator))
    // On a quickening clock a frame holds one tick or two: the runners glide between ticks too.
    if (debug.on) debug.stats.lane = state[role].lane
    if (state.result) ended += real
    view.frame(finale ? finale.at(ended) : items.tempo && !state.result ? glide(before, state, sub) : state, role, dt, sub)
    // A runner who got away gets time to turn and look back before the result screen; a catch lands first.
    if (!state.result || ended < (finale?.seconds ?? endBeat[state.result])) requestAnimationFrame(frame)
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
      const metres = a.z - (role === 'runner' ? c.lead : 0)
      Promise.all([saving!, links, screens]).then(([saved, m, screen]) => {
        // Without the screen (its file did not arrive) the run is saved all the same: back to the menu.
        if (!screen) return title()
        screen.result(
          role,
          recording.result,
          a.wallet,
          metres,
          recording.meta.depth,
          challengeSeed === undefined ? saved : null,
          () => start(role, !!day, challengeSeed, duel),
          () => title(),
          still,
          state.chaser.taken,
          state.price,
          recording.durationTicks,
          day ? shownStreak(readDaily(localStorage), day).streak : undefined,
          // A debug start or set run does not replay from its inputs, so it shares at most the seed.
          m && !test ? m.runLink(recording, opponent, metres, location.href).url : challengeUrl(items.seed, role, location.href),
          duel?.goal,
          // A plain run goes on to a new street; this one again only on request.
          day || challengeSeed !== undefined || test ? undefined : () => start(role, false, undefined, undefined, opponent),
          test ? undefined : day,
        )
      })
    }
  }
  requestAnimationFrame(frame)
}
/** The state with both actors moved on by the share of the next tick already elapsed, at the pace of their last one. View only. */
function glide(before: ReturnType<typeof initial>, state: ReturnType<typeof initial>, sub: number) {
  const on = (role: Role) => {
    const a = state[role],
      moved = a.z - before[role].z
    // A setback is a jump, not a pace.
    return moved > 0 && moved < 0.5 ? { ...a, z: a.z + moved * sub } : a
  }
  return { ...state, runner: on('runner'), chaser: on('chaser') }
}
/** A duel link was opened: say what to beat and wait for the tap that starts it. */
async function invite(link: Challenge) {
  try {
    const [m, view] = await Promise.all([import('./duel'), import('./duel-view')])
    const duel = m.open(link)
    if (!duel) return void title('link')
    const chase = await m.pursuit(duel)
    // Opened from the menu: its stage goes before the invitation takes the page.
    closeMenu()
    closeMenu = () => {}
    view.invite(ui.language(), duel, (d) => void start(d.role, false, d.seed, d), () => void title(), chase)
    view.ahead(tier(), style)
  } catch (error) {
    console.error(error)
    void title('start')
  }
}
/** Go into a challenge, from the page address or the menu: numbers to beat are shown first, a seed alone starts at once. */
function enter(link: Challenge) {
  if (link.goal) void invite(link)
  else void start(link.role, false, link.seed)
}
// Look-dev slice of the visual overhaul (docs/visual): a separate chunk, opened only with ?lookdev.
const params = new URLSearchParams(location.search)
if (params.has('bench') || params.has('lookdev')) document.querySelector('main')!.textContent = ''
const challenge = readChallenge(location.search)
if (params.get('bench') === '1') void import('./bench').then((m) => m.start(params.get('tier')))
else if (params.has('lookdev')) void import('./visual/slice').then((m) => m.start())
else if (challenge === 'bad') void title('link')
else if (challenge) enter(challenge)
else title()
// Phone performance overlay (docs/visual/perf): a separate chunk, opened only with ?perf.
if (perf.on && params.get('bench') !== '1') void import('./perf').then((m) => m.start(quality))
