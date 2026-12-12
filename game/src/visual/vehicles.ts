import * as T from 'three'
import { Shape, ring, type Surf, type V3 } from './shape'

/** Cross-section of a body at z: half-width, bottom and top height. */
type Station = [z: number, w: number, y0: number, y1: number]
const tyre: Surf = { color: 0x0e0f12, rough: 0.95 }
const trim: Surf = { color: 0x16181c, rough: 0.8 }
const glass: Surf = { color: 0x0d1319, rough: 0.06, metal: 0.92 }
const rim: Surf = { color: 0x8e939b, rough: 0.3, metal: 0.95 }
const lamp: Surf = { color: 0xfff0c8, rough: 0.2, glow: 2.4 }
const tail: Surf = { color: 0xd01a1a, rough: 0.25, glow: 1.5 }
/** Body ring at a station: rounded box that narrows towards the roof by `tumble`. */
function section([z, w, y0, y1]: Station, n: number, e: number, tumble = 0) {
  return ring([0, (y0 + y1) / 2, z], [w, 0, 0], [0, (y1 - y0) / 2, 0], n, e).map(
    ([x, y, pz]): V3 => [x * (1 - tumble * Math.max(0, (y - y0) / (y1 - y0)) ** 2), y, pz],
  )
}
/** Closed body through stations, with a collapsed row at each end. */
function body(s: Shape, st: Station[], n: number, e: number, tumble: number, paint: (c: V3, nrm: V3, i: number) => Surf | null) {
  const first = st[0],
    last = st[st.length - 1]
  const cap = ([z, , y0, y1]: Station, dz: number) => Array.from({ length: n }, (): V3 => [0, (y0 + y1) / 2, z + dz])
  s.grid([cap(first, -0.012), ...st.map((x) => section(x, n, e, tumble)), cap(last, 0.012)], { wrap: true, paint: (c, nrm, i) => paint(c, nrm, i - 1) })
}
/** Wheel on the x axis at (x, r, z): tread, sidewall and a dished rim on the outer side; a dark arch behind it. */
function wheel(s: Shape, x: number, z: number, r: number, w: number, n: number, arch: number) {
  const side = Math.sign(x)
  const row = (dx: number, k: number) => ring([x + side * dx, r, z], [0, r * k, 0], [0, 0, r * k], n)
  // Rows from the inner tread edge over the sidewall into the dished rim; the lite wheel keeps a flat rim.
  const rows = n > 8 ? [row(-w / 2, 1), row(w / 2, 1), row(w / 2 + 0.012, 0.86), row(w / 2 - 0.015, 0.6), row(w / 2 - 0.04, 0.52), row(w / 2 - 0.045, 0.2), row(w / 2 - 0.02, 0.16)] : [row(-w / 2, 1), row(w / 2, 1), row(w / 2, 0.6)]
  s.grid([...rows, Array.from({ length: n }, (): V3 => [x + side * (w / 2 - 0.02), r, z])], {
    wrap: true,
    paint: (_c, _n, i) => (i < 2 ? tyre : i === 4 ? { color: 0x2a2c31, rough: 0.5, metal: 0.8 } : rim),
  })
  const ax = side * arch
  s.grid(
    [1.03, 1.13].map((k) => ring([ax, r, z], [0, r * k, 0], [0, 0, r * k], n)),
    { wrap: true, toward: [side, 0, 0], paint: () => ({ color: 0x08090b, rough: 1 }) },
  )
}
/** Lamp bulging out of a body end at (x, y), facing along z by `dir` (-1 front, 1 rear). */
function light(s: Shape, x: number, y: number, z: number, dir: number, w: number, h: number, f: Surf, n: number) {
  const row = (dz: number, k: number) => ring([x, y, z + dir * dz], [w * k, 0, 0], [0, h * k, 0], n, 2.6)
  s.grid([row(-0.16, 1), row(0.0, 1), row(0.022, 0.72), row(0.03, 0.0001)], { wrap: true, paint: () => f })
}
/**
 * Sedan, 4.4 m long and 1.78 m wide, front towards -z, wheels on the ground at y = 0. No badge, no plate text.
 * `detail` 1 is the photo tiers, 0 the lite silhouette.
 */
export function sedan(photo: boolean, color: number, detail = 1) {
  const s = new Shape(photo)
  const n = detail ? 16 : 10,
    wn = detail ? 12 : 8
  const paint: Surf = { color, rough: 0.2, metal: 0.55 }
  const hull: Station[] = [
    [-2.19, 0.62, 0.36, 0.66],
    [-2.05, 0.8, 0.27, 0.72],
    [-1.6, 0.87, 0.22, 0.79],
    [-0.8, 0.89, 0.2, 0.88],
    [0.2, 0.89, 0.2, 0.92],
    [1.2, 0.89, 0.2, 0.93],
    [1.75, 0.87, 0.23, 0.93],
    [2.08, 0.8, 0.3, 0.88],
    [2.19, 0.64, 0.4, 0.78],
  ]
  body(s, hull, n, 3.2, 0, (c, nrm) => {
    if (nrm[1] < -0.55) return trim
    if (c[1] < 0.37) return trim
    if (c[2] < -2.08 && Math.abs(c[0]) < 0.4 && c[1] < 0.56) return { color: 0x0b0c0e, rough: 0.6 }
    return paint
  })
  // Greenhouse: windscreen, door glass either side of a painted pillar, rear glass, painted roof.
  const cabin: Station[] = [
    [-0.98, 0.8, 0.84, 0.9],
    [-0.22, 0.79, 0.84, 1.37],
    [0.38, 0.79, 0.84, 1.39],
    [0.47, 0.79, 0.84, 1.39],
    [1.05, 0.79, 0.84, 1.375],
    [1.82, 0.8, 0.86, 0.95],
  ]
  body(s, cabin, n, 3, 0.13, (_c, nrm, i) => {
    if (nrm[1] < -0.3) return null
    if (i < 0 || i > 4) return paint
    const sideways = Math.abs(nrm[0]) > 0.72
    if (i === 0 || i === 4) return sideways ? paint : glass
    if (i === 2) return paint
    return sideways ? glass : paint
  })
  for (const x of [-0.8, 0.8]) for (const z of [-1.38, 1.36]) wheel(s, x, z, 0.325, 0.23, wn, 0.892)
  for (const x of [-0.5, 0.5]) {
    light(s, x, 0.6, -2.17, -1, 0.2, 0.065, lamp, detail ? 8 : 6)
    light(s, x, 0.73, 2.17, 1, 0.2, 0.06, tail, detail ? 8 : 6)
  }
  return s
}
/**
 * Unmarked panel van, 5.2 m long and 2 m wide, front towards -z. The sliding door is on the +x side; it is a
 * separate shape so it can slide (see `vanDoor`). No markings, no plate text.
 */
export function van(photo: boolean, detail = 1) {
  const s = new Shape(photo)
  const n = detail ? 20 : 12
  const paint: Surf = { color: 0xd4d8db, rough: 0.34, metal: 0.25 }
  const hull: Station[] = [
    [-2.58, 0.78, 0.46, 1.0],
    [-2.45, 0.96, 0.36, 1.1],
    [-2.0, 1.0, 0.34, 1.22],
    [-1.35, 1.0, 0.34, 2.1],
    [-0.55, 1.0, 0.34, 2.17],
    [2.3, 1.0, 0.34, 2.18],
    [2.56, 0.97, 0.38, 2.12],
  ]
  body(s, hull, n, 4.5, 0.05, (c, nrm, i) => {
    if (nrm[1] < -0.55 || c[1] < 0.56) return trim
    if (i === 2 && nrm[1] > 0.25 && nrm[2] < -0.2) return glass
    if (i === 3 && Math.abs(nrm[0]) > 0.8 && c[1] > 1.3 && c[1] < 2.0) return glass
    if (c[2] < -2.5 && Math.abs(c[0]) < 0.5 && c[1] < 0.9) return { color: 0x0b0c0e, rough: 0.6 }
    return paint
  })
  for (const x of [-0.9, 0.9]) for (const z of [-1.78, 1.72]) wheel(s, x, z, 0.37, 0.26, detail ? 12 : 8, 1.002)
  for (const x of [-0.72, 0.72]) {
    light(s, x, 0.84, -2.56, -1, 0.17, 0.085, lamp, detail ? 8 : 6)
    light(s, x * 1.22, 1.25, 2.57, 1, 0.07, 0.2, tail, detail ? 8 : 6)
  }
  // Door opening: a dark interior panel just outside the body side, under the sliding door.
  s.grid(panel(1.004, vanDoor.z0, vanDoor.z1, 0.52, 1.98, 2), { toward: [1, 0, 0], paint: () => ({ color: 0x050607, rough: 1 }) })
  return s
}
/** Sliding door of the van: where it sits when shut and how far it slides back and out when open. */
export const vanDoor = { z0: -0.5, z1: 0.82, slide: 1.34, out: 0.075 }
function panel(x: number, z0: number, z1: number, y0: number, y1: number, k: number) {
  return Array.from({ length: k + 1 }, (_, i) =>
    Array.from({ length: k + 1 }, (_, j): V3 => [x, y0 + ((y1 - y0) * i) / k, z0 + ((z1 - z0) * j) / k]),
  )
}
/** The van's sliding door panel with its window, in the van's frame. */
export function vanDoorPanel(photo: boolean) {
  const s = new Shape(photo)
  const d = vanDoor
  s.grid(panel(1.03, d.z0, d.z1, 0.5, 2.0, 4), {
    toward: [1, 0, 0],
    paint: (c) => (c[1] > 1.3 && c[1] < 1.95 && c[2] > d.z0 + 0.3 && c[2] < d.z1 - 0.3 ? glass : { color: 0xcfd3d6, rough: 0.34, metal: 0.25 }),
  })
  return s
}
/** Soft dark patch under a vehicle (contact shadow that needs no shadow map). */
export function underShadow(map: T.Texture, length: number, width: number) {
  const m = new T.Mesh(
    new T.PlaneGeometry(width, length).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, color: 0x05070c, opacity: 0.85 }),
  )
  m.position.y = 0.02
  m.renderOrder = 1
  return m
}
