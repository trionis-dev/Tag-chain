import { swing } from '../fork'
import * as T from 'three'
import { config } from '../config'
import { width } from '../path'
import { ground } from '../places'
import { flat } from '../skins/people'
import { actor, apart, type Actor } from '../simulation'
import { across } from '../footprint'
import type { Design } from '../look'
import type { Defined } from './comic'
import type { Track } from '../duel'
import type { Route } from '../routes'
import type { Role } from '../types'
/**
 * The challenger on the street (duels only): the untextured figure, see-through and blue, run by the recording, and a
 * chequered line where their run ended. View only: it blocks nobody and the simulation never sees it. Three draw calls
 * on every tier; no allocation per frame.
 */
export interface Rival {
  update(path: (x: number, d: number, out?: Spot) => Spot, player: Actor, tick: number, dt: number): void
}
type Spot = { x: number; z: number; yaw: number }
/** Opacity in the open, and while the figure stands in the player's own space. */
export const solid = 0.62,
  faint = 0.12
/** Target opacity by the distance ahead of the player: faint on top of the player, gone behind the camera. */
export function visibility(ahead: number, sameLane: boolean) {
  if (ahead > 50 || ahead < -4.5) return 0
  return Math.abs(ahead) < (sameLane ? 1.6 : 0.4) ? faint : solid
}
/** Copy a track's tick into an actor. */
export function readTrack(track: Track, tick: number, into: Actor) {
  const i = Math.min(track.ticks, Math.max(0, tick))
  into.z = track.z[i]
  into.fork = Math.round(track.body[i * 4] / 3)
  into.lane = track.body[i * 4] - 3 * into.fork
  into.lean = track.body[i * 4 + 1]
  into.hit = track.body[i * 4 + 2]
  into.knock = track.body[i * 4 + 3]
  return into
}
/** Two rows of chequers across the road, one metre deep, and a post at each kerb. Unit road width. */
function line() {
  const position: number[] = [],
    color: number[] = []
  const quad = (corners: number[][], c: number[]) => {
    for (const i of [0, 1, 2, 0, 2, 3]) position.push(...corners[i]), color.push(...c)
  }
  const light = [1, 0.86, 0.18],
    dark = [0.005, 0.014, 0.055],
    n = 12
  for (let i = 0; i < n; i++)
    for (const row of [0, 1]) {
      const a = i / n - 0.5,
        b = (i + 1) / n - 0.5,
        z = row * 0.5 - 0.5
      quad([[a, 0, z + 0.5], [b, 0, z + 0.5], [b, 0, z], [a, 0, z]], (i + row) % 2 ? light : dark)
    }
  for (const s of [-0.5, 0.5])
    for (let k = 0; k < 8; k++) {
      const y = k * 0.3
      quad([[s - 0.012, y, 0], [s + 0.012, y, 0], [s + 0.012, y + 0.3, 0], [s - 0.012, y + 0.3, 0]], k % 2 ? light : dark)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  return g
}
/** Add the challenger (when there is a recording) and the line at route distance `end`. The scene's release frees them. */
export function rival(scene: T.Scene, route: Route, design: Design, role: Role, track: Track | null, end: number): Rival {
  const finish = new T.Mesh(line(), new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }))
  finish.name = 'duel-line'
  finish.frustumCulled = false
  scene.add(finish)
  const model = track ? flat(scene, design) : undefined
  const paint: T.Material[] = []
  model?.root.traverse((n) => {
    if (!(n instanceof T.Mesh)) return
    const m = n.material as T.Material
    m.transparent = true
    if (m instanceof T.MeshLambertMaterial) {
      m.color.setHex(0x7fd4ff)
      m.emissive.setHex(0x0f7fd0)
      // Comic draws the ink line inside the body, as on the lite figures; classic has no code for it.
      ;(m as Defined).defines = { COMIC_RIM: '' }
      n.renderOrder = 2
      paint.push(m)
    } else n.visible = false
  })
  const a = actor(0)
  const spot: Spot = { x: 0, z: 0, yaw: 0 }
  let shown = 0
  return {
    update(path, player, tick, dt) {
      const near = end - player.z
      finish.visible = near > -8 && near < 75
      if (finish.visible) {
        const p = path(swing(route, end, player.fork), end, spot)
        finish.position.set(p.x, ground(route, end) + 0.03, p.z)
        finish.rotation.y = p.yaw
        finish.scale.x = width(route, end) * 3
      }
      if (!model || !track) return
      readTrack(track, tick, a)
      const done = tick >= track.ticks
      const want = visibility(a.z - player.z, a.lane === player.lane && !apart(route, a, player))
      shown += (want - shown) * (dt > 0 ? 1 - Math.exp(-9 * dt) : 1)
      model.root.visible = shown > 0.02
      if (!model.root.visible) return
      for (let i = 0; i < paint.length; i++) paint[i].opacity = shown
      model.update(a, tick * 0.23, 1, done ? 'chaser' : null)
      const x = across(a) * width(route, a.z) + swing(route, a.z, a.fork)
      const p = path(x, a.z, spot)
      model.root.position.set(p.x, ground(route, a.z), p.z)
      model.root.rotation.y = p.yaw
    },
  }
}
/** Route distance at which a target of this many metres is reached. */
export const endOf = (role: Role, metres: number) => metres + (role === 'runner' ? config.lead : 0)
