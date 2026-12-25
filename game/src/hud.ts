// What is on the screen during a run: the HUD and the place signs. Loads with a run, apart from the menu's screens (ui.ts).
import { fork } from './fork'
import { goalStrings } from './goal-strings'
import { steps } from './goals'
import { strings, outcome, paid, funds as money } from './strings'
import type { City } from './city'
import { config as c, dangerLevel, type DashLaw } from './config'
import { bundleValue } from './simulation'
import type { Bus, Reach, Role } from './types'
import { current, length, type Route } from './routes'
import { seen } from './hazards'
import { musicOn, toggleMusic } from './audio/control'
import { haptics } from './haptics'
import { sfx } from './audio/sfx'
import { Hints, hintsDue, markHints } from './hints'
import { bestCombo, closeCall, popScale, Row, Streak } from './feedback'
import { shown } from './scenery'
import { help, language, touch } from './ui'
const main = document.querySelector('main')!
/** This run's bribes (paid or taken), near misses and best close-call combo, counted by the HUD for the result screen. */
export const run = { bribes: 0, near: 0, combo: 0 }
/** Reduced motion: no kick and no floating; text still shows and fades. */
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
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
  const s = strings[language()]
  // First run of this role: the control, then the role's real rules (strings.hints), one at a time.
  const tips = hintsDue(localStorage, role) ? [help(), ...s.hints[role]] : []
  if (tips.length) markHints(localStorage, role)
  const swipe = tips.length > 0
  main.innerHTML = `<aside><div><b id="score"></b><b id="time"></b></div>
    <div id="funds"><span></span></div>${law ? '<div id="dash"><i></i><span></span><em></em></div>' : ''}
    <div><span id="near-by">${role === 'runner' ? s.danger : s.close}</span><meter min="0" max="1"></meter>
    <span id="gap"></span></div></aside><div id="sign"></div><div id="near" aria-hidden="true"></div><output></output><small>${tips.length ? '' : help()}</small><div id="edge"></div>
    ${tips.length ? `<div id="hint" role="status"${swipe ? ' class="swipe"' : ''}>${tips[0]}</div>` : ''}
    <button id="sound" type="button">${speaker}</button>`
  haptics(bus, role)
  sfx(bus, role)
  let hint = main.querySelector<HTMLElement>('#hint')
  let hints = new Hints(tips.length, 210, swipe)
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
  // The chaser's slipstream (sets with one): the line says so while it pulls.
  const reach = main.querySelector('#near-by')!
  let pulled = false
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
  // full), the move's name with what it still needs (a charged lunge works only right behind the runner), and the runner's cash multiplier while a combo raises the bundle value. Each DOM write
  // happens only when its value changes.
  const dash = main.querySelector<HTMLElement>('#dash')
  const ring = dash?.firstElementChild as HTMLElement | undefined,
    label = ring?.nextElementSibling,
    mult = label?.nextElementSibling
  // The meter is explained the first time it turns green, when the move works; using it dismisses the line.
  let teach = !!law && hintsDue(localStorage, `dash-${role}`)
  bus.on('dash', (who) => who === role && !teach && showHint(-1))
  const cost = law ? (role === 'runner' ? law.sprint.cost : law.lunge.cost) : 0
  let step = -1,
    ready: boolean | undefined,
    full = false,
    dashing = false,
    combo = 0,
    can: Reach | undefined
  const meterShow = (energy: number, next: number, on: boolean, reach: Reach) => {
    if (!law || !dash || !ring || !label || !mult) return
    const q = Math.round((Math.min(energy, law.max) / law.max) * 50)
    if (q !== step) ring.style.setProperty('--e', String((step = q) / 50))
    if (energy >= cost !== ready || (ready && reach !== can)) {
      can = reach
      ready = energy >= cost
      dash.classList.toggle('ready', ready)
      label.textContent = (role === 'runner' ? s.dashRunner : s.dashChaser) + (ready ? (can === 'now' ? ' ' + s.dashReady : ': ' + (can === 'far' ? s.lungeFar : s.lungeLane)) : '')
      dash.classList.toggle('wait', ready && can !== 'now')
      if (ready && teach) {
        teach = false
        markHints(localStorage, `dash-${role}`)
        hint?.remove()
        hint = document.createElement('div')
        hint.id = 'hint'
        hint.role = 'status'
        hint.textContent = (touch() ? s.dashHint : s.dashKey)[role]
        main.append(hint)
        shown = 0
        hints = new Hints(1, 240, false)
      }
    }
    if (energy >= law.max !== full) dash.classList.toggle('full', (full = energy >= law.max))
    if (on !== dashing) dash.classList.toggle('on', (dashing = on))
    if (next === combo) return
    if (next > combo) flash(next)
    combo = next
    run.combo = bestCombo(run.combo, next)
    const ratio = bundleValue(next, law) / law.values[0]
    mult.textContent = role === 'runner' && ratio > 1 ? s.combo.replace('{n}', ratio.toLocaleString(language())) : ''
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
    const minute = tick / 60 / c.hz
    if (role === 'runner' && minute < c.maxMinutes && steps.includes(minute)) {
      notify(goalStrings[language()].step.replace('{n}', String(minute)).replace('{m}', String(c.maxMinutes - minute)))
      until = tick + 210
    }
    if (bribed) notify(paid(language(), bribed, e.price))
    bribed = 0
    if (hint) showHint(hints.at(tick))
    if (tick > until) note.textContent = ''
    panel.classList.toggle('hit', e.hit)
    edge.classList.toggle('hit', e.hit)
    const near = role === 'runner' ? Math.max(0, Math.min(1, (c.lead * 0.8 - e.gap) / (c.lead * 0.6))) : 0
    edge.style.opacity = e.hit ? '' : (near * 0.85).toFixed(2)
    taken = e.taken
    fundsText.textContent = money(language(), role, e)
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
    if (e.draft !== undefined && e.draft !== pulled) {
      pulled = e.draft
      reach.textContent = pulled ? s.draft : s.close
      reach.classList.toggle('draft', pulled)
    }
    if (e.energy !== undefined) meterShow(e.energy, e.combo ?? 0, !!e.dashing, e.lunge ?? 'now')
  })
  bus.on('runEnded', (winner) => {
    main.querySelector('small')!.textContent = s.saving
    // Only the 30 minute cap gives the runner the win: say so while he stops and looks back.
    if (winner === 'runner') note.textContent = outcome(language(), role, winner, taken).line
    showHint(-1)
  })
  return () => {
    actedAt = tick
    if (!hint) return
    hints.acted()
    showHint(hints.at(tick))
  }
}
/** The running course as its city shows it (city.ts), kept from tick to tick. */
let shownRoute: { course: Route; view: Route } | undefined
/** Announce each transition two seconds before the seam. */
export function sign(course: Route, z: number, tick = 0, city?: City) {
  const node = main.querySelector<HTMLElement>('#sign')
  if (!node) return
  const route = (shownRoute?.course === course ? shownRoute : (shownRoute = { course, view: shown(course, city) })).view
  const i = Math.floor(z / length)
  const next = route.at(i + 1)
  // A bent underground variant names its type and side (underpass-turn: "underpass-left").
  const side = next.turn < 0 ? 'left' : 'right'
  const name = !next.turn ? next.type.id : next.type.id === 'turn' ? side : next.type.id.replace(/-turn$/, '') + '-' + side
  const labels: Record<string, string> = strings[language()].signs
  // A van that has stopped ahead (doors still shut or just opening) outranks the place sign.
  const van = [route.at(i), next].find((s) => s.van && s.van.z > z && tick >= s.van.stop && tick < s.van.open + 60)
  // The nearest of the street extras ahead comes before the place's name.
  let extra = ''
  for (const s of [route.at(i), next])
    for (const it of s.items)
      if (!extra && !it.fork && it.z > z && it.z - z < seen) extra = it.trail === 0 ? 'trail' : it.wide || it.ride !== undefined ? it.obstacle.kind : ''
  // A city's own streets: the name at the start of the run and before each change of street, else the kind of place.
  const near = (i + 1) * length - z < 24,
    to = city && (z < 30 ? city.street(0) : near && city.street(i + 1) !== city.street(i) ? city.street(i + 1) : undefined)
  // A fork ahead says which way is which until the choice is made.
  const here = route.at(i),
    at = next.type.id === 'fork' && next.index * length - z < 45 ? next : here.type.id === 'fork' && z - i * length < fork.from ? here : undefined
  if (at) {
    const l = strings[language()],
      left = route.shortcut(at.index * length) < 0
    node.textContent = `\u2190 ${left ? l.shortcut : l.longWay}  |  ${left ? l.longWay : l.shortcut} \u2192`
    return
  }
  node.textContent = van ? labels.van : extra ? labels[extra] : to ? to.name[language()] : near ? (labels[name] ?? '') : ''
}

