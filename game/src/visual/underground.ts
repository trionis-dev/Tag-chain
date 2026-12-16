import { length } from '../routes'
import { places, stairs } from '../places'

/** Route types below street level that `scenery` builds with its underground builder (the underpass keeps its own). */
export const undergroundKinds = ['arcade', 'underpass-turn', 'concourse']
/** Half-width of the stairs down at both ends of an underground variant (the hall can be wider). */
export function stairWidth(kind: string) {
  return Math.min(places.get(kind).walls[0], kind === 'concourse' ? 4.6 : 3.4)
}
/**
 * A standing fixture of an underground hall, in the section's own frame: x across the path, d metres into the
 * section, w across, l along, h high. Scenery only: the simulation never sees it.
 */
export interface Fixture {
  kind: 'column' | 'stall' | 'news' | 'booth' | 'bench'
  x: number
  d: number
  w: number
  l: number
  h: number
}
/** Distance of the arcade's column rows from the path centre. */
export const arcadeColumns = 4.0
/** Distance of the concourse's column rows from the path centre. */
export const concourseColumns = 4.2
/** Length of one arcade shop unit (shop front and pilaster) along the wall, and where the first one starts. */
export const shopUnit = 4
export const shopStart = stairs + 0.6
/** Spacing of the concourse's columns along the path, and the first column. */
export const concourseBay = 9
export const concourseFirst = stairs + 5
/**
 * Fixtures of a section of an underground variant: columns beside the lanes, stalls and kiosks against the walls,
 * benches. Deterministic from the section index; nothing stands in a lane or on the walkers' lines.
 */
export function undergroundFixtures(kind: string, index: number): Fixture[] {
  const list: Fixture[] = []
  const place = places.get(kind),
    w = place.walls[0],
    height = place.ceiling
  if (kind === 'arcade') {
    // Square columns on the pilasters between every second pair of shop fronts.
    for (let d = shopStart + 2 * shopUnit - 0.3; d < length - stairs - 2; d += 2 * shopUnit)
      for (const e of [-1, 1]) list.push({ kind: 'column', x: e * arcadeColumns, d, w: 0.4, l: 0.4, h: height })
    // A flower stall or a newspaper stand against the shop fronts every 16 m, on alternating sides.
    for (let k = 0, d = shopStart + shopUnit + 1.7; d < length - stairs - 4; d += 4 * shopUnit, k++) {
      const e = (index + k) % 2 ? 1 : -1
      list.push({ kind: (index + k) % 3 === 1 ? 'news' : 'stall', x: e * (w - 0.3), d, w: 0.6, l: 1.8, h: 1.3 })
    }
  }
  if (kind === 'concourse') {
    for (let d = concourseFirst; d < length - stairs - 3; d += concourseBay)
      for (const e of [-1, 1]) list.push({ kind: 'column', x: e * concourseColumns, d, w: 0.55, l: 0.55, h: height })
    // Two closed ticket-office-like booths and benches against the walls, in the side aisles.
    for (const [k, d] of [30, 66].entries()) list.push({ kind: 'booth', x: ((index + k) % 2 ? 1 : -1) * (w - 0.55), d, w: 1.0, l: 2.4, h: 2.4 })
    for (let d = stairs + 14; d < length - stairs - 6; d += 18)
      for (const e of [-1, 1]) if (Math.abs(d - 30) > 4 && Math.abs(d - 66) > 4) list.push({ kind: 'bench', x: e * (w - 0.3), d, w: 0.5, l: 1.8, h: 0.5 })
  }
  return list
}

/** Half-width of the metro station's island platform: its edges drop to the tracks (scenery and the train). */
export const stationEdge = 4.1
/**
 * A piece of the train standing at the station platform (metro slice 2), in the section's frame on the side x > 0
 * (scenery mirrors it to the chosen track): `face` a vertical rectangle along the path at x0, `roof` a slope from
 * (x0, y0) to (x1, y1) along d0..d1, `end` a rectangle across the path at d0 from x0 to x1, `box` a prop box. y is
 * metres above the platform; `glow` pieces are lit windows. Scenery only: it stands over a track, outside the platform
 * and the lanes, and the simulation never sees it. Plain body, one stripe, no lettering, number or emblem.
 */
export interface TrainPiece {
  kind: 'face' | 'roof' | 'end' | 'box'
  mat: 'body' | 'glow' | 'dark'
  x0: number
  x1: number
  d0: number
  d1: number
  y0: number
  y1: number
  tint: number
}
/** Cars of the train, their length and the gap between two cars. */
export const train = { cars: 5, car: 19, gap: 1, inner: 4.25, outer: 6.85 }
/** Triangles of a train piece: a quad is two, a prop box twelve. */
export const trainTriangles = (plan: TrainPiece[]) => plan.reduce((n, p) => n + (p.kind === 'box' ? 12 : 2), 0)
/** The standing train, car by car; lite: one box and one band of lit windows per car. */
export function trainPlan(lite: boolean): TrainPiece[] {
  const { cars, car, gap, inner: x, outer: o } = train,
    first = (length - cars * car - (cars - 1) * gap) / 2,
    list: TrainPiece[] = [],
    body = 0xb7bec6,
    add = (kind: TrainPiece['kind'], mat: TrainPiece['mat'], x0: number, x1: number, d0: number, d1: number, y0: number, y1: number, tint: number) =>
      list.push({ kind, mat, x0, x1, d0, d1, y0, y1, tint })
  for (let c = 0; c < cars; c++) {
    const d0 = first + c * (car + gap),
      d1 = d0 + car
    if (lite) {
      add('box', 'body', x, o, d0, d1, -0.55, 2.9, body)
      add('face', 'glow', x - 0.01, x - 0.01, d0 + 0.6, d1 - 0.6, 1.0, 1.9, 0xe2dcc4)
      continue
    }
    // Body side facing the platform, the roof in two slopes, both ends, the dark running gear below.
    add('face', 'body', x, x, d0, d1, -0.55, 2.75, body)
    add('roof', 'body', x, (x + o) / 2, d0, d1, 2.75, 3.0, 0xc9ced4)
    add('roof', 'body', (x + o) / 2, o, d0, d1, 3.0, 2.75, 0xc9ced4)
    for (const d of [d0, d1]) add('end', 'body', x, o, d, d, -0.55, 2.75, 0x9aa2aa)
    add('face', 'dark', x + 0.3, x + 0.3, d0 + 1, d1 - 1, -1.0, -0.55, 0x24262b)
    // One stripe along the car under the windows (an invented colour, no livery).
    add('face', 'dark', x - 0.012, x - 0.012, d0, d1, 0.55, 0.7, 0x2f7a6a)
    // Windows with depth: one dark recess along the car, the lit ceiling of the saloon as a strip in its upper part, and
    // body-coloured piers splitting each run between two doors. Four doors over it in a regular rhythm, each with a
    // dark glazed panel and the seam between its two leaves.
    add('face', 'dark', x - 0.006, x - 0.006, d0 + 0.35, d1 - 0.35, 0.98, 1.98, 0x1c2026)
    add('face', 'glow', x - 0.009, x - 0.009, d0 + 0.35, d1 - 0.35, 1.62, 1.9, 0xe6dfc6)
    for (const p of [4.7, 9.5, 14.3]) add('face', 'body', x - 0.012, x - 0.012, d0 + p - 0.13, d0 + p + 0.13, 0.95, 2.0, body)
    const doors = [2.3, 7.1, 11.9, 16.7]
    for (const p of doors) {
      add('face', 'body', x - 0.012, x - 0.012, d0 + p - 0.65, d0 + p + 0.65, 0.05, 2.15, 0x8f979f)
      add('face', 'dark', x - 0.016, x - 0.016, d0 + p - 0.52, d0 + p + 0.52, 1.05, 1.9, 0x262b32)
      add('face', 'dark', x - 0.02, x - 0.02, d0 + p - 0.02, d0 + p + 0.02, 0.05, 2.15, 0x15171b)
    }
  }
  if (!lite) {
    // Cab windscreens and headlights at both ends of the train.
    const last = first + cars * car + (cars - 1) * gap
    for (const [d, e] of [[first, -1], [last, 1]]) {
      add('end', 'dark', x + 0.2, o - 0.2, d + e * 0.01, d + e * 0.01, 1.1, 2.3, 0x1b1e24)
      for (const c of [x + 0.45, o - 0.45]) add('end', 'glow', c - 0.14, c + 0.14, d + e * 0.02, d + e * 0.02, 0.35, 0.55, 0xfff4d8)
    }
  }
  return list
}

/**
 * Medium and max: the daylight seen through the way out of an underground place (the stairs up of the underpass and
 * its variants, the top of the metro escalator up), as the opacity of a bright card standing just past the top.
 * 1 from inside the hall within `exitView` metres of the top; it fades out over the last `exitFade` metres, before the
 * runner's eye rises above street level, so the real street takes over; 0 in any other place. `l` is the runner's
 * distance into the section. View only: the simulation never reads it.
 */
export const exitView = { near: 6, fade: 4, far: 62, fadeFar: 28 }
const smooth = (t: number) => {
  const x = Math.min(1, Math.max(0, t))
  return x * x * (3 - 2 * x)
}
export function exitLight(kind: string, l: number) {
  const out = kind === 'underpass' || undergroundKinds.includes(kind) || kind === 'metro-up'
  if (!out) return 0
  const left = length - l
  return smooth((left - exitView.near) / exitView.fade) * (1 - smooth((left - exitView.far) / exitView.fadeFar))
}
/**
 * Brightness of an underground ceiling at (x, d) from its fixtures: 1 under a lamp, easing to `low` between lamps.
 * Lamps are lines across x at `xs` (or a single point row at x = 0), centred every `period` metres from `phase`, `run`
 * metres long. Baked into the ceiling's vertex colours (no shader, no texture).
 */
export function ceilingGlow(x: number, d: number, xs: number[], phase: number, period: number, run: number, low = 0.58) {
  let along = (((d - phase) % period) + period) % period
  if (along > period / 2) along -= period
  const dd = Math.max(0, Math.abs(along) - run / 2)
  let dx = Infinity
  for (const c of xs) dx = Math.min(dx, Math.abs(x - c))
  const k = Math.exp(-(dd * dd) / 2.2 - (dx * dx) / 3.2)
  return low + (1 - low) * k
}
