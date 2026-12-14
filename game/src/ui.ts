import { strings, outcome, funds as money, type Lang } from './strings'
import { content, home } from './content'
import { config as c } from './config'
import type { Bus, Role } from './types'
import type { Tier } from './look'
import { current, length, type Route } from './routes'
import type { Setting, Quality } from './tier'
import { musicOn, setMusic } from './audio/control'
const main = document.querySelector('main')!
let lang: Lang = navigator.language.startsWith('uk') ? 'uk' : 'en'
let reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
/** Read motion preference at run start. */
export function reduceMotion() {
  return reduced
}
function button(selector: string, fn: () => void) {
  main.querySelector<HTMLButtonElement>(selector)!.onclick = fn
}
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
/** Full-screen loading screen with a progress bar (0..1), shown before a run while photo assets download. */
export function loading(fraction: number) {
  if (!main.querySelector('article #load')) {
    const s = strings[lang]
    main.innerHTML = `<article><strong>${s.loading}</strong><div id="load"><span></span></div></article>`
  }
  progress(fraction)
}
/** Role selection. */
export function menu(start: (role: Role) => void, error = false, graphics?: Graphics) {
  const s = strings[lang]
  document.documentElement.lang = lang
  document.title = s.first + ' ' + s.second + s.dot + s.name
  main.innerHTML = `
    <header><b><i></i>${content.themes.get(home.theme).name[lang]}</b><button id="lang">${s.language}</button></header>
    <section><h1>${s.first} <em>${s.second}</em></h1>
    <strong>${error ? s.error : s.name}</strong><div id="load" hidden><span></span></div></section>
    <footer><div class="buttons"><button id="runner">${s.runner}</button>
    <button id="chaser">${s.chaser}</button></div>
    <p>${help()}</p><label><input type="checkbox" ${reduced ? 'checked' : ''}>${s.reduce}</label>
    <div id="motion" ${reduced ? '' : 'hidden'}>${s.notice}</div>
    <label><input type="checkbox" id="music" ${musicOn() ? 'checked' : ''}>${s.music}</label>
    ${graphics ? graphicsControl(graphics) : ''}<p class="ver">v3.1 &middot; ${current}</p></footer>`
  button('#lang', () => {
    lang = lang === 'uk' ? 'en' : 'uk'
    menu(start, error, graphics)
  })
  const select = main.querySelector('select')
  if (select && graphics) select.onchange = () => graphics.change(select.value as Setting)
  main.querySelector('input')!.onchange = (e) => {
    reduced = (e.target as HTMLInputElement).checked
    main.querySelector<HTMLElement>('#motion')!.hidden = !reduced
  }
  main.querySelector<HTMLInputElement>('#music')!.onchange = (e) => setMusic((e.target as HTMLInputElement).checked)
  for (const role of ['runner', 'chaser'] as const) button('#' + role, () => start(role))
}
/** Display counters without replacing the canvas or intercepting swipes. */
export function hud(bus: Bus, role: Role) {
  const s = strings[lang]
  main.innerHTML = `<aside><div><b>${role === 'runner' ? s.runnerRole : s.chaserRole}</b>
    <b id="time"></b><b id="score"></b></div>
    <div id="funds"></div>
    <div><span>${role === 'runner' ? s.danger : s.close}</span><meter min="0" max="1"></meter>
    <span id="gap"></span></div></aside><div id="sign"></div><output></output><small>${help()}</small><div id="edge"></div>`
  const meter = main.querySelector('meter')!
  const time = main.querySelector('#time')!,
    score = main.querySelector('#score')!,
    gap = main.querySelector('#gap')!
  const funds = main.querySelector('#funds')!
  const note = main.querySelector('output')!
  const panel = main.querySelector('aside')!
  // Red screen edge: flashes on a hit and, for the runner, grows as the unseen chaser closes in.
  const edge = main.querySelector<HTMLElement>('#edge')!
  let until = 0,
    tick = 0,
    taken = 0
  function notify(message: string) {
    note.textContent = message
    until = tick + 90
  }
  bus.on('bribe', (amount) => notify(s.paid + s.sep + s.currency + amount))
  // The same event reads differently by role: help for the runner, an obstacle for the chaser.
  bus.on('help', (grandma) =>
    notify(role === 'runner' ? (grandma ? s.grandma : s.woman) : grandma ? s.grandmaBlocks : s.womanBlocks),
  )
  bus.on('distanceChanged', (e) => {
    time.textContent = [Math.floor(e.tick / c.hz / 60), Math.floor(e.tick / c.hz) % 60]
      .map((n) => String(n).padStart(2, '0'))
      .join(':')
    score.textContent = Math.floor(e.metres) + s.m
    tick = e.tick
    if (tick > until) note.textContent = ''
    panel.classList.toggle('hit', e.hit)
    edge.classList.toggle('hit', e.hit)
    const near = role === 'runner' ? Math.max(0, Math.min(1, (c.lead * 0.8 - e.gap) / (c.lead * 0.6))) : 0
    edge.style.opacity = e.hit ? '' : (near * 0.85).toFixed(2)
    taken = e.taken
    funds.textContent = money(lang, role, e)
    meter.value = 1 - Math.min(1, e.gap / (c.lead * 1.5))
    gap.textContent = e.gap.toFixed(1) + s.m
  })
  bus.on('runEnded', (winner) => {
    main.querySelector('small')!.textContent = s.saving
    // Only the 30 minute cap gives the runner the win: say so while he stops and looks back.
    if (winner === 'runner') note.textContent = outcome(lang, role, winner, taken).line
  })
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
) {
  const s = strings[lang]
  const end = outcome(lang, role, winner, taken)
  main.innerHTML = `<article><strong>${s.chain} ${depth}</strong>
    <h2>${end.title}</h2><p>${end.line}</p>
    <b class="metres">${Math.floor(metres)} ${s.m}</b><p>${role === 'runner' ? `${s.wallet} ${s.currency}${wallet}` : `${s.taken} ${s.currency}${taken}`}</p>
    <div class="buttons"><button id="retry">${s.retry}</button>
    <button id="back">${s.menu}</button></div><p>${saved ? s.saved : s.error}</p></article>`
  const article = main.querySelector('article')!
  if (still) article.style.backgroundImage = `linear-gradient(#101f4299, #101f42e6 62%), url("${still}")`
  button('#retry', retry)
  button('#back', back)
  // Enter or Space starts the next run straight away on a keyboard.
  main.querySelector<HTMLButtonElement>('#retry')!.focus({ preventScroll: true })
}
/** Announce each transition two seconds before the seam. */
export function sign(route: Route, z: number, tick = 0) {
  const node = main.querySelector<HTMLElement>('#sign')
  if (!node) return
  const i = Math.floor(z / length)
  const next = route.at(i + 1)
  const name = next.turn ? (next.turn < 0 ? 'left' : 'right') : next.type.id
  const labels: Record<string, string> = strings[lang].signs
  // A van that has stopped ahead (doors still shut or just opening) outranks the place sign.
  const van = [route.at(i), next].find((s) => s.van && s.van.z > z && tick >= s.van.stop && tick < s.van.open + 60)
  node.textContent = van ? labels.van : (i + 1) * length - z < 24 ? (labels[name] ?? '') : ''
}

