// Real footprints (city-26, docs/collisions/README.md): what blocks has a width and a depth, and an actor changing lane is where
// he is drawn. Pure functions of the state, the route and the tick. Metres, unless it says lanes.
import type { Actor } from './simulation'
import { rideAt } from './hazards'
import { cars, pose, type Item } from './world'

/** Sizes a set collides with. Lengths and widths are whole, as drawn on medium and max. */
export interface Solid {
  /** How much of an actor counts, to each side and to the front and back. A little less than is drawn: a brushed sleeve is no hit. */
  readonly body: { readonly x: number; readonly z: number }
  readonly car: { readonly length: number; readonly width: number }
  readonly person: { readonly x: number; readonly z: number }
  readonly scooter: { readonly x: number; readonly z: number }
  /** Depth of road works; their boards span the lanes they close, less `gap` lanes. */
  readonly works: { readonly gap: number; readonly z: number }
  /** Cross traffic: carriageway centres from the cross road's centre, and ticks per lane. A car this long needs both to leave a way through. */
  readonly traffic: { readonly at: number; readonly pace: readonly number[] }
}
/** Ticks a lane change takes on screen, and the ticks the lean goes on after it. */
export const slide = 9,
  settle = 7
/** Where an actor is across the road, in lanes: a lane change takes `slide` ticks. */
export const across = (a: Pick<Actor, 'lane' | 'lean'>) => a.lane - Math.sign(a.lean) * Math.max(0, (Math.abs(a.lean) - settle) / slide)
/** Lean of an actor at `x` (lanes) who now makes for `lane`: a second change goes on from where the first one was. */
export const leanTo = (lane: number, x: number) => Math.sign(Math.round((lane - x) * slide)) * (settle + Math.round(Math.abs(lane - x) * slide))
/** Largest half depth of a set, body included. */
export const reachOf = (s: Solid) => s.car.length / 2 + s.body.z
/** Whether it is a car that crosses the path. */
const crossing = (item: Item) => !!item.flow || item.traffic !== undefined
/** Half depth along the path at which an actor meets the item. */
export function depth(item: Item, s: Solid) {
  const { kind } = item.obstacle
  return s.body.z + (kind === 'car' ? (crossing(item) ? s.car.width : s.car.length) / 2 : kind === 'scooter' ? s.scooter.z : kind === 'works' ? s.works.z : s.person.z)
}
/** Half width across the path at which an actor meets the item, where a lane is `w` wide. */
function half(item: Item, w: number, s: Solid) {
  const { kind } = item.obstacle
  if (item.wide) return s.body.x + ((item.wide - s.works.gap) * w) / 2
  return s.body.x + (kind === 'car' ? (crossing(item) ? s.car.length : s.car.width) / 2 : kind === 'scooter' ? s.scooter.x : s.person.x)
}
const near = new Float64Array(8)
/** From an actor at `x` (lanes) to the middle of what stands or drives there now (to the right: above 0); NaN when nothing does. */
export function offset(item: Item, tick: number, x: number, w: number) {
  if (item.flow) {
    let best = NaN
    for (let i = 0, n = cars(item, tick, near, 4); i < n; i++) {
      const d = item.flow.dir * near[2 * i] - x
      if (!(Math.abs(d) >= Math.abs(best))) best = d
    }
    return best * w
  }
  if (item.ride !== undefined) return (rideAt(item.ride, tick).u - x) * w
  const p = pose(item, tick)
  if (p.open) return NaN
  // Someone who waits at the kerb is drawn a little nearer than two lanes out.
  const at = item.wide ? p.lane + (item.wide - 1) / 2 : Math.max(-1.6, Math.min(1.6, p.lane + p.slide))
  return (at - x) * w
}
/** Clear metres between an actor and the item across the path: below 0 they touch, Infinity when nothing is there. */
export function clearance(item: Item, tick: number, x: number, w: number, s: Solid) {
  const d = Math.abs(offset(item, tick, x, w))
  return d === d ? d - half(item, w, s) : Infinity
}
/** Whether that is a near miss: the lane beside it, or the end of a crossing car within arm's reach and a bit. */
export const close = (item: Item, gap: number, w: number) => gap < (crossing(item) ? 1.5 : 0.9 * w)
