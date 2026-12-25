import { config } from './config'
import { length, Route } from './routes'
const arc = config.route.arc,
  radius = arc / (Math.PI / 2)
/** Metres into the next section after which a bend passed is out of everyone's sight and the next one takes its place. */
export const passed = 24
/** Where the bend of section `i` begins (route metres). */
export const bendStart = (i: number) => (i + 0.5) * length - arc / 2
/**
 * Section whose bend shapes the path at z, or -1. One 90 degree bend at a time: the section's own, then the one just
 * passed, then the one ahead. A bend changes nothing before its start, so the one ahead counts as soon as it can.
 */
export function bendAt(route: Route, z: number) {
  const center = Math.floor(Math.max(z, 0) / length)
  if (route.at(center).turn) return center
  if (route.at(center - 1).turn && z - center * length < passed) return center - 1
  return route.at(center + 1).turn ? center + 1 : -1
}
/** Local frame, shaped by the bend `index`. */
export function frame(route: Route, z: number, index = bendAt(route, z)) {
  const turn = index < 0 ? 0 : route.at(index).turn
  const start = bendStart(index)
  /** Place of (x, d); written into `out` when given, so per-frame callers make no object. */
  return (x: number, d: number, out = { x: 0, z: 0, yaw: 0 }) => {
    const t = d - start
    if (!turn || t < 0) {
      out.x = x
      out.z = -d
      out.yaw = 0
      return out
    }
    const angle = Math.min(arc, t) / radius
    const side = Math.sin(angle),
      forward = Math.cos(angle)
    out.x = x * forward + turn * (radius * (1 - forward) + Math.max(0, t - arc))
    out.z = -start - radius * side + turn * x * side
    out.yaw = -turn * angle
    return out
  }
}
/** Metres into a section with cross roads where its lanes start to widen, are wide, start to narrow and are as before. */
const widen = [3, 9, 72, 80]
/** Width blends on the straight approaches. */
export function width(route: Route, d: number) {
  const i = Math.max(0, Math.floor(d / length)),
    l = d - i * length,
    mix = Math.min(1, Math.max(0, l / 8)),
    type = route.typeAt(i),
    more = type.wide ? (type.wide - type.width) * Math.max(0, Math.min(1, (l - widen[0]) / (widen[1] - widen[0]), (widen[3] - l) / (widen[3] - widen[2]))) : 0
  return route.typeAt(i - 1).width * (1 - mix) + type.width * mix + more
}
