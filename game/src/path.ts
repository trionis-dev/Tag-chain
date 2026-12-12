import { config } from './config'
import { length, Route } from './routes'
const arc = config.route.arc,
  radius = arc / (Math.PI / 2)
/** Local frame. Only one 90 degree bend can enter the view at a time. */
export function frame(route: Route, z: number) {
  const center = Math.floor(Math.max(z, 0) / length)
  const index = [center, center + 1, center - 1].find(
    (i) => route.at(i).turn !== 0 && Math.abs(z - (i + 0.5) * length) < length,
  )
  const turn = index === undefined ? 0 : route.at(index).turn
  const start = ((index ?? center) + 0.5) * length - arc / 2
  return (x: number, d: number) => {
    const t = d - start
    if (!turn || t < 0) return { x, z: -d, yaw: 0 }
    const angle = Math.min(arc, t) / radius
    const side = Math.sin(angle),
      forward = Math.cos(angle)
    return {
      x: x * forward + turn * (radius * (1 - forward) + Math.max(0, t - arc)),
      z: -start - radius * side + turn * x * side,
      yaw: -turn * angle,
    }
  }
}
/** Width blends on the straight approaches. */
export function width(route: Route, d: number) {
  const i = Math.max(0, Math.floor(d / length))
  const mix = Math.min(1, Math.max(0, (d - i * length) / 8))
  return route.typeAt(i - 1).width * (1 - mix) + route.typeAt(i).width * mix
}
