import './shelf'
import { readLang, writeLang } from './lang'
import { strings, type Lang } from './strings'
import type { Tier } from './look'
import type { Setting, Quality } from './tier'
import type { Style } from './visual/style'
const main = document.querySelector('main')!
let lang: Lang = readLang(globalThis.localStorage, navigator.language)
/** The language in use, for the lazy screens. */
export const language = () => lang
/** Set what a tap on a button of the current screen does. */
export function button(selector: string, fn: () => void) {
  main.querySelector<HTMLButtonElement>(selector)!.onclick = fn
}
/** The player steers with a finger. */
export const touch = () => matchMedia('(pointer:coarse)').matches
/** The controls, in one line. */
export function help() {
  const s = strings[lang]
  return touch() ? s.touch : s.help
}
/** Graphics control shown in the menu: the setting, the tier in effect and download state. */
export interface Graphics {
  reason: Quality['reason']
  setting: Setting
  tier: Tier
  failed: boolean
  change: (setting: Setting) => void
  style: Style
  restyle: (style: Style) => void
}
/** Switch the shared language and remember it. */
export function toggleLanguage() {
  lang = lang === 'uk' ? 'en' : 'uk'
  writeLang(globalThis.localStorage, lang)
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
  if (!main.querySelector('article.loading:not(.boot)')) {
    document.documentElement.lang = lang
    main.innerHTML = `<article class="loading"><h1>${s.first} <em>${s.second}</em></h1><strong>${s.loading}</strong>
      <div id="load"><span></span></div><b class="pct" aria-live="polite"></b><p class="step"></p></article>`
  }
  progress(fraction)
  main.querySelector('.pct')!.textContent = `${Math.floor(fraction * 100)}%`
  main.querySelector('.step')!.textContent = s.loadingSteps[step] ?? ''
}
/** Why the menu is back without a run: it did not start, the opened link was damaged, or the picture was lost for good. */
export type Trouble = 'start' | 'link' | 'graphics'
/** No 3D graphics at all: say so with a way to try again, instead of a loading screen that never ends. */
export function broken() {
  const s = strings[lang]
  document.documentElement.lang = lang
  main.innerHTML = `<article class="loading"><h1>${s.first} <em>${s.second}</em></h1><p>${s.noGraphics}</p>
    <div class="buttons"><button id="reload">${s.reload}</button></div></article>`
  button('#reload', () => location.reload())
}
/** The run stands still while the browser restores a lost picture; the notice goes with the next tick. */
export function restoring() {
  const note = main.querySelector('output')
  if (note) note.textContent = strings[lang].restoring
}
/** The number of the countdown before a run goes on (0 takes it away). Touches the DOM only when it changes. */
export function countdown(n: number) {
  const text = n ? String(n) : ''
  let node = main.querySelector<HTMLElement>('#count')
  if ((node?.textContent ?? '') === text) return
  node?.remove()
  if (!n) return
  // A new node for each number starts its animation again.
  node = document.createElement('div')
  node.id = 'count'
  node.role = 'status'
  node.textContent = text
  main.append(node)
}
