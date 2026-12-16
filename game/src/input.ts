import { config } from './config'
import type { Action } from './types'
/** A short thumb flick: at least this far (CSS px) and released within this many ms counts below `config.swipe`. */
export const flick = { px: 12, ms: 250 }
/**
 * Swipe recogniser on plain numbers (CSS px, ms), so tests can feed it points. One action per touch at most: it
 * decides on the move that crosses `config.swipe`, else on release for a quick flick. A cancelled touch (the phone
 * took it for its back or app-switch gesture) is judged like a release, without the time limit, so a lane change
 * the player started from the screen edge is not lost. A vertical swipe ends the touch without an action. A new
 * finger replaces the old one.
 */
export class Swipe {
  private id = -1
  private x = 0
  private y = 0
  private t = 0
  private lastX = 0
  private lastY = 0
  /** `send` receives at most one action per touch. */
  constructor(
    private send: (action: Action) => void,
    /** Duel only: while true a vertical swipe is a dodge (up J, down S); otherwise vertical swipes do nothing. */
    private dodging: () => boolean = () => false,
  ) {}
  /** A finger touches: it becomes the tracked one. */
  down(id: number, x: number, y: number, t: number) {
    this.id = id
    this.x = this.lastX = x
    this.y = this.lastY = y
    this.t = t
  }
  /** The tracked finger moved: decide once it crossed the swipe threshold. */
  move(id: number, x: number, y: number) {
    if (id !== this.id) return
    this.lastX = x
    this.lastY = y
    const dx = x - this.x,
      dy = y - this.y
    if (Math.max(Math.abs(dx), Math.abs(dy)) < config.swipe) return
    if (Math.abs(dx) > Math.abs(dy)) this.send(dx > 0 ? 'R' : 'L')
    else if (this.dodging()) this.send(dy < 0 ? 'J' : 'S')
    this.id = -1
  }
  /** Release or cancel of the tracked finger: a quick flick, or a swipe the moves did not decide. */
  up(id: number, x: number, y: number, t: number, cancelled = false) {
    if (id !== this.id) return
    this.id = -1
    // Some engines report 0,0 on pointercancel: keep the last point seen.
    const dx = (cancelled ? this.lastX : x) - this.x,
      dy = (cancelled ? this.lastY : y) - this.y
    const far = Math.abs(dx) >= config.swipe
    const quick = Math.abs(dx) >= flick.px && (cancelled || t - this.t <= flick.ms)
    if (Math.abs(dx) > Math.abs(dy) && (far || quick)) this.send(dx > 0 ? 'R' : 'L')
    else if (this.dodging() && Math.abs(dy) > Math.abs(dx) && Math.abs(dy) >= flick.px) this.send(dy < 0 ? 'J' : 'S')
  }
}
/**
 * While a run is bound, a back gesture or button must not leave the page: one extra history entry absorbs it (pushed
 * again on each back). Only one entry ever exists, so nothing piles up run after run.
 */
function guard() {
  try {
    history.pushState({ tagChainRun: 1 }, '')
  } catch {}
}
/** Bind only while playing. */
export function controls(canvas: HTMLCanvasElement, send: (action: Action) => void, dodging: () => boolean = () => false) {
  const keys: Record<string, Action> = {
    ArrowLeft: 'L',
    ArrowRight: 'R',
    KeyA: 'L',
    KeyD: 'R',
    // Duel only (the simulation ignores them outside a duel): dodge.
    ArrowUp: 'J',
    ArrowDown: 'S',
    KeyW: 'J',
    KeyS: 'S',
  }
  const controller = new AbortController()
  const options = { signal: controller.signal }
  window.addEventListener(
    'keydown',
    (e) => {
      if (keys[e.code]) {
        e.preventDefault()
        if (!e.repeat) send(keys[e.code])
      }
    },
    options,
  )
  if (!(history.state as { tagChainRun?: number } | null)?.tagChainRun) guard()
  window.addEventListener('popstate', guard, options)
  const swipe = new Swipe(send, dodging)
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      swipe.down(e.pointerId, e.clientX, e.clientY, e.timeStamp)
      try {
        canvas.setPointerCapture(e.pointerId)
      } catch {}
    },
    options,
  )
  canvas.addEventListener('pointermove', (e) => swipe.move(e.pointerId, e.clientX, e.clientY), options)
  canvas.addEventListener('pointerup', (e) => swipe.up(e.pointerId, e.clientX, e.clientY, e.timeStamp), options)
  canvas.addEventListener('pointercancel', (e) => swipe.up(e.pointerId, e.clientX, e.clientY, e.timeStamp, true), options)
  // Long press: no context menu over the run.
  canvas.addEventListener('contextmenu', (e) => e.preventDefault(), options)
  return () => controller.abort()
}
