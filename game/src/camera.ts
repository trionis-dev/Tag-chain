import { config } from './config'
import type { Bus, Role } from './types'
const c = config.camera
/** Real-time orbit independent of the fixed simulation clock. */
export class CameraDirector {
  private elapsed: number = c.duration
  private cooldown = 0
  private completed = false
  /**
   * A terminal event finishes an active turn or starts a final turn even inside cooldown. Triggers: the player's
   * own near miss, a helper stopping an officer, a bribe and the end of the run. Only the runner's camera orbits.
   */
  constructor(bus: Bus, role: Role, reduced: boolean) {
    if (reduced || role !== 'runner') return
    const trigger = (final = false) => {
      if (this.active || (!final && this.cooldown > 0)) return
      this.elapsed = 0
      this.cooldown = c.cooldown
    }
    bus.on('nearMiss', (who) => {
      if (who === role) trigger()
    })
    bus.on('help', () => trigger())
    bus.on('bribe', () => trigger())
    bus.on('runEnded', () => trigger(true))
  }
  /** Elapsed wall time, unaffected by slow motion. */
  update(seconds: number) {
    this.cooldown = Math.max(0, this.cooldown - seconds)
    this.completed = this.active && this.elapsed + seconds >= c.duration
    this.elapsed = Math.min(c.duration, this.elapsed + seconds)
  }
  /** Whether the final screen must wait. */
  get active() {
    return this.elapsed < c.duration
  }
  /** Smooth full turn in radians. */
  get angle() {
    const t = this.elapsed / c.duration
    return this.active || this.completed ? 2 * Math.PI * t * t * (3 - 2 * t) : 0
  }
  /** Smooth ramps at each end. */
  get scale() {
    const t = Math.min(1, (this.elapsed / c.duration) * 8, (1 - this.elapsed / c.duration) * 8)
    return 1 - (1 - c.slow) * t * t * (3 - 2 * t)
  }
}
