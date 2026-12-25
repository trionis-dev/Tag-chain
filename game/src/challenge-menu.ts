// The menu's challenge screen: a new street to run and share, or a friend's number or link. A lazy chunk.
import './challenge-menu.css'
import type { Challenge } from './challenge'
import { Desk, readEntry, type Problem } from './challenge-entry'
import { duelWords } from './duel-strings'
import { send } from './send-link'
import type { Lang } from './strings'
import type { Role } from './types'

const main = document.querySelector('main')!
/** Kept for the visit: the street that was sent to a friend is still there after a look at the menu. */
let desk: Desk | undefined

/** Show the screen over the menu. `enter` starts what was chosen, `done` closes it with the side picked last. */
export function challengeMenu(lang: Lang, role: Role, enter: (link: Challenge) => void, done: (role: Role) => void) {
  const s = duelWords(lang),
    w = s.dare
  const d = (desk ??= new Desk(role, Math.random))
  d.role = role
  const root = document.createElement('article')
  root.className = 'dare'
  root.setAttribute('role', 'dialog')
  root.setAttribute('aria-modal', 'true')
  root.setAttribute('aria-labelledby', 'dare-title')
  root.innerHTML = `<div class="sheet"><header><h2 id="dare-title">${w.name}</h2><button type="button" id="dare-close" aria-label="${w.close}">✕</button></header>
    <div class="side" role="group" aria-label="${w.side}"><button type="button" data-side="chaser">${s.chaserRole}</button><button type="button" data-side="runner">${s.runnerRole}</button></div>
    <section aria-labelledby="dare-new"><h3 id="dare-new">${w.fresh}</h3>
      <div class="line"><output id="dare-seed" aria-live="polite"></output><button type="button" id="dare-another">${w.another}</button></div>
      <p>${w.about}</p>
      <div class="line"><button type="button" id="dare-play">${s.play}</button><button type="button" id="dare-send">${w.send}</button></div></section>
    <form novalidate><h3><label for="dare-entry">${w.join}</label></h3>
      <div class="line"><input id="dare-entry" type="text" inputmode="numeric" enterkeyhint="go" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${w.entry}" aria-describedby="dare-problem"><button id="dare-go">${w.go}</button></div>
      <p id="dare-problem" role="alert"></p></form></div>`
  const $ = <T extends HTMLElement = HTMLButtonElement>(selector: string) => root.querySelector<T>(selector)!
  const entry = $<HTMLInputElement>('#dare-entry'),
    note = $('#dare-problem'),
    share = $('#dare-send')
  const draw = () => {
    $('#dare-seed').textContent = `№ ${d.seed}`
    for (const b of root.querySelectorAll<HTMLButtonElement>('[data-side]')) b.setAttribute('aria-pressed', String(b.dataset.side === d.role))
    // A link shown for copying by hand named the street or the side before this change.
    root.querySelector('#link')?.remove()
    share.textContent = w.send
  }
  const say = (problem?: Problem | 'set' | 'start') => {
    note.textContent = !problem ? '' : problem === 'start' ? s.error : w.problems[problem]
    entry.setAttribute('aria-invalid', String(!!problem))
  }
  const lock = (on: boolean) => {
    for (const b of root.querySelectorAll('button')) b.disabled = on
  }
  const close = () => {
    root.remove()
    done(d.role)
  }
  for (const b of root.querySelectorAll<HTMLButtonElement>('[data-side]'))
    b.onclick = () => {
      d.role = b.dataset.side as Role
      draw()
    }
  $('#dare-close').onclick = close
  root.onkeydown = (e) => {
    if (e.key === 'Escape' && !$('#dare-close').disabled) close()
  }
  $('#dare-another').onclick = () => {
    d.another()
    draw()
  }
  $('#dare-play').onclick = () => {
    lock(true)
    enter(d.run())
  }
  share.onclick = () => {
    const link = d.link(location.href)
    void send(link, () => w.text.replace('{n}', String(d.seed)), share.parentElement!).then((ok) => {
      if (ok === null || link !== d.link(location.href)) return
      share.textContent = ok ? s.copied : s.copyManual
      if (ok) setTimeout(() => (share.textContent = w.send), 2500)
    })
  }
  entry.oninput = () => say()
  $<HTMLFormElement>('form').onsubmit = async (e) => {
    e.preventDefault()
    const read = readEntry(entry.value, d.role)
    if (typeof read === 'string') {
      say(read)
      return entry.focus({ preventScroll: true })
    }
    say()
    lock(true)
    try {
      // A duel names its own route set: one this build does not have is said here, not after the menu is gone.
      if (read.goal && !(await import('./duel')).open(read)) {
        lock(false)
        return say('set')
      }
    } catch (error) {
      console.error(error)
      lock(false)
      return say('start')
    }
    enter(read)
  }
  draw()
  main.append(root)
  // Not the field: that would open the keyboard over the screen.
  $('#dare-play').focus({ preventScroll: true })
}
