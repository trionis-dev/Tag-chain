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
  /**
   * Below street level with a flight of stairs down at the start and up at the end (the underpass and its
   * variants). Rules 6: the stairs slow both roles in every such type, and two such types never meet.
   */
  stairs?: boolean
  /**
   * Cross roads with moving traffic cross the path (the crossing). Rules 6: never next to a type with stairs: the
   * stairwell and a full cross road in one view exceed the max scene and lite crossing triangle budgets.
   */
  traffic?: boolean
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
segments.register({ id: 'crossing', width: 2.35, surface: 0x344452, crowd: 2, cash: 0.77, cars: true, bend: false, traffic: true })
segments.register({ id: 'turn', group: 1, width: 2.15, surface: 0x535b63, crowd: 2, cash: 1, cars: false, bend: true })
segments.register({ id: 'courtyard', group: 0, width: 2.2, surface: 0x8a7a6a, crowd: 2, cash: 1.2, cars: true, bend: false })
segments.register({ id: 'park', group: 1, width: 3.2, surface: 0x4a6a3a, crowd: 1, cash: 1.4, cars: false, bend: false })
segments.register({ id: 'underpass', group: 0, width: 1.8, surface: 0x2a2a32, crowd: 1, cash: 1.5, cars: false, bend: false, stairs: true })
/**
 * Underground variants (no released set uses them; city-1..city-5 are unchanged). arcade: an underground shopping
 * passage; underpass-turn: an underpass that bends like a turn; concourse: a wide hall with rows of columns.
 */
segments.register({ id: 'arcade', group: 1, width: 1.9, surface: 0x3a3a40, crowd: 2, cash: 1.4, cars: false, bend: false, stairs: true })
segments.register({ id: 'underpass-turn', group: 1, width: 1.8, surface: 0x2a2a32, crowd: 1, cash: 1.5, cars: false, bend: true, stairs: true })
segments.register({ id: 'concourse', group: 0, width: 2.2, surface: 0x34343a, crowd: 2, cash: 1.3, cars: false, bend: false, stairs: true })
/** Weights of the underground variants in city-6 (same weight as the underpass in city-3..6). */
export const undergroundWeights: Readonly<Record<string, number>> = { arcade: 2, 'underpass-turn': 2, concourse: 2 }
/** A released set of segment weights and generation law. */
export interface RouteSet {
  id: string
  weights: Record<string, number>
  /**
   * Generation law. 1-2: adjacent sections alternate between two type groups. 3: every ordered pair of
   * types can meet; courtyard officers wait behind parked cars, park has fewer officer rows and more
   * grandmothers per row. 6: two bends never meet, and a type with stairs meets neither another type with stairs
   * nor the crossing (see `mixed`).
   */
  rules?: number
  /** Rules 4: chance that an eligible turn or crossing section holds a van ambush (see `Route.van`). */
  ambush?: number
  /**
   * Rules 5: chance that a section holds a grandmother who steps into the chaser's way (see `granny`).
   * Rules 6: chance per gap between two officer rows that a grandmother or a woman steps into the chaser's way.
   */
  granny?: number
  /**
   * Rules 7: chance per section that a street brawler stands in the runner's way between two officer rows
   * (a duel when the runner touches him, see duel.ts). The chance is part of the set and frozen with it.
   */
  brawler?: number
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
/**
 * city-6: the city-5 law plus rules 6. Each crossing's cross road has two carriageways, one per direction, each
 * with its own seeded irregular traffic (see `flow` in world.ts); grandmothers and women step into the chaser's
 * way in any gap between two officer rows (chance per gap, frozen with the set). The underground variants join
 * the seven city-3 types; the crossing weighs 4 (was 2) so that it stays as common as in city-5 although it never
 * meets a type with stairs. Stairs slow both roles in every type with stairs, and the van ambush keeps a later,
 * closer timing (`ambush6`).
 */
sets.register({ id: 'city-6', weights: { ...c.route.weights3, crossing: 4, ...undergroundWeights }, rules: 6, ambush: 0.3, granny: 0.6 })
/**
 * city-7: the city-6 law plus rules 7: street brawlers (duels). The city-1..6 courses are unchanged. Brawlers never
 * stand in sections with stairs, cross traffic or a van, nor in the first 10 s.
 */
sets.register({ id: 'city-7', weights: sets.get('city-6').weights, rules: 7, ambush: 0.3, granny: 0.6, brawler: 0.7 })
/** Set for new runs and the scripted recordings. Replays always use the set stored in the recording. */
export let current = 'city-6'
/**
 * Preview switch: new runs use city-7 (brawler duels) until the owner releases it. Call before the first run is
 * created (main.ts does, for the `?fight` address). The default set is unchanged, so released play stays as it was.
 */
export function useFight() {
  current = 'city-7'
}
/** Grandmothers against the chaser (rules 5): timings in ticks and placement in metres. */
export const granny = {
  /** Never where the chaser can be within the first 10 s of a run. */
  first: 10 * c.route.chaseSpeed,
  /** She steps from the kerb into a lane this long before the chaser's earliest arrival (lean warning first). */
  lead: Math.round(1.2 * c.hz),
  /** Distance kept from every bundle. */
  cash: 6,
  /** Rules 6: looks of the people who step out against the chaser (grandmothers, then women). */
  looks: ['scarf', 'beret', 'trench', 'puffer'],
}
/** Rules 7 brawler placement, metres. */
export const brawl = { first: 10 * c.speed.runner, cash: 6 }
/** Rules 6: carriageway centres from the cross road's centre (near: left to right, far: right to left). */
export const carriageways = [
  { at: -2, dir: 1 },
  { at: 2, dir: -1 },
]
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
/**
 * Rules 6 van timing: the van rolls in later and the doors open closer (about 35 m ahead of a runner at full
 * speed instead of 50 m), the officers run faster to posts nearer the van, so the player sees them jump out and
 * take their posts; the last one is still posted at least 1.5 s before the runner reaches him.
 */
export const ambush6 = {
  ...ambush,
  roll: -5.2 * c.hz,
  stop: -4.2 * c.hz,
  open: -3.2 * c.hz,
  stagger: 0.25 * c.hz,
  run: 10,
  first: 6,
  spacing: 6,
}
/** Van timing and placement for a generation law (frozen sets keep `ambush`). */
export const ambushFor = (rules: number) => (rules >= 6 ? ambush6 : ambush)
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
function populate(seed: number, index: number, section: Section, rules: number, van?: Van, chance = 0, fighter = 0) {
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
    // Rules 6: one item per carriageway, each with its own irregular seeded schedule.
    if (car && rules >= 6) {
      for (const [n, { at, dir }] of carriageways.entries())
        items.push({
          z: z + at,
          lane: 0,
          vehicle: true,
          obstacle: item.obstacle,
          moves: [],
          flow: { key: Math.floor(rand(90 + n) * 0x7fffffff), dir },
          road: z,
        })
      continue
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
  if (rules >= 6)
    for (let k = 1; k < rows; k++) {
      if (random(1600 + k) < chance) grandmother(random, start + (k * length) / rows, items, 2000 + 100 * k, granny.looks)
    }
  else if (rules >= 5 && random(500) < chance)
    grandmother(random, start + ((Math.floor(random(501) * (rows - 1)) + 1) * length) / rows, items, 500, ['scarf', 'beret'])
  if (rules >= 7 && !van && !type.stairs && !type.traffic && random(2500) < fighter) {
    // One brawler halfway between two officer rows, clear of bundles, other rows and the first 10 s.
    const z = start + ((1 + Math.floor(random(2501) * (rows - 1))) * length) / rows
    if (z >= brawl.first && items.every((a) => Math.abs(a.z - z) >= (a.obstacle.kind === 'cash' ? brawl.cash : 4)))
      items.push({ z, lane: Math.floor(random(2502) * 3) - 1, obstacle: content.obstacles.get('brawler'), moves: [], against: 'runner' })
  }
  if (van) stage(seed, index, items, van, ambushFor(rules))
  items.sort((a, b) => a.z - b.z)
}
/**
 * Rules 5: one grandmother against the chaser, halfway between two officer rows (never in an officer's row),
 * clear of bundles and of the first 10 s. She waits on the kerb, leans the usual warning time, steps into the
 * nearest lane 1.2 s before the chaser's earliest arrival and then sidesteps like an officer. Only the chaser collides with her.
 */
function grandmother(random: (k: number) => number, z: number, items: Item[], salt: number, looks: string[]) {
  const r = (k: number) => random(salt + k)
  if (z < granny.first || items.some((a) => Math.abs(a.z - z) < (a.obstacle.kind === 'cash' ? granny.cash : 3))) return
  const side = r(2) < 0.5 ? -1 : 1
  const arrival = Math.round((z * c.hz) / c.route.chaseSpeed)
  // From the kerb she steps into the nearest lane (one lane, like every sidestep), then patrols.
  let lane = side
  const moves = [{ tick: Math.max(40, arrival - granny.lead), lane }]
  for (let t = moves[0].tick + 60 + Math.floor(r(4) * 55), m = 0; t < arrival + 850; t += 60 + Math.floor(r(10 + m++) * 55)) {
    lane = lane === 0 ? (r(30 + m) > 0.5 ? 1 : -1) : 0
    moves.push({ tick: t, lane })
  }
  items.push({
    z,
    lane: 2 * side,
    obstacle: content.obstacles.get(looks[Math.floor(r(5) * looks.length)]),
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
function stage(seed: number, index: number, items: Item[], van: Van, ambush: typeof ambush6) {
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
  private brawler
  /** Make no future sections beyond the adjacent window. */
  constructor(
    readonly seed: number,
    readonly set: string,
  ) {
    this.weights = Object.entries(sets.get(set).weights)
    this.rules = sets.get(set).rules ?? 1
    this.chance = sets.get(set).ambush ?? 0
    this.granny = sets.get(set).granny ?? 0
    this.brawler = sets.get(set).brawler ?? 0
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
   * Rules 6: an odd section next to a bend draws no bend (the path frame shows one bend at a time); one next to a
   * type with stairs draws no type with stairs (no stairs up and straight down again between two halls) and no
   * crossing; one next to a crossing draws no type with stairs (triangle budgets, see `SegmentType.traffic`).
   */
  private mixed(i: number) {
    const last = Math.floor((c.lead + c.speed.runner * 60 * c.maxMinutes) / length)
    const draw = (j: number, a?: SegmentType, b?: SegmentType) => {
      const bend = this.rules >= 6 && (a?.bend || b?.bend),
        stairs = this.rules >= 6 && (a?.stairs || b?.stairs),
        traffic = this.rules >= 6 && (a?.traffic || b?.traffic)
      const candidates = this.weights.filter(([id]) => {
        const t = segments.get(id)
        return (
          id !== a?.id &&
          id !== b?.id &&
          (j !== last || !t.bend) &&
          !(bend && t.bend) &&
          !(stairs && (t.stairs || t.traffic)) &&
          !(traffic && t.stairs)
        )
      })
      let n = sample(this.seed, j) * candidates.reduce((a, [, w]) => a + w, 0)
      return segments.get(candidates.find(([, w]) => (n -= w) < 0)![0])
    }
    const even = (j: number) => (j <= 0 ? segments.get('street') : draw(j))
    return i % 2 === 0 ? even(i) : draw(i, even(i - 1), even(i + 1))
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
    for (let j = i - ambushFor(this.rules).gap; j < i; j++) if (this.candidate(j)) return
    const timing = ambushFor(this.rules)
    const z = i * length + timing.at[this.typeAt(i).id],
      at = arrive(z)
    return {
      z,
      side: sample(this.seed, i, 8) < 0.5 ? -1 : 1,
      roll: at + timing.roll,
      stop: at + timing.stop,
      open: at + timing.open,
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
      if (j >= 0) populate(this.seed, j, s, this.rules, s.van, this.granny, this.brawler)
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
        populate(this.seed, j, s, this.rules, s.van, this.granny, this.brawler)
      }
      const item = s.items.find((it) => it.z > consumed && it.z >= z - 1e-8)
      if (item) {
        if (s !== this.at(j)) this.distant = { consumed, from: z, item }
        return item
      }
    }
  }
}
