import { config as c, capTicks, type DashLaw } from './config'
import { Route, edgeAt } from './routes'
import { generate, pose, type Item } from './world'
import type { Action, Events, Reach, Role } from './types'
import { across, clearance, close, depth, leanTo, reachOf, type Solid } from './footprint'
import { width } from './path'
/** Course encounters shared by both roles. */
export type { Item } from './world'
/** Build the current straight street segment. */
export const course = generate
/** State at a tick boundary. */
export function actor(z: number, wallet = 0): Actor {
  return { z, wallet, lastZ: -1, lean: 0, knock: 0, lane: 0, next: 0, hit: 0, taken: 0 }
}
/**
 * Rules 9 dash state of an actor: flat optional integers, set by `advance` on its first rules 9 tick and absent on
 * earlier rules, so states (and their JSON digests) of city-1..city-8 are unchanged and a shallow copy copies them.
 */
export interface DashState {
  /** Meter energy, 0..`DashLaw.max`. */
  dashE?: number
  /** Active sprint (runner) or lunge (chaser) ticks left. */
  dashT?: number
  /** Chaser: lunge recovery ticks left. */
  dashRec?: number
  /** Close calls in the running combo (0: none). */
  combo?: number
  /** Last tick of the running combo. */
  comboUntil?: number
  /** Tick of the actor's last own lane change (-1000 at the start: never -Infinity, which JSON turns into null). */
  moved?: number
  /** Rules 9 pickups (set when taken, absent before): last tick of the runner's shield (0: used) and magnet. */
  shieldUntil?: number
  magnetUntil?: number
  /** Tick of the last coffee (runner) or whistle (chaser); no rule reads it, the view does. */
  perk?: number
  /** Rules 9: tick of the last hit the shield absorbed (`step` counts it as a mistake for the pressure, F3). */
  absorbed?: number
  /** Chaser on a set with a slipstream: ticks in a row spent in it (see `RouteSet.draft`). */
  wake?: number
  /** On a set with forks: the alley taken at the last one, -1 left or 1 right (it counts only between its ends). */
  fork?: number
}
/** Independent progress through a shared course. */
export interface Actor extends DashState {
  z: number
  wallet: number
  lastZ: number
  lean: number
  knock: number
  lane: number
  next: number
  hit: number
  taken: number
}
/** Rules 9: value of a bundle taken at a combo (the law's last value for every higher combo). */
export function bundleValue(combo: number, law: DashLaw) {
  return law.values[Math.min(combo, law.values.length - 1)]
}
/** Supply both authors' starting balances when replaying. */
export function initial(runner = 0, chaser = 0) {
  return {
    runner: actor(c.lead, runner),
    chaser: actor(0, chaser),
    tick: 0,
    result: null as Role | null,
    price: Number(c.bribe),
    immuneUntil: 0,
    /** Rules 7: tick of the runner's last hit or bribe (absent: the run's start). Undefined on earlier sets. */
    free: undefined as number | undefined,
  }
}
/** Strict proximity at one tick. */
export function caught(a: Actor, b: Actor) {
  return a.lane === b.lane && Math.abs(a.z - b.z) < c.catchDistance
}
/** Alley `a` runs on; while `b` is on one, also the alley `a` is about to enter behind him (the lane picks it) or has just left. */
const heading = (route: Route, a: Actor, b: Actor) => route.side(a) || (route.side(b) && (a.z < b.z ? a.lane || -route.shortcut(b.z) : a.fork))
/** Whether two actors run on different alleys of a fork. */
export const apart = (items: Item[] | Route, a: Actor, b: Actor) => items instanceof Route && heading(items, a, b) !== heading(items, b, a)
type Emit = <K extends keyof Events>(name: K, data: Events[K]) => void
/**
 * Whether an encounter can block this role. Rules 5: officers block only the runner and a grandmother against
 * the chaser only the chaser; vehicles and parked cars block both. Earlier rules: everything blocks both.
 */
export function blocks(item: Item, role: Role, rules: number) {
  // Rules 9: a pickup never blocks (see `advance`); no earlier set has one.
  if (item.obstacle.kind === 'power') return false
  if (item.against) return item.against === role
  return rules < 5 || role === 'runner' || item.obstacle.kind !== 'officer'
}
/**
 * Rules 7 pressure (metres per second added to the chaser's edge) at a state: the set's rate for every minute since the
 * runner's last hit or bribe, capped. From simulation state only, so recordings replay it.
 */
export function pressureAt(route: Route, state: ReturnType<typeof initial>) {
  const p = route.pressure
  if (!p || route.rules < 7) return 0
  return Math.min(p.cap, (p.rate * (state.tick - (state.free ?? 0))) / (60 * c.hz))
}
/**
 * Rules 9, start of an actor's tick: meter fill, combo timeout, the lane change time and input `S`. Own state, own
 * inputs and the route's law only, except the lunge, which needs the runner (`other`): it starts only in the
 * runner's lane within `lunge.range` metres behind him. Any other press (no energy, a sprint or lunge or its
 * recovery running, too far, another lane, no runner given) changes nothing and costs nothing (F3).
 */
function charge(a: Actor, role: Role, actions: Action[], law: DashLaw, emit: Emit, tick: number, moved: boolean, near: boolean, other?: Actor) {
  a.dashE ??= law.start
  a.dashT ??= 0
  a.dashRec ??= 0
  a.combo ??= 0
  a.comboUntil ??= 0
  a.moved ??= -1000
  if (a.combo && tick > a.comboUntil) a.combo = 0
  if (tick % law.fill === 0) a.dashE = Math.min(law.max, a.dashE + 1)
  if (moved) a.moved = tick
  if (!actions.includes('S') || a.dashT || a.dashRec) return
  if (role === 'runner') {
    if (a.dashE < law.sprint.cost) return
    a.dashE -= law.sprint.cost
    a.dashT = law.sprint.ticks
  } else {
    const gap = other ? other.z - a.z : -1
    if (!other || !near || gap < 0 || gap > law.lunge.range || a.dashE < law.lunge.cost) return
    a.dashE -= law.lunge.cost
    a.dashT = law.lunge.ticks
  }
  emit('dash', role)
}
/** Take what lies on the road, if it is this role's and in its lane. Returns whether the item is something to take at all. */
function collect(a: Actor, role: Role, item: Item, route: Route | undefined, emit: Emit, tick: number) {
  const law = route && route.rules >= 9 ? route.dash : undefined
  if (item.obstacle.kind === 'power') {
    const p = route?.pickups
    if (!p || !law || item.obstacle.for !== role || item.lane !== a.lane) return true
    if (item.obstacle.id === 'shield') a.shieldUntil = tick + p.shield
    else if (item.obstacle.id === 'magnet') a.magnetUntil = tick + p.magnet
    else {
      a.dashE = Math.min(law.max, (a.dashE ?? 0) + p[item.obstacle.id as 'radio' | 'coffee' | 'whistle']!)
      if (item.obstacle.id !== 'radio') a.perk = tick
    }
    emit('pickup', { role, id: item.obstacle.id })
    return true
  }
  if (item.obstacle.kind !== 'cash') return false
  // Rules 9: a magnet takes bundles in the lanes next to the runner's too.
  if (role === 'runner' && (item.lane === a.lane || (tick <= (a.magnetUntil ?? 0) && Math.abs(item.lane - a.lane) === 1))) {
    if (!law) a.wallet += c.bundle
    else {
      // Rules 9: the bundle's value grows with the combo, and it fills the meter.
      a.wallet += bundleValue(a.combo ?? 0, law) * (item.share ?? 1)
      a.dashE = Math.min(law.max, (a.dashE ?? 0) + law.cashEnergy * (item.share ?? 1))
    }
  }
  return true
}
/** The actor runs into the item: a setback, unless his shield takes it. Returns whether it threw him back. */
function strike(a: Actor, role: Role, item: Item, route: Route | undefined, emit: Emit, tick: number) {
  const law = route && route.rules >= 9 ? route.dash : undefined
  if (law && tick <= (a.shieldUntil ?? 0)) {
    // Rules 9: the shield takes the hit once and is gone.
    a.shieldUntil = 0
    a.absorbed = tick
    emit('absorbed', role)
    return false
  }
  // The first seconds of a set with an opening: a hit costs less.
  const start = route?.opening
  a.z -= start && tick <= start.ticks ? start.penalty : c.penalty
  a.hit = c.hitTicks
  a.knock = item.vehicle ? 57 : 19
  // Rules 9: a hit ends a sprint or lunge (with no recovery) and the combo.
  if (law) a.dashT = a.dashRec = a.combo = 0
  return true
}
/** The actor gets past the item right beside it; `slack`: ticks more for a close call past something deep. */
function brush(a: Actor, role: Role, law: DashLaw | undefined, emit: Emit, tick: number, slack = 0) {
  emit('nearMiss', role)
  // Rules 9: a close call, a near miss shortly after the actor's own lane change, raises the combo and the meter.
  if (law && tick - (a.moved ?? -1000) <= law.close + slack) {
    a.combo = (a.combo ?? 0) + 1
    a.comboUntil = tick + law.combo
    a.dashE = Math.min(law.max, (a.dashE ?? 0) + law.closeEnergy)
  }
}
/**
 * Encounters on a set with real footprints: from the front of an item to its back the actor meets it wherever the two
 * overlap across the road, and it is behind him (`lastZ`) once he has passed its back or run into it.
 */
function meet(a: Actor, role: Role, route: Route, solid: Solid, emit: Emit, tick: number) {
  const deep = reachOf(solid),
    x = across(a)
  // An item stays open while its back is still ahead; the ones after it can be reached already (two boards of a gate).
  let open = false
  for (let seen = a.lastZ; ; ) {
    // Half a metre more than the deepest item: the step past its back is longer than nothing.
    const item = route.ahead(a.z - deep - 0.5, seen, a.fork)
    if (!item || item.z - deep > a.z) return
    seen = item.z
    const solidly = item.obstacle.kind !== 'cash' && blocks(item, role, route.rules),
      d = solidly ? depth(item, solid) : 0
    if (item.z - d > a.z + 1e-9 || (open && !solidly)) {
      open = true
      continue
    }
    if (!solidly) {
      a.lastZ = item.z
      collect(a, role, item, route, emit, tick)
      continue
    }
    const w = width(route, item.z),
      gap = clearance(item, tick, x, w, solid)
    if (gap < 0) {
      a.lastZ = item.z
      if (strike(a, role, item, route, emit, tick)) return
    } else if (!open && item.z + d <= a.z) {
      a.lastZ = item.z
      if (close(item, gap, w)) brush(a, role, route.dash, emit, tick, Math.round((2 * d * c.hz) / c.speed.runner))
    } else open = true
  }
}
/**
 * Mutate a private actor copy. Passing a row consumes it even after a setback. Rules 9 (the route's `dash` law): the
 * meter, sprint, lunge and close-call combo of this actor (see `charge`); `other` is the runner, already advanced
 * this tick, when `a` is the chaser (omitted: a lunge never starts). Rules 9 pickups (the route's `pickups`): passing
 * one of the actor's own role in its lane takes it. A shield absorbs the actor's next hit within its time (no
 * setback, the sprint, lunge and combo go on; `absorbed` marks the tick), a magnet takes bundles in the next lanes too,
 * a radio, coffee or whistle fills the meter. Own state, own inputs and the route only, so a recorded runner replays exactly (F2).
 */
export function advance(
  a: Actor,
  role: Role,
  actions: Action[],
  items: Item[] | Route,
  emit: Emit,
  tick: number,
  pressure = 0,
  other?: Actor,
) {
  if (a.knock) a.knock--
  if (a.lean) a.lean -= Math.sign(a.lean)
  const before = a.lane,
    from = across(a)
  if (a.hit) a.hit--
  for (const action of actions) {
    if (action === 'L') a.lane = Math.max(-1, a.lane - 1)
    if (action === 'R') a.lane = Math.min(1, a.lane + 1)
  }
  const road = items instanceof Route,
    solid = road ? items.solid : undefined
  // Real footprints: a second change goes on from where the first one has got to.
  if (before !== a.lane) a.lean = solid ? leanTo(a.lane, from) : Math.sign(a.lane - before) * 16
  const law = road && items.rules >= 9 ? items.dash : undefined
  // At a fork the lane picks the alley; the middle lane leads to the long way.
  if (road && items.fork) {
    if (!items.forkNear(a.z)) a.fork = 0
    else if (!a.fork && items.forkAt(a.z)) a.fork = a.lane || -items.shortcut(a.z)
  }
  /** The other actor runs in the same lane of the same road. */
  const near = !!other && other.lane === a.lane && !apart(items, a, other)
  if (law) charge(a, role, actions, law, emit, tick, before !== a.lane, near, other)
  const target = road && !solid ? items.ahead(a.z, a.lastZ, a.fork) : undefined
  let speed = (road && role === 'chaser' ? c.route.chaseSpeed : c.speed[role])
  // Rules 7: the chaser's edge over the runner grows by run minute (set data, `edgeAt`).
  if (road && role === 'chaser' && items.rules >= 7 && items.edge) speed = c.speed.runner + edgeAt(items.edge, tick) + pressure
  // The slipstream: from own state and the runner's place, like the lunge.
  const draft = road && role === 'chaser' ? items.draft : undefined
  if (draft && other) {
    const gap = other.z - a.z
    a.wake = near && gap >= draft.near && gap <= draft.range && !a.hit ? Math.min(draft.after, (a.wake ?? 0) + 1) : 0
    if (a.wake >= draft.after) speed += draft.speed
  }
  if (road) {
    const i = Math.max(0, Math.floor(a.z / c.route.length))
    const type = items.typeAt(i)
    // Stairs slow both roles briefly: in the underpass only up to rules 5, in every type with stairs from rules 6
    // (the stairs look the same in all of them). A steady set has no such slowdown.
    if (!items.steady && (items.rules >= 6 ? type.stairs : type.id === 'underpass')) {
      const local = a.z % c.route.length
      if (local < 8 || local > c.route.length - 8) speed *= 0.55
    }
  }
  // The shortcut is shorter: more of the road for the same steps.
  if (road && items.fork && items.side(a) && items.side(a) === items.shortcut(a.z)) speed += items.fork.speed
  if (!law) a.z += speed / c.hz
  else {
    // Rules 9: a sprint or lunge adds speed after the stairs factor (a full sprint gains exactly 3 m); a lunge's
    // recovery takes some. F4: a lunge never carries the chaser past the runner's catch distance unless both share a lane.
    let move = speed / c.hz
    if (a.dashT) {
      const extra = (role === 'runner' ? law.sprint.speed : law.lunge.speed) / c.hz
      move += role === 'chaser' && other && !near ? Math.max(0, Math.min(extra, other.z - c.catchDistance - (a.z + move))) : extra
      a.dashT--
      if (!a.dashT && role === 'chaser') a.dashRec = law.lunge.recover
    } else if (a.dashRec) {
      move -= law.lunge.slow / c.hz
      a.dashRec--
    }
    a.z += move
  }
  if (solid) {
    a.next = 0
    return meet(a, role, items as Route, solid, emit, tick)
  }
  const rows = road ? (target ? [target] : []) : items
  if (road) a.next = 0
  while (a.next < rows.length && rows[a.next].z <= a.z + 1e-9) {
    const item = rows[a.next++]
    a.lastZ = item.z
    if (collect(a, role, item, road ? items : undefined, emit, tick)) continue
    if (!blocks(item, role, road ? items.rules : 1)) continue
    const { lane, open } = pose(item, tick)
    if (open) continue
    // Road works cover the lanes from `lane` to `last`; everything else stands in one.
    const last = lane + (item.wide ?? 1) - 1
    if (a.lane >= lane && a.lane <= last) {
      strike(a, role, item, road ? items : undefined, emit, tick)
    } else if (a.lane === lane - 1 || a.lane === last + 1) brush(a, role, law, emit, tick)
  }
}
/**
 * Rules 9: whether a lunge pressed after this tick would start (`charge`), or what it lacks. The runner moves first on
 * the next tick, so his step counts. For the HUD only; the meter is a separate matter.
 */
export function lungeReach(runner: Actor, chaser: Actor, law: DashLaw, same = true): Reach {
  const gap = runner.z - chaser.z
  const step = (c.speed.runner + (runner.dashT ? law.sprint.speed : 0)) / c.hz
  return gap + step > law.lunge.range ? 'far' : runner.lane !== chaser.lane || !same ? 'lane' : 'now'
}
/** Pure 60 Hz transition. Event delivery happens after both actors have moved. */
export function step(
  state: ReturnType<typeof initial>,
  items: Item[] | Route,
  inputs: Record<Role, Action[]>,
  role: Role = 'runner',
  endTick = capTicks,
  endWinner: Role = 'runner',
) {
  const events: ((emit: Emit) => void)[] = []
  const emit: Emit = (name, data) => events.push((send) => send(name, data))
  if (state.result) return { state, events }
  const tick = state.tick + 1,
    runner = { ...state.runner },
    chaser = { ...state.chaser }
  let { price, immuneUntil } = state
  const help = (item: Item) => {
    if (item.strike === tick) emit('help', item.helper?.id === 'scarf' || item.helper?.id === 'beret')
  }
  if (items instanceof Route) {
    items.focus(state[role].z)
    for (const slot of items.slots) for (const item of slot.items) help(item)
  } else items.forEach(help)
  advance(runner, 'runner', inputs.runner, items, emit, tick)
  // Rules 7: the chaser gains on a runner who has made no mistake for a while (see `pressureAt`).
  const seven = items instanceof Route && items.rules >= 7
  advance(chaser, 'chaser', inputs.chaser, items, emit, tick, seven ? pressureAt(items as Route, state) : 0, runner)
  let free = state.free
  // Rules 9 (F3): a hit the shield absorbed still ends the runner's error-free time.
  if (seven && (runner.hit === c.hitTicks || runner.absorbed === tick)) free = tick
  let result: Role | null = null
  const crossed = (state.runner.z - state.chaser.z) * (runner.z - chaser.z) < 0
  // Rules 7: a runner at or behind the chaser is touched whatever the lanes, so a setback (or a chaser overtaking
  // in another lane) can no longer leave a faster chaser ahead for the rest of the run.
  const behind = items instanceof Route && items.rules >= 7 && runner.z <= chaser.z
  // On different alleys nobody is touched; a chaser who is ahead when they meet again is (`behind`).
  if (tick >= immuneUntil && !apart(items, runner, chaser) && (caught(runner, chaser) || (crossed && runner.lane === chaser.lane) || behind)) {
    if (runner.wallet >= price) {
      runner.wallet -= price
      chaser.wallet += price
      chaser.taken += price
      immuneUntil = tick + c.grace * c.hz
      chaser.z -= c.setback * c.speed.chaser
      emit('bribe', price)
      // Rules 9: a touch ends the chaser's lunge with no recovery. Runner fields other than the wallet never change
      // here, so a recorded runner replays exactly (F2).
      if (chaser.dashT !== undefined) chaser.dashT = chaser.dashRec = 0
      price *= 2
      if (seven) free = tick
    } else {
      result = 'chaser'
      emit('caught', undefined)
    }
  }
  const a = role === 'runner' ? runner : chaser
  emit('distanceChanged', {
    gap: Math.abs(runner.z - chaser.z),
    previous: Math.abs(state.runner.z - state.chaser.z),
    metres: Math.max(0, a.z - (role === 'runner' ? c.lead : 0)),
    wallet: a.wallet,
    price,
    taken: chaser.taken,
    hit: a.hit > 0,
    tick,
    ...(a.dashE === undefined
      ? undefined
      : { energy: a.dashE, combo: a.combo, dashing: (a.dashT ?? 0) > 0, shield: tick <= (a.shieldUntil ?? 0), magnet: tick <= (a.magnetUntil ?? 0) }),
    ...(role === 'chaser' && items instanceof Route && items.dash ? { lunge: lungeReach(runner, chaser, items.dash, !apart(items, runner, chaser)) } : undefined),
    ...(role === 'chaser' && items instanceof Route && items.draft ? { draft: (chaser.wake ?? 0) >= items.draft.after } : undefined),
  })
  if (!result && tick >= Math.min(endTick, capTicks)) result = endTick < capTicks ? endWinner : 'runner'
  if (result) emit('runEnded', result)
  return { state: { runner, chaser, tick, result, price, immuneUntil, free }, events }
}
