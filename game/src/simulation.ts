import { config as c, capTicks } from './config'
import { Route, edgeAt } from './routes'
import { generate, pose, type Item } from './world'
import type { Action, Events, Role } from './types'
import * as fight from './duel'
/** Course encounters shared by both roles. */
export type { Item } from './world'
/** Build the current straight street segment. */
export const course = generate
/** State at a tick boundary. */
export function actor(z: number, wallet = 0) {
  return { z, wallet, lastZ: -1, lean: 0, knock: 0, lane: 0, next: 0, hit: 0, taken: 0 }
}
/** Independent progress through a shared course. */
export type Actor = ReturnType<typeof actor>
/** Supply both authors' starting balances when replaying. */
export function initial(runner = 0, chaser = 0) {
  return {
    runner: actor(c.lead, runner),
    chaser: actor(0, chaser),
    tick: 0,
    result: null as Role | null,
    price: Number(c.bribe),
    immuneUntil: 0,
    /** The runner's duel with a brawler, while one runs (the runner stands still, the chase goes on). */
    duel: undefined as fight.Duel | undefined,
    /** The runner stands staggered until this tick (after a lost duel). */
    staggerUntil: undefined as number | undefined,
    /** Rules 7: tick of the runner's last hit or bribe (absent: the run's start). Undefined on earlier sets. */
    free: undefined as number | undefined,
  }
}
/** Strict proximity at one tick. */
export function caught(a: Actor, b: Actor) {
  return a.lane === b.lane && Math.abs(a.z - b.z) < c.catchDistance
}
type Emit = <K extends keyof Events>(name: K, data: Events[K]) => void
/**
 * Whether an encounter can block this role. Rules 5: officers block only the runner and a grandmother against
 * the chaser only the chaser; vehicles and parked cars block both. Earlier rules: everything blocks both.
 */
export function blocks(item: Item, role: Role, rules: number) {
  if (item.against) return item.against === role
  return rules < 5 || role === 'runner' || item.obstacle.kind !== 'officer'
}
/** A brawler starts a duel instead of a setback, but only with the runner (items carry `against: 'runner'`). */
const brawler = (item: Item) => item.obstacle.kind === 'brawler'
/**
 * Rules 7 pressure (metres per second added to the chaser's edge) at a state: the set's rate for every minute since the
 * runner's last hit or bribe, capped. From simulation state only, so recordings replay it.
 */
export function pressureAt(route: Route, state: ReturnType<typeof initial>) {
  const p = route.pressure
  if (!p || route.rules < 7) return 0
  return Math.min(p.cap, (p.rate * (state.tick - (state.free ?? 0))) / (60 * c.hz))
}
/** Mutate a private actor copy. Passing a row consumes it even after a setback. */
export function advance(
  a: Actor,
  role: Role,
  actions: Action[],
  items: Item[] | Route,
  emit: Emit,
  tick: number,
  pressure = 0,
  meet?: (item: Item) => void,
) {
  if (a.knock) a.knock--
  if (a.lean) a.lean -= Math.sign(a.lean)
  const before = a.lane
  if (a.hit) a.hit--
  for (const action of actions) {
    if (action === 'L') a.lane = Math.max(-1, a.lane - 1)
    if (action === 'R') a.lane = Math.min(1, a.lane + 1)
  }
  if (before !== a.lane) a.lean = Math.sign(a.lane - before) * 16
  const road = items instanceof Route
  const target = road ? items.ahead(a.z, a.lastZ) : undefined
  let speed = (road && role === 'chaser' ? c.route.chaseSpeed : c.speed[role])
  // Rules 7: the chaser's edge over the runner grows by run minute (set data, `edgeAt`).
  if (road && role === 'chaser' && items.rules >= 7 && items.edge) speed = c.speed.runner + edgeAt(items.edge, tick) + pressure
  if (road) {
    const i = Math.max(0, Math.floor(a.z / c.route.length))
    const type = items.typeAt(i)
    // Stairs slow both roles briefly: in the underpass only up to rules 5, in every type with stairs from rules 6
    // (the stairs look the same in all of them).
    if (items.rules >= 6 ? type.stairs : type.id === 'underpass') {
      const local = a.z % c.route.length
      if (local < 8 || local > c.route.length - 8) speed *= 0.55
    }
  }
  a.z += speed / c.hz
  const rows = road ? (target ? [target] : []) : items
  if (road) a.next = 0
  while (a.next < rows.length && rows[a.next].z <= a.z + 1e-9) {
    const item = rows[a.next++]
    a.lastZ = item.z
    if (item.obstacle.kind === 'cash') {
      if (role === 'runner' && item.lane === a.lane) a.wallet += c.bundle
      continue
    }
    if (!blocks(item, role, road ? items.rules : 1)) continue
    const { lane, open } = pose(item, tick)
    if (open) continue
    if (brawler(item)) {
      if (lane === a.lane) meet?.(item)
    } else if (lane === a.lane) {
      a.z -= c.penalty
      a.hit = c.hitTicks
      a.knock = item.vehicle ? 57 : 19
    } else if (Math.abs(lane - a.lane) === 1) emit('nearMiss', role)
  }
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
  let staggerUntil = state.staggerUntil ?? 0
  let duel: fight.Duel | undefined = state.duel
  const fightEvents: Events['duel'][] = []
  const help = (item: Item) => {
    if (item.strike === tick) emit('help', item.helper?.id === 'scarf' || item.helper?.id === 'beret')
  }
  if (items instanceof Route) {
    items.focus(state[role].z)
    for (const slot of items.slots) for (const item of slot.items) help(item)
  } else items.forEach(help)
  let met: Item | undefined
  if (duel) {
    // The runner stands still and answers; every action is a duel input (L block, R strike, J or S dodge).
    const answer = inputs.runner.map(fight.answerOf).find((x) => x)
    duel = fight.step(duel, answer)
    if (duel.result) {
      let cost = 0
      if (duel.result === 'win') {
        runner.wallet += c.bundle * c.duel.win
        immuneUntil = Math.max(immuneUntil, tick + c.duel.immune)
      } else {
        cost = Math.min(runner.wallet, price)
        runner.wallet -= cost
        staggerUntil = tick + c.duel.stagger
      }
      fightEvents.push({ phase: duel.result, state: duel, cost })
      duel = undefined
    } else fightEvents.push({ phase: 'tick', state: duel, cost: 0 })
  } else if (tick > staggerUntil) {
    advance(runner, 'runner', inputs.runner, items, emit, tick, 0, tick >= immuneUntil ? (item) => (met = item) : undefined)
    if (met) {
      const routeSeed = items instanceof Route ? items.seed : 0
      duel = fight.start(fight.seedOf(routeSeed, met.z))
      fightEvents.push({ phase: 'start', state: duel, cost: 0 })
    }
  }
  for (const e of fightEvents) emit('duel', e)
  // Rules 7: the chaser gains on a runner who has made no mistake for a while (see `pressureAt`).
  const seven = items instanceof Route && items.rules >= 7
  advance(chaser, 'chaser', inputs.chaser, items, emit, tick, seven ? pressureAt(items as Route, state) : 0)
  let free = state.free
  if (seven && runner.hit === c.hitTicks) free = tick
  let result: Role | null = null
  const crossed = (state.runner.z - state.chaser.z) * (runner.z - chaser.z) < 0
  // Rules 7: a runner at or behind the chaser is touched whatever the lanes, so a setback (or a chaser overtaking
  // in another lane) can no longer leave a faster chaser ahead for the rest of the run.
  const behind = items instanceof Route && items.rules >= 7 && runner.z <= chaser.z
  if (tick >= immuneUntil && (caught(runner, chaser) || (crossed && runner.lane === chaser.lane) || behind)) {
    if (runner.wallet >= price) {
      runner.wallet -= price
      chaser.wallet += price
      chaser.taken += price
      immuneUntil = tick + c.grace * c.hz
      chaser.z -= c.setback * c.speed.chaser
      emit('bribe', price)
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
  })
  if (!result && tick >= Math.min(endTick, capTicks)) result = endTick < capTicks ? endWinner : 'runner'
  if (result) emit('runEnded', result)
  return { state: { runner, chaser, tick, result, price, immuneUntil, free, duel, staggerUntil: staggerUntil || undefined }, events }
}
