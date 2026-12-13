// Bake pass of tools/make-humans.mjs for the two heroes: fabric, skin and shading detail painted per texel from
// the 3D surface. Everything here is procedural or derived from the MakeHuman sources (CC0); nothing is downloaded.
// Output per texel: colour (alpha = ambient occlusion on opaque parts, coverage on hair), normal (alpha = roughness).

// ---- noise (deterministic, no Math.random).
const hash = (x, y, z) => {
  let h = Math.imul(x | 0, 0x8da6b343) ^ Math.imul(y | 0, 0xd8163841) ^ Math.imul(z | 0, 0xcb1ab31f)
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995)
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}
const fade = (t) => t * t * (3 - 2 * t)
/** Value noise in 3D, 0..1. */
export function noise3(x, y, z) {
  const xi = Math.floor(x),
    yi = Math.floor(y),
    zi = Math.floor(z)
  const u = fade(x - xi),
    v = fade(y - yi),
    w = fade(z - zi)
  const l = (a, b, t) => a + (b - a) * t
  const c = (dx, dy, dz) => hash(xi + dx, yi + dy, zi + dz)
  return l(l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v), l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w)
}
/** Fractal noise around 0 (-0.5..0.5 roughly). */
export function fbm(p, scale, octaves = 3) {
  let s = 0,
    a = 0.5,
    f = scale,
    n = 0
  for (let o = 0; o < octaves; o++) {
    s += a * (noise3(p[0] * f + o * 17.1, p[1] * f + o * 3.7, p[2] * f + o * 9.3) - 0.5)
    n += a
    a *= 0.5
    f *= 2.03
  }
  return s / n
}
const grain = (x, y, k = 0) => hash(x, y, 977 + k) - 0.5
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const smooth = (a, b, x) => fade(clamp((x - a) / (b - a)))
const mix = (a, b, t) => a + (b - a) * t
const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]]
const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2]
const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]
const len = (p) => Math.hypot(p[0], p[1], p[2])
const unit = (p) => {
  const l = len(p) || 1
  return [p[0] / l, p[1] / l, p[2] / l]
}
const madd = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]

// ---- smooth normals over all parts (shared across uv seams and between touching parts).
export function vertexNormals(parts) {
  const key = (p) => p.map((x) => Math.round(x * 20000)).join(',')
  const acc = new Map()
  for (const q of parts)
    for (let t = 0; t < q.idx.length; t += 3) {
      const [a, b, c] = [q.p[q.idx[t]], q.p[q.idx[t + 1]], q.p[q.idx[t + 2]]]
      const n = cross(sub(b, a), sub(c, a))
      for (const p of [a, b, c]) {
        const k = key(p)
        const o = acc.get(k) ?? [0, 0, 0]
        acc.set(k, [o[0] + n[0], o[1] + n[1], o[2] + n[2]])
      }
    }
  for (const q of parts) q.n = q.p.map((p) => unit(acc.get(key(p)) ?? [0, 1, 0]))
}

// ---- ambient occlusion per vertex: rays through a voxel grid of every surface.
export function vertexOcclusion(parts, { cell = 0.005, reach = 0.14 } = {}) {
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity]
  for (const q of parts) for (const p of q.p) for (let a = 0; a < 3; a++) ((lo[a] = Math.min(lo[a], p[a] - 0.02)), (hi[a] = Math.max(hi[a], p[a] + 0.02)))
  const dim = [0, 1, 2].map((a) => Math.ceil((hi[a] - lo[a]) / cell) + 1)
  const grid = new Uint8Array(dim[0] * dim[1] * dim[2])
  const at = (x, y, z) => {
    const i = Math.floor((x - lo[0]) / cell),
      j = Math.floor((y - lo[1]) / cell),
      k = Math.floor((z - lo[2]) / cell)
    return i < 0 || j < 0 || k < 0 || i >= dim[0] || j >= dim[1] || k >= dim[2] ? -1 : (k * dim[1] + j) * dim[0] + i
  }
  for (const q of parts) {
    if (q.slot === 'lashes' || q.slot === 'eyes') continue
    for (let t = 0; t < q.idx.length; t += 3) {
      const [a, b, c] = [q.p[q.idx[t]], q.p[q.idx[t + 1]], q.p[q.idx[t + 2]]]
      const n = Math.ceil(Math.max(len(sub(b, a)), len(sub(c, a)), len(sub(c, b))) / (cell * 0.5)) + 1
      for (let i = 0; i <= n; i++)
        for (let j = 0; i + j <= n; j++) {
          const u = i / n,
            v = j / n
          const k = at(a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * v, a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v, a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v)
          if (k >= 0) grid[k] = 1
        }
    }
  }
  // Fixed ray set: a Fibonacci sphere; per vertex the ones in its upper hemisphere, cosine weighted.
  const rays = []
  for (let i = 0; i < 64; i++) {
    const y = 1 - (2 * (i + 0.5)) / 64,
      r = Math.sqrt(1 - y * y),
      a = i * 2.399963
    rays.push([Math.cos(a) * r, y, Math.sin(a) * r])
  }
  const step = cell * 0.8
  for (const q of parts) {
    q.occ = q.p.map((p, vi) => {
      const n = q.n[vi]
      let hit = 0,
        all = 0
      for (const d of rays) {
        const c = dot(d, n)
        if (c < 0.15) continue
        all += c
        for (let s = 2.2 * cell; s < reach; s += step) {
          const k = at(p[0] + n[0] * 1.5 * cell + d[0] * s, p[1] + n[1] * 1.5 * cell + d[1] * s, p[2] + n[2] * 1.5 * cell + d[2] * s)
          if (k >= 0 && grid[k]) {
            hit += c * Math.pow(1 - s / reach, 0.6)
            break
          }
        }
      }
      return clamp(1 - (1.15 * hit) / (all || 1), 0.12, 1)
    })
  }
}

// ---- generated geometry.
/** Nearest surface of `pool` vertices along a ray: position, normal and bone weights. */
function project(pool, origin, dir, radius = 0.018) {
  let tmin = Infinity
  const near = []
  for (const v of pool) {
    const d = sub(v.p, origin)
    const t = dot(d, dir)
    if (t <= 0) continue
    const perp = len(madd(d, dir, -t))
    if (perp > radius) continue
    near.push([v, t, perp])
    tmin = Math.min(tmin, t)
  }
  if (!near.length) return null
  let sw = 0,
    t = 0,
    n = [0, 0, 0]
  const w = new Float32Array(pool[0].w.length)
  for (const [v, tv, perp] of near) {
    if (tv > tmin + 0.02) continue
    const k = 1 / (perp + 0.003) ** 2
    sw += k
    t += tv * k
    n = madd(n, v.n, k)
    for (let b = 0; b < w.length; b++) w[b] += v.w[b] * k
  }
  for (let b = 0; b < w.length; b++) w[b] /= sw
  return { p: madd(origin, dir, t / sw), n: unit(n), w }
}
/** Pool of vertices of the given parts, optionally only those with enough weight on some bones. */
export function pool(parts, bones, facing) {
  const out = []
  for (const q of parts)
    q.p.forEach((p, i) => {
      if (bones && bones.reduce((s, b) => s + q.w[i][b], 0) < 0.5) return
      if (facing && dot(q.n[i], facing) < 0.1) return
      out.push({ p, n: q.n[i], w: q.w[i] })
    })
  return out
}
/**
 * A patch laid on a surface: a grid (s across 0..1, t down 0..1) placed at `at(s, t)` in the plane, projected along
 * `dir` onto the pool and lifted by `lift(s, t)` metres. Its borders get a skirt down to the surface so nothing
 * shows through. `loc` holds metric coordinates on the patch for the bake.
 */
export function laid(pool, { at, dir, lift, ns = 8, nt = 8, uv, size, mat, skirt = true }) {
  const p = [],
    n = [],
    w = [],
    tuv = [],
    loc = [],
    idx = [],
    tmat = []
  const grid = []
  for (let j = 0; j <= nt; j++)
    for (let i = 0; i <= ns; i++) {
      const s = i / ns,
        t = j / nt
      const o = at(s, t)
      const hit = project(pool, madd(o, dir, -0.35), dir) ?? project(pool, madd(o, dir, -0.35), dir, 0.04)
      grid.push({ s, t, hit })
    }
  // Fill misses from neighbours (rare at the edges of the pool).
  for (let k = 0; k < grid.length; k++)
    if (!grid[k].hit) {
      const other = grid.find((g) => g.hit)
      grid[k].hit = other.hit
    }
  const put = (q, nn, ww, s, t, h) => {
    p.push(q)
    n.push(nn)
    w.push(ww)
    tuv.push([uv[0] + s * (uv[2] - uv[0]), uv[1] + (1 - t) * (uv[3] - uv[1])])
    loc.push([s * size[0], t * size[1], h, size[0], size[1]])
    return p.length - 1
  }
  const top = grid.map((g) => {
    const h = lift(g.s, g.t)
    return put(madd(g.hit.p, g.hit.n, h), g.hit.n, g.hit.w, g.s, g.t, h)
  })
  const row = ns + 1
  for (let j = 0; j < nt; j++)
    for (let i = 0; i < ns; i++) {
      const a = top[j * row + i],
        b = top[j * row + i + 1],
        c = top[(j + 1) * row + i],
        d = top[(j + 1) * row + i + 1]
      idx.push(a, c, b, b, c, d)
      tmat.push(mat, mat)
    }
  if (skirt) {
    const ring = []
    for (let i = 0; i <= ns; i++) ring.push([i, 0])
    for (let j = 1; j <= nt; j++) ring.push([ns, j])
    for (let i = ns - 1; i >= 0; i--) ring.push([i, nt])
    for (let j = nt - 1; j > 0; j--) ring.push([0, j])
    ring.push(ring[0])
    for (let k = 0; k + 1 < ring.length; k++) {
      const [i0, j0] = ring[k],
        [i1, j1] = ring[k + 1]
      const g0 = grid[j0 * row + i0],
        g1 = grid[j1 * row + i1]
      const a = top[j0 * row + i0],
        b = top[j1 * row + i1]
      const c = put(madd(g0.hit.p, g0.hit.n, 0.0015), g0.hit.n, g0.hit.w, g0.s, g0.t, 0)
      const d = put(madd(g1.hit.p, g1.hit.n, 0.0015), g1.hit.n, g1.hit.w, g1.s, g1.t, 0)
      idx.push(a, b, c, b, d, c)
      tmat.push(mat + '-edge', mat + '-edge')
    }
  }
  return { p, n, w, uv: tuv, loc, idx, tmat }
}
/** Merge pieces of generated geometry into one part. */
export function merge(name, slot, list) {
  const q = { name, slot, p: [], n: [], w: [], uv: [], loc: [], idx: [], tmat: [], generated: true }
  for (const g of list) {
    const o = q.p.length
    q.p.push(...g.p)
    q.n.push(...g.n)
    q.w.push(...g.w)
    q.uv.push(...g.uv)
    q.loc.push(...g.loc)
    q.idx.push(...g.idx.map((i) => i + o))
    q.tmat.push(...g.tmat)
  }
  return q
}

/**
 * A six-panel cap over the head and hair: the crown follows the outermost hair or scalp in each direction, the rim
 * is a plane tilted from the forehead down to the nape, the brim reaches forward. Returns the part and a test for
 * "inside the crown" to drop the hair it covers.
 */
const c0 = (head) => {
  const top = head.p.filter((p) => p[1] > Math.max(...head.p.map((q) => q[1])) - 0.12)
  return top.reduce((s, p) => madd(s, p, 1 / top.length), [0, 0, 0])
}
export function cap(head, hair, headBone, bones) {
  const hc = c0(head)
  const pts = [...head.p, ...hair.p.filter((_, i) => i % 3 === 0).map((p) => madd(hc, sub(p, hc), 0.86))]
  let nose = head.p[0]
  for (const p of head.p) if (p[2] < nose[2]) nose = p
  let topY = -Infinity
  for (const p of pts) topY = Math.max(topY, p[1])
  const cranium = pts.filter((p) => p[1] > nose[1] + 0.03)
  const c = cranium.reduce((s, p) => madd(s, p, 1 / cranium.length), [0, 0, 0])
  c[0] = 0
  c[1] = nose[1] + 0.045
  const frontZ = Math.min(...cranium.map((p) => p[2]))
  const yF = nose[1] + 0.088,
    zF = frontZ,
    yB = nose[1] + 0.03,
    zB = c[2] + 0.1
  const rimY = (z) => yF + ((z - zF) * (yB - yF)) / (zB - zF)
  const NPHI = 36,
    NT = 9
  const dirOf = (phi, th) => [Math.sin(th) * Math.sin(phi), Math.cos(th), -Math.sin(th) * Math.cos(phi)]
  // Support radius on a (phi, theta) grid, then smoothed.
  const TH = 24
  const R = []
  for (let a = 0; a < NPHI; a++) {
    R.push([])
    for (let b = 0; b <= TH; b++) {
      const d = dirOf((a / NPHI) * 2 * Math.PI, (b / TH) * 2.0)
      let r = 0.05
      for (const p of pts) {
        const v = sub(p, c)
        const l = len(v)
        if (l < 1e-4) continue
        if (dot(v, d) / l > 0.985) r = Math.max(r, dot(v, d))
      }
      R[a].push(r)
    }
  }
  for (let pass = 0; pass < 3; pass++)
    for (let a = 0; a < NPHI; a++)
      for (let b = 1; b < TH; b++) R[a][b] = Math.max(R[a][b], (R[(a + 1) % NPHI][b] + R[(a + NPHI - 1) % NPHI][b] + R[a][b - 1] + R[a][b + 1]) / 4)
  const radius = (phi, th) => {
    const fa = ((((phi / (2 * Math.PI)) % 1) + 1) % 1) * NPHI,
      fb = clamp(th / 2.0, 0, 1) * TH
    const a0 = Math.floor(fa) % NPHI,
      a1 = (a0 + 1) % NPHI,
      b0 = Math.min(TH - 1, Math.floor(fb))
    const u = fa - Math.floor(fa),
      v = fb - b0
    return mix(mix(R[a0][b0], R[a1][b0], u), mix(R[a0][b0 + 1], R[a1][b0 + 1], u), v)
  }
  const rimTheta = (phi) => {
    for (let th = 0.05; th < 2.0; th += 0.01) {
      const q = madd(c, dirOf(phi, th), radius(phi, th))
      if (q[1] < rimY(q[2])) return th
    }
    return 2.0
  }
  const w = new Float32Array(bones)
  w[headBone] = 1
  const p = [],
    n = [],
    ws = [],
    uv = [],
    loc = [],
    idx = [],
    tmat = []
  const put = (q, nn, u, v, l) => (p.push(q), n.push(nn), ws.push(w), uv.push([u, v]), loc.push(l), p.length - 1)
  // Crown: rings from the top button to the rim. u around, v down; loc = [phi, ring 0..1, radius].
  const crown = []
  const rims = []
  for (let a = 0; a <= NPHI; a++) {
    const phi = (a / NPHI) * 2 * Math.PI
    const thr = rimTheta(phi)
    rims.push(thr)
    for (let b = 0; b <= NT; b++) {
      const t = b / NT
      const th = Math.max(0.02, thr * Math.pow(t, 0.92))
      const d = dirOf(phi, th)
      const r = radius(phi, th) + 0.006 + 0.004 * (1 - t) * (1 - t) - (b === NT ? 0.004 : 0)
      crown.push(put(madd(c, d, r), d, a / NPHI, 0.62 * (1 - t) + 0.38, [phi, t, r * Math.sin(th)]))
    }
  }
  const row = NT + 1
  for (let a = 0; a < NPHI; a++)
    for (let b = 0; b < NT; b++) {
      const i = crown[a * row + b],
        j = crown[(a + 1) * row + b],
        k = crown[a * row + b + 1],
        l = crown[(a + 1) * row + b + 1]
      idx.push(i, k, j, j, k, l)
      tmat.push('cap', 'cap')
    }
  // Brim: from the front rim forwards, curved down at the sides; top and underside 2.5 mm apart, closed edge.
  const NB = 16,
    NR = 4,
    span = 1.05
  const brim = { top: [], under: [] }
  for (let a = 0; a <= NB; a++) {
    const phi = -span + (a / NB) * 2 * span
    const th = rimTheta(phi)
    const base = madd(c, dirOf(phi, th), radius(phi, th) + 0.005)
    const out = [Math.sin(phi), 0, -Math.cos(phi)]
    const L = 0.08 * Math.pow(Math.cos((phi / span) * (Math.PI / 2)), 0.55) + 0.004
    for (let r = 0; r <= NR; r++) {
      const f = r / NR
      const q = madd(base, out, L * f)
      q[1] -= 0.006 * f + 0.01 * f * f * Math.abs(Math.sin(phi)) + 0.004 * f * f
      const up = [0, 1, 0]
      brim.top.push(put(madd(q, up, 0.0012), up, (a / NB) * 0.48, 0.34 * f, [phi, f, L]))
      brim.under.push(put(madd(q, up, -0.0012), [0, -1, 0], 0.5 + (a / NB) * 0.48, 0.34 * f, [phi, f, L]))
    }
  }
  const br = NR + 1
  for (let a = 0; a < NB; a++)
    for (let r = 0; r < NR; r++) {
      const T = brim.top,
        U = brim.under
      const i = a * br + r,
        j = (a + 1) * br + r
      idx.push(T[i], T[i + 1], T[j], T[j], T[i + 1], T[j + 1])
      idx.push(U[i], U[j], U[i + 1], U[j], U[j + 1], U[i + 1])
      tmat.push('brim', 'brim', 'brim-under', 'brim-under')
    }
  for (let a = 0; a < NB; a++) {
    const i = a * br + NR,
      j = (a + 1) * br + NR
    idx.push(brim.top[i], brim.under[i], brim.top[j], brim.top[j], brim.under[i], brim.under[j])
    tmat.push('brim-edge', 'brim-edge')
  }
  const inside = (q) => {
    const v = sub(q, c)
    const l = len(v)
    const th = Math.acos(clamp(v[1] / (l || 1), -1, 1))
    const phi = Math.atan2(v[0], -v[2])
    const ph = phi < 0 ? phi + 2 * Math.PI : phi
    const thr = rims[Math.round((ph / (2 * Math.PI)) * NPHI) % NPHI]
    return th < thr - 0.03
  }
  /** Hair under the crown and just below its rim pressed down to the support surface, so none pokes through. */
  const flatten = (q) => {
    const v = sub(q, c)
    const l = len(v)
    const th = Math.acos(clamp(v[1] / (l || 1), -1, 1))
    const phi = Math.atan2(v[0], -v[2])
    const ph = phi < 0 ? phi + 2 * Math.PI : phi
    const thr = rims[Math.round((ph / (2 * Math.PI)) * NPHI) % NPHI]
    if (th > thr + 0.15) return q
    const r = radius(ph, th) + 0.001 + 0.03 * clamp((th - thr) / 0.15, 0, 1)
    return l > r ? madd(c, v, r / l) : q
  }
  return { part: { name: 'cap', slot: 'cap', p, n, w: ws, uv, loc, idx, tmat, generated: true }, inside, flatten, top: topY }
}

// ---- rasteriser: which triangle covers each texel of a piece, with barycentrics; gutters dilated.
export function raster(w, h, X, tris) {
  const tri = new Int32Array(w * h).fill(-1)
  const b1 = new Float32Array(w * h),
    b2 = new Float32Array(w * h)
  for (let t = 0; t < tris.length; t += 3) {
    const [x0, y0] = X[tris[t]],
      [x1, y1] = X[tris[t + 1]],
      [x2, y2] = X[tris[t + 2]]
    const den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
    if (Math.abs(den) < 1e-9) continue
    const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2) - 1)),
      maxX = Math.min(w - 1, Math.ceil(Math.max(x0, x1, x2) + 1))
    const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2) - 1)),
      maxY = Math.min(h - 1, Math.ceil(Math.max(y0, y1, y2) + 1))
    for (let y = minY; y <= maxY; y++)
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5,
          py = y + 0.5
        const l0 = ((y1 - y2) * (px - x2) + (x2 - x1) * (py - y2)) / den
        const l1 = ((y2 - y0) * (px - x2) + (x0 - x2) * (py - y2)) / den
        const l2 = 1 - l0 - l1
        if (l0 < -1e-4 || l1 < -1e-4 || l2 < -1e-4) continue
        const k = y * w + x
        tri[k] = t / 3
        b1[k] = l1
        b2[k] = l2
      }
  }
  const covered = new Uint8Array(w * h)
  for (let k = 0; k < tri.length; k++) covered[k] = tri[k] >= 0 ? 1 : 0
  // Distance in texels from the border of the covered area (chamfer 3-4).
  const dist = new Float32Array(w * h)
  for (let k = 0; k < dist.length; k++) dist[k] = covered[k] ? 1e6 : 0
  const relax = (k, j, c) => j >= 0 && dist[j] + c < dist[k] && (dist[k] = dist[j] + c)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = y * w + x
      if (!dist[k]) continue
      if (x > 0) relax(k, k - 1, 1)
      if (y > 0) relax(k, k - w, 1)
      if (x > 0 && y > 0) relax(k, k - w - 1, 1.414)
      if (x < w - 1 && y > 0) relax(k, k - w + 1, 1.414)
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) dist[k] = Math.min(dist[k], 1)
    }
  for (let y = h - 1; y >= 0; y--)
    for (let x = w - 1; x >= 0; x--) {
      const k = y * w + x
      if (!dist[k]) continue
      if (x < w - 1) relax(k, k + 1, 1)
      if (y < h - 1) relax(k, k + w, 1)
      if (x < w - 1 && y < h - 1) relax(k, k + w + 1, 1.414)
      if (x > 0 && y < h - 1) relax(k, k + w - 1, 1.414)
    }
  // Gutter: copy the nearest covered texel outwards.
  for (let pass = 0; pass < 6; pass++) {
    const src = Int32Array.from(tri)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const k = y * w + x
        if (src[k] >= 0) continue
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
          [1, 1],
          [-1, -1],
          [1, -1],
          [-1, 1],
        ]) {
          const xx = x + dx,
            yy = y + dy
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue
          const j = yy * w + xx
          if (src[j] < 0) continue
          tri[k] = src[j]
          b1[k] = b1[j]
          b2[k] = b2[j]
          break
        }
      }
  }
  return { tri, b1, b2, covered, dist }
}

/** Metres per texel along x and y of a group of triangles placed at X (texels) with 3D positions P. */
export function density(P, X, tris) {
  let sx = 0,
    sy = 0,
    sw = 0
  for (let t = 0; t < tris.length; t += 3) {
    const [a, b, c] = [tris[t], tris[t + 1], tris[t + 2]]
    const e1 = sub(P[b], P[a]),
      e2 = sub(P[c], P[a])
    const d1 = [X[b][0] - X[a][0], X[b][1] - X[a][1]],
      d2 = [X[c][0] - X[a][0], X[c][1] - X[a][1]]
    const det = d1[0] * d2[1] - d1[1] * d2[0]
    if (Math.abs(det) < 1e-6) continue
    // J = [e1 e2] * inv([d1 d2]); columns are dP/dx and dP/dy.
    const i00 = d2[1] / det,
      i01 = -d2[0] / det,
      i10 = -d1[1] / det,
      i11 = d1[0] / det
    const jx = [e1[0] * i00 + e2[0] * i10, e1[1] * i00 + e2[1] * i10, e1[2] * i00 + e2[2] * i10]
    const jy = [e1[0] * i01 + e2[0] * i11, e1[1] * i01 + e2[1] * i11, e1[2] * i01 + e2[2] * i11]
    const area = len(cross(e1, e2))
    sx += len(jx) * area
    sy += len(jy) * area
    sw += area
  }
  return sw ? [sx / sw, sy / sw] : [0.001, 0.001]
}

// ---- texel shaders. Each returns colour [r, g, b] 0..255, roughness, height in metres, and an AO strength.
const tint = (c, k) => [c[0] * k[0], c[1] * k[1], c[2] * k[2]]
const scale = (c, k) => [c[0] * k, c[1] * k, c[2] * k]
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
/** Stitch line along a border: dashes of `dash` metres, `width` wide, at distance `at` from the border. */
const stitch = (d, along, at, width = 0.0007, dash = 0.003) => (Math.abs(d - at) < width && ((along / dash) % 1 + 1) % 1 < 0.7 ? 1 : 0)
/** A coordinate along a border, for dashes: the texel coordinates mixed so dashes run along any direction. */
const alongOf = (c) => c.mx + c.my

export const shaders = {
  skin(c, o) {
    let col = [...c.src]
    const p = c.pos
    const L = o.face
    let rough = 0.56,
      h = (c.lum - c.lumLow) * 0.0006
    if (L) {
      const q = sub(p, L.nose)
      const g = (v, r) => Math.exp(-(dot(v, v) / (r * r)))
      const cheeks = g(sub(q, [0.045, -0.018, 0.035]), 0.03) + g(sub(q, [-0.045, -0.018, 0.035]), 0.03)
      const noseZone = g(q, 0.018)
      const ears = Math.max(g([q[0] - L.ear, q[1] + 0.01, (q[2] - L.earZ) * 0.6], 0.03), g([q[0] + L.ear, q[1] + 0.01, (q[2] - L.earZ) * 0.6], 0.03))
      const warm = clamp(cheeks * 0.9 + noseZone * 0.8 + ears * 1.1)
      col = tint(col, [1 + 0.07 * warm, 1 - 0.035 * warm, 1 - 0.05 * warm])
      // Jaw and upper lip: cooler, with stubble on the older hero.
      const jaw = smooth(-0.025, -0.06, q[1]) * smooth(0.11, 0.06, q[2]) * smooth(0.075, 0.045, Math.abs(q[0])) + g(sub(q, [0, -0.022, 0.012]), 0.014) * 0.7
      const stubble = o.stubble * jaw * (0.65 + 0.7 * (grain(c.x, c.y, 3) > 0.15 ? 1 : 0))
      col = tint(col, [1 - 0.04 * jaw - 0.25 * stubble, 1 - 0.02 * jaw - 0.23 * stubble, 1 + 0.01 * jaw - 0.2 * stubble])
      // Under the eyes a slightly darker, cooler skin.
      const under = g(sub(q, [0.033, 0.02, 0.028]), 0.014) + g(sub(q, [-0.033, 0.02, 0.028]), 0.014)
      col = tint(col, [1 - 0.06 * under, 1 - 0.07 * under, 1 - 0.03 * under])
      // Oilier T-zone, drier cheeks; lips smoother.
      const tz = g([q[0] * 2.2, q[1] - 0.06, q[2] - 0.02], 0.05) + noseZone
      rough = 0.55 - 0.12 * clamp(tz) + 0.06 * cheeks
      const lips = g([q[0] * 0.55, q[1] + 0.035, q[2] - 0.012], 0.012)
      rough -= 0.1 * lips
      h += fbm(p, 900, 2) * 0.00012 * (1 - lips)
    } else {
      // Hands and neck: knuckles and fingertips warmer.
      const hand = o.handWeight(c)
      col = tint(col, [1 + 0.05 * hand, 1 - 0.02 * hand, 1 - 0.03 * hand])
      h += fbm(p, 700, 2) * 0.0001
    }
    // Scalp under the hair takes the hair colour, so the hairline is soft and the hair looks dense.
    if (o.hairTint && c.hairD < 0.02) {
      const k = smooth(0.012, 0.0, c.hairD) * (1 + 0.15 * grain(c.x, c.y, 6))
      col = lerp3(col, scale(o.hairTint, 1.25), clamp(0.8 * k))
      rough = mix(rough, 0.62, clamp(k))
    }
    // Mottling: small warm and cool patches.
    const m = fbm(p, 60, 3)
    col = tint(col, [1 + 0.06 * m, 1 + 0.02 * m, 1 - 0.02 * m])
    return { col, rough: clamp(rough + 0.05 * fbm(p, 200, 2), 0.3, 0.75), h, cavity: 0.5 }
  },
  eye(c) {
    return { col: c.src, rough: 0.07, h: 0, cavity: 0.6 }
  },
  hair(c, o) {
    return { col: scale(c.src, o.hairShade ?? 1), rough: 0.5, h: 0, cavity: 0 }
  },
  brow(c, o) {
    return { col: lerp3(scale(c.src, 0.85), o.hairTint ?? c.src, 0.5), rough: 0.6, h: 0, cavity: 0 }
  },
  lash(c) {
    return { col: scale(c.src, 0.4), rough: 0.5, h: 0, cavity: 0 }
  },
  /** Cotton jersey of the hoodie: heather flecks, knit ribs at cuffs and hem, seams, painted pocket and strings. */
  jersey(c, o) {
    const base = o.colour
    const p = c.pos
    // Folds and shading from the stock texture where it has some, then heather and slow tonal drift.
    let k = 1 + clamp((c.lumLow - 1) * 0.6, -0.25, 0.2)
    k *= 1 + 0.07 * fbm(p, 9, 3)
    const fleck = grain(c.x, c.y, 1)
    let col = scale(base, k * (1 + 0.09 * fleck))
    col = lerp3(col, [col[0] * 0.8 + 30, col[1] * 0.8 + 30, col[2] * 0.8 + 30], 0.1 * Math.max(0, fleck * 2))
    let h = 0.00008 * Math.sin((c.mx / 0.0011) * Math.PI) + fbm(p, 40, 2) * 0.0004
    // Folds: rings of compression at the elbows and above the hem, soft drape elsewhere.
    const wob = fbm(p, 25, 2)
    const fold = o.elbow(c) * Math.sin((p[1] / 0.022 + wob * 3) * Math.PI) + smooth(0.12, 0.02, p[1] - o.hemY) * Math.sin((p[1] / 0.03 + wob * 4) * Math.PI) * 0.8
    const drape = Math.sin((p[0] / 0.05 + wob * 5) * Math.PI) * 0.35
    h += 0.0022 * fold + 0.0012 * drape
    col = scale(col, 1 + 0.06 * fold + 0.03 * drape)
    let rough = 0.9
    // Rib knit near hems and cuffs (within 5 cm of the border of the cut piece, on hems only).
    const rib = o.hem(c) && c.dm < 0.045
    if (rib) {
      const r = Math.sin((alongOf(c) / 0.0024) * Math.PI)
      h += 0.00028 * r
      col = scale(col, 0.93 + 0.05 * r)
      if (Math.abs(c.dm - 0.045) < 0.0012) col = scale(col, 0.85)
    }
    // Seams: a raised ridge with a double cover stitch beside it.
    if (c.dm < 0.009) {
      h += 0.0004 * smooth(0.009, 0.0, c.dm)
      col = scale(col, 0.92 + 0.08 * smooth(0, 0.004, c.dm))
      if (stitch(c.dm, alongOf(c), 0.004) || stitch(c.dm, alongOf(c), 0.0065)) ((col = scale(col, 1.12)), (h += 0.0001))
    }
    // Wear: lighter on the elbows and the shoulders the sun fades; darker cuffs.
    col = scale(col, 1 + 0.08 * o.elbow(c) + 0.05 * clamp(c.nrm[1]) - 0.08 * o.cuff(c))
    if (o.front) {
      const f = o.front(c)
      if (f.pocket > 0) ((col = scale(col, 0.985 - 0.08 * f.pocketEdge)), (h += 0.0006 * f.pocket - 0.0004 * f.pocketEdge), stitch(f.pocketD, alongOf(c), 0.005) && (col = scale(col, 1.15)))
      if (f.string > 0) ((col = lerp3(col, [212, 214, 216], f.string)), (h += 0.0012 * f.string), (rough = 0.7))
      if (f.eyelet > 0) ((col = lerp3(col, [190, 192, 196], f.eyelet)), (rough = 0.35))
    }
    return { col, rough, h, cavity: 0.55 }
  },
  /** Denim: indigo twill from the stock jeans, darker hems, yellow double topstitching along every seam. */
  denim(c, o) {
    let col = [...c.src]
    // The stock jeans are washed light; pull them towards a deeper indigo but keep their fading and whiskers.
    col = lerp3(col, tint(col, [0.62, 0.72, 0.92]), o.deep ?? 0.35)
    const tw = Math.sin(((c.mx + c.my) / 0.0016) * Math.PI)
    col = scale(col, 1 + 0.05 * tw + 0.06 * fbm([c.mx * 40, c.my * 4, 0], 1, 2))
    let h = 0.00007 * tw
    if (c.dm < 0.012) {
      col = scale(col, 0.9 + 0.1 * smooth(0, 0.005, c.dm))
      h += 0.0004 * smooth(0.012, 0.0, c.dm)
      if (stitch(c.dm, alongOf(c), 0.0045, 0.0006, 0.0035) || stitch(c.dm, alongOf(c), 0.0095, 0.0006, 0.0035)) ((col = [196, 150, 72]), (h += 0.0001))
    }
    col = scale(col, 1 + 0.12 * o.knee(c) - 0.12 * o.cuff(c))
    return { col, rough: 0.86 - 0.05 * o.knee(c), h, cavity: 0.6 }
  },
  /**
   * Uniform. With `o.field` it is the field uniform: the baked texel is only shading around grey 128 (folds, seams,
   * stitching, wear, placket, cuff tabs) and the pixel pattern is printed over it at load (mh.ts); the ripstop grid
   * is in the normal map. Without, a dark cloth with an invented low-contrast broken twill.
   */
  uniform(c, o) {
    const base = o.colour
    let k = 1 + clamp((c.lumLow - 1) * 0.55, -0.3, 0.2)
    const p = c.pos
    const bx = Math.floor(c.mx / 0.014),
      by = Math.floor(c.my / 0.014)
    const dirn = (bx + by) % 2 ? 1 : -1
    const dash = Math.sin(((c.mx + dirn * c.my) / 0.0035) * Math.PI)
    if (!o.field) k *= 1 + 0.045 * (dash > 0.55 ? 1 : 0) - 0.02 * hash(bx, by, 5)
    k *= 1 + (o.field ? 0.05 : 0.07) * fbm(p, 10, 3)
    const g = 0.0055
    const gx = Math.abs((((c.mx / g) % 1) + 1) % 1 - 0.5),
      gy = Math.abs((((c.my / g) % 1) + 1) % 1 - 0.5)
    const grid = gx > 0.44 || gy > 0.44 ? 1 : 0
    let col = scale(base, k * (o.field ? 1 : 1 - 0.05 * grid + 0.03 * grain(c.x, c.y, 2)))
    // Field uniform: the ripstop grid is in the printed pattern (a normal-map grid this fine shimmers).
    let h = o.field ? 0 : 0.0001 * grid + 0.00006 * dash
    const bright = o.field ? 1.14 : 1.35
    if (c.dm < 0.012) {
      col = scale(col, 0.88 + 0.12 * smooth(0, 0.005, c.dm))
      h += 0.00045 * smooth(0.012, 0.0, c.dm)
      if (stitch(c.dm, alongOf(c), 0.004, 0.0006, 0.003) || stitch(c.dm, alongOf(c), 0.008, 0.0006, 0.003)) ((col = scale(col, bright)), (h += 0.0001))
    }
    // Wear: knees and elbows a little lighter, cuffs and hems darker.
    col = scale(col, 1 + 0.1 * o.knee(c) + 0.08 * o.elbow(c) - 0.1 * o.cuff(c))
    if (o.field) {
      const f = o.field(c)
      // Covered placket: the overlapping edge casts a thin shadow, one row of stitching beside it.
      if (f.placket < 0.004) ((col = scale(col, 0.72 + 0.28 * smooth(0, 0.004, f.placket))), (h += 0.0006 * smooth(0.004, 0, f.placket)))
      else if (Math.abs(f.placket - 0.009) < 0.0005 && alongOf(c) % 0.004 < 0.0028) col = scale(col, bright)
      // Cuff tab: a raised strip with stitched edges and a shadow under its end.
      if (f.tab > 0) {
        col = scale(col, f.tabEdge < 0.0015 ? 0.78 : f.tabEdge < 0.0035 ? 1.08 : 1.02)
        h += 0.0007
      }
    }
    // Belt: the dark strip of the stock trousers becomes a webbing belt.
    if (o.belt(c)) ((col = scale([38, 40, 42], 1 + 0.08 * Math.sin((c.my / 0.0015) * Math.PI))), (h += 0.0003))
    return { col, rough: 0.8 + 0.04 * grid, h, cavity: 0.6 }
  },
  /** Hook-and-loop rectangle: plain olive, a fuzzy pile, a stitched border. No text, no marks. */
  loop(c) {
    const [s, t] = c.loc
    const W = [c.loc[3], c.loc[4]]
    const d = Math.min(s, W[0] - s, t, W[1] - t)
    let col = scale([92, 98, 64], 1 + 0.06 * grain(c.x, c.y, 3) + 0.04 * fbm(c.pos, 200, 2))
    if (d < 0.0025) col = scale(col, 0.82)
    else if (Math.abs(d - 0.0035) < 0.0005) col = scale(col, 1.18)
    return { col, rough: 0.95, h: 0.0002 * grain(c.x, c.y, 5) + (d < 0.0025 ? 0.0003 : 0), cavity: 0.5 }
  },
  /** Trainers: white upper without the stock stripes, off-white midsole, grey rubber outsole, grey sock. */
  trainer(c, o) {
    const y = c.pos[1]
    const lum = clamp(c.lum, 0.7, 1.15)
    if (y > o.sockY) return { col: scale([150, 152, 156], 0.9 + 0.15 * Math.sin((c.mx / 0.0022) * Math.PI)), rough: 0.9, h: 0.0002 * Math.sin((c.mx / 0.0022) * Math.PI), cavity: 0.6 }
    if (y < 0.012 && c.nrm[1] < -0.3) return { col: [92, 94, 98], rough: 0.7, h: 0, cavity: 0.5 }
    if (y < 0.028) return { col: scale([226, 224, 216], 0.95 + 0.05 * c.lum), rough: 0.55, h: 0, cavity: 0.5 }
    const mesh = Math.sin((c.mx / 0.0018) * Math.PI) * Math.sin((c.my / 0.0018) * Math.PI)
    return { col: scale([236, 236, 232], (0.82 + 0.16 * lum) * (1 - 0.04 * mesh) * (1 - 0.1 * clamp((o.toe(c) - 0.6) * 2))), rough: 0.62, h: 0.00012 * mesh, cavity: 0.7 }
  },
  /** Boots: black leather with scuffed toes, matte rubber sole, dark sock. */
  boot(c, o) {
    const y = c.pos[1]
    if (y > o.sockY) return { col: [34, 35, 38], rough: 0.9, h: 0.0002 * Math.sin((c.mx / 0.0022) * Math.PI), cavity: 0.6 }
    if (y < 0.018) return { col: [28, 28, 29], rough: 0.85, h: 0, cavity: 0.5 }
    const scuff = clamp((o.toe(c) - 0.55) * 2.2) * (0.5 + fbm(c.pos, 300, 2) + 0.5)
    const k = clamp(0.8 + 0.4 * (c.lum - 0.5), 0.6, 1.2)
    const col = scale([30, 28, 27], k * (1 + 0.35 * scuff + 0.12 * fbm(c.pos, 120, 2)))
    return { col, rough: 0.36 + 0.25 * scuff + 0.08 * fbm(c.pos, 80, 2), h: 0.00008 * fbm(c.pos, 900, 1), cavity: 0.7 }
  },
  /** Six-panel cotton twill cap: panel seams with stitching, eyelets, top button; brim with rows of stitching. */
  cap(c, o) {
    const [phi, t, r] = c.loc
    let col = [...o.cap]
    let h = 0.00008 * Math.sin(((c.mx - c.my) / 0.0012) * Math.PI)
    const panel = ((phi / (Math.PI / 3)) % 1 + 1) % 1
    const ds = Math.min(panel, 1 - panel) * (Math.PI / 3) * r
    if (ds < 0.004) {
      h += 0.0004 * smooth(0.004, 0, ds)
      col = scale(col, 0.9 + 0.1 * smooth(0, 0.0015, ds))
      if (Math.abs(ds - 0.003) < 0.0005 && ((t * 60) % 1) < 0.65) col = scale(col, 1.1)
    }
    const eh = Math.hypot((panel - 0.5) * (Math.PI / 3) * r, (t - 0.42) * 0.12)
    if (eh < 0.0028) ((col = scale(col, eh < 0.0016 ? 0.5 : 1.08)), (h += eh < 0.0016 ? -0.0003 : 0.0002))
    if (t < 0.05) ((col = scale(col, 0.95)), (h += 0.001))
    col = scale(col, 1 + 0.05 * fbm(c.pos, 30, 2) - 0.12 * (1 - c.ao))
    // Sweat band shadow just above the rim.
    col = scale(col, 1 - 0.12 * smooth(0.85, 1, t))
    return { col, rough: 0.82, h, cavity: 0.4 }
  },
  'cap-in'(c, o) {
    return { col: scale(o.cap, 0.45), rough: 0.9, h: 0, cavity: 0 }
  },
  brim(c, o) {
    const [, f, L] = c.loc
    const fromEdge = (1 - f) * L
    let col = scale(o.cap, 0.98)
    let h = 0
    for (const at of [0.004, 0.009, 0.014, 0.019]) if (Math.abs(fromEdge - at) < 0.0005) ((col = scale(col, 1.12)), (h += 0.0001))
    if (fromEdge < 0.002) col = scale(col, 0.9)
    return { col: scale(col, 1 + 0.04 * fbm(c.pos, 30, 2)), rough: 0.8, h, cavity: 0.3 }
  },
  'brim-under'(c, o) {
    return { col: scale(o.cap, 0.62), rough: 0.85, h: 0, cavity: 0.3 }
  },
  'brim-edge'(c, o) {
    return { col: scale(o.cap, 0.8), rough: 0.85, h: 0, cavity: 0 }
  },
  /** The hood lying on the back: jersey, a fold line, the folded rim showing a grey lining. */
  hood(c, o) {
    const [s, t, lift] = c.loc
    const w = o.hoodSize
    const shade = 1 - 0.18 * (1 - smooth(0.0, 0.012, lift))
    const out = shaders.jersey({ ...c, dm: 1, lumLow: 1 }, { ...o, hem: () => false, front: null, elbow: () => 0, cuff: () => 0 })
    let col = scale(out.col, shade)
    // A soft fold down the middle and the rim of the opening along the top: lining showing.
    const mid = Math.abs(s - w[0] / 2)
    col = scale(col, 1 - 0.12 * Math.exp(-((mid / 0.012) ** 2)) * smooth(0.05, 0.2, t))
    if (t < 0.022) col = lerp3(col, scale([150, 154, 160], 0.95 + 0.05 * grain(c.x, c.y, 4)), smooth(0.022, 0.012, t))
    return { col, rough: 0.9, h: out.h - 0.0005 * Math.exp(-((mid / 0.01) ** 2)), cavity: 0.4 }
  },
  'hood-edge'(c, o) {
    return { col: scale(o.colour, 0.6), rough: 0.9, h: 0, cavity: 0.2 }
  },
  /** Patch pockets and their flaps on the uniform: same cloth, stitched edges, snap fasteners. */
  pocket(c, o, which = 'pocket') {
    const [s, t] = c.loc
    const W = [c.loc[3], c.loc[4]]
    const d = Math.min(s, W[0] - s, t, W[1] - t)
    const out = shaders.uniform({ ...c, dm: 1, lumLow: 1 }, { ...o, belt: () => false, field: o.field && (() => ({ placket: 1, tab: 0 })) })
    let col = out.col
    let h = out.h
    if (d < 0.003) ((col = scale(col, 0.82)), (h += 0.0003))
    if (Math.abs(d - 0.005) < 0.0006 && (((s + t) / 0.003) % 1) < 0.7) ((col = scale(col, 1.35)), (h += 0.0001))
    if (which === 'pocket') {
      // Box pleat in the middle and a shadow under the flap.
      if (Math.abs(s - W[0] / 2) < 0.012) col = scale(col, Math.abs(s - W[0] / 2) > 0.01 ? 0.8 : 0.97)
      col = scale(col, 1 - 0.3 * smooth(0.03, 0.0, t))
    } else {
      const snap = Math.hypot(s - W[0] / 2, t - W[1] * 0.62)
      if (snap < 0.007) ((col = snap < 0.005 ? [44, 46, 48] : scale(col, 0.7)), (h += snap < 0.005 ? 0.0012 : 0))
    }
    return { col, rough: out.rough, h, cavity: 0.5 }
  },
  flap(c, o) {
    return shaders.pocket(c, o, 'flap')
  },
  'pocket-edge'(c, o) {
    return { col: scale(o.colour, 0.7), rough: 0.8, h: 0, cavity: 0.3 }
  },
  'flap-edge'(c, o) {
    return { col: scale(o.colour, 0.75), rough: 0.8, h: 0, cavity: 0.3 }
  },
  /** The olive rectangle of the left sleeve with the blue-yellow patch (5.4 x 3.6 cm) sewn on its middle. */
  badge(c, o) {
    const [s, t] = c.loc
    const W = [c.loc[3], c.loc[4]]
    const u = (s - W[0] / 2) / 0.054 + 0.5,
      v = (t - W[1] / 2) / 0.036 + 0.5
    if (u < 0 || u > 1 || v < 0 || v > 1) return shaders.loop(c, o)
    const out = shaders.patch({ ...c, loc: [u, v, 0, 1, 1] })
    return { ...out, h: out.h + 0.0005 }
  },
  /** The only insignia: blue over yellow, a merrowed edge, embroidery texture. */
  patch(c) {
    const s = c.loc[0] / (c.loc[3] || 1),
      t = c.loc[1] / (c.loc[4] || 1)
    const d = Math.min(s, 1 - s, t, 1 - t)
    const thread = Math.sin(((s + t * 0.3) / 0.02) * Math.PI)
    let col = t < 0.5 ? [31, 95, 191] : [242, 200, 30]
    col = scale(col, 0.93 + 0.07 * thread)
    if (d < 0.07) col = scale([31, 72, 150], 0.8 + 0.2 * Math.sin((s + t) * 120))
    return { col, rough: 0.7, h: d < 0.07 ? 0.0006 : 0.0002 * thread, cavity: 0.3 }
  },
}

/** Separable gaussian blur of a w x h float field (clamped edges). */
function gauss(f, w, h, sigma) {
  const r = Math.ceil(sigma * 2.5)
  const k = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)))
  const sum = k.reduce((a, b) => a + b, 0)
  const tmp = new Float32Array(w * h),
    out = new Float32Array(w * h)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let s = 0
      for (let i = -r; i <= r; i++) s += f[y * w + Math.min(w - 1, Math.max(0, x + i))] * k[i + r]
      tmp[y * w + x] = s / sum
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let s = 0
      for (let i = -r; i <= r; i++) s += tmp[Math.min(h - 1, Math.max(0, y + i)) * w + x] * k[i + r]
      out[y * w + x] = s / sum
    }
  return out
}

/**
 * Hair texels for a phone screen, in place on an RGBA atlas of width A, inside rect [x, y, w, h]:
 * single-texel strands merge into locks (blurred coverage, steep remap), so the mips keep their coverage and an
 * alpha test leaves continuous hair instead of a sparkle of strands; colour is pulled towards its local mean
 * (less strand-to-strand contrast); transparent texels take the surrounding hair colour, so filtering never
 * pulls in a grey or white rim.
 */
export function hairPass(atlas, A, [x0, y0, w, h], { lock = 0.9, lo = 0.3, hi = 0.62, soften = 0.55 } = {}) {
  const n = w * h
  const a = new Float32Array(n)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a[y * w + x] = atlas[((y0 + y) * A + x0 + x) * 4 + 3] / 255
  const ab = gauss(a, w, h, lock)
  const a2 = ab.map((v) => {
    const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)))
    return t * t * (3 - 2 * t)
  })
  const ch = [0, 1, 2].map((c) => {
    const f = new Float32Array(n)
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) f[y * w + x] = atlas[((y0 + y) * A + x0 + x) * 4 + c] * a2[y * w + x]
    return f
  })
  const wa = gauss(a2, w, h, 2)
  const near = ch.map((f) => gauss(f, w, h, 2))
  const waF = gauss(a2, w, h, 10)
  const far = ch.map((f) => gauss(f, w, h, 10))
  let mean = [0, 0, 0],
    ma = 0
  for (let k = 0; k < n; k++) {
    ma += a2[k]
    for (let c = 0; c < 3; c++) mean[c] += ch[c][k]
  }
  mean = mean.map((v) => (ma > 0 ? v / ma : 128))
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = y * w + x,
        o = ((y0 + y) * A + x0 + x) * 4
      for (let c = 0; c < 3; c++) {
        const local = wa[k] > 0.02 ? near[c][k] / wa[k] : waF[k] > 0.002 ? far[c][k] / waF[k] : mean[c]
        const own = atlas[o + c]
        const v = a2[k] > 0.5 ? own + (local - own) * soften : local
        atlas[o + c] = Math.min(255, Math.max(0, Math.round(v)))
      }
      atlas[o + 3] = Math.round(a2[k] * 255)
    }
}
