import { config as c } from './config'
import { blocks, type Actor, type Item, type initial } from './simulation'
import type { Action, Role } from './types'
import { Route, sample, edgeAt } from './routes'
import { pose, carCovers } from './world'
import { width } from './path'
/** Whether an item is one to take for this role: a bundle (runner) or a rules 9 pickup of the role. */
export function wanted(item: Item, role: Role) {
  return item.obstacle.kind === 'cash' ? role === 'runner' : item.obstacle.kind === 'power' && item.obstacle.for === role
}
/**
 * React within the visible warning interval, moving at most one lane per tick. Bundles (runner) and the role's
 * pickups (rules 9) are taken: the bot moves into their lane.
 */
export function steer(a: Actor, role: Role, items: Item[] | Route, tick: number): Action[] {
  const item = items instanceof Route ? items.ahead(a.z, a.lastZ) : items[a.next]
  if (!item || item.z - a.z > c.botLead) return []
  const take = item.obstacle.kind === 'cash' || item.obstacle.kind === 'power'
  if (!take && !blocks(item, role, items instanceof Route ? items.rules : 1)) return []
  const { lane, lean, open } = pose(item, tick)
  if (take) {
    if (!wanted(item, role) || lane === a.lane) return []
    return [lane > a.lane ? 'R' : 'L']
  }
  if (item.vehicle) {
    const speed = role === 'chaser' ? c.route.chaseSpeed : c.speed[role]
    const arrive = tick + Math.max(0, Math.ceil(((item.z - a.z) * c.hz) / speed) - 1)
    const future = pose(item, arrive)
    const w = items instanceof Route ? width(items, item.z) : c.lane
    // The rounded lane, or any lane whose centre is inside the car's body (see carCovers).
    const blocksLane = (lane: number) => (item.flow !== undefined && carCovers(item, arrive, lane, w)) || (!future.open && future.lane === lane)
    if (!blocksLane(a.lane)) return []
    // Same step as before when that lane is free: from 1 toward 0, otherwise toward +1.
    const oldDest = a.lane === 1 ? 0 : a.lane + 1
    const dest = !blocksLane(oldDest) ? oldDest : ([-1, 0, 1].find((n) => n !== a.lane && !blocksLane(n)) ?? a.lane)
    if (dest === a.lane) return []
    return [dest > a.lane ? 'R' : 'L']
  }
  if (open) return []
  const blocked = [lane, lane + lean]
  if (!blocked.includes(a.lane) || (a.lane !== lane && item.z - a.z <= (2 * c.speed[role]) / c.hz)) return []
  const safe = [0, -1, 1].find((n) => !blocked.includes(n))!
  return [safe > a.lane ? 'R' : 'L']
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
    const row = route.ahead(a.z, a.lastZ)
    if (row && row.obstacle.kind !== 'cash' && blocks(row, role, route.rules) && row.z - a.z <= c.botLead && mistake(route, row, tick)) {
      const arrive = Math.max(0, Math.ceil(((row.z - a.z) * c.hz) / c.speed.runner) - 1)
      const p = pose(row, tick + arrive)
      if (p.open || Math.abs(p.lane) > 1 || p.lane === a.lane) return []
      return [p.lane > a.lane ? 'R' : 'L']
    }
  }
  const dodge = steer(a, role, route, tick)
  const target = state.runner.lane
  if (dodge.length || role === 'runner' || target === a.lane) return dodge
  const next = route.ahead(a.z, a.lastZ)
  // Rules 9: a chaser in the lane of his pickup stays there until he has it.
  if (next && next.obstacle.kind === 'power' && wanted(next, role) && next.lane === a.lane && next.z - a.z <= c.botLead) return []
  if (next && next.obstacle.kind !== 'cash' && blocks(next, role, route.rules) && next.z - a.z < 3 * c.botLead) {
    const p = pose(next, tick)
    if ((!p.open && (p.lane === target || p.lane + p.lean === target)) || (next.flow !== undefined && carCovers(next, tick, target, width(route, next.z)))) return []
  }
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
  for (let row = route.ahead(a.z, consumed); row && row.z - a.z <= span; row = route.ahead(row.z, consumed)) {
    consumed = row.z
    if (row.obstacle.kind === 'cash' || !blocks(row, role, route.rules)) continue
    const at = tick + Math.max(0, Math.ceil(((row.z - a.z) * c.hz) / speed) - 1)
    const p = pose(row, at)
    if (!p.open && (p.lane === a.lane || p.lane + p.lean === a.lane)) return true
    if (row.flow !== undefined && carCovers(row, at, a.lane, width(route, row.z))) return true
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
