import { config as c } from './config'
import { blocks, type Actor, type Item, type initial } from './simulation'
import type { Action, Role } from './types'
import { Route, sample, edgeAt } from './routes'
import { pose } from './world'
import { width } from './path'
import { across, clearance, depth, leanTo, reachOf } from './footprint'
/** Whether an item is one to take for this role: a bundle (runner) or a rules 9 pickup of the role. */
export function wanted(item: Item, role: Role) {
  return item.obstacle.kind === 'cash' ? role === 'runner' : item.obstacle.kind === 'power' && item.obstacle.for === role
}
/**
 * React within the visible warning interval, moving at most one lane per tick. Bundles (runner) and the role's
 * pickups (rules 9) are taken: the bot moves into their lane.
 */
export function steer(a: Actor, role: Role, items: Item[] | Route, tick: number): Action[] {
  if (items instanceof Route && items.solid) return weave(a, role, items, tick)
  const item = items instanceof Route ? items.ahead(a.z, a.lastZ, a.fork) : items[a.next]
  if (!item || item.z - a.z > c.botLead) return items instanceof Route ? choose(a, role, items) : []
  const take = item.obstacle.kind === 'cash' || item.obstacle.kind === 'power'
  if (!take && !blocks(item, role, items instanceof Route ? items.rules : 1)) return items instanceof Route ? choose(a, role, items) : []
  const { lane, lean, open } = pose(item, tick)
  if (take) {
    if (!wanted(item, role) || lane === a.lane) return []
    return [lane > a.lane ? 'R' : 'L']
  }
  if (item.vehicle || item.ride !== undefined) {
    const future = pose(
      item,
      tick + Math.max(0, Math.ceil(((item.z - a.z) * c.hz) / (role === 'chaser' ? c.route.chaseSpeed : c.speed.runner)) - 1),
    )
    if (!future.open && future.lane === a.lane) return [a.lane === 1 ? 'L' : 'R']
    return []
  }
  if (open) return []
  const blocked = [lane, lane + (item.wide ? 1 : lean)]
  if (!blocked.includes(a.lane) || (a.lane !== lane && item.z - a.z <= (2 * c.speed[role]) / c.hz)) return []
  const safe = [0, -1, 1].find((n) => !blocked.includes(n))!
  return [safe > a.lane ? 'R' : 'L']
}
/**
 * On a set with real footprints: whether the actor gets past everything whose front is within `botLead` metres after a
 * step of `by` lanes now (0: he stays), as long as nothing but the scheduled moves happens.
 */
function clear(a: Actor, role: Role, route: Route, tick: number, by: number, solid = route.solid!) {
  const lane = a.lane + by,
    speed = ((role === 'runner' ? c.speed.runner : c.route.chaseSpeed) + (a.dashT ? route.dash![role === 'runner' ? 'sprint' : 'lunge'].speed : 0)) / c.hz,
    lean = by ? leanTo(lane, across({ lane: a.lane, lean: a.lean - Math.sign(a.lean) })) : a.lean - Math.sign(a.lean)
  for (let seen = a.lastZ, n = 0; n < 4; n++) {
    const item = route.ahead(a.z - reachOf(solid), seen, a.fork)
    if (!item || item.z - reachOf(solid) - a.z > c.botLead) return true
    seen = item.z
    if (item.obstacle.kind === 'cash' || !blocks(item, role, route.rules)) continue
    const d = depth(item, solid)
    if (item.z - d - a.z > c.botLead) continue
    const w = width(route, item.z)
    for (let k = Math.max(1, Math.ceil((item.z - d - a.z) / speed)); a.z + (k - 1) * speed < item.z + d; k++)
      if (clearance(item, tick + k - 1, across({ lane, lean: Math.sign(lean) * Math.max(0, Math.abs(lean) - k + 1) }), w, solid) < 0) return false
  }
  return true
}
/** `steer` on a set with real footprints: out of the way of whatever this lane would run into, else towards what the role takes. */
function weave(a: Actor, role: Role, route: Route, tick: number): Action[] {
  if (!clear(a, role, route, tick, 0)) {
    const lane = [0, -1, 1].find((n) => n !== a.lane && clear(a, role, route, tick, n - a.lane))
    return lane === undefined ? [] : [lane > a.lane ? 'R' : 'L']
  }
  const item = route.ahead(a.z, a.lastZ, a.fork)
  const way = item && item.z - a.z <= c.botLead && wanted(item, role) ? (item.lane > a.lane ? ['R' as const] : item.lane < a.lane ? ['L' as const] : []) : choose(a, role, route)
  return way.length && !clear(a, role, route, tick, way[0] === 'R' ? 1 : -1) ? [] : way
}
/** Metres before a fork in which the bots move into the lane of their alley. */
const forkLead = 16
/** The runner's way at a fork ahead: the long one while the wallet is short of a first bribe, else the shortcut. The chaser: see `drive`. */
function choose(a: Actor, role: Role, route: Route): Action[] {
  if (role !== 'runner' || !route.fork || route.forkAt(a.z) || !route.forkAt(a.z + forkLead)) return []
  const way = route.shortcut(a.z + forkLead) * (a.wallet < c.bribe ? -1 : 1)
  return way === a.lane ? [] : [way > a.lane ? 'R' : 'L']
}
/**
 * Rules 5: whether a runner on autopilot runs into this blocking row on purpose. Seeded per row (from the route
 * seed and the row's position), so a replay makes the same mistakes. Rules 8: the share grows by run minute (the
 * set's `pilot` table at `tick`); earlier sets keep the flat `autopilotMiss`.
 */
export function mistake(route: Route, item: Item, tick = 0) {
  const miss = route.rules >= 8 && route.pilot ? edgeAt(route.pilot, tick) : c.autopilotMiss
  return sample(route.seed, Math.round(item.z * 16), 77) < miss
}
/**
 * Rules 5: drive an actor whose recording has no more inputs, as a pure function of the state and the route.
 * Both roles dodge what blocks them (`steer`). The runner runs into about `autopilotMiss` of the blocking rows
 * (`mistake`): he moves into the lane the row will block when he gets there. With nothing to dodge, the chaser
 * moves towards the runner's lane unless the next encounter that blocks him would stand in that lane.
 */
export function autopilot(state: ReturnType<typeof initial>, role: Role, route: Route): Action[] {
  const out = drive(state, role, route)
  // Rules 9: the dash comes after the lane change of the same tick (city-1..8 never get it).
  return route.rules >= 9 ? [...out, ...dash(state, role, route)] : out
}
function drive(state: ReturnType<typeof initial>, role: Role, route: Route): Action[] {
  const a = state[role],
    tick = state.tick + 1
  if (role === 'runner') {
    const row = route.ahead(a.z, a.lastZ, a.fork)
    if (row && row.obstacle.kind !== 'cash' && blocks(row, role, route.rules) && row.z - a.z <= c.botLead && mistake(route, row, tick)) {
      const arrive = Math.max(0, Math.ceil(((row.z - a.z) * c.hz) / c.speed.runner) - 1)
      const p = pose(row, tick + arrive)
      if (p.open || Math.abs(p.lane) > 1 || p.lane === a.lane) return []
      return [p.lane > a.lane ? 'R' : 'L']
    }
  }
  const dodge = steer(a, role, route, tick)
  // Before a fork the runner is already in, the chaser makes for the runner's alley.
  const target = !route.forkAt(a.z) && route.forkAt(a.z + forkLead) && route.side(state.runner) ? route.side(state.runner) : state.runner.lane
  if (dodge.length || role === 'runner' || target === a.lane) return dodge
  const next = route.ahead(a.z, a.lastZ, a.fork)
  // Rules 9: a chaser in the lane of his pickup stays there until he has it.
  if (next && next.obstacle.kind === 'power' && wanted(next, role) && next.lane === a.lane && next.z - a.z <= c.botLead) return []
  if (next && next.obstacle.kind !== 'cash' && blocks(next, role, route.rules) && next.z - a.z < 3 * c.botLead) {
    const p = pose(next, tick)
    if (!p.open && (p.lane === target || p.lane + (next.wide ? 1 : p.lean) === target)) return []
  }
  if (route.solid && !clear(a, role, route, tick, Math.sign(target - a.lane))) return []
  return [target > a.lane ? 'R' : 'L']
}
/** Rules 9 bots: metres ahead of the runner kept free of blocking rows in his lane before a sprint. */
export const sprintClear = 30
/** Rules 9 bots: a chaser lunges only this close behind the runner (inside the law's range) ... */
export const lungeGap = 2.6
/** ... and with no blocking row in his lane this close ahead. */
export const lungeClear = 3
/** Whether a blocking row stands in (or leans into) `lane` within `span` metres ahead of `a`, on arrival at `speed`. */
function blocked(a: Actor, role: Role, route: Route, tick: number, span: number, speed: number) {
  let consumed = a.lastZ
  for (let row = route.ahead(a.z, consumed, a.fork); row && row.z - a.z <= span; row = route.ahead(row.z, consumed, a.fork)) {
    consumed = row.z
    if (row.obstacle.kind === 'cash' || !blocks(row, role, route.rules)) continue
    const then = tick + Math.max(0, Math.ceil(((row.z - a.z) * c.hz) / speed) - 1),
      p = pose(row, then)
    if (route.solid && clearance(row, then, a.lane, width(route, row.z), route.solid) < 0) return true
    if (!p.open && (p.lane === a.lane || p.lane + (row.wide ? 1 : p.lean) === a.lane)) return true
  }
  return false
}
/**
 * Rules 9 bots: the dash press (`S`) of an actor, a pure function of the state and the route (recordings that end
 * fall back to it, so a replay presses on the same ticks). The runner decides from his own actor and the route only,
 * never from the chaser (a scripted runner is generated without one, F2): a full meter, no sprint running and no
 * blocking row within `sprintClear` metres in his lane. The chaser lunges in the runner's lane `lungeGap` metres or
 * closer behind him, with energy for it, no lunge or recovery running and no blocking row within `lungeClear` metres.
 */
export function dash(state: ReturnType<typeof initial>, role: Role, route: Route): Action[] {
  const law = route.rules >= 9 ? route.dash : undefined
  if (!law) return []
  const a = state[role],
    tick = state.tick + 1
  if (a.dashT || a.dashRec) return []
  if (role === 'runner')
    return (a.dashE ?? law.start) >= law.max && !blocked(a, role, route, tick, sprintClear, c.speed.runner + law.sprint.speed) ? ['S'] : []
  const gap = state.runner.z - a.z
  return state.runner.lane === a.lane && gap > 0 && gap <= lungeGap + 1e-9 && (a.dashE ?? law.start) >= law.lunge.cost &&
    !blocked(a, role, route, tick, lungeClear, c.route.chaseSpeed + law.lunge.speed) ? ['S'] : []
}
