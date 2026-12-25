// The side a close call was on (docs/run-feedback): read from the run's state after the tick, never part of the simulation.
import { blocks, type Actor } from './simulation'
import type { Route } from './routes'
import type { Role } from './types'
import { pose } from './world'
import { across, offset } from './footprint'

/** 1 on the left, 2 on the right, 3 on both, 0 for neither: where what `a` has just passed stood beside it. */
export function brushed(route: Route, a: Actor, role: Role, tick: number) {
  let sides = 0
  for (const s of route.slots)
    for (const item of s.items) {
      if (item.z !== a.lastZ || !blocks(item, role, route.rules)) continue
      if (route.solid) {
        const d = offset(item, tick, across(a), 1)
        if (d < 0) sides |= 1
        if (d > 0) sides |= 2
        continue
      }
      const { lane, open } = pose(item, tick)
      if (open) continue
      if (lane + (item.wide ?? 1) === a.lane) sides |= 1
      if (lane === a.lane + 1) sides |= 2
    }
  return sides
}
