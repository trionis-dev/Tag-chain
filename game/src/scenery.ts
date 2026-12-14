import * as T from 'three'
import { frame, width } from './path'
import { length, Route, type Section } from './routes'
import { places, stairs, steps, stepped } from './places'
import type { Tier, StreetLook } from './look'
import { Mesher, type UV } from './skins/kit'
type V = [number, number, number]
/** Order the lower corners as seen from the street. Increasing U then always points screen-right. */
export function shopWall(mesh: Mesher, a: V, b: V, height: number, reverse: boolean, uv: UV, tint: number) {
  const left = reverse ? b : a
  const right = reverse ? a : b
  mesh.quad(left, right, [right[0], right[1] + height, right[2]], [left[0], left[1] + height, left[2]], uv, tint)
}

/** Half-width of the carriageway (street, turn, crossing): parked cars stand between it and the lanes. */
export const carriageway = 5.6
/** Pavement: kerb on the left (road side) and the near facades on the right. */
export const pavementKerb = -3
/** Pavement road lanes (visual traffic), left of the kerb, drawn by the crowd. */
export const pavementRoad = [-6.2, -10.8]
/** Cross roads of a crossing section (each car row and the van's stop) and a turn's van side street. */
export function crossRoads(s: Section) {
  const roads = s.items.filter((a) => a.vehicle).map((a) => a.z)
  if (s.van) roads.push(s.van.z)
  return roads.sort((a, b) => a - b)
}
/** Half-width of a cross road along the path. */
export const crossHalf = 4
/** Length of a zebra along the street, and the gap between it and the cross road. */
export const zebraLength = 3.5
const zebraGap = 0.8
/**
 * Zebra bars of a crossing at cross road zc as [x0, x1, z0, z1]: two sets on the runner's own street (before and
 * after the cross road). Each bar is long along the street and narrow across it, like a real zebra.
 */
export function zebraBars(zc: number) {
  const bars: [number, number, number, number][] = []
  for (const e of [-1, 1]) {
    const near = zc + e * (crossHalf + zebraGap),
      far = zc + e * (crossHalf + zebraGap + zebraLength)
    for (let x = 0.6 - carriageway; x + 0.5 <= carriageway - 0.5; x += 1) bars.push([x, x + 0.5, Math.min(near, far), Math.max(near, far)])
  }
  return bars
}
/**
 * Route sections as places: each type has its own cross-section, ground height, walls, ceiling and landmark,
 * built in a local path frame and rebuilt only when the section window changes. Lite draws the same shapes
 * with flat colours and fewer props.
 */
export function scenery(scene: T.Scene, route: Route, tier: Tier, photo?: StreetLook) {
  scene.add(new T.HemisphereLight(0xfffaff, 0xe5dbc6, photo ? 1.45 : 0.35))
  const max = tier === 'max',
    lite = !photo
  const group = new T.Group()
  scene.add(group)
  const material = (map?: T.Texture) =>
    new T.MeshBasicMaterial({ map: map ?? null, vertexColors: true, side: T.DoubleSide, toneMapped: false })
  const surface = (map?: T.Texture, normal?: T.Texture) =>
    max && normal
      ? new T.MeshPhongMaterial({
          map,
          normalMap: normal,
          normalScale: new T.Vector2(0.27, 0.27),
          vertexColors: true,
          side: T.DoubleSide,
        })
      : material(map)
  const road = surface(photo?.asphalt, photo?.normal),
    wall = material(photo?.facades),
    paint = material()
  const pavement = surface(photo?.paving, photo?.tiles)
  // Lit flat colours for walls and props that should darken with the place's light (tunnel, courtyard).
  const shade = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  const specials = new Map<string, T.MeshBasicMaterial>()
  const props = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), 900)
  props.frustumCulled = false
  scene.add(props)
  const dummy = new T.Object3D(),
    color = new T.Color()
  let tiles: ReturnType<typeof import('./visual/tiles').streetTiles> | undefined
  function illuminate(cache: NonNullable<typeof tiles>) {
    tiles = cache
    tiles.attach(road, 'road')
    tiles.attach(pavement, 'paving')
    tiles.attach(wall, 'wall')
    const shops = specials.get('shops')
    if (shops) tiles.attach(shops, 'wall')
    key = ''
  }
  let key = ''
  function rebuild(z: number) {
    const center = Math.floor(Math.max(0, z) / length),
      path = frame(route, z)
    // Use the active bend index, not continuous camera motion, as the geometry cache key.
    const signature =
      center +
      ':' +
      route.slots
        .filter((s) => s.turn && Math.abs(z - (s.index + 0.5) * length) < length)
        .map((s) => s.index)
        .join()
    if (key === signature) return
    key = signature
    for (const node of group.children) if (node instanceof T.Mesh) node.geometry.dispose()
    group.clear()
    props.count = 0
    const point = (x: number, y: number, d: number): V => {
      const p = path(x, d)
      return [p.x, y, p.z]
    }
    function box(x: number, y: number, d: number, w: number, h: number, l: number, tint: number) {
      if (props.count >= 900) return
      const p = path(x, d)
      dummy.position.set(p.x, y, p.z)
      dummy.rotation.y = p.yaw
      dummy.scale.set(w, h, l)
      dummy.updateMatrix()
      props.setMatrixAt(props.count, dummy.matrix)
      props.setColorAt(props.count++, color.setHex(tint))
    }
    const surfaces = new Map<T.Material, Mesher>()
    function mesh(mat: T.Material) {
      if (!surfaces.has(mat)) surfaces.set(mat, new Mesher())
      return surfaces.get(mat)!
    }
    /** Horizontal piece between two path distances, from x = l to x = r at height y (y1 at the far end). */
    const flat = (mat: T.Material, l: number, r: number, d0: number, d1: number, y: number, tint: number, uv: UV = [0, 0, 1, 1], y1 = y) =>
      mesh(mat).quad(point(l, y, d0), point(r, y, d0), point(r, y1, d1), point(l, y1, d1), uv, tint)
    /** Vertical piece along the path at x, from d0 to d1 and y0 to y1. */
    const side = (mat: T.Material, x: number, d0: number, d1: number, y0: number, y1: number, tint: number, uv: UV = [0, 0, 1, 1]) =>
      mesh(mat).quad(point(x, y0, d0), point(x, y0, d1), point(x, y1, d1), point(x, y1, d0), uv, tint)
    /** Vertical piece across the path at distance d, from x = l to x = r. */
    const across = (mat: T.Material, l: number, r: number, d: number, y0: number, y1: number, tint: number, uv: UV = [0, 0, 1, 1]) =>
      mesh(mat).quad(point(l, y0, d), point(r, y0, d), point(r, y1, d), point(l, y1, d), uv, tint)
    const cell = (n: number, rx = 1, ry = 1): UV => {
      const u = (n % 4) / 4 + 0.004,
        v = 1 - (Math.floor(n / 4) + 1) / 4 + 0.004
      return [u, v, u + 0.242 * rx, v + 0.242 * ry]
    }
    /** A 12 m block of facades at x, floors of 4 m up to height h; ground floor from the shops sheet if asked. */
    function facade(x: number, d: number, span: number, h: number, j: number, shops = false) {
      tiles?.roof(x, d, span, h)
      const s = Math.sign(x)
      const u = (j % 24) / 48,
        v = j % 36 === 0 ? 0.125 : 0.5625
      const tint = photo ? 0xffffff : [0xf8c389, 0xa6c8c0, 0xcc9b83][Math.floor(j / 12) % 3]
      for (let y = 4; y < h; y += 4)
        shopWall(mesh(wall), point(x, y, d), point(x, y, d + span), 4, s > 0, [u, v + 0.19, u + 0.5, v + 0.34], tint)
      const shop = shops && specials.get('shops')
      shopWall(mesh(shop || wall), point(x, 0, d), point(x, 0, d + span), 4, s > 0,
        shop && photo ? [0.002, 0.503, 0.248, 0.747] : [u, v, u + 0.5, v + 0.187], tint)
      if (lite) for (let y = 6; y < h; y += 8) side(paint, x - s * 0.02, d + 2, d + span - 2, y, y + 1.4, 0x496782)
    }
    /** Facades of a side street, perpendicular to the path, from x0 outwards on one side. */
    function sideStreet(s: number, zc: number, x0: number) {
      const far = 34
      flat(road, s * x0, s * far, zc - crossHalf, zc + crossHalf, 0.004, photo ? 0xd8d8d8 : 0x48515e, [0, 0, 4, 1])
      for (const e of [-1, 1]) {
        const d = zc + e * (crossHalf + 0.6)
        flat(pavement, s * x0, s * far, d - 0.6 * e, d + 2.6 * e, 0.15, photo ? 0xe0ded8 : 0xcac6b9)
        for (let x = x0 + 2.9; x < far; x += 12) {
          const h = 12 + ((x | 0) % 3) * 4
          const tint = photo ? 0xffffff : [0xf2b27e, 0x9cc0b8, 0xd8a28a][Math.floor(x / 12) % 3]
          for (let y = 0; y < h; y += 4)
            shopWall(mesh(wall), point(s * x, y, d + 2.6 * e), point(s * (x + 12), y, d + 2.6 * e), 4, s !== e,
              [0, 0.5625 + (y ? 0.19 : 0), 0.5, 0.5625 + (y ? 0.34 : 0.187)], tint)
        }
      }
      // Centre line of the side road.
      for (let x = x0 + 1; x < far; x += 4) flat(paint, s * x, s * (x + 2), zc - 0.07, zc + 0.07, 0.03, 0xf4eee2)
    }
    /** Traffic light pole with a dark head and a blue crossing sign (lights themselves are drawn live by the crowd). */
    function signal(x: number, d: number) {
      box(x, 1.6, d, 0.13, 3.2, 0.13, 0x30343c)
      box(x, 3.0, d, 0.32, 0.9, 0.3, 0x1b1d22)
      box(x, 2.15, d - 0.08, 0.6, 0.6, 0.05, 0x1f5fbf)
      box(x, 2.15, d - 0.11, 0.3, 0.3, 0.02, 0xf4f4f4)
    }
    /** Parked car along the kerb, long axis along the path. */
    function parked(x: number, d: number, tint: number) {
      box(x, 0.55, d, 1.7, 0.6, 4.1, tint)
      box(x, 1.05, d + 0.3, 1.5, 0.48, 2.2, 0x223140)
    }
    for (const s of route.slots) {
      if (s.index < 0) continue
      const start = s.index * length,
        kind = s.type.id,
        place = places.get(kind),
        before = places.get(route.typeAt(s.index - 1).id)
      if (tiles) {
        const origin = path(0, start)
        tiles.section(s.index, kind, origin.x, origin.z, origin.yaw)
      }
      const own = ['courtyard', 'park', 'underpass'].includes(kind)
      const detail = kind === 'pavement' ? 'shops' : own ? kind : ''
      if (detail && photo?.detail && !specials.has(detail)) {
        const mat = material()
        if (detail === 'shops') tiles?.attach(mat, 'wall')
        specials.set(detail, mat)
        photo
          .detail(detail)
          .then((tex) => {
            mat.map = tex
            mat.needsUpdate = true
          })
          .catch(() => {})
      }
      const sheet = own ? specials.get(kind) : undefined
      const roads = kind === 'crossing' ? crossRoads(s) : []
      const gap = (d: number, e = 0.6) => roads.some((zc) => Math.abs(d - zc) < crossHalf + e)
      /** A turn's van side street opens one side only. */
      const opening = (side: number, d: number, e = 0.6) =>
        kind === 'turn' && !!s.van && side === s.van.side && Math.abs(d - s.van.z) < crossHalf + e
      const level = place.level
      // Kerb step at the entry: a visible riser where the walking surface changes height.
      if (before.level !== level) {
        const lo = Math.min(before.level, level),
          hi = Math.max(before.level, level)
        across(paint, -8.6, 8.6, start, lo, hi, 0xd8d2c4)
        flat(paint, -8.6, 8.6, start - 0.12, start + 0.12, hi + 0.004, 0xbdb6a8)
      }
      // ---------------------------------------------------------------- floor and edges, 3 m pieces
      for (let j = 0; j < length; j += 3) {
        const d = start + j
        if (kind === 'underpass') continue
        if (kind === 'pavement') {
          // Pavement at kerb height between the kerb and the near facades; the carriageway below on the left.
          flat(pavement, pavementKerb, 5.6, d, d + 3, level, photo ? 0xffffff : 0xcfc7ba, [0, 0, 2, 1])
          side(paint, pavementKerb, d, d + 3, 0, level, 0xe6e0d2)
          flat(road, -14, pavementKerb, d, d + 3, 0, photo ? 0xe2e2e2 : 0x48515e, [0, 0, 2, 1])
          if (j % 6 === 0) flat(paint, -8.6, -8.4, d, d + 2, 0.02, 0xf4eee2)
          side(paint, -14, d, d + 3, 0, 0.15, 0xe6e0d2)
          flat(pavement, -17, -14, d, d + 3, 0.15, photo ? 0xe0ded8 : 0xcac6b9)
          if (j % 6 === 0) box(pavementKerb + 0.35, level + 0.45, d, 0.16, 0.9, 0.16, 0x2f3540)
          if (j % 24 === 0) {
            box(pavementKerb + 0.4, level + 2.4, d + 1.5, 0.12, 4.8, 0.12, 0x354455)
            box(pavementKerb + 0.75, level + 4.8, d + 1.5, 0.95, 0.15, 0.4, 0xffedb5)
          }
          continue
        }
        if (sheet) {
          // Courtyard asphalt with manholes, park gravel.
          const tile = kind === 'courtyard' ? 9 : 0
          flat(sheet, -carriageway, carriageway, d, d + 3, 0, 0xffffff, cell(tile))
        } else if (kind === 'park') flat(paint, -5.2, 5.2, d, d + 3, 0, 0xc9b28a)
        else if (kind === 'courtyard') flat(paint, -carriageway, carriageway, d, d + 3, 0, 0x6f6a66)
        else flat(road, -carriageway, carriageway, d, d + 3, 0, photo ? 0xffffff : s.type.surface, [0, 0, 2, 1])
        if (j % 6 === 0 && !gap(d, 0)) {
          // Lane edges stay readable on every surface.
          for (const e of [-1, 1]) {
            const x = (e * width(route, d)) / 2
            flat(paint, x - 0.045, x + 0.045, d, d + 3, 0.03, 0xf4eee2)
          }
        }
      }
      // ---------------------------------------------------------------- per type
      if (kind === 'underpass') {
        // Stairs down (ground and camera descend), a tiled tunnel with walls and ceiling close in, tube lights,
        // a flat floor, stairs up and daylight again. Street level continues above, around the stairwells.
        const w = place.walls[0],
          floor = place.floor,
          top = floor + place.ceiling
        const tile = sheet ? cell(4) : undefined
        for (let k = 0; k < steps; k++) {
          for (const [a, b, up] of [
            [(k * stairs) / steps, ((k + 1) * stairs) / steps, false],
            [length - ((k + 1) * stairs) / steps, length - (k * stairs) / steps, true],
          ] as const) {
            const y = floor * stepped(up ? b - 0.01 : a + 0.01)
            flat(sheet ?? paint, -w, w, start + a, start + b, y, sheet ? 0xffffff : 0x9a9690, tile)
            const edge = up ? start + b : start + a,
              prev = floor * (k / steps)
            across(paint, -w, w, edge, y, prev, 0xd6d0c4)
            flat(paint, -w, w, edge - 0.05, edge + 0.05, Math.max(y, prev) + 0.003, 0xf2d35a)
          }
        }
        for (const e of [-1, 1]) {
          // Stairwell walls and railings, then the street level around them.
          for (const [a, b] of [
            [0, stairs],
            [length - stairs, length],
          ])
            side(shade, e * w, start + a, start + b, floor, 0.9, 0xb8b2a8)
          for (const a of [0, length - stairs]) box(e * (w + 0.05), 1.0, start + a + stairs / 2, 0.08, 0.08, stairs, 0x3a4048)
          flat(pavement, e * w, e * 8.6, start, start + length, 0.15, photo ? 0xe0ded8 : 0xcac6b9)
          for (let j = 0; j < length; j += 12) facade(e * 8.5, start + j, 12, 14 + ((j / 12 + e + 2) % 3) * 3, j)
        }
        flat(pavement, -w, w, start + stairs, start + length - stairs, 0.15, photo ? 0xe0ded8 : 0xcac6b9)
        for (let j = stairs; j < length - stairs; j += 3) {
          const d = start + j,
            e = Math.min(start + length - stairs, d + 3)
          flat(sheet ?? paint, -w, w, d, e, floor, sheet ? 0xffffff : 0x7c7a78, sheet ? cell(1) : undefined)
          for (const x of [-w, w]) {
            side(sheet ?? shade, x, d, e, floor, floor + 1.4, sheet ? 0xd8d8e0 : 0x3f6f9a, sheet ? cell(0) : undefined)
            side(sheet ?? shade, x, d, e, floor + 1.4, top, sheet ? 0xe8e8ee : 0xc9cdd2, sheet ? cell(0) : undefined)
          }
          flat(sheet ?? shade, -w, w, d, e, top, sheet ? 0xb0b0b8 : 0x6a6c72, sheet ? cell(5) : undefined)
          // Tube lights: unlit bright strips under the ceiling.
          if (j % 6 === 2) flat(paint, -0.12, 0.12, d, d + 1.8, top - 0.02, 0xfff6dc)
          // Lane edges on the tunnel floor.
          if (j % 6 === 2)
            for (const e2 of [-1, 1]) {
              const x = (e2 * width(route, d)) / 2
              flat(paint, x - 0.045, x + 0.045, d, d + 3, floor + 0.02, 0xf2d35a)
            }
        }
        // Portal headers at the bottom of both stairs, and the blue underpass board as the landmark ahead.
        for (const d of [start + stairs, start + length - stairs]) across(shade, -w, w, d, top, 0.15, 0x5e6068)
        box(0, 3.4, start + 0.6, 2 * w + 0.6, 0.9, 0.14, 0x1f4fa0)
        box(0, 3.4, start + 0.52, 1.6, 0.22, 0.04, 0xf4f4f4)
        for (const e of [-1, 1]) box(e * (w + 0.2), 1.7, start + 0.6, 0.16, 3.4, 0.16, 0x3a4048)
        continue
      }
      if (kind === 'park') {
        // Open sky: lawn to the hedges, rows of trees, benches, lamps and a gate at both ends.
        for (const e of [-1, 1]) {
          flat(sheet ?? paint, e * 5.2, e * 32, start, start + length, 0.01, sheet ? 0xffffff : 0x6f9a4c, sheet ? cell(2) : undefined)
          side(paint, e * 5.25, start, start + length, 0, 0.12, 0xb8ad98)
          side(sheet ?? paint, e * 32, start, start + length, 0, 3, sheet ? 0xffffff : 0x3e6a34, sheet ? cell(9) : undefined)
          const rows = lite ? [7, 12] : max ? [7, 12, 17, 23] : [7, 12, 18]
          for (let j = 0; j < length; j += 12)
            for (const [r, x] of rows.entries()) {
              const d = start + j + (r % 2) * 6 + 3
              if (lite) {
                box(e * x, 1.4, d, 0.3, 2.8, 0.3, 0x4a3a2c)
                box(e * x, 3.9, d, 2.6, 2.4, 2.6, [0x3f6a34, 0x4f7a3a][r % 2])
              } else {
                box(e * x, 1.6, d, 0.28, 3.2, 0.28, 0x4a3a2c)
                box(e * x, 4.1, d, 2.8, 2.6, 2.8, [0x3f6a34, 0x4f7a3a, 0x5a8040][r % 3])
                if (max) box(e * x, 5.6, d, 1.8, 1.4, 1.8, 0x5a8a44)
              }
            }
          for (let j = 12; j < length; j += 24) {
            box(e * 5.9, 0.45, start + j, 0.6, 0.12, 1.8, 0x7a5a3c)
            box(e * 6.2, 0.75, start + j, 0.1, 0.5, 1.8, 0x7a5a3c)
          }
          if (!lite) for (let j = 6; j < length; j += 24) box(e * 5.6, 2.2, start + j, 0.12, 4.4, 0.12, 0x2f3a30)
          for (const d of [start + 1, start + length - 1]) {
            box(e * 5.6, 1.4, d, 0.8, 2.8, 0.8, 0x9a958a)
            box(e * 5.6, 2.95, d, 1, 0.3, 1, 0x7a766c)
            box(e * 10, 0.7, d, 8, 1.4, 0.12, 0x2a3a2a)
          }
        }
        // Gate arch over the entry: the landmark ahead.
        box(0, 4.3, start + 1, 12, 0.35, 0.35, 0x2a3a2a)
        box(0, 4.75, start + 1, 3.6, 0.6, 0.12, 0x3f6a34)
        continue
      }
      if (kind === 'courtyard') {
        // Houses on all sides: an arch in, panel walls left and right, a gate out; laundry, benches, a tree.
        for (const e of [-1, 1]) {
          flat(sheet ?? paint, e * carriageway, e * 8.5, start, start + length, 0.01, sheet ? 0xffffff : 0x7d9a5a, sheet ? cell(8) : undefined)
          for (let j = 0; j < length; j += 12) {
            const d = start + j
            if (sheet) {
              side(sheet, e * 8.5, d, d + 12, 0, 4, 0xffffff, cell(j % 24 === 0 ? 2 : 0))
              for (let y = 4; y < 16; y += 4) side(sheet, e * 8.5, d, d + 12, y, y + 4, 0xffffff, cell(1))
            } else {
              side(shade, e * 8.5, d, d + 12, 0, 16, [0xd8cdb8, 0xc8bba6][(j / 12) % 2])
              for (let y = 1.4; y < 16; y += 4) side(paint, e * 8.48, d + 1.5, d + 10.5, y, y + 1.5, 0x5a6a7a)
            }
            box(e * 6.4, 0.45, d + 6, 0.6, 0.12, 2, 0x6a4a32)
            if (j % 24 === 0) {
              box(e * 6.8, 2.3, d + 3, 0.06, 0.06, 6, 0xdddddd)
              for (let k = 0; k < (lite ? 2 : 4); k++)
                box(e * 6.8, 1.9, d + 1 + k * 1.3, 0.04, 0.8, 0.9, [0xd8607a, 0x6a9ad8, 0xf0e0a0, 0xffffff][(k + j / 24) % 4])
            }
          }
        }
        for (const [d, gate] of [
          [start + 0.5, false],
          [start + length - 0.5, true],
        ] as const) {
          // Building across the courtyard with an opening over the path: arch in, gate out.
          for (const e of [-1, 1]) across(shade, e * 4.6, e * 8.5, d, 0, 16, 0xc8bba6)
          across(shade, -4.6, 4.6, d, 4.4, 16, 0xbfb29c)
          box(0, 4.2, d, 9.4, 0.5, 1, 0x8c7a66)
          // The gate out stands open: two iron leaves folded back against the walls.
          if (gate) for (const e of [-1, 1]) box(e * 4.3, 1.1, d - 1.1, 0.06, 2.2, 2.2, 0x2a2c30)
          else for (const e of [-1, 1]) box(e * 4.45, 2.1, d, 0.5, 4.2, 1, 0x8c7a66)
        }
        box(-7.2, 1.6, start + 54, 0.3, 3.2, 0.3, 0x4a3a2c)
        box(-7.2, 3.8, start + 54, 2.4, 2.2, 2.4, 0x4f7a3a)
        continue
      }
      // ---------------------------------------------------------------- street, turn, crossing, pavement
      const walk = kind === 'pavement'
      if (!walk)
        for (const e of [-1, 1]) {
          for (let j = 0; j < length; j += 3) {
            const d = start + j
            if (gap(d) || opening(e, d)) continue
            // Kerb, pavement and facades.
            side(paint, e * carriageway, d, d + 3, 0, 0.15, 0xe6e0d2)
            flat(pavement, e * carriageway, e * 8.6, d, d + 3, 0.15, photo ? 0xe0ded8 : 0xcac6b9)
          }
          for (let j = 0; j < length; j += 12) {
            const d = start + j
            if (gap(d + 3) || gap(d + 9) || opening(e, d + 3) || opening(e, d + 9)) continue
            facade(e * 8.5, d, 12, 14 + ((j / 12 + e + 2) % 3) * 3, j)
            if (j % 24 === 0 || max) {
              box(e * 6.1, 2.4, d, 0.12, 4.8, 0.12, 0x354455)
              box(e * 5.75, 4.8, d, 0.95, 0.15, 0.4, 0xffedb5)
            }
          }
          // Parked cars along the kerb and round traffic signs (street and turn).
          if (kind !== 'crossing')
            for (let j = 6; j < length - 6; j += 18) {
              const d = start + j
              if (gap(d, 3) || (s.van && Math.abs(d - s.van.z) < 9)) continue
              if (((s.index * 7 + j / 6 + (e + 1)) % 5) < 3) parked(e * 4.75, d, [0x8a2f2f, 0x2f4f7a, 0xbfbfbf, 0x2f2f33, 0x5a6a3a][(s.index + Math.floor(j / 18) + e + 2) % 5])
              else if (!lite || j % 36 === 6) {
                box(e * 6.0, 1.2, d, 0.08, 2.4, 0.08, 0x5a5e66)
                box(e * 6.0, 2.5, d, 0.62, 0.62, 0.06, 0xd8262a)
                box(e * 6.0, 2.5, d - 0.04, 0.46, 0.46, 0.04, 0xf4f4f4)
              }
            }
        }
      else
        for (let j = 0; j < length; j += 12) {
          // The runner is on the pavement: shop fronts close on the right, the road and far facades on the left.
          facade(5.6, start + j, 12, 14 + ((j / 12 + 3) % 3) * 3, j, true)
          if (!lite || j % 24 === 0) box(5.0, 3.3, start + j + 6, 1.2, 0.12, 8, [0xc0503c, 0x2f6f5f, 0x3c5a9a][(j / 12) % 3])
          facade(-17, start + j, 12, 12 + ((j / 12) % 2) * 4, j + 12)
        }
      if (kind === 'crossing')
        for (const zc of roads) {
          // The road runs across the path: side streets left and right, the zebra before it, traffic
          // lights and signs at the corners. Cars on it move sideways (crowd), never along the zebra.
          flat(road, -carriageway, carriageway, zc - crossHalf, zc + crossHalf, 0.006, photo ? 0xd0d0d0 : 0x3a4450, [0, 0, 2, 1])
          for (const e of [-1, 1]) sideStreet(e, zc, carriageway)
          // Zebras on the runner's own street, before and after the junction, never on the cross road where cars
          // cross. Bars run along the street (long in z), as on a real crossing; a stop line sits before each.
          for (const [x0, x1, z0, z1] of zebraBars(zc)) flat(paint, x0, x1, z0, z1, 0.02, 0xf6f4ee)
          for (const e of [-1, 1]) {
            const z = zc + e * (crossHalf + zebraLength + 1.3)
            flat(paint, 0.4 - carriageway, carriageway - 0.4, z - 0.1, z + 0.1, 0.02, 0xf6f4ee)
          }
          for (const e of [-1, 1]) signal(e * 6.0, zc - crossHalf - 0.9)
          if (!lite) for (const e of [-1, 1]) signal(e * 6.0, zc + crossHalf + 0.9)
        }
      if (kind === 'turn') {
        // The corner is announced before it comes: an overhead arrow board at the entry, then yellow chevrons
        // along the outer side of the bend.
        const outer = -s.turn
        box(0, 5.2, start + 2, 7, 1.1, 0.14, 0x1f4fa0)
        for (let k = 0; k < 3; k++) box(s.turn * (k * 0.5 - 0.5), 5.2, start + 1.92, 0.32, 0.32 + k * 0.12, 0.04, 0xf4f4f4)
        for (const e of [-1, 1]) box(e * 3.6, 2.6, start + 2, 0.16, 5.2, 0.16, 0x3a4048)
        for (let j = 18; j <= 90; j += lite ? 12 : 8) {
          box(outer * 6.3, 1.0, start + j, 0.06, 0.7, 0.9, 0xf2c200)
          box(outer * 6.26, 1.0, start + j, 0.04, 0.3, 0.5, 0x1b1d22)
        }
        if (s.van) sideStreet(s.van.side, s.van.z, carriageway)
      }
      if (walk) {
        // Landmark of the pavement: a blue pedestrian sign at the kerb at the entry.
        box(pavementKerb + 0.4, level + 1.3, start + 1, 0.1, 2.6, 0.1, 0x5a5e66)
        box(pavementKerb + 0.4, level + 2.6, start + 1, 0.06, 0.66, 0.66, 0x1f5fbf)
        box(pavementKerb + 0.36, level + 2.6, start + 1, 0.04, 0.34, 0.2, 0xf4f4f4)
      }
    }
    for (const [mat, m] of surfaces) group.add(new T.Mesh(m.build(), mat))
    props.instanceMatrix.needsUpdate = true
    if (props.instanceColor) props.instanceColor.needsUpdate = true
  }
  return {
    rebuild,
    illuminate,
    dispose() {
      for (const mat of [road, wall, paint, pavement, shade, ...specials.values()]) {
        mat.dispose()
        mat.map?.dispose()
      }
    },
  }
}
