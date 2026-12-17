import { config as c, dash9, edge9, pickup9, type DashLaw, type PickupLaw } from './config'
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
  /**
   * Rules 8: a section of a metro run (descent, station, transfer tunnel, ascent). Never drawn on its own: a metro run
   * is placed as a unit (`Route.metro`), and only its first and last sections (the escalators) carry `stairs`.
   */
  metro?: boolean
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
/**
 * Rules 8 metro run (city-8): a long escalator down, a station hall with platform edges and tracks, one or two transfer
 * tunnels, and a long escalator up. The escalators carry `stairs` (same slowdown as stairs, 0.55 over 8 m at each end,
 * simulation unchanged). People, officers and cash by analogy: escalators and tunnel as the underpass, station as the
 * concourse. No cars.
 */
segments.register({ id: 'metro-down', group: 0, width: 2.2, surface: 0x2a2a32, crowd: 1, cash: 1.5, cars: false, bend: false, stairs: true, metro: true })
segments.register({ id: 'station', group: 0, width: 2.2, surface: 0x34343a, crowd: 2, cash: 1.3, cars: false, bend: false, metro: true })
segments.register({ id: 'metro-tunnel', group: 0, width: 1.8, surface: 0x2a2a32, crowd: 1, cash: 1.5, cars: false, bend: false, metro: true })
segments.register({ id: 'metro-up', group: 0, width: 2.2, surface: 0x2a2a32, crowd: 1, cash: 1.5, cars: false, bend: false, stairs: true, metro: true })
/** Section types of a metro run, in order: descent, station, tunnel (one or two), ascent. */
export const metroKinds = ['metro-down', 'station', 'metro-tunnel', 'metro-up'] as const
/**
 * Rules 8 metro run placement. A section is a candidate start with the stage's `metro` chance (seeded, salt `salt`);
 * it starts a run if no other candidate lies in the `gap` sections before it (random access, no history, as vans).
 * A run has `tunnels` transfer tunnels: one, or two with chance `two`.
 */
export const metroLaw = { gap: 16, two: 0.5, salt: 811, first: 2 }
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
  /** Rules 7: stages of the run by section index (see `Stage`). */
  stages?: readonly Stage[]
  /** Rules 7: the chaser's speed over the runner's by run minute, `[from minute, metres per second]` ascending. */
  edge?: readonly (readonly [number, number])[]
  /**
   * Rules 7: pressure on an error-free runner. The chaser's edge grows by `rate` metres per second for every minute since
   * the runner's last hit or bribe (from the run's start before the first), up to `cap` metres per second.
   */
  pressure?: { readonly rate: number; readonly cap: number }
  /**
   * Rules 8: the autopilot runner's miss rate by run minute, `[from minute, share of blocking rows]` ascending: the share
   * of blocking rows a runner on autopilot runs into on purpose (`bot.ts` `mistake`). Absent: `config.autopilotMiss`.
   */
  pilot?: readonly (readonly [number, number])[]
  /** Rules 9: the dash law (meter, sprint, lunge, close-call combo, bundle value by combo; see `DashLaw`). */
  dash?: DashLaw
  /** Rules 9: what the pickups do (see `PickupLaw`); where they lie comes from the stage table (`Stage.power`, `radio`). */
  pickups?: PickupLaw
}
/**
 * Rules 7: one stage of a run, from section `from` on (a runner at full speed passes about 6.1 sections a minute).
 * Section types drawn in it (the set's weights among them), officer rows per section (a fraction is the seeded
 * chance of one row more; park two fewer, a crossing keeps 4), chance per gap that a grandmother or a woman steps into the chaser's way (gap 0 at the section start
 * included), van chance, and cash: the chance of an extra bundle on each half slot between two regular slots.
 * The first `calm` sections of every stage after the first have one row fewer.
 */
export interface Stage {
  from: number
  types: readonly string[]
  rows: number
  granny: number
  ambush: number
  cash: number
  /** Rules 8: chance that a section starts a metro run (see `metroLaw`); absent or 0: no metro in this stage. */
  metro?: number
  /**
   * Rules 9: chance per half slot of a runner pickup (shield or magnet) and of a chaser pickup (radio), see `pickups`.
   * Absent or 0: none. Tables with pickups keep `rows` <= 8, so row salts (50 + row * 100 + n) stay below salt 900.
   */
  power?: number
  radio?: number
}
const base7 = ['street', 'pavement', 'park', 'courtyard', 'turn']
/** Rules 7 stage table of city-7 (docs/phase2/decision.md). Frozen with the set once released. */
export const stages7: readonly Stage[] = [
  { from: 0, types: base7, rows: 3, granny: 0.8, ambush: 0, cash: 0 },
  { from: 6, types: base7, rows: 4, granny: 0.8, ambush: 0, cash: 0 },
  { from: 12, types: [...base7, 'crossing', 'underpass'], rows: 4.5, granny: 0.85, ambush: 0, cash: 0 },
  { from: 31, types: [...base7, 'crossing', 'underpass', 'arcade'], rows: 5, granny: 0.9, ambush: 0.3, cash: 0 },
  { from: 62, types: [...base7, 'crossing', 'underpass', 'arcade', 'underpass-turn'], rows: 5.5, granny: 0.95, ambush: 0.3, cash: 0 },
  { from: 92, types: [...base7, 'crossing', 'underpass', 'arcade', 'underpass-turn', 'concourse'], rows: 6, granny: 1, ambush: 0.4, cash: 0.5 },
  { from: 122, types: [...base7, 'crossing', 'underpass', 'arcade', 'underpass-turn', 'concourse'], rows: 7, granny: 1, ambush: 0.45, cash: 1 },
]
/**
 * Rules 8 stage table of city-8: city-7's stages, plus metro runs from the third stage on (section 12, about 2 minutes
 * in at full speed), so the first one comes at a median of 2.6 minutes and by minute 5 in 95 % of runs (2,000 seeds) (docs/metro/decision.md, tests/metro.test.ts).
 */
export const stages8: readonly Stage[] = stages7.map((s, k) => ({ ...s, metro: k >= 2 ? 0.15 : 0 }))
/**
 * Rules 9 stage table of city-9: city-8's stages plus pickups (`Stage.power`, `radio`; chance per half slot). S8 tuning
 * (`balance.mjs --curve city-9`, bots): about 1.4-1.7 runner and 0.9-1.2 chaser pickups taken per minute of run
 * (docs/overhaul-v4/plan.md S8). Chances fall where the extra bundles keep rows away (more half slots stay clear), and
 * no radio comes before section 12 (about two minutes in): an early lunge ended casual runs at a median of 1.5 min.
 * Unreleased.
 */
export const stages9: readonly Stage[] = stages8.map((s, k) => ({
  ...s,
  types: [...s.types],
  power: [0.6, 0.55, 0.6, 0.75, 0.75, 0.45, 0.35][k],
  radio: [0, 0, 0.6, 0.4, 0.4, 0.3, 0.25][k],
}))
/** Rules 7 chaser edge of city-7 by run minute. */
export const edge7: readonly (readonly [number, number])[] = [
  [0, 0.015],
  [3, 0.035],
  [8, 0.055],
  [22, 0.06],
]
/** Rules 7 pressure of city-7 (see `RouteSet.pressure`). */
export const pressure7 = { rate: 0.005, cap: 0.02 } as const
/**
 * Rules 8 autopilot runner of city-8 by run minute (docs/phase2/decision.md, step 5): few mistakes at the start, so a
 * chaser has to earn the first touch, then more as the run goes on, so that the run ends with a catch.
 */
export const pilot8: readonly (readonly [number, number])[] = [
  [0, 0.05],
  [1, 0.1],
  [2, 0.15],
  [3, 0.2],
  [4, 0.25],
  [5, 0.35],
]
/** Sections with one row fewer at the start of every stage after the first. */
export const calm = 2
/** Stage number (0-based) of section i in a stage table. */
export function stageIndex(stages: readonly Stage[], i: number) {
  let k = 0
  while (k + 1 < stages.length && i >= stages[k + 1].from) k++
  return k
}
/** Chaser speed over the runner's at a tick (rules 7); also the value of any `[from minute, value]` table at a tick. */
export function edgeAt(edge: readonly (readonly [number, number])[], tick: number) {
  let e = 0
  for (const [minute, v] of edge) if (tick >= minute * 60 * c.hz) e = v
  return e
}
/**
 * Nominal tick at which a chaser starting at 0 reaches z at the runner's speed plus the edge (no hits, no stairs),
 * rounded. Rules 7 grandmothers time their step-in from it.
 */
export function chaseTick(edge: readonly (readonly [number, number])[], z: number) {
  let t = 0,
    at = 0
  for (let k = 0; k < edge.length; k++) {
    const v = c.speed.runner + edge[k][1]
    const end = k + 1 < edge.length ? edge[k + 1][0] * 60 : Infinity
    const reach = at + v * (end - Math.max(t, edge[k][0] * 60))
    if (z <= reach) return Math.round((t + (z - at) / v) * c.hz)
    at = reach
    t = end
  }
  return 0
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
 * city-7: the city-6 law plus rules 7, a run that changes by the minute (phase 2). The section types, officer rows,
 * people against the chaser, vans and extra cash come from the stage of the section (`stages7`, by section index),
 * grandmothers can also stand at a section's start, and the chaser's speed edge grows by run minute (`edge7`).
 * The weights are city-6's; `ambush` and `granny` are unused (the stage table holds them).
 */
sets.register({
  id: 'city-7',
  weights: { ...c.route.weights3, crossing: 4, ...undergroundWeights },
  rules: 7,
  ambush: 0.3,
  granny: 0.6,
  stages: stages7,
  edge: edge7,
  pressure: pressure7,
})
/**
 * city-8 (current, not released): city-7's data (weights, edge, pressure, stage table) plus rules 8, the metro run:
 * a descent, a station, one or two transfer tunnels and an ascent that stay at the lower level together. Reached for
 * the owner's playtest through `?debug&set=city-8` (see debug.ts).
 */
sets.register({
  id: 'city-8',
  weights: { ...c.route.weights3, crossing: 4, ...undergroundWeights },
  rules: 8,
  ambush: 0.3,
  granny: 0.6,
  stages: stages8,
  edge: edge7,
  pressure: pressure7,
  pilot: pilot8,
})
/**
 * city-9 (not released, not current): city-8's data (weights, pressure, stage table, autopilot table) plus rules 9,
 * its dash law (`dash9`) and a higher chaser edge (`edge9`): a meter per actor, input `S` (wire code 3, recording v4)
 * sprints the runner or lunges the chaser, close calls build a combo that raises the bundle value (see `advance`).
 * Own copies of city-8's tables, so tuning city-9 never touches city-8. Its stage table (`stages9`) adds the
 * pickups (shield, magnet, radio; `pickup9`, see `pickups`) and two hazards (`scooterLaw`, `worksLaw`): a kick
 * scooter crossing like traffic, and a two-lane roadworks barrier. New runs and scripted recordings stay on `current`.
 */
sets.register({
  id: 'city-9',
  weights: { ...c.route.weights3, crossing: 4, ...undergroundWeights },
  rules: 9,
  ambush: 0.3,
  granny: 0.6,
  stages: stages9,
  edge: edge9,
  pressure: { ...pressure7 },
  pilot: pilot8.map(([m, v]) => [m, v] as const),
  dash: dash9,
  pickups: pickup9,
})
// A set carries a dash law exactly from rules 9 (`advance` reads it only there).
for (const s of sets.all()) if (((s.rules ?? 1) >= 9) !== (s.dash !== undefined)) throw Error(s.id)
/** Set for new runs and the scripted recordings. Replays always use the set stored in the recording. */
export const current = 'city-8'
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
function populate(seed: number, index: number, section: Section, rules: number, van?: Van, chance = 0, st?: Stage, quiet = false, edge?: Route['edge']) {
  const start = index * length,
    type = section.type
  const random = (k: number) => sample(seed, index, k)
  const items = section.items
  items.length = 0
  // Rules 7: no ramp; the stage sets the rows, and the cash keeps the steady-state chance of city-6.
  const ramp = st ? 1 : Math.min(1, index / 28)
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
  // Rules 7: an extra bundle on a half slot (halfway between two regular slots) with the stage's cash chance.
  if (st && st.cash > 0)
    for (let k = Math.max(1, Math.ceil((start - c.lead) / spacing - 0.5)); c.lead + (k + 0.5) * spacing < start + length; k++) {
      const z = c.lead + (k + 0.5) * spacing
      if (z >= start && sample(seed, k, 701) < st.cash)
        items.push({ z, lane: Math.floor(sample(seed, k, 702) * 3) - 1, obstacle: content.obstacles.get('bundle') })
    }
  const cash = items[0]
  const bundles = st ? items.slice() : []
  const rows = st
    ? type.id === 'park'
      ? Math.floor(st.rows) - 2
      : type.cars
        ? 4
        : Math.floor(st.rows) + (random(9) < st.rows % 1 ? 1 : 0) - (quiet ? 1 : 0)
    : rules >= 3 && type.id === 'park'
      ? 3 + Math.floor(1.99 * ramp)
      : type.cars
        ? 4
        : 5 + Math.floor(2.99 * ramp)
  const help = Math.floor(random(6) * 4)
  for (let row = 0; row < rows; row++) {
    const z = start + ((row + 0.5) * length) / rows
    if (z < 24 || (cash && Math.abs(z - cash.z) < 6) || bundles.some((b) => Math.abs(z - b.z) < 6)) continue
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
        if ((!cash || Math.abs(hz - cash.z) >= 6) && bundles.every((b) => Math.abs(hz - b.z) >= 6)) {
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
  if (st)
    // Rules 7: also gap 0 (the section start, halfway between the previous section's last row and this one's first),
    // timed from the chaser's nominal pace with the edge.
    for (let k = 0; k < rows; k++) {
      if (random(1600 + k) < st.granny) grandmother(random, start + (k * length) / rows, items, 2000 + 100 * k, granny.looks, edge)
    }
  else if (rules >= 6)
    for (let k = 1; k < rows; k++) {
      if (random(1600 + k) < chance) grandmother(random, start + (k * length) / rows, items, 2000 + 100 * k, granny.looks)
    }
  else if (rules >= 5 && random(500) < chance)
    grandmother(random, start + ((Math.floor(random(501) * (rows - 1)) + 1) * length) / rows, items, 500, ['scarf', 'beret'])
  if (st && rules >= 9) pickups(seed, start, items, st, spacing)
  if (van) stage(seed, index, items, van, ambushFor(rules))
  items.sort((a, b) => a.z - b.z)
}
/** Rules 9: metres from a half slot to its pickups (F5: never on the half slot's own bundle) and the clear stretch round one. */
export const pickupLaw = { offset: 3, clear: 3 }
/**
 * Rules 9 pickups of one section (see `Stage.power`, `radio`): on each half slot k (halfway between two regular cash
 * slots, as the extra bundles), seeded by k: a runner pickup `offset` metres after it (salt 900 chance, 901 lane, 902
 * shield or magnet) and a chaser radio `offset` metres before it (903 chance, 904 lane). Added after every other item of
 * the section, so rows, people and bundles lie exactly as without pickups (F5: no two items share a z); a pickup is
 * dropped where any other item that is not a bundle stands within `clear` metres (it never stands in a row or a person),
 * and a van's stretch removes it with the rows. Pickups never block anyone (`blocks`), so every lane stays free.
 */
function pickups(seed: number, start: number, items: Item[], st: Stage, spacing: number) {
  const add = (k: number, z: number, chance: number, salt: number, id: () => string) => {
    if (z < start || z >= start + length || !(sample(seed, k, salt) < chance)) return
    if (items.some((a) => a.z === z || (a.obstacle.kind !== 'cash' && Math.abs(a.z - z) < pickupLaw.clear))) return
    items.push({ z, lane: Math.floor(sample(seed, k, salt + 1) * 3) - 1, obstacle: content.obstacles.get(id()) })
  }
  for (let k = Math.max(1, Math.floor((start - c.lead) / spacing - 0.5)); c.lead + (k + 0.5) * spacing - pickupLaw.offset < start + length; k++) {
    const half = c.lead + (k + 0.5) * spacing
    add(k, half + pickupLaw.offset, st.power ?? 0, 900, () => (sample(seed, k, 902) < 0.5 ? 'shield' : 'magnet'))
    add(k, half - pickupLaw.offset, st.radio ?? 0, 903, () => 'radio')
  }
}
/**
 * Rules 9 scooter (city-9): one electric kick scooter per section from stage 2, salt 930, never on stairs or metro.
 * It crosses like earlier-set traffic at `pace` 2 (knock 19, not a car's 57). Dropped when its z is already taken
 * or a non-bundle stands within `pickupLaw.clear` metres (F5: pickups and rows stay put).
 */
export const scooterLaw = {
  salt: 930,
  pace: 2,
  knock: 19,
  chance: [0, 0, 0.15, 0.2, 0.25, 0.25, 0.25],
} as const
/**
 * Where a rules 9 scooter crosses this section, or nothing. `underground` is a type with stairs or metro.
 * `taken` is every z already in the section; `busy` is the non-bundle ones (the 3 m clear stretch).
 */
export function scooterSpot(seed: number, index: number, stage: number, underground: boolean, taken: readonly number[], busy: readonly number[]) {
  const chance = scooterLaw.chance[Math.min(stage, scooterLaw.chance.length - 1)] ?? 0
  if (!(chance > 0) || underground || !(sample(seed, index, scooterLaw.salt) < chance)) return
  const z = index * length + sample(seed, index, scooterLaw.salt + 1) * length
  if (taken.some((t) => Math.abs(t - z) < 1e-4) || busy.some((t) => Math.abs(t - z) < pickupLaw.clear)) return
  const arrival = Math.round(((z - c.lead) * c.hz) / c.speed.runner)
  const period = 210 / scooterLaw.pace
  return {
    z,
    traffic: arrival - Math.floor(sample(seed, index, scooterLaw.salt + 2) * period),
    dir: (sample(seed, index, scooterLaw.salt + 3) < 0.5 ? -1 : 1) as -1 | 1,
  }
}
/**
 * Rules 9 roadworks (city-9): a static barrier `wide` lanes wide (the placed lane and the next toward +1), salt 940,
 * from stage 1. Cones are drawn from `seen` metres. `apart` is how close the next wide row may come before it has
 * to leave the open lane free. Chances run 0.1 to 0.2. Never within one section of a van or a metro end.
 */
export const worksLaw = {
  salt: 940,
  wide: 2,
  seen: 40,
  apart: 15,
  chance: [0, 0.1, 0.12, 0.14, 0.16, 0.18, 0.2],
} as const
/** True when section i or either neighbour is a van or the last section of a metro run (`isEnd` reports that). */
export function hazardBlocked(isEnd: (i: number) => boolean, i: number) {
  return isEnd(i - 1) || isEnd(i) || isEnd(i + 1)
}
/**
 * The roadworks barrier a section would hold, before z clearance and the 15 m yield. Lane is only -1 or 0, so
 * `wide` 2 never covers every lane by itself (the open lane is 1 or -1). `blocked`: see `hazardBlocked`.
 */
export function worksCandidate(seed: number, index: number, stage: number, blocked: boolean) {
  const chance = worksLaw.chance[Math.min(stage, worksLaw.chance.length - 1)] ?? 0
  if (!(chance > 0) || blocked || !(sample(seed, index, worksLaw.salt) < chance)) return
  return {
    z: index * length + sample(seed, index, worksLaw.salt + 2) * length,
    lane: (sample(seed, index, worksLaw.salt + 1) < 0.5 ? -1 : 0) as -1 | 0,
  }
}
/** Open lane of a roadworks barrier placed at `lane` (the one lane of the three it does not block). */
export function worksOpen(lane: -1 | 0) {
  return lane === -1 ? 1 : -1
}
/**
 * Earlier roadworks candidates in the neighbouring sections (the later row is the one that yields). A neighbour
 * that `hazardBlocked` rejects is not a candidate: it is never placed, so it closes no lane.
 */
export function worksNeighbors(
  seed: number,
  index: number,
  stageAt: (i: number) => number,
  isEnd: (i: number) => boolean,
) {
  const out: { z: number; lane: -1 | 0; index: number }[] = []
  for (const i of [index - 1, index + 1]) {
    if (i < 0) continue
    const cand = worksCandidate(seed, i, stageAt(i), hazardBlocked(isEnd, i))
    if (cand) out.push({ ...cand, index: i })
  }
  return out
}
/**
 * Rules 9 roadworks that stay in the section. Dropped on a taken z or within `pickupLaw.clear` of a non-bundle,
 * and dropped when an earlier wide row within `worksLaw.apart` metres already covers this barrier's open lane
 * (the later row yields, so a lane stays reachable about 15 m further on).
 */
export function worksSpot(
  seed: number,
  index: number,
  stage: number,
  blocked: boolean,
  taken: readonly number[],
  busy: readonly number[],
  neighbors: readonly { z: number; lane: number; index: number }[],
) {
  const cand = worksCandidate(seed, index, stage, blocked)
  if (!cand || taken.some((t) => Math.abs(t - cand.z) < 1e-4) || busy.some((t) => Math.abs(t - cand.z) < pickupLaw.clear)) return
  const open = worksOpen(cand.lane)
  for (const other of neighbors) {
    const earlier = other.index < index || (other.index === index && other.z < cand.z)
    if (!earlier || Math.abs(other.z - cand.z) > worksLaw.apart) continue
    if (other.lane === open || other.lane + 1 === open) return
  }
  return { z: cand.z, lane: cand.lane, wide: worksLaw.wide, open }
}
/**
 * Rules 5: one grandmother against the chaser, halfway between two officer rows (never in an officer's row),
 * clear of bundles and of the first 10 s. She waits on the kerb, leans the usual warning time, steps into the
 * nearest lane 1.2 s before the chaser's earliest arrival and then sidesteps like an officer. Only the chaser collides with her.
 */
function grandmother(random: (k: number) => number, z: number, items: Item[], salt: number, looks: string[], edge?: Route['edge']) {
  const r = (k: number) => random(salt + k)
  if (z < granny.first || items.some((a) => Math.abs(a.z - z) < (a.obstacle.kind === 'cash' ? granny.cash : 3))) return
  const side = r(2) < 0.5 ? -1 : 1
  const arrival = edge ? chaseTick(edge, z) : Math.round((z * c.hz) / c.route.chaseSpeed)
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
  /** Rules 7: stage table by section index, if the set has one. */
  readonly stages?: readonly Stage[]
  /** Rules 7: chaser speed edge by run minute, if the set has one. */
  readonly edge?: readonly (readonly [number, number])[]
  /** Rules 7: pressure on an error-free runner, if the set has it. */
  readonly pressure?: { readonly rate: number; readonly cap: number }
  /** Rules 8: the autopilot runner's miss rate by run minute, if the set has one. */
  readonly pilot?: readonly (readonly [number, number])[]
  /** Rules 9: the dash law, if the set has one (`advance` reads it). */
  readonly dash?: DashLaw
  /** Rules 9: the pickups' effects, if the set has them (`advance` reads them). */
  readonly pickups?: PickupLaw
  /** Make no future sections beyond the adjacent window. */
  constructor(
    readonly seed: number,
    readonly set: string,
  ) {
    this.weights = Object.entries(sets.get(set).weights)
    this.rules = sets.get(set).rules ?? 1
    this.chance = sets.get(set).ambush ?? 0
    this.granny = sets.get(set).granny ?? 0
    if (this.rules >= 7) {
      this.stages = sets.get(set).stages
      this.edge = sets.get(set).edge
      this.pressure = sets.get(set).pressure
    }
    if (this.rules >= 8) this.pilot = sets.get(set).pilot
    if (this.rules >= 9) {
      this.dash = sets.get(set).dash
      this.pickups = sets.get(set).pickups
    }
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
    // Rules 8: a metro run is placed as a unit; a section beside one draws as if beside a type with stairs.
    const m = this.rules >= 8 ? (j: number) => this.metroType(j) : () => undefined
    const own = m(i)
    if (own) return own
    const last = Math.floor((c.lead + c.speed.runner * 60 * c.maxMinutes) / length)
    const draw = (j: number, a?: SegmentType, b?: SegmentType) => {
      const bend = this.rules >= 6 && (a?.bend || b?.bend),
        stairs = this.rules >= 6 && (a?.stairs || b?.stairs),
        traffic = this.rules >= 6 && (a?.traffic || b?.traffic)
      const candidates = this.weights.filter(([id]) => {
        const t = segments.get(id)
        return (
          (!this.stages || this.stages[stageIndex(this.stages, j)].types.includes(id)) &&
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
    const even = (j: number) => (j <= 0 ? segments.get('street') : (m(j) ?? (this.rules >= 8 ? draw(j, m(j - 1), m(j + 1)) : draw(j))))
    return i % 2 === 0 ? even(i) : draw(i, even(i - 1), even(i + 1))
  }
  /** Rules 8: whether section s is a seeded candidate start of a metro run (stage chance). */
  private metroCandidate(s: number) {
    if (!this.stages || s < metroLaw.first) return false
    const chance = this.stages[stageIndex(this.stages, s)].metro ?? 0
    return chance > 0 && sample(this.seed, s, metroLaw.salt) < chance
  }
  /**
   * Rules 8: the metro run that covers section i, if any: its first section, i's place in it and its length
   * (descent, station, one or two tunnels, ascent). From the seed alone, like the van.
   */
  metro(i: number): { start: number; k: number; length: number } | undefined {
    if (this.rules < 8) return
    for (let s = i; s > i - 5 && s >= metroLaw.first; s--) {
      if (!this.metroCandidate(s)) continue
      let alone = true
      for (let j = s - metroLaw.gap; j < s; j++) if (this.metroCandidate(j)) alone = false
      if (!alone) continue
      const n = 4 + (sample(this.seed, s, metroLaw.salt + 1) < metroLaw.two ? 1 : 0)
      if (i - s < n) return { start: s, k: i - s, length: n }
    }
  }
  private metroType(i: number) {
    const run = this.metro(i)
    if (!run) return
    return segments.get(run.k === 0 ? 'metro-down' : run.k === 1 ? 'station' : run.k === run.length - 1 ? 'metro-up' : 'metro-tunnel')
  }
  /** Section that may draw a van: a turn or crossing past the first sections, with a seeded roll. */
  private candidate(i: number) {
    const id = this.typeAt(i).id
    const chance = this.stages ? this.stages[stageIndex(this.stages, i)].ambush : this.chance
    return i >= 3 && (id === 'turn' || id === 'crossing') && sample(this.seed, i, 7) < chance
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
  /** Stage of section i (rules 7): its row of the stage table and whether it is one of the calm first sections. */
  stageAt(i: number) {
    if (!this.stages) return
    const k = stageIndex(this.stages, i)
    return { k, stage: this.stages[k], quiet: k > 0 && i - this.stages[k].from < calm }
  }
  private fill(j: number, s: Section) {
    const st = this.stageAt(j)
    populate(this.seed, j, s, this.rules, s.van, this.granny, st?.stage, st?.quiet, this.edge)
    if (this.rules < 9 || !st || j < 0) return
    this.hazards(j, s, st.k)
  }
  /**
   * Rules 9 hazards of one section, after every other encounter (rows, people, bundles, pickups, the van), so a
   * clash skips the hazard and never moves what city-8 already placed. Scooter, then roadworks.
   */
  private hazards(j: number, s: Section, stage: number) {
    const taken = () => s.items.map((it) => it.z)
    const busy = () => s.items.filter((it) => it.obstacle.kind !== 'cash').map((it) => it.z)
    const scooter = scooterSpot(this.seed, j, stage, !!(s.type.stairs || s.type.metro), taken(), busy())
    if (scooter)
      s.items.push({
        z: scooter.z,
        lane: 0,
        traffic: scooter.traffic,
        dir: scooter.dir,
        pace: scooterLaw.pace,
        knock: scooterLaw.knock,
        obstacle: content.obstacles.get('scooter'),
      })
    const end = (i: number) => {
      if (i < 0) return false
      if (this.van(i)) return true
      const run = this.metro(i)
      return !!run && run.k === run.length - 1
    }
    const works = worksSpot(this.seed, j, stage, hazardBlocked(end, j), taken(), busy(), worksNeighbors(this.seed, j, (i) => this.stageAt(i)?.k ?? 0, end))
    if (works)
      s.items.push({
        z: works.z,
        lane: works.lane,
        wide: works.wide,
        obstacle: content.obstacles.get('roadworks'),
      })
    if (scooter || works) s.items.sort((a, b) => a.z - b.z)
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
      if (j >= 0) this.fill(j, s)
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
        this.fill(j, s)
      }
      const item = s.items.find((it) => it.z > consumed && it.z >= z - 1e-8)
      if (item) {
        if (s !== this.at(j)) this.distant = { consumed, from: z, item }
        return item
      }
    }
  }
}
