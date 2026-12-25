// Pause during a run: a button beside the thumb, Escape or P on a keyboard, and a sheet with the ways on. Loads with the HUD.
import './pause.css'
import { hush } from './audio/control'
import type { Lang } from './strings'

/** Words of the pause sheet: a table of its own, so that the menu does not load them. */
export const pauseWords = {
  uk: {
    title: 'Пауза',
    resume: 'Продовжити',
    again: 'Почати заново',
    leave: 'Вийти в меню',
    note: 'Якщо почати заново або вийти, цей забіг не збережеться.',
  },
  en: {
    title: 'Pause',
    resume: 'Resume',
    again: 'Start over',
    leave: 'Leave to menu',
    note: 'If you start over or leave, this run is not saved.',
  },
}
/** What the pause does to the run. */
export interface Ways {
  /** The run stands still from now on. */
  hold(): void
  /** Back to the run (which counts down first). */
  resume(): void
  /** Drop this run and play the same street from its start. */
  again(): void
  /** Drop this run and open the menu. */
  leave(): void
}
/** Put the pause button on the run's screen. Returns the function that takes everything away when the run is over. */
export function pausing(lang: Lang, ways: Ways, main: HTMLElement = document.querySelector('main')!) {
  const w = pauseWords[lang]
  const button = document.createElement('button')
  button.id = 'pause'
  button.type = 'button'
  button.title = w.title
  button.setAttribute('aria-label', w.title)
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14M16 5v14"/></svg>'
  let sheet: HTMLElement | undefined
  const close = () => {
    sheet?.remove()
    sheet = undefined
    button.hidden = false
    hush(false)
  }
  const resume = () => {
    close()
    ways.resume()
  }
  const open = () => {
    if (sheet) return
    ways.hold()
    hush(true)
    button.hidden = true
    sheet = document.createElement('div')
    sheet.className = 'pause'
    sheet.setAttribute('role', 'dialog')
    sheet.setAttribute('aria-modal', 'true')
    sheet.setAttribute('aria-labelledby', 'pause-title')
    sheet.innerHTML = `<div><h2 id="pause-title">${w.title}</h2><button type="button" id="resume">${w.resume}</button>
      <button type="button" id="again">${w.again}</button><button type="button" id="leave">${w.leave}</button><p>${w.note}</p></div>`
    const on = (id: string, act: () => void) => (sheet!.querySelector<HTMLButtonElement>('#' + id)!.onclick = act)
    on('resume', resume)
    on('again', ways.again)
    on('leave', ways.leave)
    // Space and the arrows belong to the sheet's buttons here, not to the run's controls (input.ts listens on the window).
    sheet.onkeydown = (e) => e.stopPropagation()
    main.append(sheet)
    sheet.querySelector<HTMLButtonElement>('#resume')!.focus({ preventScroll: true })
  }
  const key = (e: KeyboardEvent) => {
    // Tab goes round the sheet's buttons, also after a tap beside them has taken the focus away.
    if (sheet && e.code === 'Tab') {
      e.preventDefault()
      const all = [...sheet.querySelectorAll('button')]
      const at = all.indexOf(document.activeElement as HTMLButtonElement)
      return all[at < 0 ? 0 : (at + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus()
    }
    if ((e.code !== 'Escape' && e.code !== 'KeyP') || e.repeat) return
    e.preventDefault()
    if (sheet) resume()
    else open()
  }
  button.onclick = open
  // In the capture phase: the open sheet keeps its keys from the window.
  addEventListener('keydown', key, true)
  main.append(button)
  return () => {
    removeEventListener('keydown', key, true)
    if (sheet) close()
    button.remove()
  }
}
