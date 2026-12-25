import * as T from 'three'
import { frame } from '../path'
import { length, type Route } from '../routes'
import { Mesher, type UV } from '../skins/kit'
import type { Tier } from '../look'
import { newLook, oldLook, tramMaterial } from './tram-look'
import { pavementRoad, roadCar, type RoadCar } from '../visual/joints'

/**
 * Lviv's two trams, drawn from photographs (docs/lviv/README.md): the new low-floor one in five parts, lime yellow
 * with black glass and a green roof edge, and the old two-part one in red and white. No lettering, numbers or badges.
 */
export interface Tram {
  id: 'new' | 'old'
  /** Lengths of the jointed parts from the front, in metres. */
  parts: readonly number[]
  wide: number
}
/** The new tram: 30 m, the long ends and the short middle on bogies, the other two hung between them. */
export const newTram: Tram = { id: 'new', parts: [7.7, 5.9, 3.3, 5.9, 7.7], wide: 2.5 }
/** The old tram: 18 m in two equal halves. */
export const oldTram: Tram = { id: 'old', parts: [9.05, 9.05], wide: 2.2 }
/** Which car of a lane the tram stands for (visual/joints.ts `roadCar`). */
export const tramCar = 0
/** The tram of lane r in section i: both kinds pass each other on every street, and change sides from one to the next. */
export const tramOf = (i: number, r: number) => ((i + r) % 2 ? oldTram : newTram)

type P = [number, number, number]
const white: UV = [0, 0, 1, 1]
const paint = { lime: 0xdde01c, green: 0x1f9c84, black: 0x15191e, glass: 0x2c3843, red: 0xb5202b, cream: 0xece8dc, grey: 0x8b9196, dark: 0x24272b }
/** One height of a body: y, half-width, how far the nose and the tail stand back there. */
type Row = readonly [y: number, half: number, nose: number, tail: number]
/** Colours of the strip above a row: side, corner post, front, back. */
type Strip = readonly [side: number, corner: number, front: number, back: number]

/** A part of a tram, l long, its front towards -z. `cab`: which ends are closed by a cab (else flat, for a joint). */
function part(l: number, rows: readonly Row[], strips: readonly Strip[], cab: { front?: boolean; back?: boolean }, corner: readonly [inset: number, depth: number]) {
  const m = new Mesher()
  /** Four corners in order round the face; turned to look away from the middle of the part. */
  function face(a: P, b: P, c: P, d: P, tint: number, shade: [number, number, number, number] = [1, 1, 1, 1]) {
    const u = new T.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
      v = new T.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2]),
      out = new T.Vector3((a[0] + c[0]) / 2, (a[1] + c[1]) / 2 - 1.6, ((a[2] + c[2]) / 2) * (Math.abs(a[2]) + 0.4 > l / 2 ? 1 : 0))
    if (u.cross(v).dot(out) < 0) m.quad(b, a, d, c, white, tint, [shade[1], shade[0], shade[3], shade[2]])
    else m.quad(a, b, c, d, white, tint, shade)
  }
  /** Glass is lighter towards the sky, paint darker towards the ground. */
  const shadeOf = (tint: number, y: number): [number, number, number, number] =>
    tint === paint.glass ? [0.55, 0.55, 1.25, 1.25] : y < 0.6 ? [0.65, 0.65, 0.95, 0.95] : [1, 1, 1, 1]
  const z0 = (r: Row) => -l / 2 + (cab.front ? r[2] : 0),
    z1 = (r: Row) => l / 2 - (cab.back ? r[3] : 0)
  for (let k = 0; k + 1 < rows.length; k++) {
    const a = rows[k],
      b = rows[k + 1],
      [side, post, front, back] = strips[k]
    const f = cab.front ? corner[1] : 0,
      g = cab.back ? corner[1] : 0
    for (const e of [-1, 1]) {
      face([e * a[1], a[0], z0(a) + f], [e * a[1], a[0], z1(a) - g], [e * b[1], b[0], z1(b) - g], [e * b[1], b[0], z0(b) + f], side, shadeOf(side, a[0]))
      if (cab.front) face([e * a[1], a[0], z0(a) + f], [e * a[1] * corner[0], a[0], z0(a)], [e * b[1] * corner[0], b[0], z0(b)], [e * b[1], b[0], z0(b) + f], post, shadeOf(post, a[0]))
      if (cab.back) face([e * a[1], a[0], z1(a) - g], [e * a[1] * corner[0], a[0], z1(a)], [e * b[1] * corner[0], b[0], z1(b)], [e * b[1], b[0], z1(b) - g], post === paint.black ? side : post, shadeOf(side === paint.glass ? post : side, a[0]))
    }
    const n = cab.front ? corner[0] : 1,
      t = cab.back ? corner[0] : 1
    face([-a[1] * n, a[0], z0(a)], [a[1] * n, a[0], z0(a)], [b[1] * n, b[0], z0(b)], [-b[1] * n, b[0], z0(b)], cab.front ? front : paint.dark, shadeOf(front, a[0]))
    face([-a[1] * t, a[0], z1(a)], [a[1] * t, a[0], z1(a)], [b[1] * t, b[0], z1(b)], [-b[1] * t, b[0], z1(b)], cab.back ? back : paint.dark, shadeOf(back, a[0]))
  }
  const top = rows[rows.length - 1]
  m.quad([-top[1], top[0], z1(top)], [top[1], top[0], z1(top)], [top[1], top[0], z0(top)], [-top[1], top[0], z0(top)], white, strips[strips.length - 1][0], [0.9, 0.9, 0.9, 0.9])
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, tint: number) => m.box(x, y, z, w, h, d, white, tint, {}, 0.85)
  /** A strip lying on the side: its outer face alone, since nobody sees how thick it is. x: how far out it stands. */
  const trim = (x: number, y: number, z: number, h: number, d: number, tint: number) =>
    face([x, y - h / 2, z - d / 2], [x, y - h / 2, z + d / 2], [x, y + h / 2, z + d / 2], [x, y + h / 2, z - d / 2], tint, [0.85, 0.85, 1, 1])
  /** Pantograph raised to the wire, its foot at z. */
  function pantograph(z: number) {
    const y = top[0] + 0.12,
      mesh = (y0: number, a: number, y1: number, b: number) => {
        for (const x of [-0.42, 0.42]) {
          const c = 0.035
          face([x - c, y0, a], [x + c, y0, a], [x + c, y1, b], [x - c, y1, b], paint.dark)
          m.quad([x + c, y0, a], [x - c, y0, a], [x - c, y1, b], [x + c, y1, b], white, paint.dark)
        }
      }
    box(0, y, z, 1.3, 0.16, 1.4, paint.grey)
    mesh(y, z + 0.6, (y + 5.6) / 2, z - 0.7)
    mesh((y + 5.6) / 2, z - 0.7, 5.6, z + 0.3)
    box(0, 5.62, z + 0.3, 1.7, 0.05, 0.22, paint.dark)
  }
  /** Grey ribbed joint over the end at z (half of it on this part). */
  function bellows(e: number) {
    const y = top[0] - 0.12
    for (let k = 0; k < 4; k++) {
      const half = rows[2][1] + (k % 2 ? 0.01 : 0.035),
        z = e * (l / 2 - 0.27 + k * 0.09),
        tint = k % 2 ? 0x6a7075 : 0xa4aaae
      // Both sides and the top: its ends lie against the next rib.
      for (const x of [-half, half]) trim(x, (0.45 + y) / 2, z, y - 0.45, 0.06, tint)
      m.quad([-half, y, z + 0.03], [half, y, z + 0.03], [half, y, z - 0.03], [-half, y, z - 0.03], white, tint)
    }
  }
  return { m, box, face, trim, pantograph, bellows }
}

const newRows: readonly Row[] = [[0.2, 1.1, 0.3, 0.16], [0.42, 1.25, 0.06, 0.03], [1.05, 1.25, 0, 0], [1.45, 1.25, 0.1, 0.03], [2.95, 1.21, 0.72, 0.2], [3.14, 1.16, 0.84, 0.26], [3.36, 0.98, 1.02, 0.45]]
const newStrips: readonly Strip[] = [
  [paint.dark, paint.dark, paint.dark, paint.dark],
  [paint.lime, paint.lime, paint.lime, paint.lime],
  [paint.lime, paint.black, paint.black, paint.lime],
  [paint.glass, paint.lime, paint.glass, paint.lime],
  [paint.lime, paint.lime, paint.black, paint.lime],
  [paint.green, paint.green, paint.green, paint.green],
]
/** Part k of the new tram. */
function newPart(k: number) {
  const l = newTram.parts[k],
    front = k === 0,
    back = k === 4,
    { m, box, face, trim, pantograph, bellows } = part(l, newRows, newStrips, { front, back }, [0.8, 0.34])
  if (!front) bellows(-1)
  if (!back) bellows(1)
  for (const e of [-1, 1]) {
    // Raised covers over the bogies of the ends and the middle.
    if (k % 2 === 0) box(e * 1.25, 0.55, front ? 0.9 : back ? -0.9 : 0, 0.07, 0.42, k === 2 ? 1.9 : 2.6, 0xe6e83a)
    // Fine joints of the glass, and glazed doors down to the floor on the right.
    for (let z = -l / 2 + 1.5; z < l / 2 - 0.8; z += 1.45) trim(e * 1.255, 2.2, z, 1.5, 0.04, 0x0d1013)
  }
  if (k !== 2) {
    const z = front ? -1.9 : back ? 1.9 : 0
    face([1.262, 0.4, z - 0.7], [1.262, 0.4, z + 0.7], [1.262, 1.46, z + 0.7], [1.262, 1.46, z - 0.7], paint.glass, [0.7, 0.7, 0.6, 0.6])
    for (const o of [-0.72, 0, 0.72]) trim(1.28, 1.65, z + o, 2.5, 0.05, o ? 0xb9bf20 : 0x0d1013)
  }
  box(0, 3.45, 0, 1.5, 0.26, Math.min(3.4, l * 0.55), 0xaab0b2)
  if (k === 1) pantograph(-1.2)
  if (front) {
    const z = -l / 2
    for (const e of [-1, 1]) {
      box(e * 0.88, 1.3, z + 0.03, 0.2, 0.13, 0.06, 0xfff6dc)
      box(e * 0.96, 1.14, z + 0.06, 0.13, 0.1, 0.06, 0xfff6dc)
      box(e * 1.06, 1.25, z + 0.18, 0.05, 0.34, 0.1, 0xe8782a)
      box(e * 1.36, 2.3, z + 0.75, 0.16, 0.5, 0.12, paint.black)
    }
    // Lit route board behind the top of the windscreen.
    face([-0.62, 2.62, z + 0.56], [0.62, 2.62, z + 0.56], [0.62, 2.84, z + 0.65], [-0.62, 2.84, z + 0.65], 0xf0a030)
    face([-0.75, 0.3, z - 0.02], [0.75, 0.3, z - 0.02], [0.8, 0.46, z + 0.01], [-0.8, 0.46, z + 0.01], paint.black)
  }
  if (back) {
    const z = l / 2
    face([-0.82, 1.5, z + 0.02], [0.82, 1.5, z + 0.02], [0.8, 2.86, z - 0.13], [-0.8, 2.86, z - 0.13], paint.glass, [0.6, 0.6, 1.2, 1.2])
    for (const e of [-1, 1]) {
      box(e * 1.08, 1.12, z - 0.14, 0.1, 0.4, 0.1, 0xd8261c)
      box(e * 1.08, 0.82, z - 0.14, 0.1, 0.12, 0.1, 0xf09a2a)
    }
  }
  return m.build()
}

const oldRows: readonly Row[] = [[0.3, 1.0, 0.16, 0.16], [0.42, 1.1, 0.04, 0.04], [0.8, 1.1, 0, 0], [1.42, 1.1, 0.03, 0.03], [2.6, 1.07, 0.2, 0.2], [2.88, 1.03, 0.26, 0.26], [3.06, 0.82, 0.5, 0.5]]
const oldStrips: readonly Strip[] = [
  [paint.dark, paint.dark, paint.dark, paint.dark],
  [paint.red, paint.red, paint.red, paint.red],
  [paint.cream, paint.cream, paint.cream, paint.cream],
  [paint.glass, paint.red, paint.glass, paint.glass],
  [paint.red, paint.red, paint.red, paint.red],
  [paint.grey, paint.grey, paint.grey, paint.grey],
]
/** Half k of the old tram. */
function oldPart(k: number) {
  const l = oldTram.parts[k],
    front = k === 0,
    { m, box, face, trim, pantograph, bellows } = part(l, oldRows, oldStrips, { front, back: !front }, [0.74, 0.62]),
    end = front ? -1 : 1
  bellows(-end)
  // Window posts in the body's red, the lower edge of the sliding panes, and a thin red line under the glass.
  for (const e of [-1, 1]) {
    for (let j = 0; j < 7; j++) trim(e * 1.105, 2.0, end * (l / 2 - 0.95 - j * 1.22), 1.2, 0.13, paint.red)
    trim(e * 1.095, 2.28, -end * 0.3, 0.04, l - 2, 0xc8c4b8)
    trim(e * 1.115, 1.42, 0, 0.09, l - 1.6, paint.red)
  }
  // Folding doors on the right, bogies below, a heater box and the pantograph on the roof.
  for (const o of [front ? -3.1 : -2.9, front ? 2.6 : 2.9]) {
    face([1.112, 0.45, o - 0.62], [1.112, 0.45, o + 0.62], [1.085, 2.62, o + 0.62], [1.085, 2.62, o - 0.62], paint.red)
    for (const s of [-0.31, 0.31]) face([1.125, 0.72, o + s - 0.24], [1.125, 0.72, o + s + 0.24], [1.1, 2.5, o + s + 0.24], [1.1, 2.5, o + s - 0.24], paint.glass, [0.6, 0.6, 1.2, 1.2])
  }
  for (const z of [-0.95, 0.95]) box(0, 0.26, end * 0.6 + z, 1.7, 0.5, 0.62, 0x35302c)
  box(0, 3.14, -end * 1.6, 1.1, 0.18, 1.8, 0x7d8387)
  if (front) pantograph(-1.5)
  const z = end * (l / 2)
  for (const e of [-1, 1]) {
    // Round lamps read as small bright squares with a dark rim from any distance the runner sees them.
    box(e * 0.56, 0.98, z - end * 0.01, 0.3, 0.3, 0.06, 0x3b3f44)
    box(e * 0.56, 0.98, z + end * 0.02, 0.21, 0.21, 0.06, front ? 0xfff4d2 : 0xc8241c)
    if (front) box(e * 1.24, 2.05, z + 0.55, 0.12, 0.42, 0.1, paint.dark)
  }
  box(0, 0.5, z, 1.3, 0.14, 0.14, paint.dark)
  box(0, 0.36, z + end * 0.14, 0.2, 0.16, 0.34, paint.dark)
  // White route board over the windscreen, and the dark middle post of a wiper.
  face([-0.66, 2.38, z - end * 0.145], [0.66, 2.38, z - end * 0.145], [0.66, 2.62, z - end * 0.18], [-0.66, 2.62, z - end * 0.18], front ? 0xf6f4ec : paint.glass)
  if (front) box(0.1, 1.66, z + 0.03, 0.8, 0.03, 0.03, paint.black)
  return m.build()
}

/**
 * The trams on the road beside the pavement of the streets that `runs` names, joint by joint along their way. Lite has
 * the plain models above, the photo tiers the smooth ones of `tram-look.ts`.
 */
export function trams(route: Route, runs: (section: number) => boolean, tier: Tier = 'lite') {
  const plain = tier === 'lite' ? new T.MeshLambertMaterial({ vertexColors: true }) : undefined,
    group = new T.Group()
  const add = (g: T.BufferGeometry, material: T.Material) => {
    const mesh = new T.InstancedMesh(g, material, 8)
    mesh.frustumCulled = false
    // Nothing is out before the first update (the menu's street may never call for one).
    mesh.count = 0
    mesh.visible = false
    group.add(mesh)
    return mesh
  }
  const make = (kind: Tram, k: number) => {
    if (tier === 'lite') return add(kind.id === 'new' ? newPart(k) : oldPart(k), plain!)
    const look = (kind.id === 'new' ? newLook : oldLook)(k, kind.parts[k], tier === 'max')
    return add(look.build(), tramMaterial(look, tier))
  }
  const fresh = [0, 1, 2, 4].map((k) => make(newTram, k)),
    // The second and the fourth part are the same but for the pantograph; both carry the second's.
    meshes = { new: [fresh[0], fresh[1], fresh[2], fresh[1], fresh[3]], old: [make(oldTram, 0), make(oldTram, 1)] },
    all = group.children as T.InstancedMesh[]
  const at: RoadCar = { x: 0, d: 0, yaw: 0, travel: 0 },
    head = { x: 0, z: 0, yaw: 0 },
    tail = { x: 0, z: 0, yaw: 0 },
    node = new T.Object3D()
  return {
    mesh: group,
    update(z: number, time: number) {
      for (const mesh of all) mesh.count = 0
      const path = frame(route, z)
      for (let i = Math.max(0, Math.floor((z - 20) / length)); i <= Math.floor((z + length) / length); i++) {
        if (route.typeAt(i).id !== 'pavement' || !runs(i)) continue
        for (let r = 0; r < pavementRoad.length; r++) {
          const kind = tramOf(i, r)
          roadCar(i, r, tramCar, time, at)
          path(at.x, i * length + at.d, head)
          for (let k = 0, behind = 0; k < kind.parts.length; k++) {
            const x = at.x,
              d = at.d
            roadCar(i, r, tramCar, time, at, (behind += kind.parts[k]))
            path(at.x, i * length + at.d, tail)
            const along = i * length + (d + at.d) / 2 - z,
              mesh = meshes[kind.id][k]
            // Between its two joints; a part still waiting far down the side street is not drawn.
            if (along > -20 && along < length && (x + at.x) / 2 > -36 && mesh.count < 8) {
              node.position.set((head.x + tail.x) / 2, 0, (head.z + tail.z) / 2)
              node.rotation.y = Math.atan2(tail.x - head.x, tail.z - head.z)
              node.updateMatrix()
              mesh.setMatrixAt(mesh.count++, node.matrix)
            }
            head.x = tail.x
            head.z = tail.z
          }
        }
      }
      for (const mesh of all) {
        mesh.visible = mesh.count > 0
        mesh.instanceMatrix.needsUpdate = true
      }
    },
    dispose() {
      for (const mesh of all) {
        mesh.geometry.dispose()
        ;(mesh.material as T.Material).dispose()
        mesh.dispose()
      }
    },
  }
}
