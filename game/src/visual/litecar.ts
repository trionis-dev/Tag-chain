import * as T from 'three'

/**
 * Lite car: one shared low-poly body (lower body, glass cabin, six-sided wheels, lamps) in flat vertex colours, no
 * texture, drawn instanced. Built 3.0 by 1.5 by 1.45 m and stored at unit size, so an instance's scale is its real
 * length, width and height. Front towards -z like the fleet model. White vertices take the instance's paint.
 */
export const liteNominal = { length: 3.0, width: 1.5, height: 1.45 }
/** Drawn sizes in metres: cars that block are as long and as wide as on medium and max, the footprint they collide with (`solid26`). */
export const liteSizes = {
  blocker: { length: 3.95, width: 1.72, height: 1.48 },
  street: { length: 3.6, width: 1.66, height: 1.45 },
}
const paint = 0xffffff,
  glass = 0x2a3a48,
  tyre = 0x16181c,
  head = 0xfff3c4,
  tail = 0xb3261e

export function liteCarGeometry() {
  const position: number[] = [],
    color: number[] = []
  const c = new T.Color()
  const { length: L, width: W, height: H } = liteNominal
  type P = [number, number, number]
  /** Centre the faces being added turn away from (each triangle is wound to face outwards from it). */
  let centre: P = [0, 0.55, 0]
  const u = new T.Vector3(),
    v = new T.Vector3()
  function tri(a: P, b: P, d: P, hex: number) {
    u.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(v.set(d[0] - a[0], d[1] - a[1], d[2] - a[2]))
    const out = (a[0] + b[0] + d[0]) / 3 - centre[0],
      up = (a[1] + b[1] + d[1]) / 3 - centre[1],
      back = (a[2] + b[2] + d[2]) / 3 - centre[2]
    if (u.x * out + u.y * up + u.z * back < 0) [b, d] = [d, b]
    c.setHex(hex)
    for (const p of [a, b, d]) {
      position.push(p[0] / W, p[1] / H, p[2] / L)
      color.push(c.r, c.g, c.b)
    }
  }
  // Quad a b d e, counter-clockwise seen from outside.
  const quad = (a: P, b: P, d: P, e: P, hex: number) => {
    tri(a, b, d, hex)
    tri(a, d, e, hex)
  }
  // Lower body: a box without its floor.
  const x = 0.75,
    y0 = 0.25,
    y1 = 0.85,
    zf = -1.5,
    zr = 1.5
  quad([-x, y1, zf], [-x, y1, zr], [x, y1, zr], [x, y1, zf], paint)
  quad([-x, y0, zf], [x, y0, zf], [x, y1, zf], [-x, y1, zf], paint)
  quad([x, y0, zr], [-x, y0, zr], [-x, y1, zr], [x, y1, zr], paint)
  quad([x, y0, zf], [x, y0, zr], [x, y1, zr], [x, y1, zf], paint)
  quad([-x, y0, zr], [-x, y0, zf], [-x, y1, zf], [-x, y1, zr], paint)
  // Cabin: sloped windscreen, near-upright rear window, glass sides, painted roof.
  centre = [0, 1.1, 0.45]
  const bx = 0.7,
    tx = 0.6,
    top = 1.45,
    bf = -0.75,
    br = 1.25,
    tf = -0.2,
    tr = 1.05
  quad([-tx, top, tf], [-tx, top, tr], [tx, top, tr], [tx, top, tf], paint)
  quad([-bx, y1, bf], [bx, y1, bf], [tx, top, tf], [-tx, top, tf], glass)
  quad([bx, y1, br], [-bx, y1, br], [-tx, top, tr], [tx, top, tr], glass)
  quad([bx, y1, bf], [bx, y1, br], [tx, top, tr], [tx, top, tf], glass)
  quad([-bx, y1, br], [-bx, y1, bf], [-tx, top, tf], [-tx, top, tr], glass)
  // Wheels: six-sided, outer face and tread (the inner face is never seen).
  const r = 0.3
  for (const s of [-1, 1])
    for (const wz of [-0.95, 0.95]) {
      const out = s * 0.79,
        inner = s * 0.55
      centre = [s * 0.67, r, wz]
      const ring: P[] = Array.from({ length: 6 }, (_, k) => {
        const a = (k / 6) * Math.PI * 2 + Math.PI / 6
        return [0, r + r * Math.sin(a), wz + r * Math.cos(a)]
      })
      for (let k = 1; k < 5; k++) {
        const a: P = [out, ...ring[0].slice(1)] as P,
          b: P = [out, ...ring[k].slice(1)] as P,
          d: P = [out, ...ring[k + 1].slice(1)] as P
        if (s > 0) tri(a, d, b, tyre)
        else tri(a, b, d, tyre)
      }
      for (let k = 0; k < 6; k++) {
        const p = ring[k],
          q = ring[(k + 1) % 6]
        const a: P = [inner, p[1], p[2]],
          b: P = [out, p[1], p[2]],
          d: P = [out, q[1], q[2]],
          e: P = [inner, q[1], q[2]]
        if (s > 0) quad(a, e, d, b, tyre)
        else quad(a, b, d, e, tyre)
      }
    }
  // Head and tail lamps just off the ends.
  centre = [0, 0.55, 0]
  for (const s of [-1, 1]) {
    const a = s * 0.45,
      b = s * 0.7
    const [l, rr] = s < 0 ? [b, a] : [a, b]
    quad([l, 0.6, zf - 0.005], [rr, 0.6, zf - 0.005], [rr, 0.75, zf - 0.005], [l, 0.75, zf - 0.005], head)
    quad([rr, 0.62, zr + 0.005], [l, 0.62, zr + 0.005], [l, 0.76, zr + 0.005], [rr, 0.76, zr + 0.005], tail)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  g.computeVertexNormals()
  return g
}

/** Flat colours; only the white (paint) vertices take the instance colour, glass, tyres and lamps keep theirs. */
export function liteCarMaterial() {
  const m = new T.MeshLambertMaterial({ vertexColors: true })
  m.customProgramCacheKey = () => 'lite-car'
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace(
      '#include <color_vertex>',
      `vColor = color;
      #ifdef USE_INSTANCING_COLOR
        if (min(color.r, min(color.g, color.b)) > 0.99) vColor *= instanceColor;
      #endif`,
    )
  }
  return m
}
