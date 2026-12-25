// The wardrobe: every goal and the piece of clothing it opens. A lazy chunk, opened from the menu.
import './wardrobe.css'
import { content, defaults } from './content'
import { goals, progress, reached, totals, type Goal } from './goals'
import { goalStrings, sofar, task } from './goal-strings'
import { strings, type Lang } from './strings'
import type { Role, Slot } from './types'
import { wear, worn } from './wear'

const main = document.querySelector('main')!
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0')
/** Colour of a piece on its button: a plain one, or both of the dawn. */
const colour = (id: string) => {
  const { tint, fade } = content.cosmetics.get(id)
  return fade === undefined ? hex(tint!) : `linear-gradient(${hex(tint!)} 25%,${hex(fade)} 90%)`
}
/** Show the wardrobe over the menu. `done(changed)` closes it; `changed` says that somebody wears something else now. */
export function wardrobe(lang: Lang, done: (changed: boolean) => void) {
  const s = strings[lang],
    w = goalStrings[lang],
    open = reached(localStorage),
    all = totals(localStorage),
    before = JSON.stringify([worn(localStorage, 'runner'), worn(localStorage, 'chaser')])
  const root = document.createElement('article')
  root.className = 'wardrobe'
  const piece = (role: Role, slot: Slot, id: string, on: boolean, fill: string, name: string, note: string, locked = false, bar = '') =>
    `<button type="button" data-role="${role}" data-slot="${slot}" data-id="${id}" aria-pressed="${on}"${locked ? ' disabled' : ''}><i class="${slot}" style="--c:${fill}"></i><b>${name}</b><span>${on ? w.worn : note}</span>${bar}</button>`
  // How far a long goal that is still open has come.
  const way = (g: Goal) => {
    const done = open.has(g.id) ? undefined : progress(g, all)
    return done === undefined ? '' : `<u style="--at:${((100 * done) / g.n).toFixed(1)}%">${sofar(lang, g, done)}</u>`
  }
  const draw = () => {
    const rows = (['runner', 'chaser'] as const).map((role) => {
      const mine = worn(localStorage, role),
        def = content.characters.get(role)
      const usual = (['outfit', 'cap'] as const)
        .filter((slot) => goals.some((g) => g.role === role && g.slot === slot))
        .map((slot) => piece(role, slot, defaults[slot], mine[slot] === defaults[slot], hex(slot === 'cap' ? def.hat : def.jacket), w.usual, ''))
      const prizes = goals
        .filter((g) => g.role === role)
        .map((g) => piece(role, g.slot, g.prize, mine[g.slot] === g.prize, colour(g.prize), w.pieces[g.prize], task(lang, g), !open.has(g.id), way(g)))
      return `<h3>${role === 'runner' ? s.runnerRole : s.chaserRole}</h3><div class="pieces">${usual.join('')}${prizes.join('')}</div>`
    })
    const at = root.scrollTop
    root.innerHTML = `<h2>${w.title}</h2><p>${w.count.replace('{n}', String(goals.filter((g) => open.has(g.id)).length)).replace('{m}', String(goals.length))}</p>${rows.join('')}<div class="buttons main"><button id="close" type="button">${w.back}</button></div>`
    root.scrollTop = at
    root.querySelector<HTMLButtonElement>('#close')!.onclick = () => {
      root.remove()
      done(JSON.stringify([worn(localStorage, 'runner'), worn(localStorage, 'chaser')]) !== before)
    }
    for (const b of root.querySelectorAll<HTMLButtonElement>('.pieces button'))
      b.onclick = () => {
        wear(localStorage, b.dataset.role as Role, b.dataset.slot as Slot, b.dataset.id)
        draw()
        root.querySelector<HTMLButtonElement>(`[data-role=${b.dataset.role}][data-id=${b.dataset.id}]`)?.focus({ preventScroll: true })
      }
  }
  draw()
  main.append(root)
  root.querySelector<HTMLButtonElement>('#close')!.focus({ preventScroll: true })
}
