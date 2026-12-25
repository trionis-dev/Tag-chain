// Camera feel: small moves laid over the chase camera after it is placed. A bank into lane changes, a stride bob, a push
// down and in as the chaser closes, a shake that grows with trauma (hits, close calls, landings) and a short punch
// forward on a bribe or a catch. View only: reads the state, never writes it; no allocation per frame. Reduced motion
// switches all of it off.
import type * as T from 'three'
import { config } from '../config'
import { closeCall, tension } from '../feedback'
import type { initial } from '../simulation'
import type { Bus, Role } from '../types'

/** Most bank in a lane change (radians, about 2.6 degrees). */
export const maxRoll = 0.045
/** Most shake at full trauma: metres across and up, radians of roll and pitch. */
export const shake = { move: 0.1, roll: 0.022, pitch: 0.012 } as const
/** Trauma lost per second: a full shake is over in about 0.7 s. */
const recover = 1.5
/** Trauma of each moment. */
export const jolts = { hit: 0.75, bribe: 0.65, caught: 0.9, close: 0.34, land: 0.3 } as const
/** Stiffness (1/s) of the springs: the bank answers in about a tenth of a second. */
const bankRate = 15,
  punchRate = 13

/** Trauma after `dt` seconds. */
export const settle = (trauma: number, dt: number) => Math.max(0, trauma - recover * Math.max(0, dt))
/** Trauma after another jolt: jolts add up to 1 at most. */
export const pile = (trauma: number, jolt: number) => Math.min(1, trauma + jolt)
/** Bank for a lane change (`lean` runs from 16 to 0, signed): the camera tips into the move and comes back level. */
export const bank = (lean: number) => -maxRoll * Math.max(-1, Math.min(1, lean / 12))
/** Smooth wobble in -1..1 at a time (s); each channel is its own. */
export function wobble(t: number, channel: number) {
  const p = channel * 19.7
  return 0.6 * Math.sin(t * 47 + p) + 0.4 * Math.sin(t * 83.3 + p * 1.7)
}
/** A critically damped spring, stepped exactly, so it gives the same path at any frame rate and never overshoots. */
export class Spring {
  value = 0
  speed = 0
  constructor(private rate: number) {}
  step(target: number, dt: number) {
    if (!(dt > 0)) return this.value
    const w = this.rate,
      x = this.value - target,
      b = this.speed + w * x,
      e = Math.exp(-w * dt)
    this.value = target + (x + b * dt) * e
    this.speed = (this.speed - w * b * dt) * e
    return this.value
  }
}

/** Metres between two footfalls, half the drawn stride (visual/gait.ts `runStride`). */
export const stepLength = (speed: number) => speed / (2.6 + 0.19 * Math.min(13, Math.max(2, speed)))
/** Phase (radians, 2π per two steps) of a figure running on the spot for `time` seconds, stepping as often as a run at `speed`. */
export const spotPhase = (time: number, speed: number) => (Math.PI * speed * time) / stepLength(speed)

export type ChaseCam = ReturnType<typeof chaseCam>
/** Camera feel of one run. `calm` is read every frame, so the system setting takes effect at once. */
export function chaseCam(calm: () => boolean) {
  const roll = new Spring(bankRate),
    punch = new Spring(punchRate),
    close = new Spring(3)
  let trauma = 0,
    time = 0,
    down = false
  return {
    /** View angle round the player and a last word on the camera: the dawn after a run sets them (dawn.ts). */
    angle: 0,
    shot: undefined as ((camera: T.Object3D) => void) | undefined,
    /** 0..1, read by the tests. */
    get trauma() {
      return trauma
    },
    /** Shake by `amount` of trauma. */
    jolt(amount: number) {
      trauma = pile(trauma, amount)
    },
    /** Push the camera forward: it is about `metres` ahead at the peak, 75 ms later, and eases back. */
    push(metres: number) {
      punch.speed += metres * punchRate * Math.E
    },
    /** Lay the feel over `camera`, already placed and aimed for this frame. */
    apply(camera: T.Object3D, state: ReturnType<typeof initial>, role: Role, dt: number) {
      const a = state[role]
      time += dt
      trauma = settle(trauma, dt)
      // Back on the feet after a fall.
      if (down && a.knock <= 19) trauma = pile(trauma, jolts.land)
      down = a.knock > 19
      const tip = roll.step(state.result ? 0 : bank(a.lean), dt),
        near = close.step(state.result ? 0 : tension(state.runner.z - state.chaser.z), dt),
        ahead = punch.step(0, dt)
      if (calm()) return
      // Danger keeps a faint tremble alive; the square makes small jolts subtle and big ones hit.
      const k = Math.max(trauma * trauma, near * near * 0.045)
      const step = state.result || a.knock ? 0 : Math.sin((2 * Math.PI * a.z) / stepLength(config.speed[role]))
      camera.translateX(shake.move * k * wobble(time, 1))
      camera.translateY(shake.move * k * wobble(time, 2) + 0.011 * step - 0.16 * near)
      camera.translateZ(-ahead - 0.3 * near)
      camera.rotateZ(tip + shake.roll * k * wobble(time, 3))
      camera.rotateX(shake.pitch * k * wobble(time, 4) + 0.012 * near)
    },
  }
}
/**
 * Feed a run's events to the camera for the local role; returns the function to call when the player steers (a near
 * miss right after it is a close call, as in the HUD). Listeners die with the bus.
 */
export function camFeel(bus: Bus, role: Role, cam: Pick<ChaseCam, 'jolt' | 'push'>) {
  let hit = false,
    tick = 0,
    acted = -Infinity
  bus.on('nearMiss', (who) => who === role && closeCall(tick, acted) && cam.jolt(jolts.close))
  bus.on('absorbed', (who) => who === role && cam.jolt(jolts.hit))
  bus.on('dash', (who) => who === role && cam.push(0.35))
  bus.on('bribe', () => {
    cam.jolt(jolts.bribe)
    cam.push(0.7)
  })
  bus.on('caught', () => {
    cam.jolt(jolts.caught)
    cam.push(1)
  })
  bus.on('distanceChanged', (e) => {
    if (e.hit && !hit) cam.jolt(jolts.hit)
    hit = e.hit
    tick = e.tick
  })
  return () => {
    acted = tick
  }
}
