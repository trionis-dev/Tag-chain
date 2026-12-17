import { strings, outcome, paid, funds as money, type Lang } from './strings'
import { content, home } from './content'
import { config as c, dangerLevel, type DashLaw } from './config'
import { bundleValue } from './simulation'
import type { Bus, Role } from './types'
import type { Tier } from './look'
import { current, length, worksLaw, type Route } from './routes'
import type { Setting, Quality } from './tier'
import { musicOn, setMusic, toggleMusic } from './audio/control'
import { canVibrate, haptics, hapticsOn, setHaptics } from './haptics'
import { sfx } from './audio/sfx'
import { Hints, hintsDue, markHints, resetHints } from './hints'
import { clock, closeCall, popScale, readBest, recordBest, Row, Streak } from './feedback'
import { bestCombo, cardFile, cardRows, downloadCard, offerCard, type CardFacts } from './card'
const main = document.querySelector('main')!
let lang: Lang = navigator.language.startsWith('uk') ? 'uk' : 'en'
function button(selector: string, fn: () => void) {
  main.querySelector<HTMLButtonElement>(selector)!.onclick = fn
}
/** This run's bribes (paid or taken), near misses and best close-call combo, counted by the HUD for the result screen. */
const run = { bribes: 0, near: 0, combo: 0 }
/** Reduced motion: no kick and no floating; text still shows and fades. */
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
function help() {
  const s = strings[lang]
  return matchMedia('(pointer:coarse)').matches ? s.touch : s.help
}
/** Graphics control shown in the menu: the setting, the tier in effect and download state. */
export interface Graphics {
  reason: Quality['reason']
  setting: Setting
  tier: Tier
  failed: boolean
  change: (setting: Setting) => void
}
function graphicsControl(g: Graphics) {
  const s = strings[lang]
  const names: Record<Setting, string> = { auto: s.auto, lite: s.lite, medium: s.medium, max: s.max }
  const choices = (['auto', 'lite', 'medium', 'max'] as const).map((k) => {
    const text = k === 'auto' ? `${names.auto} (${names[g.tier]})` : names[k]
    return `<option value="${k}"${k === g.setting ? ' selected' : ''}>${text}</option>`
  })
  const note = g.failed ? ` (${s.photoFailed})` : ''
  // One line under the select, only with what the select does not already say: a tier other than the
  // chosen one, and why (auto choice, frame drops, warning).
  const why = [
    g.setting !== 'auto' && g.setting !== g.tier ? names[g.tier] : '',
    g.setting === 'auto' || g.reason === 'drops' || g.reason === 'warning' ? s[g.reason] : '',
  ].filter(Boolean)
  const reason = why.length ? `<div class="reason">${why.join(' &middot; ')}</div>` : ''
  return `<label class="gfx">${s.graphics} <select>${choices.join('')}</select>${note}</label>${reason}`
}
/** Show download progress (0..1) under the title, or hide it with null. */
export function progress(fraction: number | null) {
  const bar = main.querySelector<HTMLElement>('#load')
  if (!bar) return
  bar.hidden = fraction === null
  bar.querySelector('span')!.style.width = `${Math.round((fraction ?? 0) * 100)}%`
}
/**
 * Full-screen loading screen, shown before the menu and before a run: the title, a progress bar (0..1) with its
 * percentage, and the step being prepared (a key of strings.loadingSteps). Called only while loading, never per frame.
 */
export function loading(fraction: number, step = '') {
  const s = strings[lang]
  if (!main.querySelector('article.loading')) {
    document.documentElement.lang = lang
    main.innerHTML = `<article class="loading"><h1>${s.first} <em>${s.second}</em></h1><strong>${s.loading}</strong>
      <div id="load"><span></span></div><b class="pct" aria-live="polite"></b><p class="step"></p></article>`
  }
  progress(fraction)
  main.querySelector('.pct')!.textContent = `${Math.floor(fraction * 100)}%`
  main.querySelector('.step')!.textContent = s.loadingSteps[step] ?? ''
}
/** Role selection. `daily` (streak shown today) adds the daily run button: pressed, the role buttons start the daily run. */
export function menu(start: (role: Role, daily?: boolean) => void, error = false, graphics?: Graphics, daily?: { streak: number; best: number }) {
  const s = strings[lang]
  document.documentElement.lang = lang
  document.title = s.first + ' ' + s.second + s.dot + s.name
  // Personal bests (set by the result screen), one line under the role buttons once a run has been saved.
  const bests = (['runner', 'chaser'] as const)
    .map((role) => [role === 'runner' ? s.runnerRole : s.chaserRole, readBest(localStorage, role)] as const)
    .filter(([, m]) => m > 0)
    .map(([name, m]) => `${name} ${m} ${s.m}`)
  main.innerHTML = `
    <header><b><i></i>${content.themes.get(home.theme).name[lang]}</b><button id="lang">${s.language}</button></header>
    <section><h1>${s.first} <em>${s.second}</em></h1>
    <strong>${error ? s.error : s.name}</strong><div id="load" hidden><span></span></div></section>
    <footer><div class="buttons"><button id="runner">${s.runner}</button>
    <button id="chaser">${s.chaser}</button></div>
    ${daily ? `<button id="daily" aria-pressed="false">${s.daily}${daily.streak ? s.dot + s.dailyStreak.replace('{n}', String(daily.streak)) : ''}${daily.best ? s.dot + s.best + ' ' + daily.best : ''}</button>` : ''}
    ${bests.length ? `<p class="records">${s.best}: ${bests.join(' &middot; ')}</p>` : ''}<p>${help()}</p><div class="opts"><label><input type="checkbox" id="music" ${musicOn() ? 'checked' : ''}>${s.music}</label>
    ${canVibrate() ? `<label><input type="checkbox" id="haptics" ${hapticsOn() ? 'checked' : ''}>${s.haptics}</label>` : ''}
    <button id="howto" type="button">${s.howto}</button></div>
    ${graphics ? graphicsControl(graphics) : ''}<p class="ver">v3.1 &middot; ${current}</p></footer>`
  button('#lang', () => {
    lang = lang === 'uk' ? 'en' : 'uk'
    menu(start, error, graphics, daily)
  })
  const select = main.querySelector('select')
  if (select && graphics) select.onchange = () => graphics.change(select.value as Setting)
  main.querySelector<HTMLInputElement>('#music')!.onchange = (e) => setMusic((e.target as HTMLInputElement).checked)
  const vibration = main.querySelector<HTMLInputElement>('#haptics')
  if (vibration) vibration.onchange = () => setHaptics(vibration.checked)
  // How to play: the first-run hints come back in the next run of each role.
  button('#howto', () => {
    resetHints(localStorage)
    const howto = main.querySelector<HTMLButtonElement>('#howto')!
    howto.textContent = s.howtoSet
    howto.disabled = true
  })
  const day = main.querySelector<HTMLButtonElement>('#daily')
  if (day) day.onclick = () => {
    const on = day.getAttribute('aria-pressed') !== 'true'
    day.setAttribute('aria-pressed', String(on))
    if (on) day.textContent = s.dailyPick
    else menu(start, error, graphics, daily)
  }
  for (const role of ['runner', 'chaser'] as const) button('#' + role, () => start(role, day?.getAttribute('aria-pressed') === 'true'))
}
/** Speaker icon of the sound button (music and effects): waves while sound is on, a cross when it is off (CSS shows one). */
const speaker =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3z"/><path class="wave" d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/><path class="cross" d="M16 9.5l5 5M21 9.5l-5 5"/></svg>'
/**
 * Display counters without replacing the canvas or intercepting swipes. Returns the function to call when the player
 * acts (it dismisses the first-run control hint). Everything here lives in `main` and on the run's bus, so the next
 * screen's innerHTML and the dropped bus release it. `law` (rules 9 only) adds the dash meter ring by the wallet line,
 * the simulation's close-call combo and the cash multiplier; without it the HUD is the released one.
 */
export function hud(bus: Bus, role: Role, law?: DashLaw) {
  const s = strings[lang]
  // First run of this role: the control, then two of the role's real rules (strings.hints), one at a time.
  const tips = hintsDue(localStorage, role) ? [help(), ...s.hints[role]] : []
  if (tips.length) markHints(localStorage, role)
  main.innerHTML = `<aside><div><b>${role === 'runner' ? s.runnerRole : s.chaserRole}</b>
    <b id="time"></b><b id="score"></b></div>
    <div id="funds"><span></span></div>${law ? '<div id="dash"><i></i><span></span><em></em></div>' : ''}
    <div><span>${role === 'runner' ? s.danger : s.close}</span><meter min="0" max="1"></meter>
    <span id="gap"></span></div></aside><div id="sign"></div><div id="near" aria-hidden="true"></div><output></output><small>${tips.length ? '' : help()}</small><div id="edge"></div>
    ${tips.length ? `<div id="hint" role="status" class="swipe">${tips[0]}</div>` : ''}
    <button id="sound" type="button">${speaker}</button>`
  haptics(bus, role)
  sfx(bus, role)
  const hint = main.querySelector<HTMLElement>('#hint')
  const hints = new Hints(tips.length)
  let shown = 0
  /** Show the hint due at this tick; touches the DOM only when it changes. */
  const showHint = (at: number) => {
    if (!hint || at === shown) return
    shown = at
    hint.classList.remove('swipe')
    if (at < 0) hint.remove()
    else {
      hint.textContent = tips[at]
      // Restart the fade-in for the next line.
      hint.style.animation = 'none'
      void hint.offsetWidth
      hint.style.animation = ''
    }
  }
  // Sound (music and effects) on/off during a run: the same setting as the menu switch. It sits above the canvas, so a tap here never
  // reaches the swipe handler; it drops focus so keys keep steering.
  const sound = main.querySelector<HTMLButtonElement>('#sound')!
  const show = () => {
    const on = musicOn()
    sound.classList.toggle('off', !on)
    sound.setAttribute('aria-label', on ? s.mute : s.unmute)
    sound.title = on ? s.mute : s.unmute
  }
  show()
  sound.onclick = () => {
    toggleMusic()
    show()
    sound.blur()
  }
  const meter = main.querySelector('meter')!
  const time = main.querySelector('#time')!,
    score = main.querySelector('#score')!,
    gap = main.querySelector('#gap')!
  const funds = main.querySelector<HTMLElement>('#funds')!
  const fundsText = funds.firstElementChild!
  const near = main.querySelector<HTMLElement>('#near')!
  const canvas = document.querySelector('canvas')
  const calm = still()
  run.bribes = run.near = run.combo = 0
  // Feedback (docs/feedback): Web Animations on a few DOM nodes, no layout reads; each animation ends by itself.
  const pops: HTMLElement[] = []
  const row = new Row(),
    streak = new Streak()
  let wallet = -1,
    hit = false,
    actedAt = -Infinity
  const pop = (amount: number) => {
    const node = pops.pop() ?? document.createElement('b')
    node.className = 'pop'
    node.textContent = '+' + s.currency + amount
    funds.append(node)
    const k = popScale(row.next(performance.now()))
    const from = `scale(${k})`
    node
      .animate(
        calm
          ? [{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }]
          : [{ transform: `translateY(4px) ${from}`, opacity: 0.4 }, { transform: `translateY(-4px) ${from}`, opacity: 1, offset: 0.2 }, { transform: `translateY(-14px) ${from}`, opacity: 0 }],
        { duration: 750, easing: 'ease-out' },
      )
      .finished.then(
        () => {
          node.remove()
          if (pops.length < 3) pops.push(node)
        },
        () => node.remove(),
      )
  }
  const note = main.querySelector('output')!
  const panel = main.querySelector('aside')!
  // Red screen edge: flashes on a hit and, for the runner, grows as the unseen chaser closes in.
  const edge = main.querySelector<HTMLElement>('#edge')!
  let until = 0,
    tick = 0,
    taken = 0,
    bribed = 0
  function notify(message: string) {
    note.textContent = message
    until = tick + 90
  }
  // The notice waits for the same tick's HUD update, which carries the doubled price of the next bribe.
  bus.on('bribe', (amount) => {
    bribed = amount
    run.bribes++
    // The money leaving (runner) or arriving (chaser) flashes the wallet readout.
    funds.animate([{ background: role === 'runner' ? '#ff4553' : '#22a84a' }, { background: '#ff455300' }], { duration: 600, easing: 'ease-out' })
  })
  /** The close-call label at the left: "Close!", then x2, x3 while they keep coming. */
  const flash = (n: number) => {
    run.near++
    near.textContent = s.closeCall + (n > 1 ? ' x' + n : '')
    near.animate(
      calm
        ? [{ opacity: 1 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }]
        : [{ transform: 'scale(1.35)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.75 }, { opacity: 0 }],
      { duration: 1100, easing: 'ease-out', fill: 'forwards' },
    )
  }
  // This role's near miss: x2, x3 while they keep coming within 4 s. Rules 9 shows the simulation's combo instead.
  bus.on('nearMiss', (who) => {
    // Only a late dodge is a close call: the simulation reports every pass beside an obstacle as a near miss.
    if (law || who !== role || !closeCall(tick, actedAt)) return
    flash(streak.hit(tick))
  })
  // Rules 9: the meter ring (energy in 2% steps; `ready` once the role's sprint or lunge cost is covered, a pulse when
  // full), the move's name, and the runner's cash multiplier while a combo raises the bundle value. Each DOM write
  // happens only when its value changes.
  const dash = main.querySelector<HTMLElement>('#dash')
  const ring = dash?.firstElementChild as HTMLElement | undefined,
    label = ring?.nextElementSibling,
    mult = label?.nextElementSibling
  const cost = law ? (role === 'runner' ? law.sprint.cost : law.lunge.cost) : 0
  let step = -1,
    ready: boolean | undefined,
    full = false,
    dashing = false,
    combo = 0
  const meterShow = (energy: number, next: number, on: boolean) => {
    if (!law || !dash || !ring || !label || !mult) return
    const q = Math.round((Math.min(energy, law.max) / law.max) * 50)
    if (q !== step) ring.style.setProperty('--e', String((step = q) / 50))
    if (energy >= cost !== ready) {
      ready = energy >= cost
      dash.classList.toggle('ready', ready)
      label.textContent = (role === 'runner' ? s.dashRunner : s.dashChaser) + (ready ? ' ' + s.dashReady : '')
    }
    if (energy >= law.max !== full) dash.classList.toggle('full', (full = energy >= law.max))
    if (on !== dashing) dash.classList.toggle('on', (dashing = on))
    if (next === combo) return
    if (next > combo) flash(next)
    combo = next
    run.combo = bestCombo(run.combo, next)
    const ratio = bundleValue(next, law) / law.values[0]
    mult.textContent = role === 'runner' && ratio > 1 ? s.combo.replace('{n}', ratio.toLocaleString(lang)) : ''
  }
  // The same event reads differently by role: help for the runner, an obstacle for the chaser.
  bus.on('help', (grandma) =>
    notify(role === 'runner' ? (grandma ? s.grandma : s.woman) : grandma ? s.grandmaBlocks : s.womanBlocks),
  )
  // Rules 6: a person stopped the chaser: an obstacle for him, the city's help for the runner.
  bus.on('stopped', (grandma) =>
    notify(role === 'chaser' ? (grandma ? s.grandmaBlocks : s.womanBlocks) : grandma ? s.grandma : s.woman),
  )
  bus.on('distanceChanged', (e) => {
    time.textContent = [Math.floor(e.tick / c.hz / 60), Math.floor(e.tick / c.hz) % 60]
      .map((n) => String(n).padStart(2, '0'))
      .join(':')
    score.textContent = Math.floor(e.metres) + s.m
    tick = e.tick
    if (bribed) notify(paid(lang, bribed, e.price))
    bribed = 0
    if (hint) showHint(hints.at(tick))
    if (tick > until) note.textContent = ''
    panel.classList.toggle('hit', e.hit)
    edge.classList.toggle('hit', e.hit)
    const near = role === 'runner' ? Math.max(0, Math.min(1, (c.lead * 0.8 - e.gap) / (c.lead * 0.6))) : 0
    edge.style.opacity = e.hit ? '' : (near * 0.85).toFixed(2)
    taken = e.taken
    fundsText.textContent = money(lang, role, e)
    // Start of a hit: a short decaying kick of the 3D view (a CSS transform on the canvas, not the camera).
    if (e.hit && !hit && canvas && !calm)
      canvas.animate(
        [{ transform: 'none' }, { transform: 'translate(-6px,4px)' }, { transform: 'translate(4px,-3px)' }, { transform: 'translate(-2px,1px)' }, { transform: 'none' }],
        { duration: 160, easing: 'ease-out' },
      )
    hit = e.hit
    // Cash taken: the runner's wallet grew without a bribe.
    if (role === 'runner' && wallet >= 0 && e.wallet > wallet) pop(e.wallet - wallet)
    wallet = e.wallet
    // Green only while a catch is covered: the runner's wallet holds the current bribe.
    funds.classList.toggle('short', role === 'runner' && e.wallet < e.price)
    meter.value = dangerLevel(e.gap)
    gap.textContent = e.gap.toFixed(1) + s.m
    if (e.energy !== undefined) meterShow(e.energy, e.combo ?? 0, !!e.dashing)
  })
  bus.on('runEnded', (winner) => {
    main.querySelector('small')!.textContent = s.saving
    // Only the 30 minute cap gives the runner the win: say so while he stops and looks back.
    if (winner === 'runner') note.textContent = outcome(lang, role, winner, taken).line
    showHint(-1)
  })
  return () => {
    actedAt = tick
    if (!hint) return
    hints.acted()
    showHint(hints.at(tick))
  }
}
/** End screen after saving. `still` is the last frame of the run (image URL), shown behind the result. */
export function result(
  role: Role,
  winner: Role,
  wallet: number,
  metres: number,
  depth: number,
  saved: boolean,
  retry: () => void,
  back: () => void,
  still = '',
  taken = 0,
  price = 0,
  ticks = 0,
  /** Daily-run streak after this run. Omit on an ordinary run: the card then has no streak row. */
  streak?: number,
) {
  const s = strings[lang]
  const end = outcome(lang, role, winner, taken, price ? { wallet, price } : undefined)
  // Personal best per role: only a saved run counts (a debug stage start or a failed save is not a record).
  const best = saved ? recordBest(localStorage, role, metres) : { best: readBest(localStorage, role), beaten: false }
  const mark = best.beaten
    ? `<mark class="best">${s.newBest}!</mark>`
    : best.best
      ? `<span class="best">${s.best} ${best.best} ${s.m}</span>`
      : ''
  const cell = (value: string | number, label: string) => `<div><b>${value}</b>${label}</div>`
  main.innerHTML = `<article><strong>${s.chain} ${depth}</strong>
    <h2>${end.title}</h2><p>${end.line}</p>
    <b class="metres">${Math.floor(metres)} ${s.m}</b>${mark}<p>${role === 'runner' ? `${s.wallet} ${s.currency}${wallet}` : `${s.taken} ${s.currency}${taken}`}</p>
    <div class="stats">${cell(clock(ticks, c.hz), s.time)}${cell(run.bribes, role === 'runner' ? s.bribesPaid : s.bribesTaken)}${cell(run.near, s.nearMisses)}</div>
    <div class="buttons"><button id="retry">${s.retry}</button>
    <button id="back">${s.menu}</button></div>
    <button id="share" type="button">${s.cardShare}</button><p>${saved ? s.saved : s.error}</p></article>`
  const article = main.querySelector('article')!
  if (still) article.style.backgroundImage = `linear-gradient(#101f4299, #101f42e6 62%), url("${still}")`
  button('#retry', retry)
  button('#back', back)
  const share = main.querySelector<HTMLButtonElement>('#share')!
  share.onclick = () => {
    const facts: CardFacts = {
      role,
      lang,
      metres,
      ticks,
      hz: c.hz,
      bribes: run.bribes,
      combo: run.combo,
      depth,
      ...(streak === undefined ? {} : { streak }),
    }
    share.disabled = true
    const canvas = document.createElement('canvas')
    const host = navigator as Navigator & { canShare?: (data: { files: File[] }) => boolean }
    cardFile(canvas, facts)
      .then((file) => offerCard(file, host, downloadCard, cardRows(facts).title))
      .then(
        () => {
          share.disabled = false
        },
        () => {
          share.disabled = false
          share.textContent = s.error
        },
      )
  }
  // Enter or Space starts the next run straight away on a keyboard.
  main.querySelector<HTMLButtonElement>('#retry')!.focus({ preventScroll: true })
}
/** Announce each transition two seconds before the seam. */
export function sign(route: Route, z: number, tick = 0) {
  const node = main.querySelector<HTMLElement>('#sign')
  if (!node) return
  const i = Math.floor(z / length)
  const next = route.at(i + 1)
  // A bent underground variant names its type and side (underpass-turn: "underpass-left").
  const side = next.turn < 0 ? 'left' : 'right'
  const name = !next.turn ? next.type.id : next.type.id === 'turn' ? side : next.type.id.replace(/-turn$/, '') + '-' + side
  const labels: Record<string, string> = strings[lang].signs
  // A van that has stopped ahead (doors still shut or just opening) outranks the place sign.
  const van = [route.at(i), next].find((s) => s.van && s.van.z > z && tick >= s.van.stop && tick < s.van.open + 60)
  if (van) {
    node.textContent = labels.van
    return
  }
  // Rules 9: a roadworks barrier within its cone distance, then a scooter crossing, outrank the place name.
  const ahead = [route.at(i), next].flatMap((s) => s.items)
  const works = ahead.find((it) => it.obstacle.kind === 'works' && it.z > z && it.z - z <= worksLaw.seen)
  if (works) {
    node.textContent = strings[lang].roadworks
    return
  }
  const scooter = ahead.find((it) => it.obstacle.kind === 'scooter' && it.z > z && it.z - z <= 25)
  node.textContent = scooter ? strings[lang].scooter : (i + 1) * length - z < 24 ? (labels[name] ?? '') : ''
}

