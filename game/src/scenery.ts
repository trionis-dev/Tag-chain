import * as T from 'three'
import { frame, width } from './path'
import { length, Route } from './routes'
import type { Tier, StreetLook } from './look'
import { Mesher, type UV } from './skins/kit'
type V = [number, number, number]
/** Continuous road ribbon in a local path frame, rebuilt only when the section window changes. */
export function scenery(scene: T.Scene, route: Route, tier: Tier, photo?: StreetLook) {
  scene.add(new T.HemisphereLight(0xfffaff, 0xe5dbc6, photo ? 1.45 : 0.35))
  const max = tier === 'max'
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
  const specials = new Map<string, T.MeshBasicMaterial>()
  const props = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), 450)
  props.frustumCulled = false
  scene.add(props)
  const dummy = new T.Object3D(),
    color = new T.Color()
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
    for (const s of route.slots) {
      const start = s.index * length,
        walk = s.type.id === 'pavement'
      const own = ['courtyard', 'park', 'underpass'].includes(s.type.id)
      const detail = walk ? 'shops' : own ? s.type.id : s.type.cars ? 'junction' : ''
      if (detail && photo?.detail && !specials.has(detail)) {
        const mat = material()
        specials.set(detail, mat)
        photo
          .detail(detail)
          .then((tex) => {
            mat.map = tex
            mat.needsUpdate = true
          })
          .catch(() => {})
      }
      for (let j = 0; j < length; j += 3) {
        const d = start + j
        const strip = (mat: T.Material, l: number, r: number, y: number, tint: number, uv: UV = [0, 0, 1, 1]) =>
          mesh(mat).quad(point(l, y, d), point(r, y, d), point(r, y, d + 3), point(l, y, d + 3), uv, tint)
        // Own photographic sheet (4x4 cells, see assets-src/gameplay-v2/README.md) for courtyard, park, underpass.
        const sheet = own ? specials.get(s.type.id) : undefined
        const cellUV = (n: number, rx = 1, ry = 1): UV => {
          const u = (n % 4) / 4 + 0.004,
            v = 1 - (Math.floor(n / 4) + 1) / 4 + 0.004
          return [u, v, u + 0.242 * rx, v + 0.242 * ry]
        }
        const kind = s.type.id,
          local = j
        const stairs = kind === 'underpass' && (local < 8 || local >= length - 8)
        if (sheet) {
          // Ground: courtyard asphalt with manholes, park gravel, underpass floor tiles or stairs at both ends.
          const ground = kind === 'courtyard' ? 9 : kind === 'park' ? 0 : stairs ? 4 : 1
          strip(sheet, -4, 4, 0, 0xffffff, cellUV(ground))
        } else strip(walk ? pavement : road, -4, 4, 0, photo ? 0xffffff : s.type.surface, [0, 0, 2, 1])
        if (kind === 'underpass') {
          // Tunnel between the stairs: tiled walls and a lit ceiling, so the street facades are hidden inside.
          if (!stairs) {
            for (const side of [-1, 1]) {
              const x = side * 4.6
              mesh(sheet ?? paint).quad(point(x, 0, d), point(x, 0, d + 3), point(x, 3.1, d + 3), point(x, 3.1, d), cellUV(0), sheet ? 0xd8d8e0 : 0x8a8a94)
            }
            mesh(sheet ?? paint).quad(point(-4.6, 3.1, d), point(4.6, 3.1, d), point(4.6, 3.1, d + 3), point(-4.6, 3.1, d + 3), cellUV(j % 9 === 0 ? 2 : 5), sheet ? 0xb0b0b8 : 0x505058)
          } else if (local === 0 || local === length - 9) {
            // Entry and exit: a portal frame over the stairs announces the tunnel.
            box(0, 3.3, d + 4, 9.6, 0.5, 0.6, 0x6a6a70)
            for (const side of [-1, 1]) box(side * 4.7, 1.6, d + 4, 0.4, 3.4, 0.6, 0x6a6a70)
          }
        }
        if (kind === 'courtyard' && local === 0) {
          // Gate arch at the entrance of the courtyard.
          box(0, 4.1, d + 1, 9.2, 0.8, 0.8, 0x8c7a66)
          for (const side of [-1, 1]) box(side * 4.4, 2, d + 1, 0.8, 4.2, 0.8, 0x8c7a66)
        }
        if (kind === 'park' && local === 0)
          for (const side of [-1, 1]) {
            // Park entrance: two stone pillars and the iron fence line.
            box(side * 4.3, 1.2, d + 1, 0.7, 2.4, 0.7, 0x9a958a)
            box(side * 4.3, 2.5, d + 1, 0.9, 0.25, 0.9, 0x7a766c)
          }
        for (const side of [-1, 1]) {
          if (sheet && j % 6 === 0) {
            // Lane edges stay readable on every surface.
            const x = (side * width(route, d)) / 2
            strip(paint, x - 0.045, x + 0.045, 0.03, kind === 'underpass' ? 0xf2d35a : 0xf4eee2)
          }
          if (sheet && kind === 'park') {
            // Lawn and a clipped hedge instead of facades; trees every 12 m.
            strip(sheet, side * 4, side * 8.6, 0.01, 0xffffff, cellUV(2))
            if (j % 6 === 0) {
              const x = side * 7.4
              mesh(sheet).quad(point(x, 0, d), point(x, 0, d + 6), point(x, 1.3, d + 6), point(x, 1.3, d), cellUV(9), 0xffffff)
            }
            if (j % 12 === 0) {
              box(side * 5.6, 1.6, d + 3, 0.28, 3.2, 0.28, 0x4a3a2c)
              box(side * 5.6, 4.1, d + 3, 2.6, 2.4, 2.6, 0x3f6a34)
            }
            if (j % 24 === 12) box(side * 4.9, 0.45, d, 0.6, 0.12, 1.8, 0x7a5a3c)
            continue
          }
          if (kind === 'underpass' && !stairs) continue
          if (sheet && kind === 'courtyard') {
            strip(sheet, side * 4, side * 8.6, 0.01, 0xffffff, cellUV(8))
            if (j % 12) continue
            // Courtyard walls: panel wall and balconies from the courtyard sheet, a bench and a laundry line.
            const x = side * 8.5
            const plane = (y: number, top: number, n: number) =>
              mesh(sheet).quad(point(x, y, d), point(x, y, d + 12), point(x, top, d + 12), point(x, top, d), cellUV(n), 0xffffff)
            plane(0, 4, j % 24 === 0 ? 2 : 0)
            for (let y = 4; y < 16; y += 4) plane(y, y + 4, 1)
            box(side * 5.2, 0.45, d + 6, 0.6, 0.12, 2, 0x6a4a32)
            if (j % 24 === 0) {
              box(side * 6.2, 2.3, d + 3, 0.06, 0.06, 6, 0xdddddd)
              box(side * 6.2, 1.9, d + 4, 0.04, 0.8, 0.9, [0xd8607a, 0x6a9ad8, 0xf0e0a0][(j / 24) % 3])
            }
            continue
          }
          strip(pavement, side * 4, side * 8.6, 0.01, photo ? 0xe0ded8 : 0xcac6b9)
          strip(paint, side * 3.9, side * 4, 0.025, walk ? 0xe87a42 : 0xffdd82)
          if (j % 6 === 0) {
            const x = (side * width(route, d)) / 2
            strip(paint, x - 0.045, x + 0.045, 0.03, 0xf4eee2)
          }
          if (j % 12 === 0) {
            const h = 14 + ((j / 12 + side + 2) % 3) * 3,
              x = side * 8.5 + side * 0.015
            const u = (j % 24) / 48,
              v = j % 36 === 0 ? 0.125 : 0.5625
            const plane = (layer: T.Material, y: number, top: number, uv: UV, tint: number) =>
              mesh(layer).quad(point(x, y, d), point(x, y, d + 12), point(x, top, d + 12), point(x, top, d), uv, tint)
            const tint = photo ? 0xffffff : [0xf8c389, 0xa6c8c0, 0xcc9b83][(j / 12) % 3]
            for (let y = 4; y < h; y += 4) plane(wall, y, y + 4, [u, v + 0.19, u + 0.5, v + 0.34], tint)
            plane(
              walk && specials.has('shops') ? specials.get('shops')! : wall,
              0,
              4,
              walk && photo ? [0.002, 0.503, 0.248, 0.747] : [u, v, u + 0.5, v + 0.187],
              tint,
            )
            if (!photo) for (let y = 2; y < h; y += 8) box(side * 8.44, y, d + 6, 0.14, 1.6, 9, 0x496782)
            if (j % 24 === 0 || max) {
              box(side * 5.2, 2.4, d, 0.12, 4.8, 0.12, 0x354455)
              box(side * 4.85, 4.8, d, 0.95, 0.15, 0.4, 0xffedb5)
              if (max) box(side * 5.42, 3.8, d, 0.38, 1.35, 0.76, 0x1b819b)
            }
          }
        }
        if (s.type.cars && j % 54 === 12) {
          const atlas = specials.get('junction')
          if (atlas) strip(atlas, -4, 4, 0.055, 0xffffff, [0.005, 0.756, 0.245, 0.994])
          for (let k = -3; k <= 3; k++) strip(paint, k - 0.3, k + 0.3, 0.064, 0xffffff)
        }
      }
    }
    for (const [mat, m] of surfaces) group.add(new T.Mesh(m.build(), mat))
    props.instanceMatrix.needsUpdate = true
    if (props.instanceColor) props.instanceColor.needsUpdate = true
  }
  return {
    rebuild,
    dispose() {
      for (const mat of [road, wall, paint, pavement, ...specials.values()]) {
        mat.dispose()
        mat.map?.dispose()
      }
    },
  }
}
