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
  /** Rules 4: chance that an eligible turn or crossing section holds a van ambush (see `Route.van`). */
  ambush?: number
  /** Rules 5: chance that a section holds a grandmother who steps into the chaser's way (see `granny`). */
  granny?: number
}
/** Versioned distribution. A set's order, weights and generation law must stay fixed. */
export const sets = new Registry<RouteSet>()
sets.register({ id: 'city-1', weights: c.route.weights })
sets.register({ id: 'city-2', weights: { street: 3, pavement: 2, crossing: 2, turn: 2, courtyard: 1, park: 1, underpass: 1 } })
sets.register({ id: 'city-3', weights: c.route.weights3, rules: 3 })
/**
 * city-4: the city-3 weights and law plus two-way cross traffic on crossings and the van ambush on turns and
 * crossings (rules 4). The ambush chance is part of the set and frozen with it.
 */
sets.register({ id: 'city-4', weights: c.route.weights3, rules: 4, ambush: 0.3 })
/**
 * city-5: the city-4 law plus rules 5. Officers block only the runner; grandmothers step into the chaser's way
 * (they never block the runner); cars, cross traffic and parked cars block both. The grandmother chance is part
 * of the set and frozen with it.
 */
sets.register({ id: 'city-5', weights: c.route.weights3, rules: 5, ambush: 0.3, granny: 0.34 })
/** Set for new runs and the scripted recordings. Replays always use the set stored in the recording. */
export const current = 'city-5'
/** Grandmothers against the chaser (rules 5): timings in ticks and placement in metres. */
export const granny = {
  /** Never where the chaser can be within the first 10 s of a run. */
  first: 10 * c.route.chaseSpeed,
  /** She steps from the kerb into a lane this long before the chaser's earliest arrival (lean warning first). */
  lead: Math.round(1.2 * c.hz),
  /** Distance kept from every bundle. */
  cash: 6,
}
/** Van ambush timings, ticks relative to the nominal runner arrival at the van, and placement in metres. */
export const ambush = {
  /** The van starts rolling out of the side street. */
  roll: -7.5 * c.hz,
  /** The van stands still at the kerb, doors shut (the warning). */
  stop: -6 * c.hz,
  /** Doors slide open; officers jump out one after another. */
  open: -4.6 * c.hz,
  /** Delay between two officers leaving the van. */
  stagger: 0.3 * c.hz,
  /** Officers' running speed from the van to their posts, metres per second. */
  run: 8,
  /** Officer posts after the van: first one, spacing, and how many candidate posts are tried. */
  first: 8,
  spacing: 7,
  posts: 6,
  /** Sections without a van after one (no two vans within this many sections). */
  gap: 7,
  /** Distance of the van's centre from the path centre, beyond the lanes. */
  side: 6.6,
  /** Van position in the section: crossing (first cross road) and turn (side street before the bend). */
  at: { crossing: c.route.length / 8, turn: 12 } as Record<string, number>,
}
/** A van ambush in one section: where the van stops, on which side, when the doors open. */
export interface Van {
  z: number
  side: number
  roll: number
  stop: number
  open: number
  /** Officers that leave the van, in leaving order. */
  officers: Item[]
}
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
  /** Van ambush of this section (rules 4), if any. */
  van?: Van
}
/** Nominal (earliest) runner arrival tick at a distance. */
const arrive = (z: number) => Math.round(((z - c.lead) * c.hz) / c.speed.runner)
function populate(seed: number, index: number, section: Section, rules: number, van?: Van, chance = 0) {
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
    if (car) {
      item.traffic = arrival - Math.floor(rand(8) * 210)
      // Rules 4: two-way cross traffic, each car's direction drawn from the seed.
      if (rules >= 4 && rand(9) < 0.5) item.dir = -1
    }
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
  if (rules >= 5 && random(500) < chance) grandmother(random, start, rows, items)
  if (van) stage(seed, index, items, van)
  items.sort((a, b) => a.z - b.z)
}
/**
 * Rules 5: one grandmother against the chaser, halfway between two officer rows (never in an officer's row),
 * clear of bundles and of the first 10 s. She waits on the kerb, leans the usual warning time, steps into the
 * nearest lane 1.2 s before the chaser's earliest arrival and then sidesteps like an officer. Only the chaser collides with her.
 */
function grandmother(random: (k: number) => number, start: number, rows: number, items: Item[]) {
  const z = start + ((Math.floor(random(501) * (rows - 1)) + 1) * length) / rows
  if (z < granny.first || items.some((a) => Math.abs(a.z - z) < (a.obstacle.kind === 'cash' ? granny.cash : 3))) return
  const side = random(502) < 0.5 ? -1 : 1
  const arrival = Math.round((z * c.hz) / c.route.chaseSpeed)
  // From the kerb she steps into the nearest lane (one lane, like every sidestep), then patrols.
  let lane = side
  const moves = [{ tick: Math.max(40, arrival - granny.lead), lane }]
  for (let t = moves[0].tick + 60 + Math.floor(random(504) * 55), m = 0; t < arrival + 850; t += 60 + Math.floor(random(510 + m++) * 55)) {
    lane = lane === 0 ? (random(530 + m) > 0.5 ? 1 : -1) : 0
    moves.push({ tick: t, lane })
  }
  items.push({
    z,
    lane: 2 * side,
    obstacle: content.obstacles.get(random(505) < 0.5 ? 'scarf' : 'beret'),
    moves,
    repeat: arrival + 900,
    against: 'chaser',
  })
}
/**
 * The van stops at the kerb of a side street; its cross road carries no traffic while it stands there. Its
 * officers replace the rows of the stretch they guard, take posts after the van (never within 6 m of a bundle)
 * and, from the moment they reach their post, follow the usual officer rules: sidesteps with a lean warning,
 * periodic patrol later, and exactly one of them can be stopped by a grandmother or a woman.
 */
function stage(seed: number, index: number, items: Item[], van: Van) {
  const random = (k: number) => sample(seed, index, 300 + k)
  const cash = items.filter((a) => a.obstacle.kind === 'cash')
  const end = van.z + ambush.first + ambush.spacing * ambush.posts
  for (let k = items.length - 1; k >= 0; k--) {
    const a = items[k]
    if (a.obstacle.kind !== 'cash' && a.z > van.z - 4 && a.z < end) items.splice(k, 1)
  }
  const count = 2 + Math.floor(random(0) * 3)
  const posts: number[] = []
  for (let k = 0; k < ambush.posts && posts.length < count; k++) {
    const z = van.z + ambush.first + ambush.spacing * k
    if (cash.every((b) => Math.abs(b.z - z) >= 6)) posts.push(z)
  }
  const stoppable = Math.floor(random(1) * posts.length)
  van.officers = posts.map((z, n) => {
    const leave = van.open + Math.round(n * ambush.stagger)
    const run = Math.hypot(z - van.z, ambush.side)
    const arrival = arrive(z)
    const item: Item = {
      z,
      lane: Math.floor(random(10 + n) * 3) - 1,
      obstacle: content.obstacles.get('pixel'),
      moves: [],
      enter: leave + Math.ceil((run / ambush.run) * c.hz) + 12,
      from: { z: van.z, side: van.side, tick: leave },
    }
    if (n === stoppable) {
      item.strike = arrival - Math.round((21 * c.hz) / c.speed.runner)
      item.helper = content.obstacles.get(['scarf', 'beret', 'trench', 'puffer'][Math.floor(random(20) * 4)])
    }
    let lane = item.lane
    for (let t = item.enter! + 30 + Math.floor(random(30 + n) * 30), m = 0; t < arrival + 850; t += 60 + Math.floor(random(40 + n * 10 + m++) * 55)) {
      if (item.strike !== undefined && t >= item.strike - 80 && t < item.strike + c.stun * c.hz + 40) continue
      lane = lane === 0 ? (random(60 + n * 10 + m) > 0.5 ? 1 : -1) : 0
      item.moves!.push({ tick: t, lane })
    }
    item.repeat = arrival + 900
    items.push(item)
    return item
  })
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
  /** Generation and collision law of the set (1 when the set names none). */
  readonly rules: number
  private chance
  private granny
  /** Make no future sections beyond the adjacent window. */
  constructor(
    readonly seed: number,
    readonly set: string,
  ) {
    this.weights = Object.entries(sets.get(set).weights)
    this.rules = sets.get(set).rules ?? 1
    this.chance = sets.get(set).ambush ?? 0
    this.granny = sets.get(set).granny ?? 0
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
  /** Section that may draw a van: a turn or crossing past the first sections, with a seeded roll. */
  private candidate(i: number) {
    const id = this.typeAt(i).id
    return i >= 3 && (id === 'turn' || id === 'crossing') && sample(this.seed, i, 7) < this.chance
  }
  /**
   * Van ambush of section i (rules 4), from the seed alone: a candidate with no other candidate in the
   * previous `ambush.gap` sections. Officers are filled in when the section is populated.
   */
  van(i: number): Van | undefined {
    if (this.rules < 4 || !this.candidate(i)) return
    for (let j = i - ambush.gap; j < i; j++) if (this.candidate(j)) return
    const z = i * length + ambush.at[this.typeAt(i).id],
      at = arrive(z)
    return {
      z,
      side: sample(this.seed, i, 8) < 0.5 ? -1 : 1,
      roll: at + ambush.roll,
      stop: at + ambush.stop,
      open: at + ambush.open,
      officers: [],
    }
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
      s.van = j >= 0 ? this.van(j) : undefined
      if (j >= 0) populate(this.seed, j, s, this.rules, s.van, this.granny)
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
        s = { index: j, type: this.typeAt(j), turn: 0, items: [], van: this.van(j) }
        populate(this.seed, j, s, this.rules, s.van, this.granny)
      }
      const item = s.items.find((it) => it.z > consumed && it.z >= z - 1e-8)
      if (item) {
        if (s !== this.at(j)) this.distant = { consumed, from: z, item }
        return item
      }
    }
  }
}
