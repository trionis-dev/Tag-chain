import * as T from 'three'

/** Point or vector: x, y, z. */
export type V3 = [number, number, number]
/** UV rectangle: u0, v0 (bottom), u1, v1 (top). */
export type Rect = [number, number, number, number]
/**
 * Look of one quad. `color` is used as is on the flat (lite) look and where no texture applies. With `tex`, the
 * quad samples texture 1 or 2 of the body material inside `rect`; `tile` repeats the rect that many times per
 * unit of the quad's uv, `tint` multiplies the texel (default white).
 */
export interface Surf {
  color: number
  rough?: number
  metal?: number
  /** Emission as a multiple of the colour (lamps). */
  glow?: number
  /** Part number for materials that shade parts differently (vehicles); stored in `cell.x` of untextured quads. */
  part?: number
  tex?: { map: 1 | 2; rect: Rect; tile?: [number, number]; tint?: number }
}
/** Skin binding of a vertex: bone `a` with weight `w` (default 1), the rest on bone `b`. */
export interface Skin {
  a: number
  b?: number
  w?: number
}
interface Grid {
  /** The last column joins the first (closed ring). */
  wrap?: boolean
  /**
   * Direction the surface faces, for open panels and dishes; closed bodies are oriented outward automatically.
   * A row collapsed to a point (the centre of a dish) then faces this way too.
   */
  toward?: V3
  /** Look of the quad at row i, column j, given its centre and normal; null skips the quad. */
  paint: (center: V3, normal: V3, i: number, j: number) => Surf | null
  /** Texture coordinate of a grid point before `tex.rect` and `tex.tile` apply (default column and row share). */
  uv?: (i: number, j: number, p: V3) => [number, number]
  skin?: (i: number, j: number, p: V3) => Skin
}
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1
  return [a[0] / l, a[1] / l, a[2] / l]
}
const mean = (ps: V3[]): V3 => {
  const s: V3 = [0, 0, 0]
  for (const p of ps) for (let k = 0; k < 3; k++) s[k] += p[k] / ps.length
  return s
}
/**
 * Accumulates smooth lofted surfaces and rigid parts into one geometry: position, normal, uv, colour, `surf`
 * (roughness, metalness, glow, texture number), `cell` (atlas rectangle for tiled lookups) and, when any part
 * is skinned, skin indices and weights. Quads keep their own colour and uv while normals stay smooth across
 * the grid, so a body reads as one surface with sharp material borders (glass against paint, cuff against skin).
 */
export class Shape {
  private p: number[] = []
  private n: number[] = []
  private t: number[] = []
  private c: number[] = []
  private s: number[] = []
  private e: number[] = []
  private si: number[] = []
  private sw: number[] = []
  private skinned = false
  /** With `photo` quads carry texture lookups and white tints; without it they carry flat colours only. */
  constructor(readonly photo: boolean) {}
  private vertex(p: V3, n: V3, uv: [number, number], f: Surf, skin?: Skin) {
    const tex = this.photo ? f.tex : undefined
    const col = new T.Color(tex ? (tex.tint ?? 0xffffff) : f.color)
    this.p.push(...p)
    this.n.push(...n)
    this.t.push(...uv)
    this.c.push(col.r, col.g, col.b)
    this.s.push(f.rough ?? 0.85, f.metal ?? 0, f.glow ?? 0, tex ? tex.map : 0)
    const r = tex?.rect ?? [f.part ?? 0, 0, (f.part ?? 0) + 1, 1]
    this.e.push(r[0], r[1], r[2] - r[0], r[3] - r[1])
    this.si.push(skin?.a ?? 0, skin?.b ?? 0, 0, 0)
    this.sw.push(skin ? (skin.w ?? 1) : 1, skin ? 1 - (skin.w ?? 1) : 0, 0, 0)
    if (skin) this.skinned = true
  }
  /** Smooth surface through a grid of points: rows[i][j], i along the body, j around it. */
  grid(rows: V3[][], o: Grid) {
    const R = rows.length,
      C = rows[0].length
    const at = (i: number, j: number) => rows[i][o.wrap ? (j + C) % C : Math.max(0, Math.min(C - 1, j))]
    const centers = rows.map(mean)
    const all = mean(centers)
    const normals: V3[][] = []
    let outward = 0
    for (let i = 0; i < R; i++) {
      normals.push([])
      for (let j = 0; j < C; j++) {
        const du = sub(at(i, j + 1), at(i, j - 1)),
          dv = sub(rows[Math.min(R - 1, i + 1)][j], rows[Math.max(0, i - 1)][j])
        let n = cross(dv, du)
        // A row collapsed to a point (cap): the normal follows the body axis.
        if (Math.hypot(...n) < 1e-9) n = sub(centers[i], centers[i === 0 ? 1 : i - 1])
        n = unit(n)
        outward += n[0] * (rows[i][j][0] - all[0]) + n[1] * (rows[i][j][1] - all[1]) + n[2] * (rows[i][j][2] - all[2])
        normals[i].push(n)
      }
    }
    const collapsed = (i: number) => Math.max(...rows[i].map((q) => Math.hypot(...sub(q, centers[i])))) <= 1e-6
    const t = o.toward
    if (t) outward = normals.filter((_, i) => !collapsed(i)).flat().reduce((sum, n) => sum + n[0] * t[0] + n[1] * t[1] + n[2] * t[2], 0)
    const inward = outward < 0
    if (inward) for (const row of normals) for (const n of row) for (let k = 0; k < 3; k++) n[k] = -n[k] || 0
    // Collapsed rows: point along the axis away from the body after orientation (or the way an open dish faces).
    for (const i of [0, R - 1]) {
      if (!collapsed(i)) continue
      const axis = t ? unit(t) : unit(sub(centers[i], centers[i === 0 ? 1 : R - 2]))
      for (let j = 0; j < C; j++) normals[i][j] = axis
    }
    const uvAt = (i: number, j: number): [number, number] => o.uv?.(i, j % C, at(i, j)) ?? [j / C, i / (R - 1)]
    for (let i = 0; i < R - 1; i++)
      for (let j = 0; j < (o.wrap ? C : C - 1); j++) {
        const ids: [number, number][] = [
          [i, j],
          [i, j + 1],
          [i + 1, j + 1],
          [i + 1, j],
        ]
        const pts = ids.map(([a, b]) => at(a, b))
        const ns = ids.map(([a, b]) => normals[a][o.wrap ? b % C : b])
        const f = o.paint(mean(pts), unit(mean(ns)), i, j)
        if (!f) continue
        let uvs = ids.map(([a, b]) => uvAt(a, b))
        // A wrapped default uv runs 0..1 around; the closing quad ends at 1, not back at 0.
        if (o.wrap && !o.uv && j === C - 1) uvs = [uvs[0], [1, uvs[1][1]], [1, uvs[2][1]], uvs[3]]
        const tile = this.photo ? f.tex?.tile : undefined
        if (tile) uvs = uvs.map(([u, v]) => [u * tile[0], v * tile[1]] as [number, number])
        const skins = o.skin ? ids.map(([a, b]) => o.skin!(a, b % C, at(a, b))) : []
        const order = inward ? [0, 1, 2, 0, 2, 3] : [0, 3, 2, 0, 2, 1]
        const same = (a: V3, b: V3) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2]
        for (let t = 0; t < 6; t += 3) {
          // A quad on a collapsed row is one triangle; drop the empty one.
          const tri = order.slice(t, t + 3)
          if (same(pts[tri[0]], pts[tri[1]]) || same(pts[tri[1]], pts[tri[2]]) || same(pts[tri[0]], pts[tri[2]])) continue
          for (const k of tri) this.vertex(pts[k], ns[k], uvs[k], f, skins[k])
        }
      }
    return this
  }
  /** Closed ring loft: `ring(i)` returns the points of row i. */
  loft(count: number, ring: (i: number) => V3[], o: Omit<Grid, 'wrap'>) {
    return this.grid(
      Array.from({ length: count }, (_, i) => ring(i)),
      { ...o, wrap: true },
    )
  }
  /** Rigid part from a three.js geometry (its own normals; uvs are used when `f.tex` is set). */
  add(g: T.BufferGeometry, f: Surf, skin?: Skin) {
    const src = g.index ? g.toNonIndexed() : g
    const p = src.getAttribute('position'),
      n = src.getAttribute('normal'),
      uv = src.getAttribute('uv')
    for (let i = 0; i < p.count; i++)
      this.vertex([p.getX(i), p.getY(i), p.getZ(i)], [n.getX(i), n.getY(i), n.getZ(i)], uv ? [uv.getX(i), uv.getY(i)] : [0, 0], f, skin)
    if (src !== g) src.dispose()
    g.dispose()
    return this
  }
  /** Triangles queued so far. */
  get triangles() {
    return this.p.length / 9
  }
  build() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.t, 2))
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3))
    g.setAttribute('surf', new T.Float32BufferAttribute(this.s, 4))
    g.setAttribute('cell', new T.Float32BufferAttribute(this.e, 4))
    if (this.skinned) {
      g.setAttribute('skinIndex', new T.Uint16BufferAttribute(this.si, 4))
      g.setAttribute('skinWeight', new T.Float32BufferAttribute(this.sw, 4))
    }
    g.computeBoundingSphere()
    return g
  }
}
/** Ring of n points on a superellipse in the plane spanned by `u` and `v` around `c` (e = 2 is an ellipse). */
export function ring(c: V3, u: V3, v: V3, n: number, e = 2): V3[] {
  return Array.from({ length: n }, (_, j) => {
    const a = (j / n) * Math.PI * 2
    const cs = Math.cos(a),
      sn = Math.sin(a)
    const x = Math.sign(cs) * Math.abs(cs) ** (2 / e),
      y = Math.sign(sn) * Math.abs(sn) ** (2 / e)
    return [c[0] + u[0] * x + v[0] * y, c[1] + u[1] * x + v[1] * y, c[2] + u[2] * x + v[2] * y]
  })
}
/**
 * Material for `Shape` geometry. Lite: flat Lambert vertex colours. Photo: per-vertex roughness, metalness
 * and glow on a standard (PBR) or Lambert base, and up to two textures chosen per vertex, with tiled lookups
 * inside an atlas rectangle. One material, one draw call per body.
 */
export function shapeMaterial(o: { photo: boolean; pbr?: boolean; map?: T.Texture; map2?: T.Texture; env?: number }) {
  if (!o.photo) return new T.MeshLambertMaterial({ vertexColors: true })
  const material = o.pbr
    ? new T.MeshStandardMaterial({ vertexColors: true, map: o.map ?? null, roughness: 1, metalness: 1, envMapIntensity: o.env ?? 1 })
    : new T.MeshLambertMaterial({ vertexColors: true, map: o.map ?? null })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.map2 = { value: o.map2 ?? o.map ?? null }
    shader.vertexShader =
      'attribute vec4 surf;\nattribute vec4 cell;\nvarying vec4 vSurf;\nvarying vec4 vCell;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf;\nvCell = cell;')
    let f = 'uniform sampler2D map2;\nvarying vec4 vSurf;\nvarying vec4 vCell;\n' + shader.fragmentShader
    f = f.replace(
      '#include <map_fragment>',
      `#ifdef USE_MAP
        if ( vSurf.w > 0.5 ) {
          vec2 q = vMapUv;
          vec2 inset = vCell.zw * 0.012;
          vec2 span = vCell.zw - 2.0 * inset;
          vec2 at = vCell.xy + inset + fract( q ) * span;
          vec2 dx = dFdx( q ) * span, dy = dFdy( q ) * span;
          diffuseColor *= vSurf.w > 1.5 ? textureGrad( map2, at, dx, dy ) : textureGrad( map, at, dx, dy );
        }
      #endif`,
    )
    f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vSurf.z;')
    if (o.pbr)
      f = f
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= vSurf.x;')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= vSurf.y;')
    shader.fragmentShader = f
  }
  return material
}
