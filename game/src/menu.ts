import { strings, type Lang } from './strings'
import { content, defaults, home, writeCity } from './content'
import type { DayBest } from './daily'
import type { Role } from './types'
import type { Challenge } from './challenge'
import { current } from './routes'
import type { Setting } from './tier'
import { styles, type Style } from './visual/style'
import { musicOn, setMusic } from './audio/control'
import { canVibrate, hapticsOn, setHaptics } from './haptics'
import { resetHints } from './hints'
import { readBest } from './feedback'
import { button, language, toggleLanguage, type Graphics, type Trouble } from './ui'
import { menuStage } from './menu-stage'
import { backdrop } from './menu-state'
import { worn } from './wear'
import './menu.css'

function graphicsControl(g: Graphics, lang: Lang) {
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
  const looks = styles.map((k) => `<option value="${k}"${k === g.style ? ' selected' : ''}>${s.styles[k]}</option>`)
  return `<label class="gfx">${s.graphics} <select id="tier">${choices.join('')}</select>${note}</label>
    <label class="gfx">${s.style} <select id="style">${looks.join('')}</select></label>${reason}`
}

const roles = ['runner', 'chaser'] as const
/** Left to right on screen: the chaser follows from the van, the runner leads on the right. */
const chaseOrder = ['chaser', 'runner'] as const
const icon = (path: string) => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
  stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`
const shirt = icon('M8 3a4 4 0 0 0 8 0l6 3-2 6-3-1v10H7V11l-3 1-2-6z')
const calendar = icon('M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M9 15l2 2 4-4')
const flag = icon('M5 21V4m0 1c5-3 9 3 14 0v9c-5 3-9-3-14 0')
const sliders = icon('M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10M7 4h4v4H7zM13 10h4v4h-4zM7 16h4v4H7z')
let settings = false
let selected: Role = 'runner'
let today = false

/** One persistent stage per visit. Switching the language only rebuilds the controls. */
export function openMenu(start: (role: Role, daily: boolean) => void, enter: (link: Challenge) => void, error: Trouble | null, graphics: Graphics, daily?: { streak: number; best: number; day: DayBest }) {
  const main = document.querySelector('main')!
  const themes = content.themes.all()
  const art = import.meta.env.BASE_URL + 'menu/'
  main.innerHTML = `<div class="lobby">
    <div class="panorama" aria-hidden="true">${themes.filter(t => t.cityId !== 'tisza').map(t =>
      `<img class="street" data-place="${t.cityId}" src="${art}${backdrop(t.id)}" alt="">`).join('')}</div>
    <div class="ground" aria-hidden="true"></div>
    <div class="embers"></div><div class="cast">${chaseOrder.map(r =>
      `<span class="figure ${r}" aria-hidden="true"><img class="${r}" src="${art}${r}.webp" alt=""></span>`).join('')}</div><div class="controls"></div></div>`
  const lobby = main.querySelector<HTMLElement>('.lobby')!
  const controls = lobby.querySelector<HTMLElement>('.controls')!
  const cast = lobby.querySelector<HTMLElement>('.cast')!
  const stage = menuStage(lobby)
  // The illustrated cutouts are fixed art, so the worn outfit (or cap) colour shows as an accent glow on each figure.
  function applyTints() {
    for (const role of roles) {
      const loadout = worn(localStorage, role)
      const usual = content.characters.get(role)
      const colour = loadout.outfit !== defaults.outfit ? content.cosmetics.get(loadout.outfit).tint ?? usual.jacket
        : loadout.cap !== defaults.cap ? content.cosmetics.get(loadout.cap).tint ?? usual.hat
        : usual.jacket
      const figure = cast.querySelector<HTMLElement>(`.figure.${role}`)
      figure?.style.setProperty('--accent', '#' + colour.toString(16).padStart(6, '0'))
    }
  }
  function draw() {
    const lang = language(), s = strings[lang]
    document.documentElement.lang = lang
    document.title = lang === 'uk' ? s.name : `${s.first}-${s.second}`
    const bests = (['runner', 'chaser'] as const)
      .map((role) => [role === 'runner' ? s.runnerRole : s.chaserRole, readBest(localStorage, role)] as const)
      .filter(([, m]) => m > 0)
      .map(([name, m]) => `${name} ${m} ${s.m}`)
    const problem = error === 'link' ? s.badLink : error === 'graphics' ? s.lostGraphics : error ? s.error : ''
    controls.innerHTML = `
      <div class="bar"><div id="city" role="group" aria-label="${s.city}">${themes.map(t =>
        `<button data-theme="${t.id}">${t.name[lang]}</button>`).join('')}</div>
      <button id="lang">${s.language}</button><button id="gear" aria-label="${s.settings}" aria-expanded="${settings}" aria-controls="settings">${sliders}</button></div>
      <h1>${lang === 'uk' ? s.name : `${s.first}-<em>${s.second}</em>`}</h1>
      <footer class="dock">
        ${problem ? `<strong role="alert">${problem}</strong>` : ''}
        ${daily ? `<p class="today" role="status"></p>` : ''}
        <div class="roles">${chaseOrder.map(r => `<button data-pick="${r}">${r === 'runner' ? s.runnerRole : s.chaserRole}</button>`).join('')}</div>
        ${roles.map(r => `<button class="play" id="${r}">${s.play}</button>`).join('')}
        <div class="extras"><button id="clothes">${shirt}${s.wardrobe}</button><button id="dare">${flag}${s.dare.name}</button>
        ${daily ? `<button id="daily" aria-pressed="${today}">${calendar}${s.daily}${daily.streak ? s.dot + daily.streak : ''}</button>` : ''}</div>
      </footer>
      <div class="opts" id="settings" ${settings ? '' : 'hidden'}><label><input type="checkbox" id="music" ${musicOn() ? 'checked' : ''}>${s.music}</label>
      ${canVibrate() ? `<label><input type="checkbox" id="haptics" ${hapticsOn() ? 'checked' : ''}>${s.haptics}</label>` : ''}
      <button id="howto" type="button">${s.howto}</button>
      ${graphicsControl(graphics, lang)}<p>${bests.length ? s.best + s.dot + bests.join(s.dot) : s.goal}</p><p class="ver">v3.1 &middot; ${current}</p></div>`
    const panel = main.querySelector<HTMLElement>('#settings')!
    button('#clothes', () => void import('./wardrobe').then(m => {
      if (!lobby.isConnected || lobby.inert) return
      lobby.inert = true
      m.wardrobe(lang, changed => {
        lobby.inert = false
        if (changed) {
          void stage.refresh()
          applyTints()
        }
        controls.querySelector<HTMLButtonElement>('#clothes')?.focus({ preventScroll: true })
      })
    }))
    button('#dare', () => void import('./challenge-menu').then(m => {
      if (!lobby.isConnected || lobby.inert) return
      lobby.inert = true
      m.challengeMenu(lang, selected, link => { settings = today = false; enter(link) }, role => {
        lobby.inert = false
        pick(role)
        controls.querySelector<HTMLButtonElement>('#dare')?.focus({ preventScroll: true })
      })
    }))
    button('#lang', () => { toggleLanguage(); draw() })
    const cities = controls.querySelectorAll<HTMLButtonElement>('[data-theme]')
    function showCity() {
      for (const b of cities) b.setAttribute('aria-pressed', String(b.dataset.theme === home.theme))
      for (const img of lobby.querySelectorAll<HTMLImageElement>('.street'))
        img.classList.toggle('active', img.src.endsWith('/' + backdrop(home.theme)))
    }
    for (const b of cities) b.onclick = () => {
      home.theme = b.dataset.theme!
      writeCity(localStorage)
      showCity()
    }
    showCity()
    const select = main.querySelector<HTMLSelectElement>('#tier')
    if (select) select.onchange = () => graphics.change(select.value as Setting)
    const look = main.querySelector<HTMLSelectElement>('#style')
    if (look) look.onchange = () => graphics.restyle(look.value as Style)
    main.querySelector<HTMLInputElement>('#music')!.onchange = (e) => setMusic((e.target as HTMLInputElement).checked)
    const vibration = main.querySelector<HTMLInputElement>('#haptics')
    if (vibration) vibration.onchange = () => setHaptics(vibration.checked)
    const gear = main.querySelector<HTMLButtonElement>('#gear')!
    gear.onclick = () => {
      settings = !settings
      gear.setAttribute('aria-expanded', String(settings))
      panel.hidden = !settings
    }
    // How to play: the first-run hints come back in the next run of each role.
    button('#howto', () => {
      resetHints(localStorage)
      const howto = main.querySelector<HTMLButtonElement>('#howto')!
      howto.textContent = s.howtoSet
      howto.disabled = true
    })
    if (daily) button('#daily', () => {
      today = !today
      controls.querySelector('#daily')!.setAttribute('aria-pressed', String(today))
      about()
    })
    /** The chosen daily run says what it is, and what this role has made of it today. */
    function about() {
      const line = controls.querySelector<HTMLElement>('.today')
      if (!line || !daily) return
      const best = daily.day[selected]
      line.textContent = !today ? '' : s.dailyAbout + (best ? '\n' + s.dailyBest.replace('{n}', String(best)) : '')
    }
    function pick(role: Role) {
      selected = role
      cast.classList.toggle('sel-runner', role === 'runner')
      cast.classList.toggle('sel-chaser', role === 'chaser')
      for (const r of roles) {
        controls.querySelector(`[data-pick="${r}"]`)!.setAttribute('aria-pressed', String(role === r))
        controls.querySelector<HTMLButtonElement>('#' + r)!.hidden = role !== r
      }
      about()
    }
    for (const r of roles) {
      button(`[data-pick="${r}"]`, () => pick(r))
      button('#' + r, () => { settings = false; start(r, today); today = false })
    }
    pick(selected)
    applyTints()
  }
  draw()
  return stage.dispose
}
