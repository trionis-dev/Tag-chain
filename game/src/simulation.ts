import { config as c, capTicks } from './config'
import { Route } from './routes'
import { generate, pose, type Item } from './world'
import type { Action, Events, Role } from './types'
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
/** Mutate a private actor copy. Passing a row consumes it even after a setback. */
export function advance(a: Actor, role: Role, actions: Action[], items: Item[] | Route, emit: Emit, tick: number) {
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
  if (road) {
    const i = Math.max(0, Math.floor(a.z / c.route.length))
    const type = items.typeAt(i)
    if (type.id === 'underpass') {
      const local = a.z % c.route.length
      if (local < 8 || local > c.route.length - 8) speed *= 0.55 // stairs slow both roles briefly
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
    if (lane === a.lane) {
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
  const help = (item: Item) => {
    if (item.strike === tick) emit('help', item.helper?.id === 'scarf' || item.helper?.id === 'beret')
  }
  if (items instanceof Route) {
    items.focus(state[role].z)
    for (const slot of items.slots) for (const item of slot.items) help(item)
  } else items.forEach(help)
  advance(runner, 'runner', inputs.runner, items, emit, tick)
  advance(chaser, 'chaser', inputs.chaser, items, emit, tick)
  let result: Role | null = null
  const crossed = (state.runner.z - state.chaser.z) * (runner.z - chaser.z) < 0
  if (tick >= immuneUntil && (caught(runner, chaser) || (crossed && runner.lane === chaser.lane))) {
    if (runner.wallet >= price) {
      runner.wallet -= price
      chaser.wallet += price
      chaser.taken += price
      immuneUntil = tick + c.grace * c.hz
      chaser.z -= c.setback * c.speed.chaser
      emit('bribe', price)
      price *= 2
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
  return { state: { runner, chaser, tick, result, price, immuneUntil }, events }
}
