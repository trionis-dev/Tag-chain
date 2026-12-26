import * as T from 'three'
import { config } from '../config'
import type { crowd } from '../crowd'
import { swing } from '../fork'
import { rideAt } from '../hazards'
import type { Tier } from '../look'
import { frame, width } from '../path'
import { batch, bundleGeometry } from '../skins/cast'
import { alive } from '../visual/alive'
import { seeThrough } from '../visual/clear'
import { cars, pose, type Item } from '../world'

const clamp = (v: number) => Math.min(1, Math.max(0, v))

/** Radians from vertical. Flash the raised blade before sweeping it down at contact.
 * A lane warning also raises it towards the lane the rower is about to enter. */
export function oarAngle(metres: number, warning: number) {
  const lift = warning ? 1 : clamp((16 - metres) / 5)
  return 1.03 - 0.9 * lift + 1.74 * clamp((3.5 - metres) / 3.2)
}

/** The same centre as the course, including its nine-tick slide and open intervals. */
export function riverLane(item: Item, tick: number) {
  if (item.ride !== undefined) return rideAt(item.ride, tick).u
  const p = pose(item, tick)
  if (p.open) return NaN
  return Math.max(-1.6, Math.min(1.6, p.lane + p.slide))
}

/** All encounters are views of existing items. Four shared batches, including cash and pickups. */
export const riverThreats: typeof crowd = (scene, route, _photo, map, _cast, _faces, tier = 'lite') => {
  const blocks = batch(scene, new T.BoxGeometry(), seeThrough(new T.MeshLambertMaterial()), 960)
  const curves = batch(scene, new T.SphereGeometry(0.5, 6, 4), seeThrough(new T.MeshLambertMaterial()), 480)
  const money = batch(scene, bundleGeometry(), new T.MeshBasicMaterial({ map: map ?? null }), 64)
  const tokens = batch(scene, new T.OctahedronGeometry(0.5), new T.MeshBasicMaterial(), 32)
  money.mesh.name = 'cash'
  const groups = [blocks, curves, money, tokens]
  const add = blocks.put, oval = curves.put
  const pickups = alive(route, tier as Tier)
  const traffic = new Float64Array(24)
  const ink = 0x18202d, amber = 0xff9519, white = 0xfff8de, skin = 0xe9a477

  function duck(x: number, z: number, side: number, near: boolean, head: number) {
    // The bill points across the current. A dark mallard head and neck ring read against pale water.
    const ball = near ? oval : add
    ball(x, 0.19, z, 1.12, 0.64, 0.78, white)
    ball(x + side * 0.34, 0.65, z, 0.51, 0.57, 0.5, head)
    add(x + side * 0.65, 0.57, z, 0.37, 0.12, 0.31, amber)
    if (!near) return
    oval(x - side * 0.09, 0.3, z, 0.81, 0.43, 0.85, 0x96623f)
    oval(x + side * 0.32, 0.43, z, 0.45, 0.14, 0.49, white)
    oval(x + side * 0.42, 0.72, z + 0.22, 0.085, 0.085, 0.08, ink)
    add(x - side * 0.51, 0.32, z, 0.31, 0.14, 0.32, ink, 'plain', -side * 0.49)
  }

  function rower(x: number, z: number, side: number, gap: number, warning: number) {
    const angle = oarAngle(gap, warning)
    const dx = side * Math.sin(angle), dy = Math.cos(angle)
    const lifted = warning || (gap < 16 && gap > 0)
    const vest = 0xf05c20
    const ball = gap < 26 ? oval : add
    // Compact skiff. Its bow, gunwales and the seated rower share the same two batches as the ducks.
    ball(x, 0.12, z, 1.28, 0.63, 1.86, 0x194479)
    ball(x, 0.31, z, 1.3, 0.23, 1.87, 0xfbc44a)
    ball(x, 0.36, z, 1.09, 0.16, 1.55, ink)
    ball(x, 0.73, z, 0.57, 0.79, 0.47, vest, 'plain', -warning * 0.22)
    const cx = x + warning * 0.11
    ball(cx, 1.27, z, 0.39, 0.46, 0.4, skin)
    add(cx, 1.46, z + 0.05, 0.42, 0.14, 0.49, ink)
    add(x, 0.82, z + 0.22, 0.49, 0.09, 0.04, white)
    if (gap < 26) {
      add(cx, 1.31, z + 0.18, 0.36, 0.085, 0.06, ink)
      for (let e = -1; e <= 1; e += 2) {
        ball(x + e * 0.16, 0.5, z + 0.32, 0.24, 0.22, 0.54, ink)
        const hand = side * 0.12 + e * 0.18 * dx
        const rise = e * 0.18 * dy
        const a = hand - e * 0.26
        const b = rise - 0.1
        add(x + hand - a / 2, 0.83 + rise / 2, z + 0.23, 0.14, 0.14, Math.hypot(a, b, 0.3),
          skin, 'plain', 0, -Math.atan2(b, Math.hypot(a, 0.3)), Math.atan2(a, 0.3))
      }
    }
    const grip = x + side * 0.12
    add(grip + dx * 0.28, 0.78 + dy * 0.28, z + 0.4, 0.08, 1.47, 0.08, 0x793f24, 'plain', -side * angle)
    add(grip + dx, 0.78 + dy, z + 0.4, 0.27, 0.58, 0.09, lifted ? 0xff4016 : amber, 'plain', -side * angle)
    if (lifted) add(grip + dx * 1.13, 0.78 + dy * 1.13, z + 0.46, 0.27, 0.12, 0.03, white, 'plain', -side * angle)
  }

  return (z, next, tick, _eye, _fleet, _near, _runner, sub = 0, lead, front = z, x, rival, rx) => {
    const path = frame(route, z)
    for (const group of groups) {
      group.mesh.count = 0
      group.turn(path)
    }
    const time = tick / config.hz
    for (const section of route.slots) for (const item of section.items) {
      const d = item.z
      if (d < z - 6 || d > z + 70) continue
      const w = width(route, d)
      const way = item.fork ? swing(route, d, item.fork) : 0
      const near = d - z < 22
      const { kind, id, color } = item.obstacle
      if (item.flow) {
        const n = cars(item, tick + sub, traffic, 3.5)
        for (let j = 0; j < n; j++) {
          const side = item.flow.dir
          const at = way + side * traffic[2 * j] * w
          for (let k = -1; k <= 1; k++) duck(at + k * 1.38, -d, side, near, 0x126555)
        }
        continue
      }
      const lane = riverLane(item, tick)
      if (!Number.isFinite(lane)) continue
      const at = way + lane * w
      if (kind === 'cash') {
        if (d <= next) continue
        const k = item.share ? 0.8 : 1
        const y = 0.71 + 0.09 * Math.sin(time * 4 + d)
        const yaw = 0.4 * Math.sin(time * 2.6 + d)
        money.put(at, y, -d, k, 0.32 * k, 0.6 * k, map ? 0xffffff : color, 'plain', 0, 0.68, yaw)
        if (!map) add(at, y, -d, 0.16 * k, 0.34 * k, 0.62 * k, white, 'plain', 0, 0.68, yaw)
      } else if (kind === 'power') {
        if (d > (item.obstacle.for === 'chaser' && rival ? rival.lastZ : next) && !pickups.token(id, at, d, time, add, tokens.put))
          tokens.put(at, 0.9, -d, 0.85, 1, 0.65, color, 'plain', 0, 0, time * 3)
      } else if (kind === 'officer' && id !== 'cap') {
        const { lean, slide } = pose(item, tick)
        rower(at, -d, lean || -Math.sign(slide) || (lane > 0 ? -1 : 1), d - front, lean)
      } else {
        const dir = item.dir ?? (lane > 0 ? -1 : 1)
        for (let k = 0; k < (item.wide ?? 1); k++) {
          const point = at + k * w
          duck(point, -d, dir, near, item.against ? 0xad3630 : 0x116456)
          if (kind === 'car') {
            for (let e = -1; e <= 1; e += 2) {
              const parked = item.traffic === undefined
              duck(point + (parked ? 0 : e * 1.4), -d + (parked ? e * 1.4 : 0), dir, near, 0x116456)
            }
          }
        }
      }
    }
    if (lead && x !== undefined) {
      pickups.guard(x, front, (lead.shieldUntil ?? 0) - tick, tick - (lead.absorbed ?? -99), tick, add)
      if (rival && rx !== undefined) pickups.brew(lead, x, rival, rx, tick, add)
    }
    for (const group of groups) group.flush()
  }
}
