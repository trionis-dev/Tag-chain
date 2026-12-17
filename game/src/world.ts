import { config } from './config'
/** Frozen timing and economy for revision 2 playback. */
export const classic = { ...config, seconds: 40 }
const c = classic
import { content } from './content'
import type { Obstacle } from './registry'

/** One encounter in the straight segment. Ticks are absolute, independent of either actor. */
export interface Item {
  z: number
  lane: number
  vehicle?: boolean
  traffic?: number
  repeat?: number
  obstacle: Obstacle
  moves?: { tick: number; lane: number }[]
  strike?: number
  helper?: Obstacle
  /** Traffic direction across the path (city-4): -1 drives from right to left. Absent means left to right. */
  dir?: number
  /**
   * Van officer (city-4): before this tick the officer is still on the way from the van and blocks nobody.
   * `from` is where and when he leaves the van (visual only).
   */
  enter?: number
  from?: { z: number; side: number; tick: number }
  /** Rules 5: only this role collides with the encounter (a grandmother against the chaser). */
  against?: import('./types').Role
  /**
   * Rules 6: one carriageway of a crossing's cross road with its own seeded, irregular schedule (see `flow`):
   * `key` seeds the schedule, `dir` is the fixed driving direction of the carriageway, `road` the cross road's
   * centre (the item sits on its carriageway, 2 m before or after it).
   */
  flow?: { key: number; dir: number }
  road?: number
  /**
   * Rules 9 roadworks: lanes blocked, from the placed `lane` stepping toward +1. Only ever 2, and only from lane
   * -1 or 0, so one lane of the three stays outside the barrier. Absent: the posed lane alone (every released set).
   */
  wide?: number
  /**
   * Rules 9 scooter: how many times a car's cross-traffic cycle this crossing runs (2 is twice as fast). Absent: 1,
   * the car cycle, byte for byte.
   */
  pace?: number
  /**
   * Rules 9: knock-down ticks on a hit. Absent: 57 for a vehicle and 19 otherwise (`advance`). A scooter sets 19 so
   * it is not a car's 57 even though it crosses like traffic.
   */
  knock?: number
}
/**
 * Rules 6 cross traffic, ticks. Time is cut into slots; each slot holds at most one car (sometimes none, never
 * two empty slots in a row) at a seeded offset. A car whose next slot is empty may be followed by a second car
 * right after it (two in a row). Every car of a carriageway drives at that carriageway's seeded constant pace
 * (ticks per lane: about 28, 23 or 19 km/h) along the whole cross road, so the drawn car needs no trick and cars
 * of one carriageway never close up. At most one car of a carriageway is in the lanes at any tick, so a lane is
 * always free.
 */
export const flow = {
  slot: 200,
  jitter: 60,
  empty: 0.25,
  convoy: 0.3,
  /** Ticks between the first car leaving the lanes and the second entering them (two in a row). */
  follow: [10, 20],
  /** Ticks per lane, per carriageway: brisk, normal, slow. */
  pace: [18, 22, 26],
  /** The pedestrian light turns red this many ticks before a car enters the lanes. */
  warn: 45,
} as const
/** Counter-based hash of a carriageway's schedule, 0..1. */
function draw(key: number, k: number, salt: number) {
  let a = key ^ Math.imul(k + 1, 0x9e3779b9) ^ Math.imul(salt + 1, 0x85ebca6b)
  a = Math.imul(a ^ (a >>> 16), 0x7feb352d)
  a = Math.imul(a ^ (a >>> 15), 0x846ca68b)
  return ((a ^ (a >>> 16)) >>> 0) / 4294967296
}
const empty = (key: number, k: number) => draw(key, k, 0) < flow.empty && draw(key, k - 1, 0) >= flow.empty
/** Pace (ticks per lane) of a carriageway. */
export const paceOf = (key: number) => flow.pace[Math.floor(draw(key, -5, 2) * flow.pace.length)]
/**
 * Tick at which car n (0, or 1 for the second of two in a row) of slot k enters the lanes, schedule-relative
 * (tick minus the carriageway's phase); NaN when there is no such car.
 */
export function entry(key: number, k: number, n: number) {
  if (empty(key, k)) return NaN
  const start = k * flow.slot + Math.floor(draw(key, k, 1) * flow.jitter)
  if (!n) return start
  if (draw(key, k, 3) >= flow.convoy || !empty(key, k + 1)) return NaN
  return start + 3 * paceOf(key) + flow.follow[0] + Math.floor(draw(key, k, 4) * (flow.follow[1] - flow.follow[0] + 1))
}
/** Schedule phase of a carriageway, so that crossings do not share slot boundaries. */
const phaseOf = (key: number) => Math.floor(draw(key, -7, 9) * flow.slot)
/**
 * Cars of a rules 6 carriageway near this tick (fractional ticks allowed): writes pairs into `out` (each car's
 * position across the path, in lanes along its driving direction, -1.5 entering and 1.5 leaving the lanes; then
 * a stable id of the car) and returns how many cars. Only positions within `reach` lanes of the centre are kept.
 * Without allocation.
 */
export function cars(item: Item, tick: number, out: Float64Array, reach: number) {
  const { key } = item.flow!
  const pace = paceOf(key)
  const t = tick - phaseOf(key),
    kk = Math.floor(t / flow.slot),
    span = Math.ceil(((reach + 1.5) * pace) / flow.slot) + 2
  let count = 0
  for (let k = kk - span; k <= kk + span; k++)
    for (let n = 0; n < 2 && 2 * count < out.length; n++) {
      const start = entry(key, k, n)
      if (start !== start) continue
      const u = -1.5 + (t - start) / pace
      if (Math.abs(u) > reach) continue
      out[2 * count] = u
      out[2 * count++ + 1] = 2 * k + n
    }
  return count
}
const one = new Float64Array(8)
/** Lane, warning direction and remaining time of a pavement intervention. */
export function pose(item: Item, tick: number) {
  if (item.flow) {
    // The car in the lanes, if any (at most one per carriageway): lanes -1..1 by its position.
    const dir = item.flow.dir
    let u = NaN
    const n = cars(item, tick, one, 1.5)
    for (let i = 0; i < n; i++) if (one[2 * i] < 1.5) u = one[2 * i]
    if (u !== u) return { lane: 2 * dir, lean: 0, slide: 0, age: -Infinity, open: true }
    const lane = Math.floor(u + 0.5)
    return { lane: dir * lane, lean: dir * (u - lane >= -0.25 ? 1 : 0), slide: dir * (u - lane), age: -Infinity, open: false }
  }
  if (item.traffic !== undefined) {
    // Pace 1 is the historical car cycle (period 210, one lane per 36 ticks). A faster pace shortens both by the
    // same factor, so a scooter at pace 2 crosses a lane in 18 ticks. The pace-1 path is the old arithmetic.
    const pace = item.pace ?? 1
    const period = pace === 1 ? 210 : 210 / pace
    const step = pace === 1 ? 36 : 36 / pace
    const mid = pace === 1 ? 75 : 75 / pace
    const t = (((tick - item.traffic) % period) + period) % period
    const x = (t - mid) / step
    const lane = Math.floor(x + 0.5)
    const dir = item.dir ?? 1
    return {
      lane: dir * lane,
      lean: dir * (t % step >= 0 && x - lane >= -0.25 ? 1 : 0),
      slide: dir * (x - lane),
      age: -Infinity,
      open: Math.abs(lane) > 1,
    }
  }
  if (item.enter !== undefined && tick < item.enter)
    return { lane: item.lane, lean: 0, slide: 0, age: -Infinity, open: true }
  if (item.repeat !== undefined && tick >= item.repeat) {
    const start = item.moves?.at(-1)?.lane ?? item.lane
    const cycle = [-1, 0, 1, 0],
      elapsed = tick - item.repeat
    const i = (cycle.indexOf(start) + Math.floor(elapsed / 90)) % 4
    const phase = elapsed % 90,
      lane = cycle[i]
    const slide = elapsed < 90 ? 0 : (cycle[(i + 3) % 4] - lane) * Math.max(0, 1 - phase / 9)
    return { lane, lean: phase >= 63 ? cycle[(i + 1) % 4] - lane : 0, slide, age: Infinity, open: false }
  }
  let lane = item.lane,
    lean = 0,
    slide = 0
  const warning = Math.ceil(c.warning * c.hz)
  for (const move of item.moves ?? []) {
    if (move.tick > tick) {
      if (move.tick - tick <= warning) lean = move.lane - lane
      break
    }
    slide = (lane - move.lane) * Math.max(0, 1 - (tick - move.tick) / 9)
    lane = move.lane
  }
  const age = tick - (item.strike ?? Infinity)
  return { lane, lean, slide, age, open: age >= 0 && age < c.stun * c.hz }
}
/**
 * Lanes an item blocks at this tick. A rules 9 barrier (`wide` > 1) blocks `wide` lanes from its placed lane toward
 * +1, and nothing while its pose is open. Every other item is only its posed lane: the warning lean is not a second
 * blocked lane here (callers that dodge the lean still read `pose`).
 */
export function lanesOf(item: Item, tick: number) {
  const p = pose(item, tick)
  if (p.open) return []
  const n = item.wide ?? 1
  if (n <= 1) return [p.lane]
  const lanes: number[] = []
  for (let i = 0; i < n; i++) lanes.push(item.lane + i)
  return lanes
}
/** Course revision. Bump whenever generate() changes, so stored recordings made on another course are skipped. */
export const courseRevision = 2
/** Fixed seed determines each officer's independent, adjacent sidesteps. Bundles sit where no officer stands. */
export function generate(seed: number) {
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const items: Item[] = []
  const end = c.lead + c.seconds * c.speed.runner
  // 2 to 4 bundles (weights in config, mean 3), at irregular times: one jittered slot per bundle.
  // The LCG's first draw barely moves across nearby seeds, so the count uses a mixed copy of the seed.
  let h = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  const roll = ((h ^ (h >>> 16)) >>> 0) / 4294967296
  let count = c.cash.min
  for (let acc = 0; count < c.cash.max && roll >= (acc += c.cash.weights[count - c.cash.min]); ) count++
  const slot = (c.cash.last - c.cash.first) / count
  for (let i = 0; i < count; i++) {
    const t = c.cash.first + slot * (i + random() * c.cash.jitter)
    items.push({
      z: c.lead + t * c.speed.runner,
      lane: Math.floor(random() * 3) - 1,
      obstacle: content.obstacles.get('bundle'),
    })
  }
  const bundles = items.slice()
  let helpRow = 0
  for (let row = 0, z = c.firstRow; z < end + 10; row++, z += c.row) {
    if (row % 4 === 0) helpRow = row + Math.floor(random() * 4)
    // Keep every bundle clear of officers: move a clashing officer 7 m to the nearer side of it.
    const clash = bundles.find((b) => Math.abs(b.z - z) < 6)
    const spot = clash ? clash.z + (z >= clash.z ? 7 : -7) : z
    const officer = content.obstacles.get(['leather', 'cap', 'navy'][Math.floor(random() * 3)])
    const lane = Math.floor(random() * 3) - 1
    const moves: NonNullable<Item['moves']> = []
    const item: Item = { z: spot, lane, obstacle: officer, moves }
    if (row === helpRow) {
      item.strike = Math.round(((spot - c.lead - 21) / c.speed.runner) * c.hz)
      item.helper = content.obstacles.get(['scarf', 'beret', 'trench', 'puffer'][Math.floor(row / 4 + (seed % 4)) % 4])
    }
    let current = lane
    for (let tick = 45 + Math.floor(random() * 50); tick < c.seconds * c.hz; tick += 60 + Math.floor(random() * 55)) {
      if (item.strike !== undefined && tick >= item.strike - 80 && tick < item.strike + c.stun * c.hz + 40) continue
      current = current === 0 ? (random() < 0.5 ? -1 : 1) : 0
      moves.push({ tick, lane: current })
    }
    items.push(item)
  }
  return items.sort((a, b) => a.z - b.z)
}
