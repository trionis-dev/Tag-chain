import { config as c } from './config'
import type { Action } from './types'
/** What the opponent winds up. Each has exactly one counter (see `counter`). */
export type Telegraph = 'high' | 'low' | 'heavy'
/** The runner's three duel inputs. */
export type Answer = 'block' | 'strike' | 'dodge'
/** Counter-based draw 0..1, so a duel never needs history or Math.random. */
export function roll(seed: number, n: number, salt: number) {
  let a = seed ^ Math.imul(n + 1, 0x9e3779b9) ^ Math.imul(salt + 1, 0x85ebca6b)
  a = Math.imul(a ^ (a >>> 16), 0x7feb352d)
  a = Math.imul(a ^ (a >>> 15), 0x846ca68b)
  return ((a ^ (a >>> 16)) >>> 0) / 4294967296
}
/** The only answer that takes no damage from each telegraph. */
export const counter: Record<Telegraph, Answer> = { high: 'block', low: 'dodge', heavy: 'strike' }
/** Duel inputs reuse the recorded actions: L block, R strike, J and S dodge (up and down). Others are not duel inputs. */
export function answerOf(action: Action): Answer | undefined {
  return action === 'L' ? 'block' : action === 'R' ? 'strike' : action === 'J' || action === 'S' ? 'dodge' : undefined
}
/** What happened this tick, for the placeholder UI and haptics. */
export type Note = 'none' | 'hit' | 'taken' | 'blocked' | 'dodged' | 'interrupted' | 'parried' | 'whiff'
/** One duel at a tick boundary. Plain numbers, so it can be copied and compared. */
export interface Duel {
  seed: number
  /** Ticks elapsed. */
  t: number
  hp: number
  oppHp: number
  /** Hits the runner landed, and took (damage counts per point). */
  landed: number
  taken: number
  /** Opponent: waiting, winding up a telegraph, or open after an attack. */
  phase: 'idle' | 'wind' | 'open'
  kind: Telegraph
  /** Ticks left in the phase. */
  left: number
  /** Attacks begun so far (draws the next telegraph). */
  n: number
  guard: number
  dodge: number
  cool: number
  note: Note
  result: null | 'win' | 'lose'
}
/** Begin a duel from a seed (route seed mixed with the brawler's position). */
export function start(seed: number): Duel {
  return {
    seed,
    t: 0,
    hp: c.duel.hp,
    oppHp: c.duel.oppHp,
    landed: 0,
    taken: 0,
    phase: 'idle',
    kind: 'high',
    left: c.duel.first,
    n: 0,
    guard: 0,
    dodge: 0,
    cool: 0,
    note: 'none',
    result: null,
  }
}
/** Seed of the duel with the brawler at this position on a route. */
export const seedOf = (routeSeed: number, z: number) => (routeSeed ^ Math.imul(Math.round(z * 16) + 1, 0x9e3779b9)) >>> 0
/** Telegraph of attack n. */
export const telegraphOf = (seed: number, n: number): Telegraph => (['high', 'low', 'heavy'] as const)[Math.floor(roll(seed, n, 0) * 3)]
/** Pure 60 Hz transition: the state after one tick with at most one answer. A finished duel stays as it is. */
export function step(d: Duel, answer?: Answer): Duel {
  if (d.result) return d
  const s = { ...d, t: d.t + 1, note: 'none' as Note }
  s.guard = Math.max(0, d.guard - 1)
  s.dodge = Math.max(0, d.dodge - 1)
  s.cool = Math.max(0, d.cool - 1)
  s.left = d.left - 1
  if (answer === 'block') s.guard = c.duel.guard
  if (answer === 'dodge') s.dodge = c.duel.dodge
  if (answer === 'strike') {
    if (s.cool > 0) s.note = 'whiff'
    else {
      s.cool = c.duel.cooldown
      if (s.phase === 'open') (s.oppHp--, s.landed++, (s.note = 'hit'))
      else if (s.phase === 'wind' && s.kind === 'heavy') {
        // The counter to a heavy attack: it is cancelled and he stands open.
        s.oppHp--
        s.landed++
        s.note = 'interrupted'
        s.phase = 'open'
        s.left = c.duel.recover
      } else s.note = s.phase === 'wind' ? 'parried' : 'whiff'
    }
  }
  if (s.oppHp <= 0) return { ...s, result: 'win' }
  if (s.left <= 0) {
    if (s.phase === 'idle') {
      s.kind = telegraphOf(s.seed, s.n++)
      s.phase = 'wind'
      s.left = c.duel.wind[s.kind]
    } else if (s.phase === 'wind') {
      // The attack lands unless its counter is up (a heavy one only counters by interrupting, above).
      const stopped = (s.kind === 'high' && s.guard > 0) || (s.kind === 'low' && s.dodge > 0)
      if (stopped) s.note = s.kind === 'high' ? 'blocked' : 'dodged'
      else {
        s.hp -= c.duel.damage[s.kind]
        s.taken += c.duel.damage[s.kind]
        s.note = 'taken'
      }
      s.phase = 'open'
      s.left = c.duel.recover
    } else {
      s.phase = 'idle'
      s.left = c.duel.gap[0] + Math.floor(roll(s.seed, s.n, 1) * c.duel.gap[1])
    }
  }
  if (s.hp <= 0) return { ...s, result: 'lose' }
  if (s.t >= c.duel.ticks) return { ...s, result: s.landed > s.taken ? 'win' : 'lose' }
  return s
}
