import * as T from 'three'
import type { City, CityStreet, Dresser, P3 } from '../city'
import { config } from '../config'
import { frame } from '../path'
import { places } from '../places'
import { joins, length, segments, type Route, type Section, type SegmentType } from '../routes'
import { Mesher, type UV } from '../skins/kit'
import { pavementKerb } from '../scenery'
import { restyle } from './restyle'
import { facadeStyles } from '../visual/facade'
import { mouth, pavementRoad, sideReach } from '../visual/joints'
import { trams } from './trams'

/**
 * Lviv: real streets, a few sections each, in one fixed round (docs/lviv/README.md has the references). Everything here
 * is drawing: rails and wires, the houses' styles, landmarks in the building line, name plates and the trams (trams.ts).
 */
export const streets: readonly (CityStreet & { styles: readonly number[]; casts: readonly number[]; heights: readonly number[]; mark?: Mark; at?: number })[] = [
  // Three-bay burgher houses round the Town Hall; the Black House is style 1.
  { id: 'rynok', name: { uk: 'Площа Ринок', en: 'Rynok Square' }, sections: 3, setts: true, tram: true, back: [14, 8.5], styles: [0, 0, 1, 0, 3], casts: [0xffe9c4, 0xf6c9a8, 0xdfe6cf, 0xf3dfe0, 0xd9e2ea, 0xffffff], heights: [16], mark: 'hall', at: 48 },
  { id: 'serbska', name: { uk: 'Вулиця Сербська', en: 'Serbska Street' }, sections: 2, setts: true, narrow: true, styles: [0, 3, 0, 2], casts: [0xf3d9a4, 0xe6b99a, 0xd8dfc8, 0xf4e8d4, 0xe2c9b8], heights: [12, 16] },
  { id: 'doroshenka', name: { uk: 'Вулиця Дорошенка', en: 'Doroshenka Street' }, sections: 3, green: true, setts: true, tram: true, styles: [2, 3, 2, 0], casts: [0xffffff, 0xf4ead2, 0xe3e8d6, 0xf0d9c2, 0xe2dfe6], heights: [16, 20, 20], mark: 'corner', at: 72 },
  { id: 'pekarska', name: { uk: 'Вулиця Пекарська', en: 'Pekarska Street' }, sections: 3, green: true, setts: true, styles: [3, 0, 3, 2], casts: [0xf7e3b5, 0xe9efe0, 0xf2d2bd, 0xffffff, 0xe4dccb], heights: [12, 16, 16], mark: 'gothic', at: 60 },
  { id: 'kalyny', name: { uk: 'Сихів, просп. Червоної Калини', en: 'Sykhiv, Chervonoi Kalyny Avenue' }, sections: 3, tram: true, panel: true, back: [15, 15], styles: [3], casts: [0xffffff], heights: [28], mark: 'nativity', at: 48 },
  { id: 'sykhivska', name: { uk: 'Вулиця Сихівська', en: 'Sykhivska Street' }, sections: 2, panel: true, back: [15, 15], styles: [3], casts: [0xffffff], heights: [28] },
  { id: 'horodotska', name: { uk: 'Вулиця Городоцька', en: 'Horodotska Street' }, sections: 3, green: true, setts: true, tram: true, styles: [3, 2, 0], casts: [0xe9dcc4, 0xf4ead2, 0xe0d2c4, 0xffffff], heights: [16, 16, 20], mark: 'olha', at: 60 },
  { id: 'svobody', name: { uk: 'Проспект Свободи', en: 'Svobody Avenue' }, sections: 3, green: true, setts: true, back: [15, 8.5], styles: [2, 3, 2], casts: [0xffffff, 0xf6edda, 0xe8e2d4, 0xf3dfc6], heights: [20], mark: 'opera', at: 48 },
  { id: 'virmenska', name: { uk: 'Вулиця Вірменська', en: 'Virmenska Street' }, sections: 2, setts: true, narrow: true, styles: [0, 3, 0], casts: [0xf3dfb4, 0xe8c9ac, 0xe6e6d8, 0xf4e6dc], heights: [12, 16], mark: 'armenian', at: 60 },
  { id: 'ruska', name: { uk: 'Вулиця Руська', en: 'Ruska Street' }, sections: 3, setts: true, tram: true, styles: [0, 2, 3], casts: [0xf6e2bd, 0xe6eadb, 0xf0cdb4, 0xffffff], heights: [16], mark: 'korniakt', at: 60 },
  { id: 'staroievreiska', name: { uk: 'Вулиця Староєврейська', en: 'Staroievreiska Street' }, sections: 2, setts: true, narrow: true, styles: [3, 0, 2], casts: [0xf0cf9c, 0xe9e2cc, 0xdcb8a0, 0xcfd8c4, 0xf2dcd0], heights: [12, 12, 16] },
]
type Mark = 'hall' | 'corner' | 'gothic' | 'nativity' | 'olha' | 'opera' | 'armenian' | 'korniakt'
/** Metres of the building line each landmark takes, in whole 12 m blocks. */
export const spans: Record<Mark, number> = { hall: 36, corner: 12, gothic: 36, nativity: 36, olha: 24, opera: 36, armenian: 12, korniakt: 24 }
const round = streets.reduce((n, s) => n + s.sections, 0)
const plan = streets.flatMap((s) => Array.from({ length: s.sections }, () => s))
/** Street of section i: the round starts on Rynok Square and repeats. */
export const streetOf = (i: number) => plan[((i % round) + round) % round]

/** Lviv has no metro and nothing that looks like one: metro runs (by place in the run) and tiled halls are streets. */
const surface = ['street', 'pavement', 'street', 'pavement', 'street']
const halls: Readonly<Record<string, string>> = { underpass: 'street', arcade: 'pavement', concourse: 'street', 'underpass-turn': 'turn' }
function levelOf(route: Route, i: number): SegmentType {
  const type = route.typeAt(i)
  if (halls[type.id]) return segments.get(halls[type.id])
  if (!type.metro) return type
  const run = route.metro(i)
  // A run of four: street, pavement, street, pavement; of five: as listed.
  return segments.get(surface[run ? run.k : 0])
}
/** The narrow old-town streets are lanes from wall to wall wherever the route runs straight on between streets (`joins`). */
function typeOf(route: Route, i: number): SegmentType {
  const type = levelOf(route, i)
  return streetOf(i).narrow && ['street', 'pavement'].includes(type.id) && !route.van(i) && [i - 1, i + 1].every((k) => joins('lane', levelOf(route, k).id)) ? segments.get('lane') : type
}
const view = (route: Route) => restyle(route, typeOf)

/**
 * The landmark's lot in section i, if it has one: side, start (metres into the section) and length. On a straight street
 * it stands on the left, where the pavement's far houses are too; at a bend on the outside, facing whoever runs into it.
 */
function lotOf(route: Route, i: number) {
  const s = streetOf(i),
    kind = route.typeAt(i).id
  if (!s.mark) return
  const span = spans[s.mark]
  if (['street', 'pavement', 'lane'].includes(kind)) return { mark: s.mark, side: -1, at: s.at!, span }
  const slot = route.at(i)
  if (kind !== 'turn' || slot.index !== i || !slot.turn) return
  const side = -slot.turn
  // The officers' van comes out of a side street there: that bend keeps its houses.
  if (slot.van?.side === side) return
  // Whole blocks round the middle of the bend.
  return { mark: s.mark, side, at: 12 * Math.round((length / 2 - span / 2) / 12), span }
}
const hash = (a: number, b: number) => {
  let h = Math.imul(a + 0x632be5ab, 0x85ebca6b) ^ Math.imul(b + 0x27d4eb2f, 0xc2b2ae35)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  return (h ^ (h >>> 13)) >>> 0
}

/** Plain plaster patch of the facade sheet (landmarks), and its strip of roof tiles. */
const plain: UV = [0.52, 0.02, 0.98, 0.1],
  tiles: UV = [0.01, 0.012, 0.49, 0.112]
const shaded = (c: number, k: number) => {
  let out = 0
  for (const s of [16, 8, 0]) out |= Math.min(255, Math.round(((c >> s) & 255) * k)) << s
  return out
}
/** Small builder over the dresser: solids with their sides lit from the afternoon sun (ahead on the left). */
function solids(k: Dresser) {
  const lit = (nx: number, nd: number) => 0.72 + 0.28 * Math.max(0, -0.75 * nx - 0.3 * nd) + 0.1 * Math.max(0, -nd)
  const uvOf = (roof: boolean): UV => (k.photo ? (roof ? tiles : plain) : [0, 0, 1, 1])
  /** A block from x0 to x1 and d0 to d1; the faces seen from the street only. */
  function block(x0: number, x1: number, d0: number, d1: number, y0: number, y1: number, tint: number) {
    const uv = uvOf(false)
    k.quad(k.wall, [x0, y0, d0], [x1, y0, d0], [x1, y1, d0], [x0, y1, d0], shaded(tint, 0.9), uv)
    k.quad(k.wall, [x1, y0, d0], [x1, y0, d1], [x1, y1, d1], [x1, y1, d0], shaded(tint, 0.74), uv)
    k.quad(k.wall, [x0, y0, d1], [x0, y0, d0], [x0, y1, d0], [x0, y1, d1], shaded(tint, 1), uv)
  }
  /** Upright solid with n sides: radius r0 at y0, r1 at y1. */
  function prism(x: number, d: number, y0: number, y1: number, r0: number, r1: number, n: number, tint: number, roof = false, turn = Math.PI / n) {
    for (let i = 0; i < n; i++) {
      const a = turn + (i * 2 * Math.PI) / n,
        b = turn + ((i + 1) * 2 * Math.PI) / n,
        m = (a + b) / 2
      // The far side is never seen.
      if (Math.sin(m) > 0.75) continue
      const p = (r: number, t: number, y: number): P3 => [x + r * Math.cos(t), y, d + r * Math.sin(t)]
      k.quad(k.wall, p(r0, a, y0), p(r0, b, y0), p(r1, b, y1), p(r1, a, y1), shaded(tint, lit(Math.cos(m), Math.sin(m))), uvOf(roof))
    }
  }
  /** Round dome of radius r from y up, h high. */
  function dome(x: number, d: number, y: number, r: number, h: number, tint: number, n = k.lite ? 6 : 10) {
    const rings = k.lite ? 3 : 5
    for (let i = 0; i < rings; i++) {
      const a = (i / rings) * (Math.PI / 2),
        b = ((i + 1) / rings) * (Math.PI / 2)
      prism(x, d, y + h * Math.sin(a), y + h * Math.sin(b), r * Math.cos(a), Math.max(0.05, r * Math.cos(b)), n, shaded(tint, 0.88 + 0.2 * (i / rings)))
    }
  }
  /** Pitched roof over a block, its ridge along the street. */
  function pitched(x0: number, x1: number, d0: number, d1: number, y: number, rise: number, tint: number) {
    const m = (x0 + x1) / 2,
      uv = uvOf(true)
    k.quad(k.wall, [x1, y, d0], [x1, y, d1], [m, y + rise, d1], [m, y + rise, d0], shaded(tint, 0.85), uv)
    k.quad(k.wall, [x0, y, d1], [x0, y, d0], [m, y + rise, d0], [m, y + rise, d1], tint, uv)
    k.quad(k.wall, [x0, y, d0], [x1, y, d0], [m, y + rise, d0], [m, y + rise, d0], shaded(tint, 0.8), uv)
  }
  /** Window (dark pane, light surround) on a wall facing the street at x (e: its side), centred at d. */
  function pane(x: number, e: number, d: number, y: number, w: number, h: number, frame: number, glass = 0x2e3a46) {
    const on = (o: number, a: number, b: number, y0: number, y1: number, tint: number) =>
      k.quad(k.paint, [x - e * o, y0, a], [x - e * o, y0, b], [x - e * o, y1, b], [x - e * o, y1, a], tint)
    on(0.06, d - w / 2 - 0.22, d + w / 2 + 0.22, y - 0.2, y + h + 0.3, frame)
    on(0.12, d - w / 2, d + w / 2, y, y + h, glass)
  }
  /** The same on a wall across the street, facing the runner, centred at x. */
  function across(x: number, d: number, y: number, w: number, h: number, frame: number, glass = 0x2e3a46) {
    k.quad(k.paint, [x - w / 2 - 0.2, y - 0.2, d - 0.03], [x + w / 2 + 0.2, y - 0.2, d - 0.03], [x + w / 2 + 0.2, y + h + 0.3, d - 0.03], [x - w / 2 - 0.2, y + h + 0.3, d - 0.03], frame)
    k.quad(k.paint, [x - w / 2, y, d - 0.06], [x + w / 2, y, d - 0.06], [x + w / 2, y + h, d - 0.06], [x - w / 2, y + h, d - 0.06], glass)
  }
  return { block, prism, dome, pitched, pane, across }
}
/**
 * Landmarks. x: the building line on side e, d: start of the lot. Towers are drawn at about six tenths of their real
 * height, so that a phone held upright still shows their tops from down the street.
 */
const marks: Record<Mark, (k: Dresser, e: number, x: number, d: number, seed: number) => void> = {
  // Town Hall: a plain classical block and its square clock tower.
  hall(k, e, x, d) {
    const { block, prism, pane, across } = solids(k),
      wall = 0xe9e2d0,
      out = x + e * 14,
      [a, b] = [Math.min(x, out), Math.max(x, out)]
    block(a, b, d, d + 36, 0, 14, wall)
    k.box(x, 14.2, d + 18, 0.8, 0.5, 36.4, 0xd8d0bc)
    k.box(x, 4.4, d + 18, 0.4, 0.3, 36.2, 0xd8d0bc)
    for (let j = 0; j < 9; j++) for (const y of k.lite ? [5.6, 9.8] : [1.2, 5.6, 9.8]) pane(x, e, d + 2 + j * 4, y, 1.3, 2.4, 0xf6f1e4)
    const cx = x + e * 6,
      cd = d + 14
    block(cx - 4, cx + 4, cd - 4, cd + 4, 14, 32, wall)
    for (const y of [17, 21.5]) {
      pane(cx + 4 * -e, e, cd, y, 1.4, 2.6, 0xf6f1e4)
      across(cx, cd - 4, y, 1.4, 2.6, 0xf6f1e4)
    }
    // Clocks on the two faces that are seen, a gallery, and the crown.
    for (const [p, q] of [[1.75, 0x2a2e36], [1.5, 0xfaf6ea]] as const) {
      const o = p > 1.6 ? 0.04 : 0.08
      k.quad(k.paint, [cx - p, 28 - p, cd - 4 - o], [cx + p, 28 - p, cd - 4 - o], [cx + p, 28 + p, cd - 4 - o], [cx - p, 28 + p, cd - 4 - o], q)
      const f = cx - e * (4 + o)
      k.quad(k.paint, [f, 28 - p, cd - p], [f, 28 - p, cd + p], [f, 28 + p, cd + p], [f, 28 + p, cd - p], q)
    }
    k.quad(k.paint, [cx - 0.1, 28, cd - 4.12], [cx + 0.1, 28, cd - 4.12], [cx + 0.06, 29.2, cd - 4.12], [cx - 0.06, 29.2, cd - 4.12], 0x1b1d22)
    k.quad(k.paint, [cx, 27.9, cd - 4.12], [cx + 0.9, 27.9, cd - 4.12], [cx + 0.9, 28.1, cd - 4.12], [cx, 28.1, cd - 4.12], 0x1b1d22)
    k.box(cx, 32.2, cd, 9.2, 0.5, 9.2, 0xd8d0bc)
    prism(cx, cd, 32.4, 36, 3.4, 3.2, 8, wall)
    prism(cx, cd, 36, 38, 3.5, 0.4, 8, 0x7f9a86)
    k.box(cx, 39.6, cd, 0.12, 3.4, 0.12, 0x3a3f45)
    k.box(cx + 0.8, 40.8, cd, 1.6, 0.45, 0.04, 0x2f7fd6)
    k.box(cx + 0.8, 40.35, cd, 1.6, 0.45, 0.04, 0xf4cf2a)
    // Neptune's fountain at the corner of the square: a round stone basin, a pillar and the figure.
    const fx = x - e * 6.4,
      fd = d - 9
    prism(fx, fd, 0.15, 0.95, 1.9, 2, 10, 0xc9c2b2)
    prism(fx, fd, 0.8, 0.82, 1.75, 1.7, 10, 0x6f9fae)
    prism(fx, fd, 0.8, 2.3, 0.45, 0.35, 6, 0xd8d2c4)
    prism(fx, fd, 2.3, 4, 0.34, 0.16, 6, 0xe6e0d2)
    k.box(fx + 0.5, 3.4, fd, 0.06, 2.6, 0.06, 0x8f8a7c)
  },
  // Secession corner house with a glazed dome (the corner of Doroshenka and its side streets).
  corner(k, e, x, d) {
    const { block, prism, dome, pane } = solids(k),
      wall = 0xe4dfc8,
      out = x + e * 10
    block(Math.min(x, out), Math.max(x, out), d, d + 12, 0, 20, wall)
    for (const y of [5.2, 9, 12.8, 16.4]) for (const o of [2, 6, 10]) pane(x, e, d + o, y, 1.4, 2.2, 0xf4f0e0)
    for (const o of [2, 6, 10]) pane(x, e, d + o, 0.6, 2.6, 2.9, 0x5a4a38)
    // Majolica between the upper windows, curved balconies with iron grilles.
    for (const o of [4, 8]) k.box(x - e * 0.05, 14, d + o, 0.08, 1.6, 0.9, 0x2f7f7a)
    for (const y of [9, 12.8]) {
      k.box(x - e * 0.5, y - 0.25, d + 6, 1, 0.16, 3.2, 0xcfc8b0)
      k.box(x - e * 0.95, y + 0.3, d + 6, 0.05, 0.9, 3.1, 0x2b3036)
    }
    prism(x + e * 2.4, d + 3, 20, 22.4, 2.8, 2.8, 8, wall)
    dome(x + e * 2.4, d + 3, 22.4, 3.1, 3.6, 0x6f9686)
    k.box(x + e * 2.4, 27, d + 3, 0.12, 2.2, 0.12, 0x3a3f45)
  },
  // Neo-Gothic palace behind its lawn (Pekarska 50): two storeys, a stepped centre, a tiled mansard.
  gothic(k, e, x, d, seed) {
    const { block, pitched, prism, pane } = solids(k),
      wall = 0xf0dfb8,
      face = x + e * 9,
      out = face + e * 10,
      [a, b] = [Math.min(face, out), Math.max(face, out)]
    k.lawn(e, Math.abs(x) + 0.2, Math.abs(face), d, d + 36)
    // Side walls of the neighbours along the garden.
    for (const at of [d, d + 36]) k.quad(k.wall, [Math.min(x, out), 0, at], [Math.max(x, out), 0, at], [Math.max(x, out), 14, at], [Math.min(x, out), 14, at], 0xcdbfa6, k.photo ? plain : undefined)
    block(a, b, d + 3, d + 33, 0, 9, wall)
    pitched(a, b, d + 3, d + 33, 9, 5.5, 0xb5583c)
    block(Math.min(face - e, out), Math.max(face - e, out), d + 13, d + 23, 0, 12, wall)
    for (const o of [13, 16.4, 19.6, 23]) prism(face - e * 0.8, d + o, 12, 14.4, 0.35, 0.05, 4, 0xe6d6b0)
    for (let j = 0; j < 8; j++) {
      const o = 5 + j * 3.7,
        w = o > 12.4 && o < 23.6 ? face - e : face
      pane(w, e, d + o, 1.2, 1.2, 2.2, 0xfaf2da)
      pane(w, e, d + o, 5.2, 1.2, 2.4, 0xfaf2da)
      // Pointed heads of the upper windows.
      k.quad(k.paint, [w - e * 0.07, 7.6, d + o - 0.6], [w - e * 0.07, 7.6, d + o + 0.6], [w - e * 0.07, 8.6, d + o], [w - e * 0.07, 8.6, d + o], 0x2e3a46)
    }
    for (const o of [5, 31]) k.tree(x + e * 4, d + o, seed, 1)
    for (let o = 1; o < 36; o += k.lite ? 5 : 2.5) k.box(x, 1, d + o, 0.08, 1.7, 0.08, 0x2b3036)
    k.box(x, 1.75, d + 18, 0.08, 0.08, 36, 0x2b3036)
    k.box(x, 0.3, d + 18, 0.3, 0.45, 36, 0xb8b0a0)
  },
  // Church of the Nativity, Sykhiv: plain red brick volumes under five gilt domes.
  nativity(k, e, x, d) {
    const { block, prism, dome } = solids(k),
      brick = 0xb4694c,
      gold = 0xf0bf3a,
      cx = x + e * 9,
      cd = d + 18
    // The paved square the church stands on.
    for (let j = 0; j < 36; j += 6) k.flat(k.pavement, Math.min(x, x + e * 20), Math.max(x, x + e * 20), d + j, d + j + 6, 0.1, 0xd8d2c8, [0, 0, 5, 2.5])
    block(cx - 8, cx + 8, cd - 8, cd + 8, 0, 11, brick)
    for (const [ax, ad] of [[0, -10], [0, 10], [-e * 9.5, 0]] as const) block(cx + ax - 4.5, cx + ax + 4.5, cd + ad - 4.5, cd + ad + 4.5, 0, 15, shaded(brick, 1.06))
    // Tall slits of glass in each arm.
    for (const [ax, ad] of [[0, -14.5], [-e * 9.5, -4.5]] as const)
      for (const o of [-1.6, 0, 1.6]) k.quad(k.paint, [cx + ax + o - 0.35, 2, cd + ad - 0.05], [cx + ax + o + 0.35, 2, cd + ad - 0.05], [cx + ax + o + 0.35, 12, cd + ad - 0.05], [cx + ax + o - 0.35, 12, cd + ad - 0.05], 0x39485a)
    for (const o of [-1.6, 0, 1.6]) k.quad(k.paint, [cx - e * 14.05, 2, cd + o - 0.35], [cx - e * 14.05, 2, cd + o + 0.35], [cx - e * 14.05, 12, cd + o + 0.35], [cx - e * 14.05, 12, cd + o - 0.35], 0x39485a)
    prism(cx, cd, 11, 19, 5, 5, 8, shaded(brick, 1.05))
    dome(cx, cd, 19, 5.3, 6.4, gold)
    k.box(cx, 27, cd, 0.16, 3.4, 0.16, gold)
    k.box(cx, 27.4, cd, 1.4, 0.16, 0.16, gold)
    for (const [ax, ad] of [[0, -10], [0, 10], [-e * 9.5, 0]] as const) {
      prism(cx + ax, cd + ad, 15, 17, 2.6, 2.6, 8, shaded(brick, 1.05))
      dome(cx + ax, cd + ad, 17, 2.9, 3.6, gold, 8)
      k.box(cx + ax, 21.6, cd + ad, 0.12, 2, 0.12, gold)
      k.box(cx + ax, 21.9, cd + ad, 0.9, 0.12, 0.12, gold)
    }
    // Bell tower at the kerb of the square.
    block(x + e * 1 - 1.4, x + e * 1 + 1.4, d - 3, d - 0.2, 0, 17, brick)
    dome(x + e * 1, d - 1.6, 17, 1.7, 2.2, gold, 8)
  },
  // Sts Olha and Elizabeth: neo-Gothic, two tall spires over the front and a taller one behind.
  olha(k, e, x, d) {
    const { block, prism, pitched, pane } = solids(k),
      stone = 0xc9b89a,
      slate = 0x55606a,
      out = x + e * 16
    block(Math.min(x, out), Math.max(x, out), d + 3, d + 21, 0, 15, stone)
    pitched(Math.min(x, out), Math.max(x, out), d + 3, d + 21, 15, 7, slate)
    for (const o of [3, 21]) {
      const cx = x + e * 2.4,
        cd = d + o
      block(cx - 2.6, cx + 2.6, cd - 2.6, cd + 2.6, 0, 24, shaded(stone, 1.04))
      for (const y of [4, 11, 18]) {
        pane(x - e * 0.2, e, cd, y, 1, 4, 0xe0d2b6)
        if (o < 10) solids(k).across(cx, cd - 2.6, y, 1, 4, 0xe0d2b6)
      }
      prism(cx, cd, 24, 38, 3, 0.1, 8, slate, true)
      for (const a of [-2.3, 2.3]) for (const b of [-2.3, 2.3]) prism(cx + a, cd + b, 24, 28, 0.45, 0.05, 4, stone)
    }
    // Portal and the rose window between the towers.
    pane(x, e, d + 12, 0.4, 3.2, 5.4, 0xe0d2b6, 0x4a3324)
    prismFace(k, x - e * 0.08, d + 12, 11, 2.3, 0xe0d2b6)
    prismFace(k, x - e * 0.12, d + 12, 11, 1.9, 0x36506e)
  },
  // Opera: arcade, tall windows between columns, a pediment with three winged figures and the green dome.
  opera(k, e, x, d) {
    const { block, prism, dome, pane } = solids(k),
      stone = 0xe8dcc2,
      green = 0x7fa58f,
      out = x + e * 16
    block(Math.min(x, out), Math.max(x, out), d + 1, d + 35, 0, 15, stone)
    const f = x - e * 1.4
    block(Math.min(f, out), Math.max(f, out), d + 9, d + 27, 0, 17, shaded(stone, 1.03))
    for (let j = 0; j < 5; j++) {
      pane(f, e, d + 11.6 + j * 3.2, 0.3, 1.7, 4.4, 0xf4ecd8, 0x4a3b2e)
      pane(f, e, d + 11.6 + j * 3.2, 6.8, 1.6, 5.6, 0xf4ecd8)
    }
    for (let j = 0; j < 6; j++) k.rod(f - e * 0.5, 9.8, d + 10 + j * 3.2, 0.7, 7.4, 0xf0e6d0)
    k.box(f - e * 0.4, 6, d + 18, 1.2, 0.5, 18.4, 0xf4ecd8)
    k.box(f - e * 0.4, 13.8, d + 18, 1.4, 0.7, 18.6, 0xf4ecd8)
    for (const o of [4, 32]) for (const y of [1, 7.4]) pane(x, e, d + o, y, 1.8, 4, 0xf4ecd8)
    k.quad(k.wall, [f - e * 0.5, 14.2, d + 9], [f - e * 0.5, 14.2, d + 27], [f - e * 0.5, 19.2, d + 18], [f - e * 0.5, 19.2, d + 18], 0xf4ecd8, k.photo ? plain : undefined)
    // The bronze figures: Glory with a palm branch in the middle, Drama and Music on the corners.
    for (const [o, y, h] of [[18, 19, 3.4], [9.6, 15, 2.6], [26.4, 15, 2.6]] as const) {
      prism(f, d + o, y, y + h, 0.5, 0.2, 6, 0x4f7a68)
      for (const w of [-1, 1]) k.quad(k.paint, [f, y + h * 0.5, d + o], [f, y + h * 0.5, d + o + w * 0.3], [f, y + h * 1.15, d + o + w * 1.5], [f, y + h * 0.95, d + o + w * 0.4], 0x5b8a76)
    }
    prism(x + e * 8, d + 18, 15, 19, 7, 6.6, 8, green, false)
    dome(x + e * 8, d + 18, 19, 6.6, 5, green)
  },
  // Armenian cathedral's bell tower: square stone tower, an octagon with four corner turrets and a spire.
  armenian(k, e, x, d) {
    const { block, prism, pane, across } = solids(k),
      stone = 0xcbb893,
      cx = x + e * 4,
      cd = d + 6
    block(cx - 4, cx + 4, cd - 4, cd + 4, 0, 17, stone)
    for (const y of [4, 10]) {
      pane(cx - e * 4, e, cd, y, 1.1, 2.6, 0xe4d6b6)
      across(cx, cd - 4, y, 1.1, 2.6, 0xe4d6b6)
    }
    k.box(cx, 17.2, cd, 8.6, 0.5, 8.6, 0xb8a684)
    prism(cx, cd, 17.4, 22, 3, 3, 8, shaded(stone, 1.05))
    prism(cx, cd, 22, 27, 3.3, 0.1, 8, 0x5f7f72, true)
    for (const a of [-3, 3]) for (const b of [-3, 3]) {
      prism(cx + a, cd + b, 17.4, 20, 0.8, 0.8, 6, stone)
      prism(cx + a, cd + b, 20, 22.4, 1, 0.05, 6, 0x5f7f72, true)
    }
    for (const [a, b] of [[d, d + 2], [d + 10, d + 12]]) k.quad(k.wall, [x, 0, a], [x, 0, b], [x, 5, b], [x, 5, a], 0xb8a684, k.photo ? plain : undefined)
  },
  // Dormition Church and the Korniakt Tower: grey stone, tiers of arches walled up in brick, a baroque helmet with four corner pyramids.
  korniakt(k, e, x, d) {
    const { block, prism, dome, pane, across } = solids(k),
      stone = 0xa79c8a,
      brick = 0xa8553c,
      green = 0x4d8f68,
      cx = x + e * 4.2,
      cd = d + 5
    let y = 0
    for (const h of [9, 7, 6.5, 6]) {
      block(cx - 4, cx + 4, cd - 4, cd + 4, y, y + h, shaded(stone, 1 + y * 0.004))
      for (const o of [-2, 0, 2]) {
        pane(cx - e * 4, e, cd + o, y + 1.4, 0.9, h - 3, 0xbdb19a, o ? brick : 0x3a3630)
        if (!k.lite) across(cx + o, cd - 4, y + 1.4, 0.9, h - 3, 0xbdb19a, o ? brick : 0x3a3630)
      }
      y += h
      k.box(cx, y, cd, 8.7, 0.45, 8.7, 0xc2b59c)
    }
    for (const a of [-3.4, 3.4]) for (const b of [-3.4, 3.4]) prism(cx + a, cd + b, y, y + 3.2, 0.6, 0.05, 4, 0xc2b59c)
    dome(cx, cd, y, 3.4, 3, green)
    prism(cx, cd, y + 2.8, y + 5, 1.2, 1.1, 8, 0xc2b59c)
    prism(cx, cd, y + 5, y + 9.5, 1.5, 0.05, 8, green)
    // The church beside it: pilasters and tall arches, three domes along the ridge.
    const out = x + e * 12
    block(Math.min(x, out), Math.max(x, out), d + 9.4, d + 24, 0, 11, shaded(stone, 1.08))
    for (const o of [12, 16.5, 21]) {
      pane(x, e, d + o, 2.4, 1.6, 6, 0xe4d6b6)
      prism(x + e * 5, d + o, 11, 13, 1.7, 1.7, 8, 0xd9caa8)
      dome(x + e * 5, d + o, 13, 1.9, 2.4, green, 8)
    }
    k.box(x, 11.2, d + 16.7, 0.7, 0.5, 14.8, 0xd9caa8)
  },
}
/** An upright disc (eight sides) facing the street. */
function prismFace(k: Dresser, x: number, d: number, y: number, r: number, tint: number) {
  for (let i = 0; i < 8; i += 2) {
    const p = (j: number): P3 => [x, y + r * Math.sin((j * Math.PI) / 4), d + r * Math.cos((j * Math.PI) / 4)]
    k.quad(k.paint, [x, y, d], p(i), p(i + 1), p(i + 2), tint)
  }
}

/** Track centres on a street and half the metre gauge. */
export const tracks = [-1.75, 1.75],
  gauge = 0.5
/** A point of a track: x from the path centre, metres into the section. */
type Spot = readonly [x: number, d: number]
/** Tracks of a section as lines of points, and where a track simply ends (metres into the section). */
export interface Tracks {
  lines: Spot[][]
  stops: number[]
}
/** Last metres of a street on which its tracks already lean over to a side street, and where a track ends before a joint without one. */
const lean = 6,
  stop = 2
const onRoad = ['street', 'turn', 'crossing']
/**
 * Whether the tracks run down the middle of section i. A tram street has them on all of its road or on none of it: a yard, a
 * park or a fork in its middle would cut them in two. The road beside a pavement has tracks of its own (`tracksOf`).
 */
export function railed(route: Route, i: number) {
  const street = streetOf(i)
  if (i < 0 || !street.tram || !onRoad.includes(route.typeAt(i).id)) return false
  let from = i
  while (from > 0 && streetOf(from - 1) === street) from--
  const open: number[] = []
  for (let k = from; streetOf(k) === street; k++) if (route.typeAt(k).id === 'pavement' || onRoad.includes(route.typeAt(k).id)) open.push(k)
  return open.length > 1 && open[open.length - 1] - open[0] === open.length - 1
}
/** Quarter of an ellipse from (x0, d0), along the road, to (x1, d1), across it. */
const bend = (x0: number, d0: number, x1: number, d1: number, n: number): Spot[] =>
  Array.from({ length: n + 1 }, (_, k) => [x1 + (x0 - x1) * Math.cos((k * Math.PI) / 2 / n), d0 + (d1 - d0) * Math.sin((k * Math.PI) / 2 / n)] as const)
/**
 * The tracks of section i. On the road beside a pavement they turn into the side streets at both ends, as the trams do
 * (visual/joints.ts `roadCar`), and the tracks of a street before or after it leave through the same side street.
 */
export function tracksOf(route: Route, i: number, fine = 16): Tracks {
  const kind = route.typeAt(i).id,
    lines: Spot[][] = [],
    stops: number[] = []
  if (railed(route, i)) {
    const [from, to] = [i - 1, i + 1].map((k) => {
      if (k < 0 || railed(route, k)) return 0
      if (route.typeAt(k).id === 'pavement') return lean
      stops.push(k < i ? stop : length - stop)
      return stop
    })
    for (const x of tracks) lines.push([[x, from], [x, length - to]])
  }
  if (kind !== 'pavement') return { lines, stops }
  const own = !!streetOf(i).tram,
    ends = [railed(route, i - 1), railed(route, i + 1)]
  for (const [r, x] of pavementRoad.entries()) {
    // Distance of this track's side street from either end of the section, and its corner.
    const across = mouth.centre + (r ? 2 : -2),
      corner = 3
    for (const [e, met] of ends.entries()) {
      const at = (l: Spot[]) => (e ? l.map(([a, d]) => [a, length - d] as const) : l)
      if (own || met) lines.push(at([[x - corner, across], [-sideReach, across]]))
      if (own) lines.push(at(bend(x, across + corner, x - corner, across, fine / 4)))
      if (met) lines.push(at(bend(tracks[r ? 1 : 0], -lean, x - corner, across, fine)))
    }
    if (own) lines.push([[x, across + corner], [x, length - across - corner]])
  }
  return { lines, stops }
}
function rails(k: Dresser, route: Route, i: number, start: number) {
  const kind = route.typeAt(i).id,
    { lines, stops } = tracksOf(route, i, k.lite ? 8 : 16),
    kerb = places.get('pavement').level,
    // The pavement and the footway across its road's end are higher than the road.
    level = ([x, d]: Spot) => (kind === 'pavement' && d >= 0 && d <= length && (x > pavementKerb || Math.min(d, length - d) < mouth.centre - mouth.half) ? kerb : 0),
    // Straight pieces need no more corners than the road's bend asks for.
    piece = kind === 'turn' ? 3 : 12
  for (const line of lines)
    for (let n = 1; n < line.length; n++) {
      const [a, b] = [line[n - 1], line[n]],
        along = a[0] === b[0],
        parts = along ? Math.ceil(Math.abs(b[1] - a[1]) / piece) : 1,
        // Across each end of the piece: square to the curve there, so that the pieces meet.
        square = (m: number) => {
          const p = line[Math.max(0, m - 1)],
            q = line[Math.min(line.length - 1, m + 1)],
            l = Math.hypot(q[0] - p[0], q[1] - p[1])
          return [(q[1] - p[1]) / l, (p[0] - q[0]) / l] as const
        }
      const u = square(n - 1),
        v = square(n)
      for (let part = 0; part < parts; part++) {
        const p = (t: number): Spot => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
          [f, g] = [p(part / parts), p((part + 1) / parts)],
          y = Math.max(level(f), level(g))
        const strip = (from: number, to: number, h: number, tint: number) => {
          const at = (s: Spot, w: readonly [number, number], o: number): P3 => [s[0] + w[0] * o, h, start + s[1] + w[1] * o]
          k.quad(k.paint, at(f, u, from), at(f, u, to), at(g, v, to), at(g, v, from), tint)
        }
        for (const s of [-gauge, gauge]) {
          strip(s - 0.08, s + 0.08, y + 0.012, 0x3a3834)
          strip(s - 0.035, s + 0.035, y + 0.016, 0xb4b8ba)
        }
        // The contact wire over it.
        if (!k.lite) strip(-0.02, 0.02, 5.7, 0x2a2c30)
      }
    }
  // Where the tracks end: a band of pale stone across the road that they run up to.
  for (const d of stops) k.flat(k.paint, -tracks[1] - 1, tracks[1] + 1, start + d - 0.3, start + d + 0.3, 0.02, 0xcfc8ba)
  if (k.lite || !lines.length) return
  // Span wires across the street between the houses every 24 m, and one that holds the wires where they end.
  const span = (d: number) => k.box(kind === 'pavement' ? -10 : 0, 5.85, start + d, kind === 'pavement' ? 14 : 17, 0.03, 0.03, 0x2a2c30)
  if (kind !== 'pavement' || streetOf(i).tram) for (let j = 12; j < length; j += 24) span(j)
  for (const d of stops) span(d)
}

/** Name plates: one canvas with every street's name, a mesh of its own (`live`). */
const plate = { w: 512, h: 64, wide: 2.2, high: 0.275 }
const plateY = 3.55
function plates(route: Route) {
  const canvas = document.createElement('canvas')
  canvas.width = plate.w
  canvas.height = plate.h * 16
  const g = canvas.getContext('2d')
  if (g)
    streets.forEach((s, n) => {
      g.fillStyle = '#17386f'
      g.fillRect(0, n * plate.h, plate.w, plate.h)
      g.strokeStyle = '#f4f6fa'
      g.lineWidth = 3
      g.strokeRect(5, n * plate.h + 5, plate.w - 10, plate.h - 10)
      g.fillStyle = '#f4f6fa'
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      const text = (s.id === 'kalyny' ? 'Просп. Червоної Калини' : s.name.uk).toUpperCase()
      let size = 34
      do g.font = `bold ${size--}px Arial, sans-serif`
      while (g.measureText(text).width > plate.w - 40)
      g.fillText(text, plate.w / 2, (n + 0.52) * plate.h)
    })
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const mesh = new T.Mesh(new T.BufferGeometry(), new T.MeshBasicMaterial({ map, side: T.DoubleSide }))
  mesh.frustumCulled = false
  let key = ''
  return {
    mesh,
    update(z: number) {
      const center = Math.floor(Math.max(0, z) / length),
        // The path frame changes with the section and with the bend in force.
        path = frame(route, z),
        far = path(0, (center + 2) * length),
        next = `${center} ${far.x.toFixed(1)} ${far.z.toFixed(1)}`
      if (next === key) return
      key = next
      const m = new Mesher()
      for (const i of [center, center + 1]) {
        const kind = route.typeAt(i).id,
          n = streets.indexOf(streetOf(i))
        if (!['street', 'turn', 'crossing', 'pavement', 'lane'].includes(kind)) continue
        // Plates jut out over the pavement, so the runner reads them head on; on the right, at the first houses.
        const x = kind === 'pavement' || kind === 'lane' ? 4.2 : 7.1
        for (const j of [9, 57]) {
          if (kind === 'turn' && j > 20) continue
          const a = path(x - plate.wide / 2, i * length + j),
            b = path(x + plate.wide / 2, i * length + j),
            y = plateY + (kind === 'pavement' ? 0.6 : 0)
          m.quad([a.x, y, a.z], [b.x, y, b.z], [b.x, y + plate.high, b.z], [a.x, y + plate.high, a.z], [0, 1 - (n + 1) / 16, 1, 1 - n / 16])
        }
      }
      mesh.geometry.dispose()
      mesh.geometry = m.build()
    },
    dispose() {
      mesh.geometry.dispose()
      mesh.material.dispose()
      map.dispose()
    },
  }
}

/** Building line of a narrow street. */
const laneWall = places.get('lane').walls[0]
/**
 * A narrow old-town street: setts from wall to wall with a gutter of flat stones, a stone strip along the houses, lanterns on
 * brackets, shop boards over the way, café tables and strings of lights (all of it over head height or outside the lanes).
 */
function lane(k: Dresser, route: Route, index: number, start: number) {
  const strip = 3.75
  for (let j = 0; j < length; j += 3) {
    const d = start + j
    k.flat(k.ground, -strip, strip, d, d + 3, 0, k.photo ? 0xffffff : 0x6a6764, [0, 0, 1.35, 1])
    for (const e of [-1, 1]) {
      k.flat(k.pavement, Math.min(e * strip, e * (laneWall + 0.6)), Math.max(e * strip, e * (laneWall + 0.6)), d, d + 3, 0.06, k.photo ? 0xd9d2c6 : 0xb9b2a4, [0, 0, 0.7, 1])
      k.flat(k.paint, e * strip - 0.12, e * strip + 0.12, d, d + 3, 0.065, 0x8b857b)
      // Lane edges: a row of pale stones, two in three.
      if (j % 6 === 0) k.flat(k.paint, e * 0.85 - 0.05, e * 0.85 + 0.05, d, d + 3, 0.03, 0xe6dfd0)
    }
  }
  // The strips lie a little higher than the road before them: their front edge is closed.
  for (const e of [-1, 1]) {
    const l = Math.min(e * (strip - 0.12), e * (laneWall + 0.6)),
      r = Math.max(e * (strip - 0.12), e * (laneWall + 0.6))
    k.quad(k.paint, [l, -0.05, start], [r, -0.05, start], [r, 0.065, start], [l, 0.065, start], 0x8b857b)
  }
  for (const e of [-1, 1])
    for (let j = 0; j < length; j += 12) {
      const d = start + j,
        roll = hash(index * 32 + j / 12, e + 40)
      if (!lviv.lot(route, index, e, j)) k.facade(e * laneWall, d, 12, 14, j, !k.lite && roll % 3 === 0)
      // A lantern on its bracket at every other house, left and right in turn.
      if ((j / 12 + (e > 0 ? 1 : 0)) % 2 === 0) {
        k.box(e * (laneWall - 0.45), 3.75, d + 6, 0.9, 0.06, 0.06, 0x23262a)
        k.box(e * (laneWall - 0.85), 3.42, d + 6, 0.3, 0.46, 0.3, 0xffe2a0)
        k.box(e * (laneWall - 0.85), 3.69, d + 6, 0.4, 0.07, 0.4, 0x23262a)
      } else {
        // A board on an iron arm, plain colours, no lettering.
        k.box(e * (laneWall - 0.5), 3.5, d + 3, 1, 0.05, 0.05, 0x23262a)
        k.box(e * (laneWall - 0.6), 3.08, d + 3, 0.7, 0.62, 0.07, [0x7a2f2a, 0x2f5a48, 0x2f466e, 0x8a6426][roll % 4])
      }
      // A café table with two chairs against the wall.
      if (roll % 5 < 2) {
        const x = e * (laneWall - 0.5)
        k.rod(x, 0.42, d + 9, 0.09, 0.74, 0x3a3230)
        k.box(x, 0.8, d + 9, 0.62, 0.05, 0.62, 0xb08a5a)
        for (const t of [-1, 1]) {
          k.box(x, 0.5, d + 9 + t * 0.68, 0.4, 0.06, 0.4, 0x6a4a34)
          k.box(x, 0.78, d + 9 + t * 0.88, 0.4, 0.5, 0.05, 0x6a4a34)
        }
      }
    }
  // Strings of lights across the street.
  for (let j = 18; j < length; j += 36) {
    const n = 8
    for (let i = 0; i < n; i++) {
      const at = (t: number): P3 => [-laneWall + 2 * laneWall * t, 6.4 - 1.1 * Math.sin(Math.PI * t), start + j]
      const a = at(i / n),
        b = at((i + 1) / n)
      k.quad(k.paint, a, b, [b[0], b[1] + 0.04, b[2]], [a[0], a[1] + 0.04, a[2]], 0x2a2c30)
      if (i) k.box(a[0], a[1] - 0.1, a[2], 0.13, 0.16, 0.13, 0xffe9a8)
    }
  }
}

/** Lviv's streets for the scenery (see `City`). */
export const lviv: City = {
  view,
  street: streetOf,
  line(route, i, e, line) {
    const s = streetOf(i)
    return s.back && route.typeAt(i).id === 'street' ? s.back[e < 0 ? 0 : 1] : line
  },
  lot(route, i, e, j) {
    const l = lotOf(route, i)
    return !!l && l.side === e && j >= l.at && j < l.at + l.span
  },
  house(look, i, block, h) {
    const s = streetOf(i),
      roll = hash(block, i)
    // A neighbour never repeats the colour: the cast walks on from house to house.
    const at = (block >> 1) * 7 + (block & 1) * 3
    if (look) {
      const style = s.styles[roll % s.styles.length],
        [u0, v] = facadeStyles[style]
      look = { ...look, style, u0, v, cast: style === 1 ? 0xffffff : s.casts[at % s.casts.length] }
    }
    return { look, h: h > 0 ? s.heights[(roll >>> 8) % s.heights.length] : h }
  },
  dress(k, route, s, start) {
    const street = streetOf(s.index),
      kind = s.type.id
    rails(k, route, s.index, start)
    if (kind === 'lane') lane(k, route, s.index, start)
    if (kind === 'street' && street.back)
      for (const e of [-1, 1]) {
        const line = street.back[e < 0 ? 0 : 1]
        if (line < 9) continue
        if (street.id === 'rynok') {
          // The square's own paving up to the Town Hall.
          for (let j = 0; j < length; j += 6) k.flat(k.pavement, e * 8.6, e * line, start + j, start + j + 6, 0.15, k.photo ? 0xe6e0d4 : 0xc2baa8, [0, 0, 5, 2.5])
          // Café umbrellas on the square.
          for (const j of [12, 18, 90, 96]) {
            k.rod(e * 11, 1.3, start + j, 0.08, 2.6, 0x5a4a3a)
            solids(k).prism(e * 11, start + j, 2.4, 3.1, 1.7, 0.05, 6, j % 12 ? 0xe8dfc8 : 0xb8483a)
          }
        } else {
          k.lawn(e, 8.6, line, start, start + length)
          for (let j = 6; j < length; j += street.id === 'svobody' ? 9 : 12) if (!(e < 0 && street.mark && j > street.at! - 12 && j < street.at! + spans[street.mark])) k.tree(e * 11.2, start + j, route.seed, 1)
        }
      }
    const lot = lotOf(route, s.index)
    if (lot) {
      const x = kind === 'pavement' ? places.get('pavement').walls[0] : kind === 'street' ? (street.back?.[0] ?? 8.5) : kind === 'lane' ? laneWall : 8.5
      if (lot.side < 0) k.shade(-x, start + lot.at, lot.span, 14)
      if (kind === 'turn') {
        // Built straight across the outside of the bend; a plain wall each side meets the houses that follow the arc.
        const mid = start + lot.at + lot.span / 2,
          r = config.route.arc / (Math.PI / 2),
          a = lot.span / 2 / r,
          out = (r + x) * Math.sin(a) + 0.1,
          near = (r + x) * Math.cos(a) - r
        k.straight(mid)
        // Paving from the footway of the bend up to the straight front.
        for (let j = -1; j < 1; j += 0.25) k.flat(k.pavement, Math.min(lot.side * near, lot.side * (x + 12)), Math.max(lot.side * near, lot.side * (x + 12)), mid + j * out, mid + (j + 0.25) * out, 0.1, 0xe0dace, [0, 0, 5, 2.5])
        for (const s of [-1, 1]) k.quad(k.wall, [lot.side * x, 0, mid + (s * lot.span) / 2], [lot.side * near, 0, mid + s * out], [lot.side * near, 14, mid + s * out], [lot.side * x, 14, mid + (s * lot.span) / 2], 0xd8cbb2, k.photo ? plain : undefined)
      }
      marks[lot.mark](k, lot.side, lot.side * x, start + lot.at, route.seed)
      k.straight(undefined)
    }
  },
  live(scene, route, tier) {
    const rail = trams(route, (i) => !!streetOf(i).tram, tier),
      parts = [plates(route), rail]
    for (const p of parts) scene.add(p.mesh)
    return {
      update(z, time) {
        for (const p of parts) p.update(z, time)
      },
      attach(tiles) {
        if (tier !== 'lite') for (const m of rail.mesh.children) tiles.attach((m as T.InstancedMesh).material as T.Material, 'actor')
      },
      dispose() {
        for (const p of parts) p.dispose()
      },
    }
  },
}
