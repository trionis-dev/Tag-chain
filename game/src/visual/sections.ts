// Scenery that only a run meets, loaded with one: the fork (docs/fork) and Kyiv's bridge (docs/city-sections).
import type * as T from 'three'
import { alley, parted } from '../fork'
import { width } from '../path'
import { plainStart, restyle } from '../cities/restyle'
import { joins, length, sample, segments, type Route } from '../routes'
import type { Mesher, UV } from '../skins/kit'
import type { streetTiles } from './tiles'
import { treeSeed } from './trees'

export { alive, react, startle } from './alive'

type V = [number, number, number]

/** What the street builder (scenery.ts) lends to a section: its brushes work in path coordinates. */
export interface Kit {
  route: Route
  lite: boolean
  mesh(mat: T.Material): Mesher
  point(x: number, y: number, d: number): V
  flat(mat: T.Material, l: number, r: number, d0: number, d1: number, y: number, tint: number, uv?: UV): void
  side(mat: T.Material, x: number, d0: number, d1: number, y0: number, y1: number, tint: number, uv?: UV): void
  tiled(mat: T.Material, l: number, r: number, d0: number, d1: number, y: number, size: number, n: number): void
  box(x: number, y: number, d: number, w: number, h: number, l: number, tint: number, tilt?: number): void
  rod(x: number, y: number, d: number, w: number, h: number, tint: number): void
  lens(x: number, y: number, d: number): void
  tree(x: number, d: number, seed: number, scale: number, lamps: readonly (readonly [number, number])[], outward: number): void
  cell(n: number, rx?: number, ry?: number): UV
  baked?: Pick<ReturnType<typeof streetTiles>, 'canopy' | 'streetLamp'>
  bench?: (x: number, d: number, facing: number) => void
  paint: T.Material
  road: T.Material
  pavement: T.Material
}

/**
 * A park whose alley parts in two (`fork.ts`): the shortcut in asphalt, the long way in pale paving, an island with clipped
 * hedges and trees between them, coloured boards over the entry and arrows on the ground that say which is which.
 */
export function parting(kit: Kit, start: number, sheet?: T.Material) {
  const { route, lite, mesh, point, flat, side, tiled, box, rod, lens, tree, cell, baked, bench, paint, road, pavement } = kit
  const half = 3.9,
    end = start + length,
    short = route.shortcut(start),
    asphalt = 0xe8542c,
    green = 0x2f9a55,
    lanes = segments.get('fork').width
  /** Quad between two lines that swing along the path: x from `l` to `r` at the near and the far end. */
  const sweep = (mat: T.Material, l0: number, r0: number, l1: number, r1: number, d0: number, d1: number, y: number, tint: number, uv: UV = [0, 0, 1, 1]) =>
    mesh(mat).quad(point(l0, y, d0), point(r0, y, d0), point(r1, y, d1), point(l1, y, d1), uv, tint)
  const upright = (mat: T.Material, x0: number, x1: number, d0: number, d1: number, y: number, tint: number, uv: UV = [0, 0, 1, 1]) =>
    mesh(mat).quad(point(x0, 0, d0), point(x1, 0, d1), point(x1, y, d1), point(x0, y, d0), uv, tint)
  // Lawn a little below the alleys, the tall hedge at the back.
  for (const e of [-1, 1]) {
    if (sheet) {
      tiled(sheet, 0, e * 13, start, end, -0.03, 2.6, 2)
      tiled(sheet, e * 13, e * 32, start, end, -0.03, 4.9, 3)
      for (let j = 0; j < length; j += 3) side(sheet, e * 32, start + j, start + j + 3, 0, 3, 0xffffff, cell(9))
    } else {
      flat(paint, 0, e * 32, start, end, -0.03, 0x6f9a4c)
      side(paint, e * 32, start, end, 0, 3, 0x3e6a34)
    }
  }
  const step = 2
  for (let j = 0; j < length; j += step) {
    const d0 = start + j,
      d1 = d0 + step,
      a = alley * parted(j),
      b = alley * parted(j + step)
    for (const e of [-1, 1]) {
      const fast = e === short,
        mat = sheet ? (fast ? road : pavement) : paint,
        tint = sheet ? (fast ? 0xffffff : 0xfff6e4) : fast ? 0x59606b : 0xd9c49a
      // Where the two still overlap, each side draws its own half.
      const l0 = Math.max(0, a - half),
        l1 = Math.max(0, b - half)
      sweep(mat, e * l0, e * (a + half), e * l1, e * (b + half), d0, d1, 0, tint, [0, 0, 1.6, step / 3])
      if (j % 4 === 0)
        for (const k of [-1.5, 1.5]) {
          const x0 = a + k * lanes,
            x1 = b + k * lanes
          if (x0 > 0) sweep(paint, e * x0 - 0.045, e * x0 + 0.045, e * x1 - 0.045, e * x1 + 0.045, d0, d1, 0.025, 0xf4eee2)
        }
      // Kerbstone rims, and the clipped hedge of the island.
      upright(paint, e * (a + half), e * (b + half), d0, d1, 0.1, 0xd8d2c8)
      if (a - half < 0.9 || b - half < 0.9) continue
      upright(paint, e * (a - half), e * (b - half), d0, d1, 0.1, 0xd8d2c8)
      const h0 = a - half - 0.35,
        h1 = b - half - 0.35
      upright(sheet ?? paint, e * h0, e * h1, d0, d1, 0.95, sheet ? 0xffffff : 0x3f6a34, sheet ? cell(9, 1, 0.4) : undefined)
      sweep(sheet ?? paint, e * (h0 - 0.6), e * h0, e * (h1 - 0.6), e * h1, d0, d1, 0.95, sheet ? 0xe4eedc : 0x4f7a3a, sheet ? cell(9, 1, 0.25) : undefined)
    }
  }
  // Trees on the island and outside, lamps and benches along the outer edges.
  const lamps: [number, number][] = []
  for (const e of [-1, 1]) for (let j = 18; j < 96; j += 24) lamps.push([e * 12, start + j])
  const plant = (x: number, d: number, scale: number) => {
    if (lite) {
      box(x, 1.4, d, 0.3, 2.8, 0.3, 0x4a3a2c)
      return box(x, 3.9, d, 2.4 * scale, 2.4, 2.4 * scale, 0x4f7a3a)
    }
    baked?.canopy(x, d, 4.4, 1.8)
    tree(x, d, treeSeed(route.seed, x, d), scale, lamps, Math.sign(x))
  }
  for (let j = 30; j < 84; j += 12) plant(j % 24 === 6 ? 0.4 : -0.4, start + j, 0.8)
  for (const e of [-1, 1]) {
    for (let j = 3; j < length; j += 12) plant(e * (15.4 + (j % 24) / 12), start + j, 0.95)
    if (!lite) for (let j = 9; j < length; j += 24) plant(e * 22, start + j, 1.05)
    for (let j = 30; j < 90; j += 24) {
      if (sheet && bench) bench(e * 12.1, start + j, e)
      else {
        box(e * 12.1, 0.45, start + j, 0.6, 0.12, 1.8, 0x7a5a3c)
        box(e * 12.4, 0.75, start + j, 0.1, 0.5, 1.8, 0x7a5a3c)
      }
    }
    // Pillars at both ends, with railings.
    for (const d of [start + 1, end - 1]) {
      box(e * 5.6, 2.2, d, 0.7, 4.4, 0.7, 0x9a958a)
      box(e * 10, 0.7, d, 8, 1.4, 0.12, 0x2a3a2a)
    }
  }
  for (const [x, d] of lite ? [] : lamps) {
    baked?.streetLamp(x, d)
    rod(x, 2.0, d, 0.1, 4.0, 0x2f3a30)
    box(x, 4.12, d, 0.26, 0.3, 0.26, 0x2f3a30)
    box(x, 4.1, d, 0.28, 0.2, 0.28, 0xffedb5)
    lens(x, 4.1, d)
    box(x, 4.31, d, 0.34, 0.06, 0.34, 0x2f3a30)
  }
  // The boards over the entry, close enough to the middle for a phone held upright: an officer and chevrons, or bundles.
  const board = start + 0.95
  box(0, 4.55, start + 1, 11.2, 0.16, 0.16, 0x23282a)
  for (const e of [-1, 1]) {
    const fast = e === short,
      x = e * 1.92
    box(x, 3.72, board, 3.7, 1.5, 0.1, 0xf4f4f0)
    box(x, 3.72, board - 0.07, 3.5, 1.3, 0.06, fast ? asphalt : green)
    if (fast) {
      // Two chevrons that point to the shortcut, and the officer who waits there: shoulders, face, cap with its peak.
      for (const k of [0, 1])
        for (const t of [-1, 1]) box(x + e * (0.45 + k * 0.7), 3.72 + t * 0.21, board - 0.13, 0.62, 0.2, 0.04, 0xffffff, t * e * -0.75)
      const o = x - e * 0.85
      box(o, 3.31, board - 0.13, 1.1, 0.44, 0.04, 0x23282a)
      box(o, 3.71, board - 0.13, 0.48, 0.42, 0.04, 0xf2cfae)
      box(o, 4.06, board - 0.14, 0.74, 0.3, 0.04, 0x23282a)
      box(o, 3.92, board - 0.15, 0.6, 0.07, 0.04, 0xffffff)
    } else
      for (const dx of [-0.82, 0.82]) {
        box(x + dx, 3.72, board - 0.13, 1.44, 0.84, 0.04, 0xd8f0c8)
        box(x + dx, 3.72, board - 0.16, 0.38, 0.38, 0.04, 0x1f6a3c, Math.PI / 4)
      }
  }
  // Arrows on each lane, in the colour of the alley it leads to: the middle lane goes the long way. They begin before the entry.
  for (const k of [-1, 0, 1]) {
    const e = k || -short,
      tint = e === short ? asphalt : green
    for (const j of [-13, -9, -5, -1, 3, 7]) {
      const on = (l: number, x: number) => k * width(route, start + l) + x + e * alley * parted(l)
      for (const t of [-0.75, 0.75])
        mesh(paint).quad(point(on(j, t), 0.035, start + j), point(on(j + 1, 0), 0.035, start + j + 1), point(on(j + 1.9, 0), 0.035, start + j + 1.9), point(on(j + 0.9, t), 0.035, start + j + 0.9), [0, 0, 1, 1], tint)
    }
  }
}

/**
 * Whether section i, a plain street of the course, is drawn as a bridge: where both neighbours are open streets or
 * crossings (`joins`), never two in a row.
 */
function crosses(route: Route, i: number): boolean {
  return (
    i * length >= plainStart &&
    route.typeAt(i).id === 'street' &&
    !route.van(i) &&
    [i - 1, i + 1].every((k) => joins('bridge', route.typeAt(k).id)) &&
    !crosses(route, i - 1)
  )
}
/** Kyiv as it is shown in a run: the course with its bridges. */
export const view = (course: Route) => restyle(course, (route, i) => (crosses(route, i) ? segments.get('bridge') : route.typeAt(i)))

/**
 * A cable-stayed bridge over the river: the street's own road and footways, railings, one tall pylon astride the road with
 * cables down both edges, the water far below and stone quays at both ends. `bank`: how far the quays run each way.
 */
export function bridge(kit: Kit, start: number, bank: number) {
  const { route, lite, mesh, point, flat, side, box, rod, lens, baked, paint, road, pavement } = kit
  const edge = 8.6,
    water = -2.6,
    half = 5.6,
    lanes = segments.get('bridge').width,
    steel = 0x3f7f8c,
    white = 0xe9ecea,
    mid = start + length / 2
  // The river: bands of slightly different blue across it, darker by the banks.
  const step = lite ? 12 : 6
  for (let j = 0; j < length; j += step) {
    const d = start + j,
      blues = [0x4f86a6, 0x5a93b2, 0x4a7f9f, 0x6099b6]
    for (const e of [-1, 1])
      for (let n = 0; n < 4; n++) {
        const a = n * 15,
          tint = blues[Math.floor(sample(route.seed, Math.floor(d / step), 820 + n * e) * 4)]
        flat(paint, Math.min(e * a, e * (a + 15)), Math.max(e * a, e * (a + 15)), d, d + step, water, tint)
        // Light on the ripples.
        const x = e * (a + 3 + 9 * sample(route.seed, Math.floor(d), 830 + n * e))
        if (n || !lite) flat(paint, x - 1.6, x + 1.6, d + 2, d + 2.22, water + 0.03, 0xa9cfe0)
      }
  }
  // Quays: a stone wall across the river's end, a pale coping on top.
  for (const [d, face] of [[start, false], [start + length, true]] as const)
    for (const e of [-1, 1])
      for (let x = edge; x < bank; x += 12) {
        const l = Math.min(e * x, e * Math.min(bank, x + 12)),
          r = Math.max(e * x, e * Math.min(bank, x + 12))
        if (face) mesh(paint).quad(point(l, water, d), point(r, water, d), point(r, 0.9, d), point(l, 0.9, d), [0, 0, 1, 1], (x / 12) % 2 < 1 ? 0x9b9488 : 0xa39c90)
        if (face) box((l + r) / 2, 0.95, d, r - l, 0.16, 0.5, 0xd2cbbd)
      }
  for (let j = 0; j < length; j += 3) {
    const d = start + j
    flat(road, -half, half, d, d + 3, 0, lite ? 0x515a66 : 0xffffff, [0, 0, 2, 1])
    for (const e of [-1, 1]) {
      side(paint, e * half, d, d + 3, 0, 0.15, 0xe6e0d2)
      flat(pavement, Math.min(e * half, e * edge), Math.max(e * half, e * edge), d, d + 3, 0.15, lite ? 0xcac6b9 : 0xe0ded8)
      if (j % 6 === 0) flat(paint, (e * lanes) / 2 - 0.045, (e * lanes) / 2 + 0.045, d, d + 3, 0.03, 0xf4eee2)
      // Railing: a post every three metres, two rails and a handrail.
      box(e * (edge - 0.12), 0.7, d, 0.1, 1.1, 0.1, steel)
      for (const [y, h] of [[0.42, 0.05], [0.78, 0.05], [1.2, 0.09]]) side(paint, e * (edge - 0.17), d, d + 3, y, y + h, steel)
    }
  }
  // The pylon: two legs outside the footways that lean together over the road, and a portal beam.
  const top = 27,
    foot = edge + 0.5,
    neck = 1.3
  for (const e of [-1, 1]) {
    const w = 0.75
    const x0 = e * foot,
      x1 = e * neck
    for (const [a, b, tint] of [[-w, w, white], [w, -w, 0xb9bfc0]] as const) {
      const d = mid + (a < 0 ? -0.8 : 0.8)
      if (a < 0) mesh(paint).quad(point(x0 - w, water, d), point(x0 + w, water, d), point(x1 + w * 0.7, top, d), point(x1 - w * 0.7, top, d), [0, 0, 1, 1], tint)
      else mesh(paint).quad(point(x0 - e * w, water, mid - 0.8), point(x0 - e * w, water, mid + 0.8), point(x1 - e * w * 0.7, top, mid + 0.8), point(x1 - e * w * 0.7, top, mid - 0.8), [0, 0, 1, 1], tint)
    }
    // Cables from the leg's upper third down to the deck's edge, fore and aft: flat bands facing the road.
    const count = lite ? 5 : 8
    for (const t of [-1, 1])
      for (let n = 1; n <= count; n++) {
        const y = 14 + ((top - 15) * n) / count,
          x = x0 + ((x1 - x0) * (y - water)) / (top - water),
          d = mid + t * (6 + (44 * n) / count),
          k = 0.07
        const a = point(e * edge, 0.3, d),
          b = point(x, y, mid)
        mesh(paint).quad(a, b, [b[0], b[1] + 2 * k, b[2]], [a[0], a[1] + 2 * k, a[2]], [0, 0, 1, 1], white)
        mesh(paint).quad([a[0] - k, a[1], a[2]], [a[0] + k, a[1], a[2]], [b[0] + k, b[1], b[2]], [b[0] - k, b[1], b[2]], [0, 0, 1, 1], white)
      }
  }
  box(0, 9.2, mid, 13, 0.9, 1.1, white)
  box(0, top + 0.4, mid, 3.8, 1.2, 1.7, white)
  for (let j = 12; j < length; j += 24)
    for (const e of [-1, 1]) {
      const d = start + j,
        x = e * 6.1
      if (lite) box(x, 2.6, d, 0.12, 5.2, 0.12, 0x354455)
      else {
        baked?.streetLamp(x, d)
        rod(x, 2.6, d, 0.11, 5.2, 0x2f3a40)
        lens(x - e * 0.45, 5.05, d)
      }
      box(x - e * 0.4, 5.2, d, 0.95, 0.13, 0.36, lite ? 0xffedb5 : 0x2f3a40)
    }
}
