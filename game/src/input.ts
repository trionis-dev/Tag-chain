import { config } from './config'
import type { Action } from './types'
/** Rules that carry the dash (`S`: runner sprint, chaser lunge; docs/design/action-rules.md). */
export const dashRules = 9
/** F11: `S` reaches a run (and its recording) only on a route with rules >= `dashRules`; lane changes always do. */
export const admit = (action: Action, rules: number) => action !== 'S' || rules >= dashRules
/** Keyboard map: arrows and A/D steer; with the dash also Space, ArrowUp and W send `S`. */
export function keyMap(dash = false): Record<string, Action> {
  const keys: Record<string, Action> = { ArrowLeft: 'L', ArrowRight: 'R', KeyA: 'L', KeyD: 'R' }
  if (dash) keys.Space = keys.ArrowUp = keys.KeyW = 'S'
  return keys
}
/** A short thumb flick: at least this far (CSS px) and released within this many ms counts below `config.swipe`. */
export const flick = { px: 12, ms: 250 }
/**
 * The lane a stroke of the finger asks for, or undefined. Sideways wins a diagonal: up to 50° from the horizontal against
 * the swipe up (the dash), up to 60° against the swipe down, which means nothing.
 */
function lane(dx: number, dy: number): Action | undefined {
  if (Math.abs(dx) * (dy < 0 ? 1.19 : 1.73) < Math.abs(dy) || !dx) return
  return dx > 0 ? 'R' : 'L'
}
/**
 * Swipe recogniser on plain numbers (CSS px, ms), so tests can feed it points. One action per touch at most: it
 * decides on the move that crosses `config.swipe`, or already at `flick.px` when that comes quickly and level; else on
 * release for a quick flick. A cancelled touch (the phone took it for its back or app-switch gesture) is judged like a
 * release, without the time limit, so a lane change the player started from the screen edge is not lost. A swipe up ends
 * the touch: with `dash` on (rules 9) it sends `S`, on the move only (F11: never on a release or cancel, so the phone's
 * home gesture from the bottom edge is not a dash). After a stretch down the touch goes on from there, for a thumb that
 * swings down before it goes sideways; from then on only a whole swipe counts. A new finger replaces the old one.
 */
export class Swipe {
  private id = -1
  private x = 0
  private y = 0
  private t = 0
  private lastX = 0
  private lastY = 0
  /** The touch has already gone down by a swipe: no flick any more. */
  private sunk = false
  /** `send` receives at most one action per touch. */
  constructor(
    private send: (action: Action) => void,
    private dash = false,
  ) {}
  /** A finger touches: it becomes the tracked one. */
  down(id: number, x: number, y: number, t: number) {
    this.id = id
    this.x = this.lastX = x
    this.y = this.lastY = y
    this.t = t
    this.sunk = false
  }
  /** The tracked finger moved: decide once it crossed the swipe threshold, or sooner on a quick, level stroke (`t` given). */
  move(id: number, x: number, y: number, t = Infinity) {
    if (id !== this.id) return
    this.lastX = x
    this.lastY = y
    const dx = x - this.x,
      dy = y - this.y
    const side = lane(dx, dy)
    if (Math.max(Math.abs(dx), Math.abs(dy)) < config.swipe) {
      // Its release would count as a flick anyway: a finger that goes on is not made to wait for the rest of the way.
      if (!side || this.sunk || Math.abs(dx) < flick.px || Math.abs(dx) < 2 * Math.abs(dy) || t - this.t > flick.ms) return
    }
    if (side) this.send(side)
    else if (dy > 0) {
      this.x = x
      this.y = y
      this.sunk = true
      return
    } else if (this.dash) this.send('S')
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
    const quick = !this.sunk && Math.abs(dx) >= flick.px && (cancelled || t - this.t <= flick.ms)
    const side = lane(dx, dy)
    if (side && (far || quick)) this.send(side)
  }
}
/** Buttons that lie where the thumb swipes: pause and sound. */
const thumbButtons = '#pause,#sound'
/** Tells a tap on a button from a swipe that started on it: a swipe has once been `config.swipe` away from its start. */
export class Drags {
  private x = 0
  private y = 0
  /** The last touch was a swipe, not a tap. */
  swiped = false
  /** A finger lands. */
  down(x: number, y: number) {
    this.x = x
    this.y = y
    this.swiped = false
  }
  /** The finger is here now. */
  move(x: number, y: number) {
    if (Math.max(Math.abs(x - this.x), Math.abs(y - this.y)) >= config.swipe) this.swiped = true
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
/** Bind only while playing. `dash`: the route has the dash (rules 9), so swipe up and Space/ArrowUp/W send `S`. */
export function controls(canvas: HTMLCanvasElement, send: (action: Action) => void, dash = false) {
  const keys = keyMap(dash)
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
  const buttons = new Drags()
  // A flick too short for a swipe steers as well, so it is no tap either.
  const swipe = new Swipe((action) => {
    buttons.swiped = true
    send(action)
  }, dash)
  // A thumb steers from anywhere, also when it lands on a round button of the run screen.
  const over = (e: Event) => {
    const el = e.target as Element | null
    return el === canvas ? canvas : el?.closest?.(thumbButtons)
  }
  const pointer = (type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel', act: (e: PointerEvent, el: Element) => void) =>
    window.addEventListener(
      type,
      (e) => {
        const el = over(e)
        if (el) act(e, el)
      },
      options,
    )
  pointer('pointerdown', (e, el) => {
    swipe.down(e.pointerId, e.clientX, e.clientY, e.timeStamp)
    buttons.down(e.clientX, e.clientY)
    try {
      el.setPointerCapture(e.pointerId)
    } catch {}
  })
  pointer('pointermove', (e) => {
    swipe.move(e.pointerId, e.clientX, e.clientY, e.timeStamp)
    buttons.move(e.clientX, e.clientY)
  })
  pointer('pointerup', (e) => {
    buttons.move(e.clientX, e.clientY)
    swipe.up(e.pointerId, e.clientX, e.clientY, e.timeStamp)
  })
  pointer('pointercancel', (e) => swipe.up(e.pointerId, e.clientX, e.clientY, e.timeStamp, true))
  // The click a browser still sends after such a swipe presses nothing. `detail` is 0 for a click from the keyboard.
  window.addEventListener(
    'click',
    (e) => {
      if (!e.detail || !buttons.swiped || over(e) === canvas || !over(e)) return
      e.preventDefault()
      e.stopPropagation()
    },
    { ...options, capture: true },
  )
  // Long press: no context menu over the run.
  canvas.addEventListener('contextmenu', (e) => e.preventDefault(), options)
  return () => controller.abort()
}
