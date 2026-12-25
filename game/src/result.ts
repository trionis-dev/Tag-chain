/**
 * The result screen: what the run came to, one thing to go for next, and the way on. A chunk of its own, fetched while the
 * run is on (main.ts), so that the menu does not wait for it.
 */
import { outcome } from './strings'
import { duelWords } from './duel-strings'
import { config as c } from './config'
import type { Role } from './types'
import { clock, readBest, recordBest } from './feedback'
import { collect, nextGoal, openGoal, reached, steps } from './goals'
import { goalStrings, task } from './goal-strings'
import { readDaily } from './daily'
import { verdict, type Goal } from './challenge'
import type { CardFacts } from './card'
import { run } from './hud'
import { button, language } from './ui'
import './way.css'
const main = document.querySelector('main')!
/**
 * Copy a link in the tap that asked for it. Without clipboard access the link appears in a selected field, ready to be
 * copied by hand, and this resolves to false.
 */
async function copy(link: string) {
  try {
    await navigator.clipboard.writeText(link)
    return true
  } catch {
    let field = main.querySelector<HTMLInputElement>('#link')
    if (!field) {
      field = document.createElement('input')
      field.id = 'link'
      field.readOnly = true
      field.value = link
      main.querySelector('.send')!.after(field)
    }
    field.focus({ preventScroll: true })
    field.select()
    try {
      if (!document.execCommand('copy')) return false
      field.remove()
      return true
    } catch {
      return false
    }
  }
}
/** On a phone the link goes to its share sheet with a line of text (null: shown, nothing more to say); elsewhere it is copied. */
async function send(link: string, words: () => Promise<string>) {
  if (matchMedia('(pointer:coarse)').matches && typeof navigator.share === 'function')
    try {
      const text = await words()
      await navigator.share({ text, url: link })
      return null
    } catch (error) {
      // Closed by the player: not a failure.
      if ((error as Error).name === 'AbortError') return null
    }
  return copy(link)
}
/** End screen after saving. `still` is the last frame of the run (image URL), shown behind the result. */
export function result(
  role: Role,
  winner: Role,
  wallet: number,
  metres: number,
  depth: number,
  saved: boolean | null,
  retry: () => void,
  back: () => void,
  still = '',
  taken = 0,
  price = 0,
  ticks = 0,
  /** Daily-run streak after this run. Omit on an ordinary run: the card then has no streak row. */
  streak?: number,
  /** Challenge link of this run, or empty. */
  link = '',
  /** The numbers this run had to beat, when it was a duel. */
  goal?: Goal,
  /** The same street and opponent once more. Omit where Retry already is that. */
  same?: () => void,
) {
  const lang = language()
  const s = duelWords(lang)
  // A caught runner's link carries the run, so a friend can chase it (duel.ts `pursuit`).
  const chase = role === 'runner' && winner === 'chaser' && link.includes('&run=')
  const daring = chase ? s.catchMe : s.challenge
  // The card is a lazy chunk: asked for now, so it is here by the time the player shares.
  const cards = import('./card')
  cards.catch(() => {})
  const w = goalStrings[lang]
  // The runner nobody caught: the run ended at dawn (dawn.ts).
  const free = role === 'runner' && winner === 'runner'
  const duel = goal && verdict(goal, role, winner, metres)
  const end = duel
    ? {
        title: duel.outcome === 'win' ? s.win : duel.outcome === 'draw' ? s.duelDraw : s.loss,
        line: (duel.outcome === 'win' ? s.duelWin : duel.outcome === 'draw' ? s.duelDrawLine : role === 'runner' ? s.duelShort : s.duelTooLate).replace('{n}', String(Math.abs(duel.margin))),
      }
    : free
      ? { title: w.dawn, line: w.free }
      : outcome(lang, role, winner, taken, price ? { wallet, price } : undefined)
  // Goals open clothes. A debug run and a failed save (false) reach nothing; the ones reached before are read first.
  const had = reached(localStorage)
  const won = saved === false ? [] : collect(localStorage, { role, winner, metres, minutes: ticks / c.hz / 60, bribes: run.bribes, near: run.near, streak: readDaily(localStorage).streak, beat: duel?.outcome === 'win' }, had)
  // Personal best per role: only a saved run counts (a debug stage start or a failed save is not a record).
  const best = saved ? recordBest(localStorage, role, metres) : { best: readBest(localStorage, role), beaten: false }
  const mark = best.beaten
    ? `<mark class="best">${s.newBest}!</mark>`
    : best.best
      ? `<span class="best">${s.best} ${best.best} ${s.m}</span>`
      : ''
  // One thing to go for next (a duel already names its own).
  const next = nextGoal(metres, best.best, best.beaten, role === 'runner' && winner === 'chaser' ? price - wallet : 0)
  const open = openGoal(role, had)
  const target = won.length
    ? `<p class="next won">${w.won.replace('{n}', won.map((g) => w.pieces[g.prize]).join(', '))}</p>`
    : duel
      ? ''
      : `<p class="next">${open && next.kind !== 'cash' ? `${task(lang, open)}: ${w.pieces[open.prize]}` : s.goals[next.kind].replace('{n}', next.kind === 'cash' ? s.currency + next.n : `${next.n} ${s.m}`)}</p>`
  // How far into the night a caught runner got, with the steps that open clothes. A duel has a target of its own.
  const end30 = c.maxMinutes * 60 * c.hz
  const way = role === 'runner' && !free && !duel
    ? `<div class="way"><span>${w.left.replace('{m}', clock(end30 - ticks, c.hz))}</span><div style="--at:${((100 * ticks) / end30).toFixed(1)}%">${steps.map((n) => `<i${ticks >= n * 60 * c.hz ? ' class="on"' : ''} style="left:${(100 * n) / c.maxMinutes}%"></i>`).join('')}</div></div>`
    : ''
  // A counter that stayed at zero says nothing: left out.
  const cell = (value: string | number, label: string) => (value ? `<div><b>${value}</b>${label}</div>` : '')
  main.innerHTML = `<article><strong>${duel ? s.duel + s.dot + goal!.metres + ' ' + s.m : s.chain + ' ' + depth}</strong>
    <h2>${end.title}</h2><p${duel ? ` class="verdict ${duel.outcome}"` : ''}>${end.line}</p>
    <b class="metres">${Math.floor(metres)} ${s.m}</b>${mark}${target}${way}
    <div class="stats">${cell(clock(ticks, c.hz), s.time)}${role === 'runner' ? cell(wallet && s.currency + wallet, s.wallet) : cell(taken && s.currency + taken, s.taken)}${cell(run.bribes, role === 'runner' ? s.bribesPaid : s.bribesTaken)}${cell(run.near, s.nearMisses)}</div>
    <div class="buttons main"><button id="retry">${duel && duel.outcome !== 'win' ? s.rematch : s.retry}</button></div>
    <div class="buttons more">${same ? `<button id="same">${s.same}</button>` : ''}<button id="back">${s.menu}</button></div>
    <div class="buttons send">${link ? `<button id="challenge" type="button">${daring}</button>` : ''}<button id="share" type="button">${s.cardShare}</button></div>${saved === false ? `<p>${s.unsaved}</p>` : ''}</article>`
  const article = main.querySelector('article')!
  if (still) article.style.backgroundImage = `linear-gradient(#101f4240, #101f4259 34%, #101f42d9 60%, #101f42f2), url("${still}")`
  button('#retry', retry)
  button('#back', back)
  if (same) button('#same', same)
  const dare = main.querySelector<HTMLButtonElement>('#challenge')
  if (dare)
    dare.onclick = () =>
      void send(link, () => cards.then((m) => m.dareText(lang, role, metres, chase))).then((ok) => {
        if (ok === null) return
        dare.textContent = ok ? s.copied : s.copyManual
        if (ok) setTimeout(() => (dare.textContent = daring), 2500)
      })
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
      ...(duel && goal ? { duel: { ...duel, goal: goal.metres } } : {}),
      ...(free ? { free } : {}),
      ...(link ? { dare: true, chase } : {}),
    }
    share.disabled = true
    const canvas = document.createElement('canvas')
    const host = navigator as Navigator & { canShare?: (data: { files: File[] }) => boolean }
    cards
      .then(async (m) => {
        const file = await m.cardFile(canvas, facts, m.cardFileName, await m.snapshot(still))
        const words = m.cardRows(facts)
        return m.offerCard(file, host, m.downloadCard, words.title + (link ? `: ${words.dare}\n${link}` : ''))
      })
      .then(
        () => {
          share.disabled = false
        },
        () => {
          share.disabled = false
          share.textContent = s.shareFailed
        },
      )
  }
  // Enter or Space starts the next run straight away on a keyboard.
  main.querySelector<HTMLButtonElement>('#retry')!.focus({ preventScroll: true })
}
