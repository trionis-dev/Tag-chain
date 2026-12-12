import * as T from 'three'
import { config } from '../config'
import { faceMaterial, hand, skull } from '../skins/anatomy'
import { action, pose, type Rig } from '../skins/poses'
import type { Actor } from '../simulation'
import type { Model, Pose } from '../look'
import { Shape, ring, shapeMaterial, type Rect, type Skin, type Surf, type V3 } from './shape'

/** What one person wears. Heights in metres on a 1.9 m figure (with cap); `scale` shrinks the whole figure. */
export interface Outfit {
  /** Role whose result pose applies (runner is caught, chaser stops); the crowd leaves it out. */
  role?: 'runner' | 'chaser'
  scale: number
  /** Width of the torso and sleeves against the base figure. */
  girth: number
  /** Coat or jacket: front and back panels (the same look when one is given), sleeves, hem height and flare. */
  coat: Surf
  coatBack?: Surf
  sleeve: Surf
  hem: number
  flare: number
  legs: Surf
  /** Leg width against the base figure (tights are thinner than trousers). */
  legWidth: number
  shoes: Surf
  sole: number
  /** Boot shaft over the ankle. */
  boots?: Surf
  skin: number
  hair: number
  /** Portrait cell on the faces sheet: column, row from the bottom. */
  face: [number, number]
  cap?: { crown: Surf; brim: Surf; flat: number }
  hood?: Surf
  scarf?: Surf
  ponytail?: boolean
  /** Blue-yellow sleeve patch (chaser and van officers only). */
  patch?: Surf
  belt?: Surf
  bag?: { body: Surf; w: number; h: number; d: number }
}
const B = { body: 0, torso: 1, head: 2, shoulder: [3, 5], elbow: [4, 6], hip: [7, 10], knee: [8, 11], ankle: [9, 12] }
const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
const flat = (c: V3, rx: number, rz: number, n: number, e = 2) => ring(c, [rx, 0, 0], [0, 0, rz], n, e)
const point = (c: V3, n: number) => Array.from({ length: n }, (): V3 => [...c])
/** Ellipsoid as a grid with collapsed poles: rows from the top down. */
function ball(c: V3, r: V3, rows: number, cols: number) {
  return Array.from({ length: rows + 1 }, (_, i) => {
    const phi = (i / rows) * Math.PI
    return flat([c[0], c[1] + r[1] * Math.cos(phi), c[2]], r[0] * Math.sin(phi), r[2] * Math.sin(phi), cols)
  })
}
/**
 * One person as a single skinned surface: torso, sleeves and legs are continuous tubes that bend smoothly at
 * waist, elbows and knees; head, hands, shoes and accessories ride on their bones. Local -Z is forward. The
 * bones are the pivots of `skins/poses.ts`, so every pose stays a pure function of the simulation state.
 */
export function human(o: Outfit, photo: boolean, detail: 0 | 1, maps: { atlas?: T.Texture; cloth?: T.Texture; faces?: T.Texture } = {}) {
  const s = new Shape(photo)
  const n = detail ? 12 : 8,
    an = detail ? 8 : 5,
    ln = detail ? 10 : 6
  const g = o.girth
  const skin: Surf = { color: o.skin, rough: 0.6 }
  const dark: Surf = { color: 0x101114, rough: 1 }
  // ---- torso: hem lip, body, shoulders, collar. Front and back take their own cloth panels.
  const profile: [number, number, number, number][] = [
    [0.975, 0.192, 0.14, 0],
    [1.1, 0.19, 0.135, 0],
    [1.25, 0.2, 0.138, 0.005],
    [1.38, 0.214, 0.135, 0.01],
    [1.47, 0.216, 0.124, 0.012],
    [1.52, 0.206, 0.112, 0.014],
    [1.55, 0.15, 0.1, 0.015],
    [1.572, 0.098, 0.09, 0.015],
    [1.59, 0.074, 0.08, 0.01],
  ]
  const rows: V3[][] = [point([0, o.hem + 0.012, 0], n)]
  const lip = 0.192 * g + o.flare
  rows.push(flat([0, o.hem, 0], lip * 0.88, (0.14 * g + o.flare) * 0.88, n, 2.3))
  for (let y = o.hem + 0.02; y < 0.975; y += 0.13) {
    const k = (0.975 - y) / Math.max(0.01, 0.975 - o.hem)
    rows.push(flat([0, y, 0], 0.192 * g + o.flare * k, 0.14 * g + o.flare * k, n, 2.3))
  }
  for (const [y, rx, rz, dz] of profile) rows.push(flat([0, y, dz], rx * (y < 1.5 ? g : 1), rz * (y < 1.5 ? g : 1), n, 2.3))
  const top = 1.572
  s.grid(rows, {
    wrap: true,
    uv: (_i, j, p) => [0.5 + 0.5 * Math.cos((j / n) * Math.PI * 2), Math.max(0, Math.min(1, (p[1] - o.hem) / (top - o.hem)))],
    paint: (c, _n, i) => (i === 0 ? dark : o.belt && Math.abs(c[1] - 1.03) < 0.035 ? o.belt : c[2] > 0 ? (o.coatBack ?? o.coat) : o.coat),
    skin: (_i, _j, p): Skin => ({ a: B.torso, b: B.body, w: smooth(0.9, 1.12, p[1]) }),
  })
  // ---- pelvis under the hem and the neck.
  s.grid([point([0, 0.79, 0], n), flat([0, 0.83, 0], 0.13, 0.1, n), flat([0, 0.9, 0], 0.16, 0.115, n), flat([0, 0.98, 0], 0.162, 0.116, n), point([0, 1.0, 0], n)], {
    wrap: true,
    paint: () => o.legs,
    skin: () => ({ a: B.body }),
  })
  s.grid([flat([0, 1.55, 0.01], 0.06, 0.062, an), flat([0, 1.6, 0.005], 0.056, 0.06, an), flat([0, 1.68, 0], 0.058, 0.062, an)], {
    wrap: true,
    paint: () => skin,
    skin: (_i, _j, p) => ({ a: B.head, b: B.torso, w: smooth(1.57, 1.62, p[1]) }),
  })
  // ---- arms: shoulder cap, sleeve, cuff; the seam of the texture runs along the inner side.
  const sleeve: [number, number][] = [
    [1.53, 0.02],
    [1.52, 0.042],
    [1.49, 0.062],
    [1.45, 0.068],
    [1.35, 0.062],
    [1.27, 0.056],
    [1.22, 0.054],
    [1.12, 0.05],
    [1.02, 0.045],
    [0.985, 0.047],
    [0.972, 0.046],
  ]
  for (const [k, side] of [-1, 1].entries()) {
    const x = side * 0.211
    const arm = sleeve.map(([y, r]) => ring([x, y, 0], [-side * r * g, 0, 0], [0, 0, r * g], an))
    s.grid([...arm, point([x, 0.975, 0], an)], {
      wrap: true,
      paint: (_c, _n, i) => (i >= sleeve.length - 1 ? dark : o.sleeve),
      skin: (_i, _j, p) => ({ a: B.shoulder[k], b: B.elbow[k], w: smooth(1.19, 1.3, p[1]) }),
    })
    // Fingers on the photo tiers, a mitten on lite.
    if (detail) s.add(hand(side).translate(x, 0.964, 0), skin, { a: B.elbow[k] })
    else s.grid(ball([x, 0.925, -0.01], [0.034, 0.062, 0.045], 3, an), { wrap: true, paint: () => skin, skin: () => ({ a: B.elbow[k] }) })
    if (o.patch && side < 0) s.add(new T.PlaneGeometry(0.07, 0.07).rotateY(-Math.PI / 2).translate(x - 0.07 * g, 1.43, 0), o.patch, { a: B.shoulder[k] })
  }
  // ---- legs and shoes.
  const leg: [number, number, number][] = [
    [0.93, 0.085, 0.095],
    [0.8, 0.088, 0.098],
    [0.65, 0.078, 0.085],
    [0.52, 0.064, 0.068],
    [0.46, 0.06, 0.064],
    [0.36, 0.062, 0.07],
    [0.2, 0.05, 0.054],
    [0.09, 0.046, 0.05],
  ]
  for (const [k, side] of [-1, 1].entries()) {
    const x = side * 0.1,
      w = o.legWidth
    s.grid([...leg.map(([y, rx, rz]) => ring([x, y, 0], [-side * rx * w, 0, 0], [0, 0, rz * w], ln)), point([x, 0.08, 0], ln)], {
      wrap: true,
      paint: (_c, _n, i) => (i >= leg.length - 1 ? dark : o.legs),
      skin: (_i, _j, p) => ({ a: B.hip[k], b: B.knee[k], w: smooth(0.42, 0.56, p[1]) }),
    })
    if (o.boots)
      s.grid([flat([x, 0.1, 0.01], 0.05, 0.056, ln), flat([x, 0.25, 0.005], 0.056, 0.06, ln), flat([x, 0.27, 0.005], 0.05, 0.054, ln)], {
        wrap: true,
        paint: () => o.boots!,
        skin: () => ({ a: B.knee[k] }),
      })
    const shoe: [number, number, number][] = [
      [0.07, 0.04, 0.105],
      [0, 0.05, o.boots ? 0.14 : 0.118],
      [-0.09, 0.055, 0.088],
      [-0.17, 0.051, 0.058],
      [-0.215, 0.036, 0.038],
    ]
    s.grid(
      [point([x, 0.05, 0.085], ln), ...shoe.map(([z, hw, h]) => ring([x, h / 2, z], [hw, 0, 0], [0, h / 2, 0], ln, 2.8)), point([x, 0.02, -0.226], ln)],
      { wrap: true, paint: (c) => (c[1] < 0.022 ? { color: o.sole, rough: 0.9 } : o.shoes), skin: () => ({ a: B.ankle[k] }) },
    )
  }
  // ---- head: ears, hair, headwear. The face itself is a separate lit relief head on the head bone.
  const head: Skin = { a: B.head }
  const hy = 1.6
  for (const side of [-1, 1]) s.add(new T.SphereGeometry(0.024, detail ? 6 : 4, detail ? 4 : 3).scale(0.54, 1.42, 0.83).translate(side * 0.105, hy + 0.148, -0.007), skin, head)
  const hair: Surf = { color: o.hair, rough: 0.7 }
  if (!o.scarf) s.grid(ball([0, hy + 0.178, 0.026], [0.118, 0.128, 0.12], detail ? 6 : 4, n), { wrap: true, paint: (c) => (c[2] < -0.05 && c[1] < hy + 0.215 ? null : hair), skin: () => head })
  if (o.ponytail) s.grid([flat([0, hy + 0.2, 0.12], 0.035, 0.035, an), flat([0, hy + 0.13, 0.16], 0.04, 0.04, an), flat([0, hy - 0.02, 0.15], 0.03, 0.03, an), point([0, hy - 0.1, 0.14], an)], { wrap: true, paint: () => hair, skin: () => head })
  if (o.cap) {
    const crown = new T.SphereGeometry(0.124, detail ? 16 : 10, detail ? 6 : 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.03, o.cap.flat, 1.07).translate(0, hy + 0.222, 0)
    s.add(crown, o.cap.crown, head)
    const brim = new T.CircleGeometry(0.1, detail ? 12 : 8, 0, Math.PI).rotateX(-Math.PI / 2 + 0.12).scale(1.15, 1, 0.95).translate(0, hy + 0.222, -0.098)
    const under = brim.clone().translate(0, -0.006, 0)
    under.index && under.setIndex([...under.index.array].reverse())
    under.computeVertexNormals()
    s.add(brim, o.cap.brim, head).add(under, dark, head)
  }
  if (o.scarf) {
    // Headscarf: a shell over the hair that leaves the face open, with a knot under the chin and a tail behind.
    s.grid(ball([0, hy + 0.165, 0.012], [0.134, 0.152, 0.14], detail ? 7 : 5, n), {
      wrap: true,
      paint: (c, nrm) => (nrm[2] < -0.62 && c[1] < hy + 0.215 ? null : o.scarf!),
      skin: () => head,
    })
    s.grid(ball([0, hy + 0.01, -0.1], [0.045, 0.035, 0.035], 3, an), { wrap: true, paint: () => o.scarf!, skin: () => head })
    s.grid([flat([0, hy + 0.06, 0.1], 0.11, 0.05, an), flat([0, hy - 0.06, 0.13], 0.13, 0.035, an), point([0, hy - 0.16, 0.135], an)], { wrap: true, paint: () => o.scarf!, skin: () => ({ a: B.torso }) })
  }
  if (o.hood) s.grid(ball([0, 1.5, 0.135], [0.155, 0.105, 0.075], detail ? 5 : 3, n), { wrap: true, paint: () => o.hood!, skin: () => ({ a: B.torso }) })
  if (o.bag) {
    // Carried in the right hand: straps up to the fist, a soft rounded body below.
    const { w, h, d, body } = o.bag
    const x = 0.211 + 0.02,
      y1 = 0.89
    const bag: Skin = { a: B.elbow[1] }
    s.grid(
      [point([x, y1 - 0.01, 0], n), flat([x, y1 - 0.02, 0], w * 0.42, d * 0.46, n, 4), flat([x, y1 - h * 0.5, 0], w * 0.5, d * 0.5, n, 4), flat([x, y1 - h, 0], w * 0.46, d * 0.48, n, 4), point([x, y1 - h - 0.01, 0], n)],
      { wrap: true, paint: () => body, skin: () => bag },
    )
    for (const e of [-1, 1]) s.grid([flat([x, 0.955, 0], 0.008, 0.012, 4), flat([x, y1 - 0.02, e * d * 0.3], 0.008, 0.012, 4)], { wrap: true, paint: () => dark, skin: () => bag })
  }
  // ---- skeleton in the rest pose of skins/poses.ts.
  const bone = (parent: T.Object3D, x: number, y: number, z = 0) => {
    const b = new T.Bone()
    b.position.set(x, y, z)
    parent.add(b)
    return b
  }
  const root = new T.Group()
  const body = bone(root, 0, 0.94),
    torso = bone(body, 0, 0.04),
    headBone = bone(torso, 0, 0.62)
  const arms = [-1, 1].map((side) => {
    const shoulder = bone(torso, side * 0.211, 0.544)
    return { shoulder, elbow: bone(shoulder, 0, -0.28) }
  })
  const legs = [-1, 1].map((side) => {
    const hip = bone(body, side * 0.1, 0),
      knee = bone(hip, 0, -0.45)
    return { hip, knee, ankle: bone(knee, 0, -0.44) }
  })
  const bones = [body, torso, headBone, arms[0].shoulder, arms[0].elbow, arms[1].shoulder, arms[1].elbow, ...legs.flatMap((l) => [l.hip, l.knee, l.ankle])]
  const material = shapeMaterial({ photo, map: maps.atlas, map2: maps.cloth })
  const mesh = new T.SkinnedMesh(s.build(), material)
  mesh.frustumCulled = false
  mesh.castShadow = mesh.receiveShadow = photo
  root.add(mesh)
  root.updateMatrixWorld(true)
  mesh.bind(new T.Skeleton(bones))
  const face = new T.Mesh(
    skull(detail ? 20 : 10, detail ? 14 : 7).scale(0.221, 0.28, 0.238).translate(0, 0.158, -0.013),
    photo && maps.faces ? faceMaterial(maps.faces, o.face) : new T.MeshLambertMaterial({ color: o.skin }),
  )
  face.castShadow = photo
  headBone.add(face)
  if (!photo)
    for (const side of [-1, 1]) {
      const eye = new T.Mesh(new T.SphereGeometry(0.012, 5, 4), new T.MeshBasicMaterial({ color: 0x241c1c }))
      eye.position.set(side * 0.044, 0.165, -0.123)
      headBone.add(eye)
    }
  root.scale.setScalar(o.scale)
  const rig: Rig = { body, torso, head: headBone, arms, legs }
  const fx = new T.Group()
  body.add(fx)
  const slots = { head: headBone as unknown as T.Group, torso: torso as unknown as T.Group, feet: legs.map((l) => l.hip as unknown as T.Group), fx }
  const model: Model = {
    root,
    slots,
    animate: (p: Pose, phase: number, t: number) => pose(rig, p, phase, t),
    update(a: Actor, phase: number, blend: number, result?: string | null) {
      root.position.x += (a.lane * config.lane - root.position.x) * blend
      root.position.z = -a.z
      const anim = action(a, result, o.role ?? 'runner')
      pose(rig, anim.pose, phase, anim.t)
      if (a.hit) body.rotation.z += 0.08 * Math.sin(a.hit)
    },
  }
  return { ...model, rig, triangles: s.triangles + (face.geometry.index?.count ?? face.geometry.getAttribute('position').count) / 3 }
}
/** Walking pace for the crowd: short stride, low arm swing, the bag arm held still when `carry` is set. */
export function stroll(r: Rig, phase: number, carry = false, stoop = 0) {
  pose(r, 'stop', 0, 0)
  r.body.position.y = 0.94 - 0.012 + 0.018 * Math.abs(Math.cos(phase))
  r.torso.rotation.x = -0.05 - stoop
  r.torso.rotation.y = 0.06 * Math.sin(phase)
  r.head.rotation.x = stoop * 0.6
  r.legs.forEach(({ hip, knee, ankle }, i) => {
    const q = phase + (i ? Math.PI : 0)
    hip.rotation.x = 0.36 * Math.sin(q)
    knee.rotation.x = -(0.08 + 0.5 * Math.max(0, Math.cos(q - 0.4)))
    ankle.rotation.x = 0.15 * Math.max(0, -Math.sin(q))
  })
  r.arms.forEach(({ shoulder, elbow }, i) => {
    const q = phase + (i ? 0 : Math.PI)
    const still = carry && i === 1
    shoulder.rotation.set(still ? 0.05 : 0.3 * Math.sin(q), 0, (i ? 1 : -1) * 0.07)
    elbow.rotation.x = still ? 0.08 : 0.25 + 0.1 * Math.sin(q)
  })
}
// ---------------------------------------------------------------------------------------------- wardrobe
/** Atlas region in pixels (x, y from the top, w, h) of a square sheet to a uv rectangle. */
const px = (x: number, y: number, w: number, h: number, size = 512): Rect => [x / size, 1 - (y + h) / size, (x + w) / size, 1 - y / size]
/** Cell of the 4x4 `cast` fabric atlas by column and row from the top. */
const cell = (c: number, r: number): Rect => [c / 4, 1 - (r + 1) / 4, (c + 1) / 4, 1 - r / 4]
const fabric = (color: number, c: number, r: number, tile: [number, number], rough = 0.9): Surf => ({ color, rough, tex: { map: 1, rect: cell(c, r), tile, tint: color } })
/** Runner: blue hoodie with the hood down, jeans, pink cap, white trainers. Atlas `runner`, cloth sheet as map 2. */
export const runnerOutfit: Outfit = {
  scale: 1,
  girth: 1,
  coat: { color: 0x2f6fd0, tex: { map: 2, rect: [0.93, 0.52, 0.57, 0.9] } },
  coatBack: { color: 0x2f6fd0, tex: { map: 2, rect: [0.07, 0.52, 0.43, 0.9] } },
  sleeve: { color: 0x2f6fd0, tex: { map: 2, rect: [0.13, 0.58, 0.31, 0.8] } },
  hood: { color: 0x2a63c0, tex: { map: 2, rect: [0.15, 0.86, 0.35, 0.98] } },
  hem: 0.955,
  flare: 0,
  legs: { color: 0x27315c, tex: { map: 1, rect: px(8, 262, 150, 116), tint: 0x4a5d9c } },
  legWidth: 1,
  shoes: { color: 0xf2f2f4, rough: 0.6, tex: { map: 1, rect: px(384, 448, 128, 64) } },
  sole: 0xe8e8ea,
  skin: 0xe2a47e,
  hair: 0x372721,
  face: [0, 2],
  cap: { crown: { color: 0xff3d8f, tex: { map: 1, rect: px(256, 384, 128, 128) } }, brim: { color: 0xff3d8f, tex: { map: 1, rect: px(384, 384, 128, 64) } }, flat: 0.8 },
}
/** Chaser: pixel-pattern uniform and patrol cap, boots, the small blue-yellow sleeve patch and nothing else. */
export const chaserOutfit: Outfit = {
  role: 'chaser',
  scale: 1,
  girth: 1.03,
  coat: { color: 0x778451, tex: { map: 2, rect: [0.93, 0.03, 0.57, 0.42] } },
  coatBack: { color: 0x778451, tex: { map: 2, rect: [0.07, 0.03, 0.43, 0.42] } },
  sleeve: { color: 0x778451, tex: { map: 2, rect: [0.1, 0.08, 0.3, 0.3] } },
  hem: 0.93,
  flare: 0,
  legs: { color: 0x465138, tex: { map: 2, rect: [0.1, 0.08, 0.3, 0.3] } },
  legWidth: 1.06,
  shoes: { color: 0x8a6a4a, rough: 0.7, tex: { map: 1, rect: px(384, 448, 128, 64) } },
  boots: { color: 0x8a6a4a, rough: 0.7, tex: { map: 1, rect: px(384, 448, 128, 64) } },
  sole: 0x1a1a1c,
  skin: 0xdba07a,
  hair: 0x2e2420,
  face: [1, 2],
  cap: { crown: { color: 0x58683f, tex: { map: 1, rect: px(256, 384, 128, 128) } }, brim: { color: 0x58683f, tex: { map: 1, rect: px(384, 384, 128, 64) } }, flat: 0.62 },
  patch: { color: 0x1374ea, tex: { map: 1, rect: px(384, 128, 64, 64) } },
}
/** Grandmother with a bag: long quilted coat, floral headscarf, dark tights, checked tote. Atlas `cast`. */
export const grandmotherOutfit: Outfit = {
  scale: 0.9,
  girth: 1.12,
  coat: fabric(0x4d6464, 1, 1, [3, 3]),
  sleeve: fabric(0x4d6464, 1, 1, [1, 2]),
  hem: 0.46,
  flare: 0.05,
  legs: fabric(0x2a2426, 1, 0, [1, 2]),
  legWidth: 0.82,
  shoes: fabric(0x2e2e30, 2, 0, [1, 1], 0.6),
  sole: 0x151516,
  skin: 0xdcae92,
  hair: 0xd8d4d0,
  face: [2, 1],
  scarf: { color: 0x8a3046, rough: 0.9, tex: { map: 1, rect: cell(3, 1), tile: [3, 2] } },
  bag: { body: { color: 0x3e62b0, rough: 0.9, tex: { map: 1, rect: cell(0, 2), tile: [3, 2] } }, w: 0.2, h: 0.36, d: 0.4 },
}
/** Woman in a belted beige trench coat, jeans, brown boots, ponytail and a leather handbag. Atlas `cast`. */
export const womanOutfit: Outfit = {
  scale: 0.95,
  girth: 0.9,
  coat: fabric(0xdcc6a8, 3, 0, [3, 3]),
  sleeve: fabric(0xdcc6a8, 3, 0, [1, 2]),
  hem: 0.56,
  flare: 0.03,
  legs: fabric(0x4a6e96, 3, 2, [1, 3]),
  legWidth: 0.86,
  shoes: fabric(0x5e3a2e, 2, 0, [1, 1], 0.5),
  boots: fabric(0x5e3a2e, 2, 0, [1, 1], 0.5),
  sole: 0x1c1410,
  skin: 0xe6b497,
  hair: 0x4a2e20,
  face: [1, 0],
  ponytail: true,
  belt: fabric(0xb89e80, 3, 0, [3, 1]),
  bag: { body: fabric(0x6e3e2e, 2, 0, [2, 1], 0.5), w: 0.12, h: 0.24, d: 0.32 },
}
