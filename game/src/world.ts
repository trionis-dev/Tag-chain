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
}
/** Lane, warning direction and remaining time of a pavement intervention. */
export function pose(item: Item, tick: number) {
  if (item.traffic !== undefined) {
    const t = (((tick - item.traffic) % 210) + 210) % 210
    const x = (t - 75) / 36
    const lane = Math.floor(x + 0.5)
    const dir = item.dir ?? 1
    return {
      lane: dir * lane,
      lean: dir * (t % 36 >= 0 && x - lane >= -0.25 ? 1 : 0),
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
