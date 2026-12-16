import { config as c } from './config'
import { blocks, type Actor, type Item, type initial } from './simulation'
import type { Action, Role } from './types'
import { Route, sample, edgeAt } from './routes'
import { pose } from './world'
/** React within the visible warning interval, moving at most one lane per tick. */
export function steer(a: Actor, role: Role, items: Item[] | Route, tick: number): Action[] {
  const item = items instanceof Route ? items.ahead(a.z, a.lastZ) : items[a.next]
  if (!item || item.z - a.z > c.botLead) return []
  if (item.obstacle.kind !== 'cash' && !blocks(item, role, items instanceof Route ? items.rules : 1)) return []
  const { lane, lean, open } = pose(item, tick)
  if (item.obstacle.kind === 'cash') {
    if (role === 'chaser' || lane === a.lane) return []
    return [lane > a.lane ? 'R' : 'L']
  }
  if (item.vehicle) {
    const future = pose(
      item,
      tick + Math.max(0, Math.ceil(((item.z - a.z) * c.hz) / (role === 'chaser' ? c.route.chaseSpeed : c.speed.runner)) - 1),
    )
    if (!future.open && future.lane === a.lane) return [a.lane === 1 ? 'L' : 'R']
    return []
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
  // Nobody on autopilot picks a fight: it has no duel inputs.
  if (item.obstacle.kind === 'brawler') return false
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
  if (next && next.obstacle.kind !== 'cash' && blocks(next, role, route.rules) && next.z - a.z < 3 * c.botLead) {
    const p = pose(next, tick)
    if (!p.open && (p.lane === target || p.lane + p.lean === target)) return []
  }
  return [target > a.lane ? 'R' : 'L']
}
