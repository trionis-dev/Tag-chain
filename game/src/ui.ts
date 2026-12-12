import { strings, type Lang } from './strings'
import { content, home } from './content'
import { config as c } from './config'
import type { Bus, Role } from './types'
import type { Tier } from './look'
import { current, length, type Route } from './routes'
import type { Setting, Quality } from './tier'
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
  return `<label class="gfx">${s.graphics} <select>${choices.join('')}</select>${note}</label><div class="reason">${names[g.tier]}${g.setting === 'auto' || g.reason === 'drops' || g.reason === 'warning' ? ' &middot; ' + s[g.reason] : ''}</div>`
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
  for (const role of ['runner', 'chaser'] as const) button('#' + role, () => start(role))
}
/** Display counters without replacing the canvas or intercepting swipes. */
export function hud(bus: Bus, role: Role) {
  const s = strings[lang]
  main.innerHTML = `<aside><div><b>${role === 'runner' ? s.runnerRole : s.chaserRole}</b>
    <b id="time"></b><b id="score"></b></div>
    <div id="funds"></div>
    <div><span>${role === 'runner' ? s.danger : s.close}</span><meter min="0" max="1"></meter>
    <span id="gap"></span></div></aside><div id="sign"></div><output></output><small>${help()}</small>`
  const meter = main.querySelector('meter')!
  const time = main.querySelector('#time')!,
    score = main.querySelector('#score')!,
    gap = main.querySelector('#gap')!
  const funds = main.querySelector('#funds')!
  const note = main.querySelector('output')!
  const panel = main.querySelector('aside')!
  let until = 0,
    tick = 0
  function notify(message: string) {
    note.textContent = message
    until = tick + 90
  }
  bus.on('bribe', (amount) => notify(s.paid + s.sep + s.currency + amount))
  bus.on('help', (grandma) => notify(grandma ? s.grandma : s.woman))
  bus.on('distanceChanged', (e) => {
    time.textContent = [Math.floor(e.tick / c.hz / 60), Math.floor(e.tick / c.hz) % 60]
      .map((n) => String(n).padStart(2, '0'))
      .join(':')
    score.textContent = Math.floor(e.metres) + s.m
    tick = e.tick
    if (tick > until) note.textContent = ''
    panel.classList.toggle('hit', e.hit)
    funds.textContent =
      s.wallet +
      ' ' +
      s.currency +
      e.wallet +
      s.sep +
      s.price +
      ' ' +
      s.currency +
      e.price +
      (role === 'chaser' ? s.sep + s.taken + ' ' + s.currency + e.taken : '')
    meter.value = 1 - Math.min(1, e.gap / (c.lead * 1.5))
    gap.textContent = e.gap.toFixed(1) + s.m
  })
  bus.on('runEnded', () => {
    main.querySelector('small')!.textContent = s.saving
  })
}
/** End screen after saving. */
export function result(
  role: Role,
  winner: Role,
  wallet: number,
  metres: number,
  depth: number,
  saved: boolean,
  retry: () => void,
  back: () => void,
) {
  const s = strings[lang]
  const caught = winner === 'chaser'
  const frames = caught ? `<div id="caught" style="display:flex;gap:4px;justify-content:center;margin:8px 0">${caughtFrames.map((src, i) => `<img src="${src}" alt="" width="96" height="54" style="opacity:${i===0?1:0.7}" loading="lazy">`).join('')}</div>` : ''
  main.innerHTML = `<article><strong>${s.chain} ${depth}</strong>
    <h2>${role === winner ? s.win : s.loss}</h2><p>${winner === 'runner' ? s.escaped : s.tagged}</p>
    ${frames}
    <p>${Math.floor(metres)} ${s.m}${s.sep}${s.wallet} ${s.currency}${wallet}</p>
    <div class="buttons"><button id="retry">${s.retry}</button>
    <button id="back">${s.menu}</button></div><p>${saved ? s.saved : s.error}</p></article>`
  button('#retry', retry)
  button('#back', back)
  if (caught) {
    const imgs = main.querySelectorAll('#caught img')
    let i = 0
    const cycle = () => { imgs.forEach((img, j) => (img as HTMLImageElement).style.opacity = j === i ? '1' : '0.6'); i = (i + 1) % imgs.length }
    const id = setInterval(cycle, 600)
    main.addEventListener('click', () => clearInterval(id), { once: true })
  }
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

// Caught sequence assets (lazy, result screen only)
const caughtFrames = [
  new URL('./skins/assets/seq-caught-1.webp', import.meta.url).href,
  new URL('./skins/assets/seq-caught-2.webp', import.meta.url).href,
  new URL('./skins/assets/seq-caught-3.webp', import.meta.url).href,
]
