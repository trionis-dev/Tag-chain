import { config as c } from './config'
import { Registry } from './registry'
import { content } from './content'
import type { Item } from './world'

/** Geometry and encounter policy for a segment definition. */
export interface SegmentType {
  id: string
  group?: number
  width: number
  surface: number
  crowd: number
  cash: number
  cars: boolean
  bend: boolean
}
/** Frozen v3 definitions. New sets can share unchanged definitions. */
export const segments = new Registry<SegmentType>()
segments.register({ id: 'street', width: 2.4, surface: 0x48515e, crowd: 3, cash: 1, cars: false, bend: false })
segments.register({
  id: 'pavement',
  group: 1,
  width: 1.55,
  surface: 0xb5a798,
  crowd: 5,
  cash: 0.76,
  cars: false,
  bend: false,
})
segments.register({ id: 'crossing', width: 2.35, surface: 0x344452, crowd: 2, cash: 0.77, cars: true, bend: false })
segments.register({ id: 'turn', group: 1, width: 2.15, surface: 0x535b63, crowd: 2, cash: 1, cars: false, bend: true })
segments.register({ id: 'courtyard', group: 0, width: 2.2, surface: 0x8a7a6a, crowd: 2, cash: 1.2, cars: true, bend: false })
segments.register({ id: 'park', group: 1, width: 3.2, surface: 0x4a6a3a, crowd: 1, cash: 1.4, cars: false, bend: false })
segments.register({ id: 'underpass', group: 0, width: 1.8, surface: 0x2a2a32, crowd: 1, cash: 1.5, cars: false, bend: false })
/** A released set of segment weights and generation law. */
export interface RouteSet {
  id: string
  weights: Record<string, number>
  /**
   * Generation law. 1-2: adjacent sections alternate between two type groups. 3: every ordered pair of
   * types can meet; courtyard officers wait behind parked cars, park has fewer officer rows and more
   * grandmothers per row.
   */
  rules?: number
}
/** Versioned distribution. A set's order, weights and generation law must stay fixed. */
export const sets = new Registry<RouteSet>()
sets.register({ id: 'city-1', weights: c.route.weights })
sets.register({ id: 'city-2', weights: { street: 3, pavement: 2, crossing: 2, turn: 2, courtyard: 1, park: 1, underpass: 1 } })
sets.register({ id: 'city-3', weights: c.route.weights3, rules: 3 })
/** Set for new runs and the scripted recordings. Replays always use the set stored in the recording. */
export const current = 'city-3'
/** Metres per segment. */
export const length = c.route.length
/** Counter-based random access allows replaying sections in either direction. */
export function sample(seed: number, index: number, salt = 0) {
  let a = seed ^ Math.imul(index + 1, 0x9e3779b9) ^ Math.imul(salt + 1, 0x85ebca6b)
  a = Math.imul(a ^ (a >>> 16), 0x7feb352d)
  a = Math.imul(a ^ (a >>> 15), 0x846ca68b)
  return ((a ^ (a >>> 16)) >>> 0) / 4294967296
}
/** Pooled segment. Index is absolute, even when its slot is recycled. */
export interface Section {
  index: number
  type: SegmentType
  turn: number
  items: Item[]
}
function populate(seed: number, index: number, section: Section, rules: number) {
  const start = index * length,
    type = section.type
  const random = (k: number) => sample(seed, index, k)
  const items = section.items
  items.length = 0
  const ramp = Math.min(1, index / 28)
  // At most one eligible payment slot per 12 s. Later slots can be skipped, never advanced.
  const spacing = (c.speed.runner * 120 * c.bundle) / 1000
  for (let k = Math.max(1, Math.ceil((start - c.lead) / spacing)); c.lead + k * spacing < start + length; k++) {
    if (k % 3 !== 2 || random(4) < type.cash - 0.25 * ramp)
      items.push({
        z: c.lead + k * spacing,
        lane: Math.floor(random(5) * 3) - 1,
        obstacle: content.obstacles.get('bundle'),
      })
  }
  const cash = items[0]
  const rows = rules >= 3 && type.id === 'park' ? 3 + Math.floor(1.99 * ramp) : type.cars ? 4 : 5 + Math.floor(2.99 * ramp)
  const help = Math.floor(random(6) * 4)
  for (let row = 0; row < rows; row++) {
    const z = start + ((row + 0.5) * length) / rows
    if (z < 24 || (cash && Math.abs(z - cash.z) < 6)) continue
    const rand = (n: number) => random(50 + row * 100 + n)
    const car = type.cars && row % 2 === 0 && type.id !== 'courtyard'
    const parked = type.id === 'courtyard' && row % 3 === 0
    const def = car || parked ? 'car' : ['leather', 'navy', 'cap'][Math.floor(rand(1) * 3)]
    let lane = Math.floor(rand(2) * 3) - 1
    const item: Item = { z, lane, vehicle: car, obstacle: content.obstacles.get(def), moves: [] }
    if (parked) {
      item.vehicle = false // static, officers can hide behind
      item.lane = lane
      if (rules >= 3) {
        // A parked car never moves. An officer waits right behind it, in its lane, and steps out into the
        // next lane 0.75 s before the runner would reach him, with the usual lean warning first.
        items.push(item)
        const hz = z + 3.2
        if (!cash || Math.abs(hz - cash.z) >= 6) {
          const out = lane === 0 ? (rand(41) < 0.5 ? -1 : 1) : 0
          const step = Math.round(((hz - c.lead) * c.hz) / c.speed.runner) - 45
          items.push({
            z: hz,
            lane,
            obstacle: content.obstacles.get(['leather', 'navy', 'cap'][Math.floor(rand(1) * 3)]),
            moves: [{ tick: Math.max(40, step), lane: out }],
          })
        }
        continue
      }
    }
    const arrival = Math.round(((z - c.lead) * c.hz) / c.speed.runner)
    if (!car && !parked && (row === help || (type.crowd >= 5 && row === 4) || (type.id === 'park' && (rules >= 3 ? rand(7) < 0.5 : random(7) < 0.4)))) {
      item.strike = arrival - Math.round((21 * c.hz) / c.speed.runner)
      item.helper = content.obstacles.get(['scarf', 'beret', 'trench', 'puffer'][Math.floor(rand(3) * 4)])
    }
    // Start schedules shortly before the earliest possible arrival. Later motion is periodic.
    if (car) item.traffic = arrival - Math.floor(rand(8) * 210)
    else {
      const startTick = Math.max(40, Math.floor((z / c.speed.chaser) * c.hz) - 330)
      for (
        let t = startTick + Math.floor(rand(5) * 50), m = 0;
        t < arrival + 850;
        t += 60 + Math.floor(rand(10 + m++) * 55)
      ) {
        if (item.strike !== undefined && t >= item.strike - 80 && t < item.strike + c.stun * c.hz + 40) continue
        lane = lane === 0 ? (rand(40 + m) > 0.5 ? 1 : -1) : 0
        item.moves!.push({ tick: t, lane })
      }
      item.repeat = arrival + 900
    }
    items.push(item)
  }
  items.sort((a, b) => a.z - b.z)
}
/** Ring of three sections, re-centred at the local player. */
export class Route {
  readonly slots: Section[] = Array.from({ length: 3 }, () => ({
    index: -99,
    type: segments.get('street'),
    turn: 0,
    items: [],
  }))
  private distant?: { consumed: number; from: number; item: Item }
  private center = -99
  private weights
  private rules
  /** Make no future sections beyond the adjacent window. */
  constructor(
    readonly seed: number,
    readonly set: string,
  ) {
    this.weights = Object.entries(sets.get(set).weights)
    this.rules = sets.get(set).rules ?? 1
    this.focus(0)
  }
  /** Adjacent pairs use disjoint groups so a change is guaranteed without storing history. */
  typeAt(i: number): SegmentType {
    if (i <= 0) return segments.get('street')
    if (this.rules >= 3) return this.mixed(i)
    const candidates = this.weights.filter(
      ([id]) =>
        (segments.get(id).group ?? 0) === i % 2 &&
        (i !== Math.floor((c.lead + c.speed.runner * 60 * c.maxMinutes) / length) || !segments.get(id).bend),
    )
    let n = sample(this.seed, i) * candidates.reduce((a, [, w]) => a + w, 0)
    return segments.get(candidates.find(([, w]) => (n -= w) < 0)![0])
  }
  /**
   * Rules 3: even sections draw freely; odd sections draw from the types other than both even neighbours.
   * Random access without history, never the same type twice in a row, and every ordered pair can occur.
   */
  private mixed(i: number) {
    const last = Math.floor((c.lead + c.speed.runner * 60 * c.maxMinutes) / length)
    const draw = (j: number, avoid: string[]) => {
      const candidates = this.weights.filter(([id]) => !avoid.includes(id) && (j !== last || !segments.get(id).bend))
      let n = sample(this.seed, j) * candidates.reduce((a, [, w]) => a + w, 0)
      return segments.get(candidates.find(([, w]) => (n -= w) < 0)![0])
    }
    const even = (j: number) => (j <= 0 ? segments.get('street') : draw(j, []))
    return i % 2 === 0 ? even(i) : draw(i, [even(i - 1).id, even(i + 1).id])
  }
  /** Absolute index lookup in the live window. */
  at(i: number) {
    return this.slots[(i + 3) % 3]
  }
  /** Reuse the slot that left view. */
  focus(z: number) {
    const i = Math.max(0, Math.floor(z / length))
    if (i === this.center) return
    this.center = i
    for (let j = i - 1; j <= i + 1; j++) {
      const s = this.at(j)
      if (s.index === j) continue
      s.index = j
      s.type = this.typeAt(j)
      s.turn = s.type.bend ? (sample(this.seed, j, 2) < 0.5 ? -1 : 1) : 0
      if (j >= 0) populate(this.seed, j, s, this.rules)
      else s.items.length = 0
    }
  }
  /** Outside the window, evaluate a distant actor's next encounter without retaining its section. */
  ahead(z: number, consumed: number) {
    const cached = this.distant
    if (cached && cached.consumed === consumed && z >= cached.from && z <= cached.item.z) return cached.item
    const from = Math.max(z, consumed)
    const i = Math.max(0, Math.floor(from / length))
    for (let j = i; j <= i + 1; j++) {
      let s = this.at(j)
      if (s.index !== j) {
        s = { index: j, type: this.typeAt(j), turn: 0, items: [] }
        populate(this.seed, j, s, this.rules)
      }
      const item = s.items.find((it) => it.z > consumed && it.z >= z - 1e-8)
      if (item) {
        if (s !== this.at(j)) this.distant = { consumed, from: z, item }
        return item
      }
    }
  }
}
