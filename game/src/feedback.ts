// Run feedback on screen (docs/feedback): pure helpers for the HUD pops, the near-miss streak and the result screen.
// View layer only: they read the run's bus and storage, never the simulation.
import type { Role } from './types'
import { cashRow } from './audio/sfx'

/** Run time as m:ss from simulation ticks at `hz` (never wall clock). */
export function clock(ticks: number, hz: number) {
  const s = Math.max(0, Math.floor(ticks / hz))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
/** Storage key of the best distance (whole metres) per role, like the other settings keys. */
export const bestKey = (role: Role) => `tag-chain.best.${role}`
/** Best metres stored for the role; 0 when absent, invalid or storage fails. */
export function readBest(storage: Pick<Storage, 'getItem'> | undefined, role: Role) {
  try {
    const n = Number(storage?.getItem(bestKey(role)))
    return Number.isSafeInteger(n) && n > 0 ? n : 0
  } catch {
    return 0
  }
}
/**
 * Record a finished run's metres. Returns the best before this run and whether this run beat it (the first run with
 * any distance counts as a new best). Storage errors are ignored: the mark still shows, the record is not kept.
 */
export function recordBest(storage: (Pick<Storage, 'getItem'> & Pick<Storage, 'setItem'>) | undefined, role: Role, metres: number) {
  const best = readBest(storage, role),
    m = Math.floor(metres)
  const beaten = m > best
  if (beaten)
    try {
      storage?.setItem(bestKey(role), String(m))
    } catch {}
  return { best: Math.max(best, m), beaten }
}
/** Near misses of the local role within `window` ticks of the previous one make a streak (x2, x3 and on). */
export class Streak {
  private last = -Infinity
  count = 0
  /** `window` in ticks: 240 is 4 s at 60 Hz. */
  constructor(private window = 240) {}
  /** A near miss at this tick; returns the streak length (1 for a lone one). */
  hit(tick: number) {
    this.count = tick - this.last <= this.window ? this.count + 1 : 1
    this.last = tick
    return this.count
  }
}
/** Cash pickups within `cashRow` ms of the last one (the same window as the pickup sound) count as a row. */
export class Row {
  private last = -Infinity
  count = 0
  /** A pickup at `ms`; returns its place in the row (0 for the first). */
  next(ms: number) {
    this.count = ms - this.last < cashRow ? this.count + 1 : 0
    this.last = ms
    return this.count
  }
}
/** Size of the "+$N" pop for its place in a row: grows 8% per pickup, at most 1.4. */
export const popScale = (row: number) => Math.min(1.4, 1 + 0.08 * Math.max(0, row))
/** A near miss counts as a close call only when the player steered within this many ticks before it (0.5 s at 60 Hz). */
export const closeTicks = 30
/**
 * Whether a near miss at `tick` is a close call: the local player's last input was at most `closeTicks` earlier.
 * Passing beside an obstacle without steering is not one (the simulation reports every such pass as a near miss).
 */
export const closeCall = (tick: number, acted: number) => tick - acted <= closeTicks
