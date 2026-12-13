import * as T from 'three'
import type { Tier } from '../look'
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
function sedanLite(photo: boolean, color: number, detail: number) {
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
function vanLite(photo: boolean, detail: number) {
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
function vanDoorLite(photo: boolean) {
  const s = new Shape(photo)
  const d = vanDoor
  s.grid(panel(1.03, d.z0, d.z1, 0.5, 2.0, 4), {
    toward: [1, 0, 0],
    paint: (c) => (c[1] > 1.3 && c[1] < 1.95 && c[2] > d.z0 + 0.3 && c[2] < d.z1 - 0.3 ? glass : { color: 0xcfd3d6, rough: 0.34, metal: 0.25 }),
  })
  return s
}
/**
 * Sedan, 4.4 m long and 1.78 m wide, front towards -z, wheels on the ground at y = 0. No badge, no plate text.
 * `detail` 0 is the lite silhouette, 1 the medium body (smooth hull with wheel arches, baked shading in the
 * vehicle material), 2 the max body (finer hull, deep wheels, recessed lamps, interior behind see-through glass).
 */
export function sedan(photo: boolean, color: number, detail = 1): Vehicle {
  return detail ? listMarks(sedanPhoto(color, detail)) : (sedanLite(photo, color, detail) as Vehicle)
}
/**
 * Unmarked panel van, 5.2 m long and 2 m wide, front towards -z. The sliding door is on the +x side; it is a
 * separate shape so it can slide (see `vanDoor`). No markings, no plate text.
 */
export function van(photo: boolean, detail = 1): Vehicle {
  return detail ? listMarks(vanPhoto(detail)) : (vanLite(photo, detail) as Vehicle)
}
/** The van's sliding door panel with its window, in the van's frame. */
export function vanDoorPanel(photo: boolean) {
  return photo ? withMarks(vanDoorPhoto(), vanLook()) : vanDoorLite(photo)
}
function listMarks(v: Vehicle) {
  if (v.look) {
    withMarks(v, v.look)
    if (v.glass) withMarks(v.glass, v.look)
  }
  return v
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

// ---- Photo tiers: medium (detail 1) and max (detail 2).

/** Part numbers read by the vehicle material (stored per quad, see `Surf.part`). */
const P = { trim: 0, paint: 1, glass: 2, tyre: 3, rim: 4, lamp: 5, liner: 6, inside: 7, cabin: 8 } as const
/**
 * Plane a mark is drawn in, in the vehicle's own frame: `side` both flanks in (z, y), `right` / `left` one flank,
 * `top` upward faces in (|x|, z), `front` / `rear` the ends in (|x|, y).
 */
type Plane = 'side' | 'right' | 'left' | 'top' | 'front' | 'rear'
/**
 * Detail the vehicle material paints in object space instead of geometry: a panel gap (`line` from pts[0..1] to
 * pts[2..3], half-width `w`, darkness `v`), a `fill` (quad pts, corner radius `w`, colour factor `v`), a `glass`
 * window with its rubber seal, or a blank `plate` (no characters).
 */
interface Mark {
  kind: 'line' | 'fill' | 'glass' | 'plate'
  plane: Plane
  pts: number[]
  w?: number
  v?: number
}
/** What the vehicle material needs to know: marks, wheel centres (z front and rear, height), arch radius, track. */
export interface Look {
  marks: Mark[]
  wheel: { z: [number, number]; y: number; arch: number; x: number; half: number }
  /** Painted body below this height is drawn as dark trim by the material, cut on an exact level line. */
  sill?: number
}
/** Vehicle body; on max it carries a second layer drawn see-through (windows and lamp lenses). */
export type Vehicle = Shape & { glass?: Shape; look?: Look }

type Key = [z: number, w: number, y0: number, y1: number]
/** Half profile from the top down: x = w * fx - dx; y from the top ('t'), the bottom ('b') or a share of the height ('f'). */
type Prof = [fx: number, dx: number, off: number, from: 't' | 'b' | 'f'][]

function interp(keys: Key[], z: number): Key {
  let i = 1
  while (i < keys.length - 1 && keys[i][0] < z) i++
  const a = keys[i - 1],
    b = keys[i]
  const t = Math.max(0, Math.min(1, (z - a[0]) / (b[0] - a[0])))
  return [z, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t]
}
/** Corner cutting on a closed polyline: doubles the points and rounds every corner. */
function chaikin(pts: [number, number][]) {
  const out: [number, number][] = []
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length]
    out.push([p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25], [p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75])
  })
  return out
}
function hullRing([z, w, y0, y1]: Key, prof: Prof, crown: number, smooth: number): V3[] {
  const half = prof.map(([fx, dx, off, from]): [number, number] => [Math.max(0.02, w * fx - dx), from === 't' ? y1 - off : from === 'b' ? y0 + off : y0 + (y1 - y0) * off])
  // Keep heights ordered from the bottom up: at a wheel arch the bottom rises close to the top.
  for (let k = half.length - 2; k >= 0; k--) half[k][1] = Math.max(half[k][1], half[k + 1][1] + 0.004)
  let pts: [number, number][] = [[0, Math.max(y1 + crown, half[0][1] + 0.004)], ...half, [0, y0 - 0.06], ...half.map(([x, y]): [number, number] => [-x, y]).reverse()]
  for (let k = 0; k < smooth; k++) pts = chaikin(pts)
  return pts.map(([x, y]): V3 => [x, y, z])
}
/** Stations of a hull: the keys plus samples across each wheel arch, where the bottom follows the arch. */
function stations(keys: Key[], wheels: number[], wy: number, arch: number, samples: number[]) {
  wy -= 0.05
  const zs = samples.flatMap((f) => wheels.map((wz) => wz + f * arch))
  for (const k of keys) if (zs.every((z) => Math.abs(z - k[0]) > 0.05)) zs.push(k[0])
  return zs
    .sort((a, b) => a - b)
    .map((z) => {
      const k = interp(keys, z)
      const dz = Math.min(...wheels.map((wz) => Math.abs(z - wz)))
      if (dz < arch) k[2] = Math.max(k[2], wy + Math.sqrt(arch * arch - dz * dz))
      return k
    })
}
function hull(s: Shape, st: Key[], prof: Prof, crown: number, smooth: number, paint: (c: V3, n: V3) => Surf | null) {
  const rings = st.map((k) => hullRing(k, prof, crown, smooth))
  const cap = (r: V3[], dz: number) => {
    const y = r.reduce((a, p) => a + p[1], 0) / r.length
    return r.map((): V3 => [0, y, r[0][2] + dz])
  }
  s.grid([cap(rings[0], -0.012), ...rings, cap(rings[rings.length - 1], 0.012)], { wrap: true, paint })
}
/**
 * Inner wall of a wheel arch: closes the view under the body behind the wheel. It stops at the body's bottom
 * (`floor`), so its ends do not hang below the sills as dark fins in front of and behind the tyre.
 */
function archWall(s: Shape, x: number, wz: number, wy: number, arch: number, k: number, floor: number) {
  wy -= 0.05
  const top = Array.from({ length: k + 1 }, (_, j): V3 => {
    const a = (Math.PI * j) / k
    return [x, wy + Math.sin(a) * arch, wz - Math.cos(a) * arch]
  })
  s.grid([top, top.map(([px, py, pz]): V3 => [px, Math.min(py, Math.max(wy - 0.12, floor)), pz])], { toward: [Math.sign(x), 0, 0], paint: () => ({ color: 0x0a0b0d, rough: 1, part: P.liner }) })
}
/**
 * Wheel on the x axis at (x, r, z): tyre with tread and sidewall, a dished rim. The material draws the spokes,
 * hub, tread and brake disc from the wheel-local uv; uv.x + 10 * mode picks plain metal (1), the dark barrel (2)
 * or the brake disc (3). Max adds a deep barrel with spokes, hub cap and calliper as geometry.
 */
function wheelPhoto(s: Shape, x: number, z: number, r: number, w: number, n: number, rim: number, detail: number) {
  const side = Math.sign(x)
  const row = (dx: number, k: number) => ring([x + side * dx, r, z], [0, r * k, 0], [0, 0, r * k], n)
  const local = (mode: number) => (_i: number, _j: number, p: V3): [number, number] => [(p[2] - z) / r + 10 * mode, (p[1] - r) / r]
  const tyre: Surf = { color: 0x0e0f12, rough: 0.9, part: P.tyre }
  const metal: Surf = { color: rim, rough: 0.32, metal: 0.9, part: P.rim }
  const hub: V3[] = Array.from({ length: n }, (): V3 => [x + side * (w / 2 - 0.05), r, z])
  if (detail < 2) {
    s.grid([row(-w / 2, 0.96), row(w / 2 - 0.022, 1), row(w / 2, 0.86), row(w / 2 - 0.008, 0.7)], { wrap: true, toward: [side, 0, 0], uv: local(0), paint: () => tyre })
    s.grid([row(w / 2 - 0.008, 0.7), hub], { wrap: true, toward: [side, 0, 0], uv: local(0), paint: () => metal })
    return
  }
  s.grid([row(-w / 2, 0.92), row(-w / 2 + 0.028, 1), row(w / 2 - 0.028, 1), row(w / 2, 0.92), row(w / 2 + 0.004, 0.82), row(w / 2 - 0.004, 0.73)], { wrap: true, toward: [side, 0, 0], uv: local(0), paint: () => tyre })
  s.grid([row(w / 2 - 0.004, 0.73), row(w / 2 + 0.003, 0.7), row(w / 2 - 0.006, 0.66)], { wrap: true, toward: [side, 0, 0], uv: local(1), paint: () => metal })
  s.grid([row(w / 2 - 0.006, 0.66), row(w / 2 - 0.1, 0.63)], { wrap: true, toward: [side, 0, 0], uv: local(2), paint: () => metal })
  const back: V3[] = Array.from({ length: n }, (): V3 => [x + side * (w / 2 - 0.1), r, z])
  s.grid([row(w / 2 - 0.1, 0.63), row(w / 2 - 0.1, 0.25), back], { wrap: true, toward: [side, 0, 0], uv: local(3), paint: () => metal })
  // Five spokes from the hub to the rim lip, a hub cap and a calliper behind the spokes.
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 + 0.3
    const g = new T.BoxGeometry(0.03, r * 0.5, r * 0.15).translate(0, r * 0.42, 0)
    g.rotateX(a).translate(x + side * (w / 2 - 0.03), r, z)
    s.add(g, { ...metal, tex: undefined }, undefined)
  }
  s.add(new T.CylinderGeometry(r * 0.17, r * 0.2, 0.05, 14).rotateZ(Math.PI / 2).translate(x + side * (w / 2 - 0.035), r, z), metal)
  s.add(new T.BoxGeometry(0.05, r * 0.32, r * 0.2).translate(0, r * 0.47, 0).rotateX(2.2).translate(x + side * (w / 2 - 0.085), r, z), { color: 0x2b2c30, rough: 0.6, metal: 0.3 })
}
/**
 * Lamp on a body end at (x, y, z), facing along z by `dir` (-1 front, 1 rear); uv is lamp-local (outward, up) in
 * -1..1 so the material can place the bright core, the light strip and the indicator. With `lens` (max) the lamp
 * is a recessed housing with a reflector and a clear lens over it in the see-through layer.
 */
function lampPhoto(s: Shape, lens: Shape | undefined, x: number, y: number, z: number, dir: number, w: number, h: number, f: Surf, n: number) {
  const row = (dz: number, k: number) => ring([x, y, z + dir * dz], [w * k, 0, 0], [0, h * k, 0], n, 2.6)
  const uv = (_i: number, _j: number, p: V3): [number, number] => [(Math.abs(p[0]) - Math.abs(x)) / w, (p[1] - y) / h]
  const lamp = { ...f, part: P.lamp }
  if (!lens) {
    s.grid([row(-0.16, 1), row(0, 1), row(0.02, 0.74), row(0.028, 0.0001)], { wrap: true, uv, paint: () => lamp })
    return
  }
  s.grid([row(-0.16, 1.04), row(0.045, 1.04), row(0.04, 0.95), row(0.014, 0.84), row(0.0, 0.45), row(0.018, 0.16), row(0.03, 0.0001)], {
    wrap: true,
    uv,
    paint: (_c, _n, i) => (i < 2 ? { color: 0x15161a, rough: 0.5, part: P.trim } : lamp),
  })
  lens.grid([row(0.044, 0.97), row(0.056, 0.8), row(0.063, 0.0001)], { wrap: true, uv, paint: () => ({ color: f.color, rough: 0.12, part: P.glass }) })
}
/** Box part (interior, mirrors, handles) in the vehicle frame, optionally turned about y. */
function box(s: Shape, sx: number, sy: number, sz: number, x: number, y: number, z: number, f: Surf, yaw = 0, pitch = 0) {
  s.add(new T.BoxGeometry(sx, sy, sz).rotateX(pitch).rotateY(yaw).translate(x, y, z), f)
}
/** Point inside a glass mark of the look, grown by `m` metres: such quads go to the see-through layer on max. */
function nearGlass(look: Look, c: V3, n: V3, m: number) {
  return look.marks.some(({ kind, plane, pts }) => {
    if (kind !== 'glass') return false
    const p = planeAt(plane, c, n)
    if (!p) return false
    const xs = [pts[0], pts[2], pts[4], pts[6]],
      ys = [pts[1], pts[3], pts[5], pts[7]]
    return p[0] > Math.min(...xs) - m && p[0] < Math.max(...xs) + m && p[1] > Math.min(...ys) - m && p[1] < Math.max(...ys) + m
  })
}
function planeAt(plane: Plane, c: V3, n: V3): [number, number] | null {
  if (plane === 'side' || plane === 'right' || plane === 'left') {
    if (Math.abs(n[0]) < 0.3 || (plane === 'right' && c[0] < 0) || (plane === 'left' && c[0] > 0)) return null
    return [c[2], c[1]]
  }
  if (plane === 'top') return n[1] > 0.3 ? [Math.abs(c[0]), c[2]] : null
  if (plane === 'front') return n[2] < -0.3 ? [Math.abs(c[0]), c[1]] : null
  return n[2] > 0.3 ? [Math.abs(c[0]), c[1]] : null
}
const line = (plane: Plane, z0: number, y0: number, z1: number, y1: number, v = 0.75, w = 0.0045): Mark => ({ kind: 'line', plane, pts: [z0, y0, z1, y1], w, v })
const quad = (kind: Mark['kind'], plane: Plane, pts: number[], w = 0.02, v = 0.1): Mark => ({ kind, plane, pts, w, v })
const rect = (kind: Mark['kind'], plane: Plane, a0: number, b0: number, a1: number, b1: number, w = 0.02, v = 0.1) => quad(kind, plane, [a0, b0, a1, b0, a1, b1, a0, b1], w, v)

const sedanLook = (): Look => ({
  wheel: { z: [-1.36, 1.33], y: 0.32, arch: 0.45, x: 0.785, half: 0.108 },
  marks: [
    // Doors, sill, bonnet, boot and bumper gaps.
    line('side', -0.63, 0.31, -0.63, 0.9),
    line('side', 0.4, 0.31, 0.4, 0.9),
    line('side', 1.12, 0.9, 1.12, 0.74),
    line('side', 1.12, 0.74, 0.94, 0.57),
    line('side', 0.94, 0.57, 0.86, 0.31),
    line('side', -0.63, 0.31, 0.86, 0.31, 0.55),
    line('top', -0.1, -0.97, 0.74, -0.97),
    line('top', 0.74, -0.97, 0.7, -2.02),
    line('top', -0.1, 1.83, 0.72, 1.83),
    line('top', 0.72, 1.83, 0.68, 2.12),
    line('front', -0.1, 0.55, 0.62, 0.55, 0.6),
    line('rear', -0.1, 0.5, 0.66, 0.5, 0.6),
    // Door handles (dark recess), lower grille, the slot between the lamps.
    rect('fill', 'side', -0.2, 0.795, -0.05, 0.818, 0.008, 0.25),
    rect('fill', 'side', 0.82, 0.795, 0.97, 0.818, 0.008, 0.25),
    rect('fill', 'front', -1, 0.27, 0.5, 0.39, 0.04, 0.06),
    rect('fill', 'front', -1, 0.6, 0.3, 0.65, 0.02, 0.08),
    // Gloss-black B pillar, windows with seals, blank plates.
    rect('fill', 'side', 0.33, 0.9, 0.47, 1.4, 0.005, 0.05),
    quad('glass', 'side', [-0.8, 0.95, 0.33, 0.95, 0.33, 1.31, -0.24, 1.33], 0.03),
    quad('glass', 'side', [0.47, 0.93, 1.57, 0.93, 1.02, 1.31, 0.47, 1.31], 0.03),
    rect('glass', 'front', -1, 0.935, 0.66, 1.335, 0.05),
    rect('glass', 'rear', -1, 0.975, 0.64, 1.335, 0.05),
    rect('plate', 'front', -1, 0.405, 0.25, 0.515, 0.01),
    rect('plate', 'rear', -1, 0.56, 0.25, 0.67, 0.01),
  ],
})
function sedanPhoto(color: number, detail: number): Vehicle {
  const max = detail > 1
  const s: Vehicle = new Shape(true)
  const look = sedanLook()
  const glass = max ? new Shape(true) : undefined
  s.look = look
  s.glass = glass
  const paint: Surf = { color, rough: 0.28, metal: 0.45, part: P.paint }
  const trim: Surf = { color: 0x17181b, rough: 0.75, part: P.trim }
  const inside: Surf = { color: 0x1d1e21, rough: 0.95, part: P.inside }
  const { z: wz, y: wy, arch } = look.wheel
  const keys: Key[] = [
    [-2.2, 0.66, 0.34, 0.62],
    [-2.12, 0.84, 0.25, 0.7],
    [-1.85, 0.88, 0.2, 0.77],
    [-1.0, 0.893, 0.2, 0.865],
    [-0.75, 0.895, 0.2, 0.88],
    [1.2, 0.895, 0.2, 0.93],
    [1.85, 0.88, 0.22, 0.94],
    [2.13, 0.82, 0.28, 0.9],
    [2.2, 0.68, 0.36, 0.8],
  ]
  const prof: Prof = [
    [0.5, 0, 0, 't'],
    [1, 0.07, 0.025, 't'],
    [1, 0.005, 0.11, 't'],
    [1, 0.016, 0.3, 't'],
    [1, 0.036, 0.07, 'b'],
    [1, 0.09, 0, 'b'],
  ]
  const samples = max ? [-1.012, -0.988, -0.9, -0.72, -0.45, -0.15, 0.15, 0.45, 0.72, 0.9, 0.988, 1.012] : [-1.012, -0.988, -0.7, 0, 0.7, 0.988, 1.012]
  hull(s, stations(keys, wz, wy, arch, samples), prof, 0.015, max ? 1 : 0, (c, nrm) => {
    if (nrm[1] < -0.5) return { color: 0x0b0c0e, rough: 1, part: P.liner }
    if (max && nrm[1] > 0.6 && Math.abs(c[0]) < 0.72 && c[2] > -0.95 && c[2] < 1.75) return inside
    if (c[1] < 0.3) return trim
    return paint
  })
  // Greenhouse: on max it goes to the see-through layer, whose glass the material cuts out of the paint.
  const cabin: Station[] = [
    [-0.98, 0.8, 0.72, 0.9],
    [-0.22, 0.81, 0.72, 1.37],
    [0.38, 0.81, 0.72, 1.39],
    [0.47, 0.81, 0.72, 1.39],
    [1.05, 0.81, 0.72, 1.375],
    [1.82, 0.8, 0.74, 0.95],
  ]
  const roof: Surf = { ...paint, part: P.cabin }
  body(glass ?? s, cabin, max ? 24 : 12, 3, 0.13, (_c, nrm) => (nrm[1] < -0.3 ? null : roof))
  const n = max ? 32 : 14
  for (const x of [-1, 1])
    for (const z of wz) {
      wheelPhoto(s, x * look.wheel.x, z, wy, look.wheel.half * 2, n, 0xb4b8be, detail)
      archWall(s, x * 0.64, z, wy, arch, max ? 10 : 4, 0.2)
    }
  for (const x of [-0.52, 0.52]) {
    lampPhoto(s, glass, x, 0.6, -2.185, -1, 0.21, 0.062, { color: 0xfff0d2, rough: 0.15, metal: 0.6, glow: 2.4 }, max ? 16 : 8)
    lampPhoto(s, glass, x, 0.72, 2.205, 1, 0.22, 0.058, { color: 0xc8161a, rough: 0.2, metal: 0.3, glow: 1.5 }, max ? 16 : 8)
  }
  // Mirrors on the doors, just behind the A pillars.
  for (const x of [-1, 1]) {
    if (max) {
      s.add(new T.SphereGeometry(1, 12, 8).scale(0.05, 0.06, 0.11).translate(x * 0.97, 1.0, -0.66), paint)
      box(s, 0.085, 0.1, 0.012, x * 0.975, 1.0, -0.56, { color: 0x30363d, rough: 0.05, metal: 1 })
      box(s, 0.1, 0.025, 0.05, x * 0.91, 0.96, -0.68, trim)
      box(s, 0.012, 0.024, 0.15, x * 0.9, 0.807, -0.125, paint)
      box(s, 0.012, 0.024, 0.15, x * 0.9, 0.807, 0.895, paint)
    } else s.add(new T.SphereGeometry(1, 6, 4).scale(0.06, 0.055, 0.1).translate(x * 0.95, 1.0, -0.66), paint)
  }
  if (max) {
    // Interior seen through the glass: dashboard, steering wheel, seats, headliner.
    box(s, 1.44, 0.14, 0.32, 0, 0.93, -0.66, inside, 0, 0.12)
    s.add(new T.TorusGeometry(0.17, 0.018, 6, 18).rotateX(-0.35).translate(-0.38, 1.03, -0.48), { color: 0x0e0f11, rough: 0.7 })
    for (const x of [-0.38, 0.38]) {
      box(s, 0.5, 0.42, 0.11, x, 1.08, 0.08, inside, 0, -0.18)
      box(s, 0.26, 0.13, 0.09, x, 1.32, 0.14, inside, 0, -0.12)
    }
    box(s, 1.36, 0.36, 0.13, 0, 1.06, 1.0, inside, 0, -0.25)
    s.add(new T.PlaneGeometry(1.4, 1.25).rotateX(Math.PI / 2).translate(0, 1.355, 0.42), inside)
  }
  return s
}
const vanLook = (): Look => {
  const d = vanDoor
  return {
    wheel: { z: [-1.78, 1.72], y: 0.37, arch: 0.49, x: 0.875, half: 0.12 },
    sill: 0.5,
    marks: [
      // Cab doors, sliding door (right flank), rear doors, bonnet and bumper gaps.
      line('side', -1.31, 0.45, -1.31, 2.0),
      line('side', -0.56, 0.45, -0.56, 2.0),
      line('side', -1.31, 0.45, -0.56, 0.45, 0.55),
      line('right', d.z0, 0.46, d.z0, 2.06),
      line('right', d.z1, 0.46, d.z1, 2.06),
      line('right', d.z0, 2.05, d.z1, 2.05),
      line('right', d.z0, 0.46, d.z1, 0.46),
      line('left', -0.5, 0.52, -0.5, 1.98, 0.45),
      line('left', 0.82, 0.52, 0.82, 1.98, 0.45),
      line('rear', 0.0, 0.62, 0.0, 2.04, 0.8, 0.006),
      line('rear', -0.1, 2.04, 0.9, 2.04),
      line('rear', 0.9, 0.62, 0.9, 2.04),
      line('top', -0.1, -2.02, 0.88, -2.02),
      line('front', -0.1, 0.82, 0.9, 0.82, 0.5),
      // Handles, grille, a dark rubbing strip along each flank.
      rect('fill', 'side', -0.78, 1.08, -0.62, 1.11, 0.008, 0.25),
      rect('fill', 'right', d.z0 + 0.06, 1.08, d.z0 + 0.22, 1.11, 0.008, 0.25),
      rect('fill', 'rear', 0.05, 1.12, 0.2, 1.15, 0.008, 0.25),
      rect('fill', 'front', -1, 0.86, 0.58, 1.02, 0.04, 0.06),
      rect('fill', 'side', -1.3, 0.64, 1.24, 0.72, 0.01, 0.12),
      // Cab windows, windscreen, rear door windows, door window (the door's own frame), blank plates.
      quad('glass', 'side', [-1.27, 1.3, -0.62, 1.3, -0.62, 1.95, -1.3, 1.95], 0.04),
      rect('glass', 'front', -1, 1.3, 0.86, 2.02, 0.06),
      rect('glass', 'rear', 0.07, 1.38, 0.82, 1.95, 0.04),
      rect('glass', 'right', d.z0 + 0.25, 1.32, d.z1 - 0.25, 1.92, 0.05),
      rect('plate', 'front', -1, 0.6, 0.26, 0.72, 0.01),
      rect('plate', 'rear', -1, 0.5, 0.26, 0.62, 0.01),
    ],
  }
}
function vanPhoto(detail: number): Vehicle {
  const max = detail > 1
  const s: Vehicle = new Shape(true)
  const look = vanLook()
  const glass = max ? new Shape(true) : undefined
  s.look = look
  s.glass = glass
  const paint: Surf = { color: 0xd4d8db, rough: 0.36, metal: 0.2, part: P.paint }
  const cab: Surf = { ...paint, part: P.cabin }
  const trim: Surf = { color: 0x1a1b1e, rough: 0.8, part: P.trim }
  const inside: Surf = { color: 0x1f2023, rough: 0.95, part: P.inside }
  const { z: wz, y: wy, arch } = look.wheel
  const shell: Key[] = [
    [-2.58, 0.78, 0.46, 1.0],
    [-2.47, 0.95, 0.36, 1.1],
    [-2.0, 1.0, 0.34, 1.22],
    [-1.35, 1.0, 0.34, 2.1],
    [-0.55, 1.0, 0.34, 2.17],
    [2.3, 1.0, 0.34, 2.18],
    [2.56, 0.97, 0.38, 2.12],
  ]
  // Stations just inside the sliding door's edges, so the door opening can be cut out of the right flank; the
  // closed door overlaps the cut by 4 cm, so no jamb shows past its edges.
  const dk = [interp(shell, vanDoor.z0 + 0.04), interp(shell, vanDoor.z1 - 0.04)]
  const keys = [...shell, ...dk].sort((a, b) => a[0] - b[0])
  const prof: Prof = [
    [0.5, 0, 0, 't'],
    [1, 0.07, 0.03, 't'],
    [1, 0.06, 0.09, 't'],
    [1, 0, 0.42, 'f'],
    [1, 0.035, 0.1, 'b'],
    [1, 0.08, 0, 'b'],
  ]
  const samples = max ? [-1.012, -0.988, -0.9, -0.72, -0.45, -0.15, 0.15, 0.45, 0.72, 0.9, 0.988, 1.012] : [-1.012, -0.988, -0.7, 0, 0.7, 0.988, 1.012]
  const opening = (c: V3, nrm: V3) => c[0] > 0.5 && nrm[0] > 0.5 && c[2] > dk[0][0] && c[2] < dk[1][0] && c[1] > 0.44 && c[1] < 1.95
  hull(s, stations(keys, wz, wy, arch, samples), prof, 0.045, max ? 1 : 0, (c, nrm) => {
    if (opening(c, nrm)) return null
    const f: Surf = nrm[1] < -0.5 ? { color: 0x0b0c0e, rough: 1, part: P.liner } : c[1] > 1.0 ? cab : paint
    if (!glass) return f
    return f !== cab || !(nearGlass(look, c, nrm, 0.25) && c[2] < -0.4) ? f : null
  })
  if (glass) {
    // Cab quads near the windows go to the see-through layer (built again from the same rings).
    hull(glass, stations(keys, wz, wy, arch, samples), prof, 0.045, 1, (c, nrm) => (nrm[1] >= -0.5 && c[1] > 1.0 && nearGlass(look, c, nrm, 0.25) && c[2] < -0.4 ? cab : null))
  }
  const n = max ? 32 : 14
  for (const x of [-1, 1])
    for (const z of wz) {
      wheelPhoto(s, x * look.wheel.x, z, wy, look.wheel.half * 2, n, 0x6a6e74, detail)
      archWall(s, x * 0.72, z, wy, arch, max ? 10 : 4, 0.34)
    }
  for (const x of [-0.72, 0.72]) {
    lampPhoto(s, glass, x, 0.98, -2.55, -1, 0.17, 0.08, { color: 0xfff0d2, rough: 0.15, metal: 0.6, glow: 2.4 }, max ? 16 : 8)
    lampPhoto(s, glass, x * 1.25, 1.2, 2.56, 1, 0.065, 0.2, { color: 0xc8161a, rough: 0.2, metal: 0.3, glow: 1.5 }, max ? 16 : 8)
  }
  for (const x of [-1, 1]) {
    box(s, 0.07, 0.28, 0.17, x * 1.14, 1.58, -1.42, trim, -0.15 * x)
    box(s, 0.12, 0.035, 0.05, x * 1.06, 1.5, -1.4, trim)
    if (max) box(s, 0.008, 0.24, 0.14, x * 1.14, 1.58, -1.335, { color: 0x30363d, rough: 0.05, metal: 1 }, -0.15 * x)
  }
  // Door opening: the right flank is cut between the door stations (the closed door covers the hole); behind it
  // the cargo bay: floor, roof, far wall and the two jambs, lit like the outside so it reads as an open door.
  {
    // Flank rows of the hull profile at the opening: x and y of the top, middle and bottom flank points.
    const edge = (k: Key): V3[] => [
      [k[1] - 0.06, k[3] - 0.09, k[0]],
      [k[1], k[2] + (k[3] - k[2]) * 0.42, k[0]],
      [k[1] - 0.035, k[2] + 0.1, k[0]],
    ]
    const [a, b] = dk.map(edge)
    const far = -0.9
    const wall: Surf = { color: 0x4b4e52, rough: 0.85, part: P.inside }
    const bay = (rows: V3[][], toward: V3, f: Surf) => s.grid(rows, { toward, paint: () => f })
    bay([a, a.map(([, y, z]): V3 => [far, y, z])], [0, 0, 1], wall)
    bay([b, b.map(([, y, z]): V3 => [far, y, z])], [0, 0, -1], wall)
    bay([[a[0], b[0]], [[far, a[0][1], a[0][2]], [far, b[0][1], b[0][2]]]], [0, -1, 0], { ...wall, color: 0x5a5d62 })
    bay([[a[2], b[2]], [[far, a[2][1], a[2][2]], [far, b[2][1], b[2][2]]]], [0, 1, 0], { color: 0x2b2c2f, rough: 0.7, metal: 0.3, part: P.inside })
    bay([[[far, a[0][1], a[0][2]], [far, b[0][1], b[0][2]]], [[far, a[2][1], a[2][2]], [far, b[2][1], b[2][2]]]], [1, 0, 0], { ...wall, color: 0x36383c })
  }
  if (max) {
    // Cab interior behind the windows: floor, bulkhead, dashboard, seats, steering wheel, headliner.
    box(s, 1.8, 0.04, 0.9, 0, 0.62, -1.05, inside)
    box(s, 1.8, 1.4, 0.04, 0, 1.32, -0.6, inside)
    box(s, 1.8, 0.2, 0.42, 0, 1.2, -1.72, inside, 0, 0.25)
    s.add(new T.TorusGeometry(0.2, 0.02, 6, 18).rotateX(-0.6).translate(-0.5, 1.4, -1.45), { color: 0x0e0f11, rough: 0.7 })
    for (const x of [-0.5, 0.45]) {
      box(s, 0.5, 0.6, 0.12, x, 1.25, -0.72, inside, 0, -0.15)
      box(s, 0.26, 0.16, 0.1, x, 1.66, -0.68, inside)
    }
    s.add(new T.PlaneGeometry(1.95, 0.75).rotateX(Math.PI / 2).translate(0, 2.08, -0.98), inside)
  }
  return s
}
/** Sliding door for the photo tiers: a slightly bulged panel; window, gaps and handle are drawn by the material. */
function vanDoorPhoto() {
  const s = new Shape(true)
  const d = vanDoor
  const rows = Array.from({ length: 5 }, (_, i) =>
    Array.from({ length: 4 }, (_, j): V3 => {
      const y = 0.44 + (1.64 * i) / 4,
        z = d.z0 + ((d.z1 - d.z0) * j) / 3
      return [1.03 + 0.012 * Math.sin((Math.PI * i) / 4) - 0.045 * (i / 4) ** 3, y, z]
    }),
  )
  s.grid(rows, { toward: [1, 0, 0], paint: () => ({ color: 0xd4d8db, rough: 0.36, metal: 0.2, part: P.cabin }) })
  return s
}

const MARKS = 28
/** Marks one triangle can list for the material (8, packed two per float of the `marks` attribute). */
const PER_TRI = 8
/**
 * Make `build` add a `marks` attribute: for each triangle, the marks of `look` that can touch it (right part,
 * facing the mark's plane, bounding boxes overlapping), so the fragment shader loops over a few marks instead
 * of all of them. Marks are numbered from 1 and packed as a + 32 b; 0 ends the list.
 */
function withMarks<S extends Shape>(s: S, look: Look): S {
  const build = s.build.bind(s)
  s.build = () => {
    const g = build()
    const pos = g.getAttribute('position'),
      nor = g.getAttribute('normal'),
      cell = g.getAttribute('cell')
    const out = new Float32Array(pos.count * 4)
    const list = look.marks.slice(0, MARKS).map((m) => {
      const pl = planes.indexOf(m.plane)
      const pad = (m.w ?? 0.02) + 0.05
      let u0 = Infinity,
        u1 = -Infinity,
        v0 = Infinity,
        v1 = -Infinity
      for (let i = 0; i + 1 < m.pts.length; i += 2) {
        u0 = Math.min(u0, m.pts[i])
        u1 = Math.max(u1, m.pts[i])
        v0 = Math.min(v0, m.pts[i + 1])
        v1 = Math.max(v1, m.pts[i + 1])
      }
      return { pl, u0: u0 - pad, u1: u1 + pad, v0: v0 - pad, v1: v1 + pad }
    })
    let most = 0
    for (let t = 0; t < pos.count; t += 3) {
      const part = Math.round(cell.getX(t))
      if (part > 1 && part !== P.cabin) continue
      const ids: number[] = []
      for (let k = 0; k < list.length; k++) {
        const { pl, u0, u1, v0, v1 } = list[k]
        let facing = false,
          a0 = Infinity,
          a1 = -Infinity,
          b0 = Infinity,
          b1 = -Infinity
        for (let j = t; j < t + 3; j++) {
          const x = pos.getX(j),
            y = pos.getY(j),
            z = pos.getZ(j)
          const nx = nor.getX(j),
            ny = nor.getY(j),
            nz = nor.getZ(j)
          if (pl <= 2) facing ||= Math.abs(nx) > 0.15 && (pl === 0 || (pl === 1 ? x > -0.01 : x < 0.01))
          else if (pl === 3) facing ||= ny > 0.15
          else if (pl === 4) facing ||= nz < -0.15
          else facing ||= nz > 0.15
          const u = pl <= 2 ? z : Math.abs(x),
            v = pl <= 2 || pl >= 4 ? y : z
          a0 = Math.min(a0, u)
          a1 = Math.max(a1, u)
          b0 = Math.min(b0, v)
          b1 = Math.max(b1, v)
        }
        // |x| over a triangle that crosses x = 0 reaches 0.
        if (pl >= 3 && Math.min(pos.getX(t), pos.getX(t + 1), pos.getX(t + 2)) < 0 && Math.max(pos.getX(t), pos.getX(t + 1), pos.getX(t + 2)) > 0) a0 = 0
        if (facing && a0 <= u1 && a1 >= u0 && b0 <= v1 && b1 >= v0) ids.push(k + 1)
      }
      // Most marks any triangle lists (7 on the slice vehicles); past PER_TRI the rest would be dropped.
      most = Math.max(most, ids.length)
      for (let j = t; j < t + 3; j++)
        for (let q = 0; q < PER_TRI / 2; q++) out[j * 4 + q] = (ids[q * 2] ?? 0) + 32 * (ids[q * 2 + 1] ?? 0)
    }
    g.setAttribute('marks', new T.BufferAttribute(out, 4))
    g.userData.marksPerTriangle = most
    return g
  }
  return s
}
/** Street reflection helpers, shared by the vertex stage (medium) and the fragment stage (max). */
const sky = /* glsl */ `
float vmHash( float n ) { return fract( sin( n * 91.345 ) * 47453.5453 ); }
// Street reflected in paint and glass: warm horizon, blue zenith, a jagged band of buildings, dark ground.
float vmOpen( vec3 r ) {
  float az = atan( r.z, r.x ) * 6.0, a0 = floor( az );
  float roof = 0.03 + 0.17 * mix( vmHash( a0 ), vmHash( a0 + 1.0 ), smoothstep( 0.3, 0.7, fract( az ) ) );
  return smoothstep( roof - 0.07, roof + 0.07, r.y );
}
vec3 vmSky( vec3 r ) {
  vec3 sky = mix( vec3( 1.3, 1.15, 0.98 ), vec3( 0.45, 0.66, 1.05 ), smoothstep( 0.0, 0.7, r.y ) );
  vec3 town = vec3( 0.42, 0.37, 0.31 ) * ( 0.6 + 0.6 * vmHash( floor( atan( r.z, r.x ) * 6.0 ) + 3.0 ) );
  return mix( vec3( 0.12, 0.115, 0.11 ), mix( town, sky, vmOpen( r ) ), smoothstep( -0.2, 0.02, r.y ) );
}
`
const planes: Plane[] = ['side', 'right', 'left', 'top', 'front', 'rear']
const kinds: Mark['kind'][] = ['line', 'fill', 'glass', 'plate']
const glsl = /* glsl */ `
#define VM_N ${MARKS}
uniform vec4 vmA[VM_N];
uniform vec4 vmB[VM_N];
uniform vec4 vmC[VM_N];
uniform vec4 vmWheel;
uniform vec3 vmTrack;
varying vec4 vSurf;
varying vec3 vObjP;
varying vec3 vObjN;
varying vec2 vLoc;
varying float vPart;
varying vec4 vMarks;
#ifdef VM_CHEAP
varying vec4 vSky;
#endif
float vgPaint = 0.0, vgGlass = 0.0, vgAO = 1.0, vgGlow = 1.0, vgRough = -1.0, vgMetal = -1.0, vgK = 0.5;
vec3 vgTint = vec3( 0.0 );
` +
  sky +
  /* glsl */ `
float vmHash2( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
float vmNoise( vec2 p ) {
  vec2 i = floor( p ), f = fract( p );
  f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( vmHash2( i ), vmHash2( i + vec2( 1.0, 0.0 ) ), f.x ), mix( vmHash2( i + vec2( 0.0, 1.0 ) ), vmHash2( i + vec2( 1.0, 1.0 ) ), f.x ), f.y );
}
float vmSeg( vec2 p, vec2 a, vec2 b ) {
  vec2 pa = p - a, ba = b - a;
  return length( pa - ba * clamp( dot( pa, ba ) / dot( ba, ba ), 0.0, 1.0 ) );
}
float vmEdge( vec2 p, vec2 a, vec2 b ) { vec2 e = normalize( b - a ); return dot( p - a, vec2( e.y, -e.x ) ); }
// Signed distance to a convex quad (counter-clockwise), corners rounded by r: the rounded-box formula over the
// two pairs of opposite edges (no exp or log).
float vmPoly( vec2 p, vec4 a, vec4 b, float r ) {
  vec2 e = vec2( max( vmEdge( p, a.zw, b.xy ), vmEdge( p, b.zw, a.xy ) ), max( vmEdge( p, a.xy, a.zw ), vmEdge( p, b.xy, b.zw ) ) ) + r;
  return length( max( e, 0.0 ) ) + min( max( e.x, e.y ), 0.0 ) - r;
}
`
const shade = /* glsl */ `
{
  float part = floor( vPart + 0.5 );
  vec3 an = abs( vObjN );
  vgTint = diffuseColor.rgb;
  float cabin = part == 8.0 ? 1.0 : 0.0;
  float bodyish = max( step( part, 1.5 ), cabin );
  vgPaint = part == 1.0 || part == 8.0 ? 1.0 : 0.0;
  vgGlass = part == 2.0 ? 1.0 : 0.0;
  float plate = 0.0, seal = 0.0;
  // Only the marks listed for this triangle (up to 8, packed two per float as a + 32 b, numbered from 1);
  // screen derivatives are taken once, outside any branch.
  vec3 fwP = fwidth( vObjP );
  vec2 fwL = fwidth( vLoc );
  vec4 ids = floor( vMarks + 0.5 );
  // Lower body trim below the sill line (van): a level cut instead of whole hull quads.
  float low = ( part == 1.0 ? 1.0 : 0.0 ) * ( 1.0 - smoothstep( vmTrack.z - fwP.y, vmTrack.z + fwP.y, vObjP.y ) );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.0103, 0.0109, 0.0123 ), low );
  vgPaint *= 1.0 - low;
  if ( low > 0.5 ) { vgRough = 0.8; vgMetal = 0.0; }
  for ( int k = 0; k < 8; k++ ) {
    float pk = k < 2 ? ids.x : k < 4 ? ids.y : k < 6 ? ids.z : ids.w;
    float id = k == 0 || k == 2 || k == 4 || k == 6 ? mod( pk, 32.0 ) : floor( pk / 32.0 );
    if ( id < 0.5 ) break;
    int i = int( id + 0.5 ) - 1;
    vec4 c = vmC[ i ];
    int pl = int( c.x + 0.5 );
    vec2 p = vec2( abs( vObjP.x ), pl == 3 ? vObjP.z : vObjP.y );
    float on;
    if ( pl <= 2 ) {
      p = vObjP.zy;
      on = step( 0.3, an.x ) * ( pl == 1 ? step( 0.0, vObjP.x ) : pl == 2 ? step( vObjP.x, 0.0 ) : 1.0 );
    } else if ( pl == 3 ) on = step( 0.3, vObjN.y );
    else if ( pl == 4 ) on = step( vObjN.z, -0.3 );
    else on = step( 0.3, vObjN.z );
    on *= bodyish;
    float fw = max( pl <= 2 ? max( fwP.z, fwP.y ) : pl == 3 ? max( fwP.x, fwP.z ) : max( fwP.x, fwP.y ), 1e-4 );
    int kind = int( c.y + 0.5 );
    if ( kind == 0 ) {
      float d = vmSeg( p, vmA[ i ].xy, vmA[ i ].zw );
      float a = ( 1.0 - smoothstep( c.z - fw, c.z + fw, d ) ) * min( 1.0, 2.0 * c.z / fw ) * on;
      diffuseColor.rgb *= 1.0 - a * c.w;
    } else {
      float d = vmPoly( p, vmA[ i ], vmB[ i ], max( c.z, 0.004 ) );
      float a = ( 1.0 - smoothstep( -fw, fw, d ) ) * on;
      if ( kind == 1 ) {
        diffuseColor.rgb *= mix( 1.0, c.w, a );
        vgPaint *= 1.0 - a * step( c.w, 0.4 );
      } else if ( kind == 2 ) {
        vgGlass = max( vgGlass, a * vgPaint * cabin );
        seal = max( seal, ( 1.0 - smoothstep( 0.018 - fw, 0.018 + fw, d ) ) * on * ( 1.0 - a ) * step( 0.5, vgPaint ) * cabin );
      } else {
        plate = max( plate, a );
        seal = max( seal, a * smoothstep( -0.012 - fw, -0.012 + fw, d ) );
      }
    }
  }
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.7, 0.71, 0.72 ), plate );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.008 ), max( seal, vgGlass ) );
  if ( max( seal, plate ) > 0.0 ) { vgRough = 0.55; vgMetal = 0.0; }
  vgPaint *= ( 1.0 - vgGlass * bodyish ) * ( 1.0 - seal ) * ( 1.0 - plate );
  // Wheel arches: inside the arch circle the flank shows the dark liner; ambient occlusion around it and low down.
  vec2 zy = vObjP.zy;
  float dw = min( length( zy - vec2( vmWheel.x, vmWheel.z - 0.05 ) ), length( zy - vec2( vmWheel.y, vmWheel.z - 0.05 ) ) );
  float fa = max( max( fwP.z, fwP.y ), 1e-4 );
  float flank = step( 0.3, an.x ) * step( vmTrack.x - vmTrack.y - 0.03, abs( vObjP.x ) ) * bodyish;
  float outer = step( vmTrack.x - vmTrack.y - 0.03, abs( vObjP.x ) ) * bodyish;
  float inArch = outer * ( 1.0 - smoothstep( vmWheel.w - fa, vmWheel.w + fa, dw ) ) * ( 1.0 - vgGlass );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.012 ), inArch );
  vgPaint *= 1.0 - inArch;
  vgAO = mix( 0.4, 1.0, smoothstep( 0.04, 0.62, vObjP.y ) );
  vgAO *= mix( 1.0, mix( 0.45, 1.0, smoothstep( vmWheel.w, vmWheel.w + 0.18, dw ) ), flank );
  // Road dirt on the sills and lower doors.
  #ifdef VM_CHEAP
    float nz = 0.5;
  #else
    float nz = vmNoise( vObjP.zy * vec2( 7.0, 22.0 ) + vObjP.x );
  #endif
  float dirt = ( 1.0 - smoothstep( 0.18, 0.62, vObjP.y + 0.1 * ( nz - 0.5 ) ) ) * bodyish * ( 1.0 - plate ) * ( 1.0 - vgGlass );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.13, 0.11, 0.09 ), dirt * ( 0.25 + 0.3 * nz ) );
  vgPaint *= 1.0 - 0.7 * dirt;
  // Tyre: tread blocks and grooves, a soft sidewall.
  if ( part == 3.0 ) {
    float rr = length( vLoc ), ang = atan( vLoc.y, vLoc.x );
    float lx = abs( abs( vObjP.x ) - vmTrack.x ) / vmTrack.y;
    float sipe = abs( fract( ang * 9.55 ) - 0.5 );
    float tread = 1.0 - step( 0.55, an.x );
    float groove = max( 1.0 - smoothstep( 0.04, 0.08, abs( lx - 0.42 ) ), smoothstep( 0.42, 0.46, sipe ) * step( lx, 0.85 ) );
    vec3 wall = vec3( 0.028 ) * ( 0.75 + 0.5 * smoothstep( 0.72, 0.9, rr ) );
    diffuseColor.rgb = mix( wall, mix( vec3( 0.026 ), vec3( 0.008 ), groove ), tread );
    vgRough = mix( 0.78, 0.92, tread );
    vgMetal = 0.0;
  }
  // Rim: five spokes over a dark barrel with a brake disc and calliper, a hub with lug nuts; plain modes for max parts.
  if ( part == 4.0 ) {
    float mode = floor( ( vLoc.x + 5.0 ) / 10.0 );
    vec2 q = vLoc - vec2( 10.0 * mode, 0.0 );
    float rr = length( q ), ang = atan( q.y, q.x );
    vec3 metal = diffuseColor.rgb;
    float sp = cos( 5.0 * ang + 0.3 );
    float fs = max( 5.0 * ( fwL.x + fwL.y ) / max( rr, 0.05 ), 1e-3 );
    float spoke = smoothstep( -fs, fs, sp - mix( 0.25, 0.62, smoothstep( 0.2, 0.55, rr ) ) );
    float lip = smoothstep( 0.57, 0.6, rr );
    float face = max( max( spoke, lip ), 1.0 - smoothstep( 0.17, 0.19, rr ) );
    float disc = smoothstep( 0.24, 0.27, rr ) * ( 1.0 - smoothstep( 0.56, 0.6, rr ) );
    float calliper = step( 1.25, ang ) * step( ang, 1.95 ) * step( 0.36, rr ) * step( rr, 0.6 );
    vec3 behind = mix( vec3( 0.012 ), vec3( 0.09, 0.09, 0.095 ) * ( 0.8 + 0.4 * fract( rr * 31.0 ) ), disc );
    behind = mix( behind, vec3( 0.03 ), calliper );
    float nut = 1.0 - step( 0.03, min( min( length( q - 0.11 * vec2( cos( 0.93 ), sin( 0.93 ) ) ), length( q - 0.11 * vec2( cos( 2.19 ), sin( 2.19 ) ) ) ), min( length( q - 0.11 * vec2( cos( 3.44 ), sin( 3.44 ) ) ), min( length( q - 0.11 * vec2( cos( 4.7 ), sin( 4.7 ) ) ), length( q - 0.11 * vec2( cos( 5.96 ), sin( 5.96 ) ) ) ) ) ) );
    vec3 c = mix( behind, metal * ( 1.0 - 0.45 * nut ) * mix( 0.75, 1.0, lip ), face );
    float hard = face;
    if ( mode > 0.5 ) { c = metal; hard = 1.0; }
    if ( mode > 1.5 ) { c = vec3( 0.02 ); hard = 0.0; }
    if ( mode > 2.5 ) { c = behind; hard = 0.0; }
    diffuseColor.rgb = c;
    vgRough = mix( 0.7, 0.28, hard );
    vgMetal = mix( 0.3, 0.9, hard );
  }
  // Lamps: head lamps with a round core, a light strip and an amber indicator; tail lamps with a bar, indicator and reverse light.
  if ( part == 5.0 ) {
    vec2 q = vLoc;
    float tail = step( 2.0 * vgTint.g, vgTint.r );
    float core = 1.0 - smoothstep( 0.2, 0.34, length( vec2( q.x + 0.38, q.y * 1.3 ) ) );
    float strip = smoothstep( 0.4, 0.55, q.y ) * ( 1.0 - smoothstep( 0.45, 0.55, q.x ) );
    float bar = 1.0 - smoothstep( 0.25, 0.4, abs( q.y ) );
    float amber = smoothstep( 0.55, 0.62, q.x );
    float rev = 1.0 - smoothstep( -0.66, -0.6, q.x );
    vec3 head = mix( vec3( 0.55, 0.56, 0.58 ), vgTint, max( core, strip ) );
    vec3 back = mix( vgTint * 0.55, vgTint, bar );
    back = mix( back, vec3( 0.8, 0.8, 0.82 ), rev );
    diffuseColor.rgb = mix( mix( head, back, tail ), vec3( 1.0, 0.42, 0.05 ), amber );
    vgGlow = mix( mix( 0.04 + max( core, 0.75 * strip ), 0.12 + 0.9 * bar, tail ) * ( 1.0 - amber ), 0.04, amber ) * ( 1.0 - rev * tail * 0.9 );
    vgRough = 0.12;
    vgMetal = 0.7;
  }
  if ( part != 5.0 && vgGlass < 0.5 ) diffuseColor.rgb *= vgAO;
}
`
/**
 * Material of the photo-tier vehicles: PBR with per-vertex roughness, metalness and glow like `shapeMaterial`,
 * plus the marks of the look (panel gaps, handles, grille, windows with seals, blank plates), the dark wheel
 * arches, baked ambient occlusion and sill dirt, procedural tyres, rims and lamp patterns, glass that reflects
 * a street (sky over a band of buildings) and a clear coat on max. With `glass` it draws the see-through layer
 * of max: windows (and lamp lenses) blend over the interior, everything else in that layer stays opaque.
 */
export function vehicleMaterial(look: Look, tier: Tier, glass = false) {
  const base = { vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: 1.25, transparent: glass }
  const m = tier === 'max' ? new T.MeshPhysicalMaterial({ ...base, clearcoat: 0.8, clearcoatRoughness: 0.05 }) : new T.MeshStandardMaterial(base)
  const own = m as T.Material & { defines?: Record<string, string> }
  if (glass) own.defines = { ...own.defines, VM_GLASS: '' }
  // Medium: street reflections per vertex and no per-pixel noise (max keeps them per pixel).
  if (tier !== 'max') own.defines = { ...own.defines, VM_CHEAP: '' }
  const A: T.Vector4[] = [],
    B: T.Vector4[] = [],
    C: T.Vector4[] = []
  for (const mark of look.marks.slice(0, MARKS)) {
    let p = mark.pts.slice()
    if (p.length === 8) {
      let area = 0
      for (let i = 0; i < 4; i++) area += p[i * 2] * p[((i + 1) % 4) * 2 + 1] - p[((i + 1) % 4) * 2] * p[i * 2 + 1]
      if (area < 0) p = [p[6], p[7], p[4], p[5], p[2], p[3], p[0], p[1]]
    }
    A.push(new T.Vector4(p[0], p[1], p[2], p[3]))
    B.push(new T.Vector4(p[4] ?? 0, p[5] ?? 0, p[6] ?? 0, p[7] ?? 0))
    C.push(new T.Vector4(planes.indexOf(mark.plane), kinds.indexOf(mark.kind), mark.w ?? 0.02, mark.v ?? 0.1))
  }
  while (C.length < MARKS) {
    A.push(new T.Vector4())
    B.push(new T.Vector4())
    C.push(new T.Vector4(0, -1, 0, 0))
  }
  const w = look.wheel
  /** Wheel turn in radians: distance travelled over the wheel radius (0 for a parked vehicle). */
  const spin = { value: 0 }
  m.userData.spin = spin
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      vmA: { value: A },
      vmB: { value: B },
      vmC: { value: C },
      vmWheel: { value: new T.Vector4(w.z[0], w.z[1], w.y, w.arch) },
      vmTrack: { value: new T.Vector3(w.x, w.half, look.sill ?? -1) },
    })
    shader.uniforms.vmSpin = spin
    // Tyre and rim vertices (parts 3 and 4) turn about their axle: the x axis through the nearer wheel centre.
    shader.vertexShader =
      'attribute vec4 surf;\nattribute vec4 cell;\nattribute vec4 marks;\nuniform vec4 vmWheel;\nuniform float vmSpin;\nvarying vec4 vSurf;\nvarying vec3 vObjP;\nvarying vec3 vObjN;\nvarying vec2 vLoc;\nvarying float vPart;\nvarying vec4 vMarks;\n#ifdef VM_CHEAP\nvarying vec4 vSky;\n#endif\n' +
      sky +
      shader.vertexShader
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>
          vMarks = marks;
          #ifdef VM_CHEAP
            vec3 vmR = inverseTransformDirection( reflect( normalize( mvPosition.xyz ), normalize( transformedNormal ) ), viewMatrix );
            vSky = vec4( vmSky( vmR ), vmOpen( vmR ) );
          #endif`,
        )
        .replace(
          '#include <beginnormal_vertex>',
          `#include <beginnormal_vertex>
          float vmTurn = step( 2.5, cell.x ) * step( cell.x, 4.5 ) * vmSpin;
          float vmC = cos( vmTurn ), vmS = sin( vmTurn );
          float vmAxle = abs( position.z - vmWheel.x ) < abs( position.z - vmWheel.y ) ? vmWheel.x : vmWheel.y;
          objectNormal.zy = vec2( objectNormal.z * vmC - objectNormal.y * vmS, objectNormal.z * vmS + objectNormal.y * vmC );`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vec2 vmQ = vec2( transformed.z - vmAxle, transformed.y - vmWheel.z );
          transformed.zy = vec2( vmAxle, vmWheel.z ) + vec2( vmQ.x * vmC - vmQ.y * vmS, vmQ.x * vmS + vmQ.y * vmC );
          vSurf = surf;\nvObjP = transformed;\nvObjN = objectNormal;\nvLoc = uv;\nvPart = cell.x;`,
        )
    shader.fragmentShader = (glsl + shader.fragmentShader)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + shade)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vgRough >= 0.0 ? vgRough : roughnessFactor * vSurf.x;\nroughnessFactor = mix( roughnessFactor, 0.03, vgGlass );')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vgMetal >= 0.0 ? vgMetal : metalnessFactor * vSurf.y;\nmetalnessFactor *= 1.0 - vgGlass;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vgTint * vSurf.z * vgGlow * step( 4.5, vPart ) * step( vPart, 5.5 );')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= vgPaint;\n#endif')
      .replace(
        '#include <aomap_fragment>',
        `#include <aomap_fragment>
        {
          #ifdef VM_CHEAP
            float open = vSky.w;
          #else
            float open = vmOpen( inverseTransformDirection( reflect( -normalize( vViewPosition ), normal ), viewMatrix ) );
          #endif
          float street = mix( 1.0, vgAO, 0.8 ) * mix( 1.0, 0.3 + 0.7 * open, 0.85 * vgPaint );
          reflectedLight.indirectSpecular *= street;
          #ifdef USE_CLEARCOAT
            clearcoatSpecularIndirect *= street;
          #endif
        }`,
      )
      .replace(
        '#include <opaque_fragment>',
        `{
          vec3 v = normalize( vViewPosition );
          float fr = 0.1 + 0.9 * pow( 1.0 - saturate( dot( normal, v ) ), 2.2 );
          #ifdef VM_CHEAP
            vec3 refl = vSky.rgb * 0.7;
          #else
            vec3 refl = vmSky( inverseTransformDirection( reflect( -v, normal ), viewMatrix ) );
          #endif
          bool lens = floor( vPart + 0.5 ) == 2.0;
          vec3 tint = lens ? vgTint * 0.35 : vec3( 0.012, 0.014, 0.017 );
          #ifdef VM_GLASS
            float k = lens ? 0.2 : 0.42;
            float alpha = fr + ( 1.0 - fr ) * k;
            vec3 g = ( refl * fr + tint * ( 1.0 - fr ) * k ) / alpha + reflectedLight.directSpecular;
            outgoingLight = mix( outgoingLight, g, vgGlass );
            diffuseColor.a = mix( 1.0, alpha, vgGlass );
          #else
            vec3 g = mix( tint, refl, fr ) + reflectedLight.directSpecular;
            outgoingLight = mix( outgoingLight, g, vgGlass );
          #endif
        }
        #include <opaque_fragment>`,
      )
  }
  m.customProgramCacheKey = () => 'vehicle' + (glass ? '-glass' : '') + (tier === 'max' ? '' : '-cheap')
  return m
}
/** Soft footprint of a vehicle for its contact shadow: body outline, darker under the sills and each tyre. */
export function footprint(look: Look, length: number, width: number, bodyLength: number, bodyWidth: number) {
  const c = document.createElement('canvas')
  c.width = 64
  c.height = 128
  const g = c.getContext('2d')!
  const sx = 64 / width,
    sz = 128 / length
  const box = (w: number, l: number, r: number, a: number) => {
    g.fillStyle = `rgba(255,255,255,${a})`
    g.beginPath()
    g.roundRect(32 - (w / 2) * sx, 64 - (l / 2) * sz, w * sx, l * sz, r * sx)
    g.fill()
  }
  for (let k = 0; k < 10; k++) box(bodyWidth + 0.5 - k * 0.07, bodyLength + 0.5 - k * 0.07, 0.5, 0.07)
  for (const x of [-1, 1])
    for (const z of look.wheel.z)
      for (let k = 0; k < 6; k++) {
        g.fillStyle = 'rgba(255,255,255,0.16)'
        g.beginPath()
        g.ellipse(32 + x * look.wheel.x * sx, 64 + z * sz, (0.2 - k * 0.02) * sx, (0.42 - k * 0.05) * sz, 0, 0, Math.PI * 2)
        g.fill()
      }
  return new T.CanvasTexture(c)
}
