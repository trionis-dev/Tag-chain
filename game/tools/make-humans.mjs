// Builds the max-tier characters from MakeHuman sources (all CC0, see game/ASSETS.md).
// Usage: MH_SRC=<folder> node tools/make-humans.mjs [name ...]
// <folder>/makehuman is a checkout of github.com/makehumancommunity/makehuman, <folder>/sys the unpacked
// makehuman_system_assets_cc0.zip. Sources are never committed. Output: src/visual/humans/<name>.bin (mesh,
// skeleton, weights), <name>.webp (colour atlas) and <name>_n.webp (normal atlas). The two heroes go through the bake
// pass of make-humans-bake.mjs: colour alpha = ambient occlusion, normal alpha = roughness, two index lists (medium, max).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { MeshoptSimplifier } from 'meshoptimizer'
import { cap, density, hairPass, laid, merge, pool, raster, shaders, vertexNormals, vertexOcclusion } from './make-humans-bake.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const src = process.env.MH_SRC
if (!src) throw new Error('Set MH_SRC to the folder with makehuman/ and sys/')
const data = join(src, 'makehuman/makehuman/data')
const sys = join(src, 'sys')
const out = join(here, '../src/visual/humans')
mkdirSync(out, { recursive: true })
await MeshoptSimplifier.ready

const lines = (f) => readFileSync(f, 'utf8').split(/\r?\n/)
function obj(file) {
  const v = [],
    vt = [],
    faces = []
  let g = ''
  for (const l of lines(file)) {
    const w = l.trim().split(/\s+/)
    if (w[0] === 'v') v.push([+w[1], +w[2], +w[3]])
    else if (w[0] === 'vt') vt.push([+w[1], +w[2]])
    else if (w[0] === 'g') g = w[1]
    else if (w[0] === 'f') {
      const c = w.slice(1).map((s) => s.split('/'))
      faces.push({ g, vi: c.map((x) => +x[0] - 1), ti: c.map((x) => (x[1] ? +x[1] - 1 : -1)) })
    }
  }
  return { v, vt, faces }
}
/** A .mhclo or .proxy file: how each vertex hangs on the base mesh, which base vertices it hides. */
function fitFile(file) {
  const r = { refs: [], scale: {}, del: new Set(), obj: null, material: null, dir: dirname(file) }
  let mode = ''
  for (const l of lines(file)) {
    const w = l.trim().split(/\s+/)
    if (!w[0] || w[0].startsWith('#')) continue
    if (w[0] === 'verts') mode = 'v'
    else if (w[0] === 'delete_verts') mode = 'd'
    else if (/^[xyz]_scale$/.test(w[0])) r.scale[w[0][0]] = [+w[1], +w[2], +w[3]]
    else if (w[0] === 'obj_file') r.obj = w[1]
    else if (w[0] === 'material') r.material = w[1]
    else if (mode === 'v' && /^-?\d/.test(w[0])) {
      const n = w.map(Number)
      r.refs.push(n.length < 6 ? { v: [n[0], n[0], n[0]], w: [1, 0, 0], d: [0, 0, 0] } : { v: n.slice(0, 3), w: n.slice(3, 6), d: n.length >= 9 ? n.slice(6, 9) : [0, 0, 0] })
    } else if (mode === 'd' && /^\d/.test(w[0])) {
      for (let i = 0; i < w.length; i++) {
        if (w[i + 1] === '-') {
          for (let k = +w[i]; k <= +w[i + 2]; k++) r.del.add(k)
          i += 2
        } else r.del.add(+w[i])
      }
    }
  }
  return r
}
const texture = (dir, mhmat, key) => {
  if (!mhmat) return null
  const f = join(dir, mhmat)
  const l = lines(f).find((x) => x.startsWith(key + ' '))
  return l ? join(dirname(f), l.split(/\s+/)[1]) : null
}

const base = obj(join(data, '3dobjs/base.obj'))
const skel = JSON.parse(readFileSync(join(data, 'rigs/default.mhskel'), 'utf8'))
const mhw = JSON.parse(readFileSync(join(data, 'rigs/default_weights.mhw'), 'utf8')).weights

// Reduced skeleton: the rig of src/skins/poses.ts plus chest, neck, collar bones, hands and toes. Side 0 is x < 0
// after the half turn.
const SIDED = ['clav', 'arm', 'fore', 'hand', 'thigh', 'shin', 'foot', 'toe']
const BONES = ['hips', 'torso', 'chest', 'neck', 'head', 'clav0', 'arm0', 'fore0', 'hand0', 'clav1', 'arm1', 'fore1', 'hand1', 'thigh0', 'shin0', 'foot0', 'toe0', 'thigh1', 'shin1', 'foot1', 'toe1']
const UP = { torso: 'hips', chest: 'torso', neck: 'chest', head: 'neck', clav: 'chest', arm: 'clav', fore: 'arm', hand: 'fore', thigh: 'hips', shin: 'thigh', foot: 'shin', toe: 'foot' }
const PARENT = BONES.map((n) => {
  const k = n.replace(/[01]$/, '')
  return k in UP ? BONES.indexOf(SIDED.includes(UP[k]) ? UP[k] + n.slice(-1) : UP[k]) : -1
})
const PIVOT = { torso: 'spine04', chest: 'spine02', neck: 'neck01', head: 'head', clav: 'clavicle', arm: 'upperarm01', fore: 'lowerarm01', hand: 'wrist', thigh: 'upperleg01', shin: 'lowerleg01', foot: 'foot' }
const kind = (n) =>
  /^upperarm/.test(n) ? 'arm' : /^lowerarm/.test(n) ? 'fore' : /^wrist/.test(n) ? 'hand' : /^(clavicle|shoulder)/.test(n) ? 'clav' : /^upperleg/.test(n) ? 'thigh' : /^lowerleg/.test(n) ? 'shin' : /^foot/.test(n) ? 'foot' : /^toe/.test(n) ? 'toe' : /^neck/.test(n) ? 'neck' : n === 'head' ? 'head' : /^spine0[12]/.test(n) ? 'chest' : /^spine0[34]/.test(n) ? 'torso' : /^(root|spine05|pelvis)/.test(n) ? 'hips' : null

const add = (a, b, k = 1) => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]]

async function build(spec) {
  // ---- 1. morph the base mesh.
  const P = base.v.map((p) => [...p])
  for (const [name, w] of spec.targets)
    for (const l of lines(join(data, 'targets', name + '.target'))) {
      if (!/^\d/.test(l)) continue
      const n = l.trim().split(/\s+/).map(Number)
      P[n[0]] = add(P[n[0]], n.slice(1), w)
    }
  const joint = (n) => {
    const ids = skel.joints[n]
    return ids.reduce((s, i) => add(s, P[i], 1 / ids.length), [0, 0, 0])
  }
  // ---- 2. reduced weights per base vertex. The side comes from the joint position, not the name.
  const head = (b) => joint(skel.bones[b].head)
  // ---- 1b. close the hands into a loose fist: runners do not hold their fingers spread. Each finger joint turns
  // about the axis across the finger, towards the palm, with the full weights of the source skeleton.
  {
    const total = P.map(() => 0)
    for (const list of Object.values(mhw)) for (const [i, w] of list) total[i] += w
    const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]]
    const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]
    const unit = (p) => {
      const l = Math.hypot(...p) || 1
      return [p[0] / l, p[1] / l, p[2] / l]
    }
    const turnAbout = (o, n, t) => (p) => {
      const d = sub(p, o),
        c = Math.cos(t),
        si = Math.sin(t),
        k = (n[0] * d[0] + n[1] * d[1] + n[2] * d[2]) * (1 - c),
        x = cross(n, d)
      return [o[0] + d[0] * c + x[0] * si + n[0] * k, o[1] + d[1] * c + x[1] * si + n[1] * k, o[2] + d[2] * c + x[2] * si + n[2] * k]
    }
    const moved = P.map(() => [0, 0, 0])
    const share = P.map(() => 0)
    for (const side of ['L', 'R']) {
      const across = unit(sub(head(`finger5-1.${side}`), head(`finger2-1.${side}`)))
      for (const [finger, angles] of [[2, [0.95, 1.15, 0.6]], [3, [1.0, 1.2, 0.6]], [4, [1.05, 1.2, 0.6]], [5, [1.1, 1.2, 0.6]], [1, [0.25, 0.35, 0.3]]]) {
        const names = [1, 2, 3].map((j) => `finger${finger}-${j}.${side}`)
        const tip = joint(skel.bones[names[2]].tail)
        const along = unit(sub(tip, head(names[0])))
        let axis = unit(cross(along, cross(across, along)))
        if (finger === 1) axis = unit(cross(along, [0, 1, 0]))
        // The sign that brings the fingertip down, towards the palm (the hands are palm-down in the source pose).
        if (turnAbout(head(names[0]), axis, 0.3)(tip)[1] > tip[1]) axis = axis.map((x) => -x)
        const chain = []
        names.forEach((n, j) => {
          const r = turnAbout(head(n), axis, angles[j]),
            before = chain[j - 1]
          chain.push(before ? (p) => before(r(p)) : r)
          for (const [i, w] of mhw[n] ?? []) {
            const q = chain[j](P[i]),
              u = w / total[i]
            moved[i] = add(moved[i], q, u)
            share[i] += u
          }
        })
      }
    }
    P.forEach((p, i) => share[i] > 0 && (P[i] = add(moved[i], p, 1 - share[i])))
  }
  const reduced = {}
  const resolve = (b) => {
    if (b in reduced) return reduced[b]
    let k = kind(b),
      n = b
    while (!k) {
      n = skel.bones[n].parent
      if (!n) break
      k = kind(n)
    }
    k ??= 'hips'
    // MakeHuman faces +z; after the half turn x flips, so a joint at x > 0 lands on side 0.
    const side = head(n ?? b)[0] > 0 ? 0 : 1
    return (reduced[b] = BONES.indexOf(SIDED.includes(k) ? k + side : k))
  }
  const W = P.map(() => new Float32Array(BONES.length))
  for (const [b, list] of Object.entries(mhw)) {
    const r = resolve(b)
    for (const [i, w] of list) W[i][r] += w
  }
  for (const w of W) {
    const sum = w.reduce((x, y) => x + y, 0)
    if (sum > 0) for (let b = 0; b < w.length; b++) w[b] /= sum
    else w[0] = 1
  }
  // ---- 3. fit the items.
  const scaleOf = (f) => ['x', 'y', 'z'].map((a, i) => (f.scale[a] ? Math.abs(P[f.scale[a][0]][i] - P[f.scale[a][1]][i]) / f.scale[a][2] : 1))
  const hidden = new Set()
  const parts = []
  /** Corner-split triangle soup of one part: positions, uvs, weights per unique (vertex, uv) pair. */
  function part(name, mesh, pos, wts, faces, o) {
    const key = new Map(),
      p = [],
      uv = [],
      w = [],
      idx = []
    const corner = (f, c) => {
      const k = f.vi[c] + '/' + f.ti[c]
      if (!key.has(k)) {
        key.set(k, p.length)
        p.push(pos[f.vi[c]])
        uv.push(f.ti[c] < 0 ? [0, 0] : mesh.vt[f.ti[c]])
        w.push(wts[f.vi[c]])
      }
      return key.get(k)
    }
    for (const f of faces) for (let c = 1; c + 1 < f.vi.length; c++) idx.push(corner(f, 0), corner(f, c), corner(f, c + 1))
    parts.push({ name, p, uv, w, idx, ...o })
  }
  function item(name, file, o) {
    const f = fitFile(file)
    const mesh = obj(join(f.dir, f.obj))
    const s = scaleOf(f)
    const pos = f.refs.map((r) => {
      let q = [0, 0, 0]
      for (let k = 0; k < 3; k++) q = add(q, P[r.v[k]], r.w[k])
      return [q[0] + r.d[0] * s[0], q[1] + r.d[1] * s[1], q[2] + r.d[2] * s[2]]
    })
    const wts = f.refs.map((r) => {
      const a = new Float32Array(BONES.length)
      for (let k = 0; k < 3; k++) for (let b = 0; b < a.length; b++) a[b] += r.w[k] * W[r.v[k]][b]
      return a
    })
    if (o.hide !== false) for (const d of f.del) hidden.add(d)
    const mat = o.material ?? f.material
    part(name, mesh, pos, wts, mesh.faces, {
      diffuse: texture(f.dir, mat, 'diffuseTexture'),
      normal: texture(f.dir, mat, 'normalmapTexture'),
      ao: texture(f.dir, mat, 'aomapTexture'),
      ...o,
    })
  }
  for (const [i, c] of spec.clothes.entries()) item(i ? 'shoes' : 'clothes', join(sys, 'clothes', c, c + '.mhclo'), { slot: i ? 'shoes' : 'clothes', tris: spec.tris[i ? 'shoes' : 'clothes'], paint: spec.paint?.[i ? 'shoes' : 'clothes'] })
  item('hair', join(sys, 'hair', spec.hair, spec.hair + '.mhclo'), { slot: 'hair', alpha: true, tris: spec.tris.hair, paint: spec.paint?.hair, hide: false })
  item('brows', join(sys, 'eyebrows', spec.brows, spec.brows + '.mhclo'), { slot: 'brows', alpha: true, paint: spec.paint?.brows, hide: false })
  item('lashes', join(sys, 'eyelashes', spec.lashes, spec.lashes + '.mhclo'), { slot: 'lashes', alpha: true, hide: false })
  item('eyes', join(sys, 'eyes/low-poly/low-poly.mhclo'), { slot: 'eyes', material: `../materials/${spec.eyes}.mhmat`, flatten: true, hide: false })
  // The body: what the clothes leave visible, split so that the head keeps its own triangle budget.
  const skin = base.faces.filter((f) => f.g === 'body' && !f.vi.every((i) => hidden.has(i)))
  const top = (i) => W[i].indexOf(Math.max(...W[i]))
  const isHead = (f) => f.vi.every((i) => top(i) === BONES.indexOf('head'))
  part('head', base, P, W, skin.filter(isHead), { slot: 'head', diffuse: join(sys, 'skins', spec.skin), tris: spec.tris.head, lock: true })
  part('body', base, P, W, skin.filter((f) => !isHead(f)), { slot: 'body', diffuse: join(sys, 'skins', spec.skin), tris: spec.tris.body, lock: true })

  // ---- 4. half turn, metres, hips at 0.94, arms down.
  const pivot0 = {}
  for (const b of Object.keys(skel.bones)) {
    const k = kind(b)
    if (!k || k === 'hips') continue
    const name = SIDED.includes(k) ? k + (head(b)[0] > 0 ? 0 : 1) : k
    if (k !== 'toe' && b.startsWith(PIVOT[k])) pivot0[name] = head(b)
  }
  // The toes turn about the line of their first joints (the ball of the foot).
  for (const s of ['L', 'R']) {
    const balls = [1, 2, 3, 4, 5].map((i) => head(`toe${i}-1.${s}`))
    pivot0['toe' + (balls[0][0] > 0 ? 0 : 1)] = balls.reduce((a, p) => add(a, p, 0.2), [0, 0, 0])
  }
  pivot0.hips = add(add([0, 0, 0], pivot0.thigh0, 0.5), pivot0.thigh1, 0.5)
  let ground = Infinity
  for (const q of parts) for (const p of q.p) ground = Math.min(ground, p[1])
  const k = 0.94 / (pivot0.hips[1] - ground)
  const turn = (p) => [-p[0] * k, (p[1] - ground) * k, -p[2] * k]
  const pivot = Object.fromEntries(Object.entries(pivot0).map(([n, p]) => [n, turn(p)]))
  pivot.hips[0] = 0
  for (const q of parts) q.p = q.p.map(turn)
  for (const side of [0, 1]) {
    const S = pivot['arm' + side],
      E = pivot['fore' + side]
    const out = side ? 1 : -1
    // Rotate about the forward axis through the shoulder until the upper arm hangs 3 degrees off vertical.
    const now = Math.atan2((E[0] - S[0]) * out, -(E[1] - S[1]))
    const a = (now - 0.02) * out
    const c = Math.cos(a),
      s = Math.sin(a)
    const rot = (p) => [S[0] + c * (p[0] - S[0]) + s * (p[1] - S[1]), S[1] - s * (p[0] - S[0]) + c * (p[1] - S[1]), p[2]]
    const ia = BONES.indexOf('arm' + side),
      ifo = BONES.indexOf('fore' + side),
      iha = BONES.indexOf('hand' + side)
    for (const q of parts)
      q.p = q.p.map((p, i) => {
        const w = q.w[i][ia] + q.w[i][ifo] + q.w[i][iha]
        if (w <= 0) return p
        const r = rot(p)
        return [p[0] + w * (r[0] - p[0]), p[1] + w * (r[1] - p[1]), p[2] + w * (r[2] - p[2])]
      })
    pivot['fore' + side] = rot(E)
    // Then straighten the forearm so the hand hangs under the elbow (a slight forward bend stays).
    const E2 = pivot['fore' + side],
      Wr = rot(pivot['hand' + side])
    const b2 = Math.atan2((Wr[0] - E2[0]) * out, -(Wr[1] - E2[1])) * out
    const c2 = Math.cos(b2),
      s2 = Math.sin(b2)
    const b3 = -(Math.atan2(-(Wr[2] - E2[2]), -(Wr[1] - E2[1])) - 0.12)
    const c3 = Math.cos(b3),
      s3 = Math.sin(b3)
    const bend = (p, w) => {
        const dx = p[0] - E2[0],
          dy = p[1] - E2[1],
          dz = p[2] - E2[2]
        const x1 = c2 * dx + s2 * dy,
          y1 = -s2 * dx + c2 * dy
        const y2 = c3 * y1 - s3 * dz,
          z2 = s3 * y1 + c3 * dz
        return [p[0] + w * (E2[0] + x1 - p[0]), p[1] + w * (E2[1] + y2 - p[1]), p[2] + w * (E2[2] + z2 - p[2])]
    }
    for (const q of parts)
      q.p = q.p.map((p, i) => {
        const w = q.w[i][ifo] + q.w[i][iha]
        return w <= 0 ? p : bend(p, w)
      })
    pivot['hand' + side] = bend(Wr, 1)
  }
  if (spec.bake) return bakeBuild(spec, parts, pivot)
  if (spec.patch) {
    // The only insignia: a small blue-yellow sleeve patch, a quad just above the cloth of the upper arm.
    const side = 0,
      S = pivot.arm0,
      E = pivot.fore0
    const y = S[1] + (E[1] - S[1]) * 0.42
    const cloth = parts.find((q) => q.name === 'clothes')
    let x = S[0]
    cloth.p.forEach((p, i) => {
      if (cloth.w[i][BONES.indexOf('arm0')] > 0.5 && Math.abs(p[1] - y) < 0.04 && Math.abs(p[2] - S[2]) < 0.03) x = Math.min(x, p[0])
    })
    x -= 0.004
    const w = new Float32Array(BONES.length)
    w[BONES.indexOf('arm' + side)] = 1
    const z = S[2]
    parts.push({
      name: 'patch',
      slot: 'patch',
      p: [
        [x, y + 0.035, z + 0.028],
        [x, y + 0.035, z - 0.028],
        [x, y - 0.035, z - 0.028],
        [x, y - 0.035, z + 0.028],
      ],
      uv: [
        [0, 1],
        [1, 1],
        [1, 0],
        [0, 0],
      ],
      w: [w, w, w, w],
      idx: [0, 1, 2, 0, 2, 3],
      solid: true,
    })
  }

  // ---- 5. simplify each part to its triangle budget.
  for (const q of parts) {
    const before = q.idx.length / 3
    if (q.tris && before > q.tris) {
      const pos = new Float32Array(q.p.flat())
      const attr = new Float32Array(q.uv.flat())
      const [idx] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(q.idx), pos, 3, attr, 2, [0.5, 0.5], null, q.tris * 3, q.alpha ? 0.02 : 0.08, q.lock ? ['LockBorder'] : [])
      q.idx = [...idx]
    }
    const used = [...new Set(q.idx)]
    const map = new Map(used.map((v, i) => [v, i]))
    q.idx = q.idx.map((i) => map.get(i))
    for (const a of ['p', 'uv', 'w']) q[a] = used.map((i) => q[a][i])
    console.log(`  ${q.name}: ${before} -> ${q.idx.length / 3} triangles, ${q.p.length} vertices`)
  }

  // ---- 6. atlases. Every piece (a part, or one uv island of the skin) gets a rectangle; its used uv
  // rectangle is cropped from the source, resized, and everything outside its triangles is painted over.
  const A = spec.atlas
  const G = 4
  const px = (r) => r.map((v) => Math.round(v * A))
  const SLOTS = {
    head: [0, 0, 0.5, 0.5],
    clothes: [0.5, 0, 0.5, 1],
    skin: [0, 0.5, 0.25, 0.5],
    hair: [0.25, 0.5, 0.25, 0.25],
    shoes: [0.25, 0.75, 0.25, 0.1875],
    eyes: [0.25, 0.9375, 0.0625, 0.0625],
    brows: [0.3125, 0.9375, 0.0625, 0.0625],
    lashes: [0.375, 0.9375, 0.0625, 0.0625],
    patch: [0.4375, 0.9375, 0.0625, 0.0625],
  }
  const pieces = []
  const box = (q, verts) => {
    let u0 = 1,
      v0 = 1,
      u1 = 0,
      v1 = 0
    for (const i of verts) {
      u0 = Math.min(u0, q.uv[i][0])
      u1 = Math.max(u1, q.uv[i][0])
      v0 = Math.min(v0, q.uv[i][1])
      v1 = Math.max(v1, q.uv[i][1])
    }
    u0 = Math.max(0, u0)
    v0 = Math.max(0, v0)
    return [u0, v0, Math.min(1, Math.max(u1, u0 + 2e-3)), Math.min(1, Math.max(v1, v0 + 2e-3))]
  }
  const loose = []
  for (const q of parts) {
    if (q.slot !== 'head' && q.slot !== 'body') {
      const verts = [...new Set(q.idx)]
      pieces.push({ q, verts, tris: q.idx, box: box(q, verts), rect: px(SLOTS[q.slot]) })
      continue
    }
    // Skin: split into uv islands. The island under the nose is the face and gets the large slot.
    const root = q.p.map((_, i) => i)
    const find = (i) => (root[i] === i ? i : (root[i] = find(root[i])))
    for (let t = 0; t < q.idx.length; t += 3) {
      root[find(q.idx[t + 1])] = find(q.idx[t])
      root[find(q.idx[t + 2])] = find(q.idx[t])
    }
    const groups = new Map()
    for (let t = 0; t < q.idx.length; t += 3) {
      const r = find(q.idx[t])
      if (!groups.has(r)) groups.set(r, [])
      groups.get(r).push(q.idx[t], q.idx[t + 1], q.idx[t + 2])
    }
    let nose = 0
    if (q.slot === 'head') q.p.forEach((p, i) => p[2] < q.p[nose][2] && (nose = i))
    for (const [r, tris] of groups) {
      const verts = [...new Set(tris)]
      const piece = { q, verts, tris, box: box(q, verts) }
      if (q.slot === 'head' && r === find(nose)) piece.rect = px(SLOTS.head)
      else loose.push(piece)
      pieces.push(piece)
    }
  }
  // Shelf-pack the other skin islands into their region at one common scale.
  {
    const [rx, ry, rw, rh] = px(SLOTS.skin)
    loose.sort((a, b) => b.box[3] - b.box[1] - (a.box[3] - a.box[1]))
    const lay = (s, commit) => {
      let x = 0,
        y = 0,
        row = 0
      for (const p of loose) {
        const w = Math.max(2 * G + 2, Math.ceil((p.box[2] - p.box[0]) * s) + 2 * G),
          h = Math.max(2 * G + 2, Math.ceil((p.box[3] - p.box[1]) * s) + 2 * G)
        if (x + w > rw) {
          x = 0
          y += row
          row = 0
        }
        if (w > rw || y + h > rh) return false
        if (commit) p.rect = [rx + x, ry + y, w, h]
        x += w
        row = Math.max(row, h)
      }
      return true
    }
    let lo = 1,
      hi = 4 * A
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2
      if (lay(mid, false)) lo = mid
      else hi = mid
    }
    if (!lay(lo, true)) throw new Error('skin islands do not fit')
  }
  const colour = [],
    normal = []
  for (const piece of pieces) {
    const { q, rect } = piece
    const [sx, sy, sw, sh] = rect
    const iw = sw - 2 * G,
      ih = sh - 2 * G
    const [u0, v0, u1, v1] = piece.box
    const lx = (u) => G + ((u - u0) / (u1 - u0)) * iw,
      ly = (v) => G + ((v1 - v) / (v1 - v0)) * ih
    const old = new Map(piece.verts.map((i) => [i, q.uv[i]]))
    for (const i of piece.verts) q.uv[i] = [(sx + lx(old.get(i)[0])) / A, 1 - (sy + ly(old.get(i)[1])) / A]
    if (q.solid) {
      const half = Math.round(sh / 2)
      colour.push({ input: { create: { width: sw, height: half, channels: 4, background: '#1f5fbf' } }, left: sx, top: sy })
      colour.push({ input: { create: { width: sw, height: sh - half, channels: 4, background: '#f2c81e' } }, left: sx, top: sy + half })
      continue
    }
    let poly = ''
    for (let t = 0; t < piece.tris.length; t += 3)
      poly += `<polygon points="${[0, 1, 2].map((k) => lx(old.get(piece.tris[t + k])[0]).toFixed(1) + ',' + ly(old.get(piece.tris[t + k])[1]).toFixed(1)).join(' ')}"/>`
    const mask = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${sw}" height="${sh}"><g fill="#fff" stroke="#fff" stroke-width="5" stroke-linejoin="round">${poly}</g></svg>`))
      .png()
      .toBuffer()
    const crop = async (file) => {
      const m = await sharp(file).metadata()
      const left = Math.floor(u0 * m.width),
        topPx = Math.floor((1 - v1) * m.height)
      const width = Math.max(1, Math.min(m.width - left, Math.ceil((u1 - u0) * m.width))),
        height = Math.max(1, Math.min(m.height - topPx, Math.ceil((v1 - v0) * m.height)))
      return { m, region: { left, top: topPx, width, height } }
    }
    /** Resize into the rectangle, keep only what the triangles cover, lay it over a flat fill. */
    const place = async (img, list, fill) => {
      const body = await img.resize(iw, ih, { fit: 'fill' }).extend({ top: G, bottom: G, left: G, right: G, extendWith: 'copy' }).ensureAlpha().png().toBuffer()
      const cut = await sharp(body).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer()
      const input = fill ? await sharp({ create: { width: sw, height: sh, channels: 4, background: fill } }).composite([{ input: cut }]).png().toBuffer() : cut
      list.push({ input, left: sx, top: sy })
    }
    const { m, region } = await crop(q.diffuse)
    let img = sharp(q.diffuse).extract(region)
    if (q.ao) {
      const ao = await sharp(q.ao).resize(m.width, m.height).extract(region).removeAlpha().toColourspace('srgb').png().toBuffer()
      img = sharp(await sharp(await img.png().toBuffer()).composite([{ input: ao, blend: 'multiply' }]).png().toBuffer())
    }
    if (!q.alpha) img = sharp(await img.flatten({ background: '#ffffff' }).png().toBuffer())
    if (q.paint) img = sharp(await (await q.paint(img, sharp)).png().toBuffer())
    let fill = null
    if (!q.alpha) {
      const st = await sharp(await img.clone().png().toBuffer()).stats()
      fill = { r: Math.round(st.channels[0].mean), g: Math.round(st.channels[1].mean), b: Math.round(st.channels[2].mean), alpha: 1 }
    }
    await place(img, colour, fill)
    // Hair, brows and lashes draw without a normal map: their rectangles stay flat (and cheap).
    if (q.normal && !q.alpha) {
      const n = await crop(q.normal)
      await place(sharp(q.normal).extract(n.region).removeAlpha(), normal, { r: 128, g: 128, b: 255, alpha: 1 })
    }
  }
  const sheet = (bg, list) => sharp({ create: { width: A, height: A, channels: 4, background: bg } }).composite(list)
  const flat = await sheet({ r: 128, g: 128, b: 128, alpha: 0 }, colour).raw().toBuffer()
  for (const piece of pieces) if (piece.q.slot === 'hair') hairPass(flat, A, piece.rect)
  await sharp(flat, { raw: { width: A, height: A, channels: 4 } })
    .webp({ quality: spec.quality ?? 80, alphaQuality: 90, effort: 6 })
    .toFile(join(out, spec.name + '.webp'))
  const N = spec.normalAtlas ?? A
  await sharp(await sheet({ r: 128, g: 128, b: 255, alpha: 1 }, normal).removeAlpha().png().toBuffer())
    .resize(N, N)
    .webp({ quality: 78, effort: 6 })
    .toFile(join(out, spec.name + '_n.webp'))

  // ---- 7. one mesh: opaque parts first, then the alpha-tested ones. Smooth normals shared across uv seams.
  parts.sort((a, b) => (a.alpha ? 1 : 0) - (b.alpha ? 1 : 0))
  const pos = [],
    uv = [],
    wt = [],
    idx = []
  let opaque = 0
  for (const q of parts) {
    const o = pos.length
    pos.push(...q.p)
    uv.push(...q.uv)
    wt.push(...q.w)
    idx.push(...q.idx.map((i) => i + o))
    if (!q.alpha) opaque = idx.length
  }
  const nKey = (p) => p.map((x) => Math.round(x * 20000)).join(',')
  const acc = new Map()
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [pos[idx[t]], pos[idx[t + 1]], pos[idx[t + 2]]]
    const e1 = add(b, a, -1),
      e2 = add(c, a, -1)
    const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
    for (const p of [a, b, c]) {
      const key = nKey(p)
      acc.set(key, add(acc.get(key) ?? [0, 0, 0], n))
    }
  }
  const min = [0, 1, 2].map((a) => Math.min(...pos.map((p) => p[a])))
  const size = [0, 1, 2].map((a) => Math.max(...pos.map((p) => p[a])) - min[a])
  const V = pos.length
  if (V > 65535) throw new Error('too many vertices')
  const bp = new Uint16Array(V * 3),
    bn = new Int8Array(V * 4),
    bu = new Uint16Array(V * 2),
    bj = new Uint8Array(V * 4),
    bw = new Uint8Array(V * 4)
  for (let i = 0; i < V; i++) {
    for (let a = 0; a < 3; a++) bp[i * 3 + a] = Math.round(((pos[i][a] - min[a]) / size[a]) * 65535)
    const n = acc.get(nKey(pos[i])) ?? [0, 1, 0]
    const l = Math.hypot(...n) || 1
    for (let a = 0; a < 3; a++) bn[i * 4 + a] = Math.round((n[a] / l) * 127)
    bu[i * 2] = Math.round(Math.min(1, Math.max(0, uv[i][0])) * 65535)
    bu[i * 2 + 1] = Math.round(Math.min(1, Math.max(0, uv[i][1])) * 65535)
    const order = [...wt[i].keys()].sort((a, b) => wt[i][b] - wt[i][a]).slice(0, 4)
    const sum = order.reduce((s, b) => s + Math.max(0, wt[i][b]), 0) || 1
    let left = 255
    order.forEach((b, s) => {
      if (s === 0) return void (bj[i * 4] = b)
      const q = Math.round((Math.max(0, wt[i][b]) / sum) * 255)
      bj[i * 4 + s] = q ? b : 0
      bw[i * 4 + s] = q
      left -= q
    })
    bw[i * 4] = left
  }
  const bi = new Uint16Array(idx)
  const bones = BONES.map((n, i) => {
    const p = pivot[n],
      q = PARENT[i] < 0 ? [0, 0, 0] : pivot[BONES[PARENT[i]]]
    return { name: n, parent: PARENT[i], at: add(p, q, -1).map((x) => +x.toFixed(5)) }
  })
  const height = Math.max(...pos.map((p) => p[1]))
  const json = Buffer.from(JSON.stringify({ vertices: V, indices: idx.length, opaque, min, size, bones, height: +height.toFixed(3) }))
  const pad = (b) => Buffer.concat([Buffer.from(b.buffer, b.byteOffset, b.byteLength), Buffer.alloc((4 - (b.byteLength % 4)) % 4)])
  const headBuf = Buffer.alloc(8)
  headBuf.write('TCH1')
  headBuf.writeUInt32LE(json.length, 4)
  writeFileSync(join(out, spec.name + '.bin'), Buffer.concat([headBuf, pad(json), pad(bp), pad(bn), pad(bu), pad(bj), pad(bw), pad(bi)]))
  console.log(`${spec.name}: ${idx.length / 3} triangles, ${V} vertices, height ${height.toFixed(2)} m`)
}

/**
 * The heroes: generated details (cap, hood, pockets, sleeve patch), ambient occlusion, a per-texel bake of fabric
 * and skin, and two levels of detail on one vertex buffer: the first index list is the medium tier's, the
 * `detail` list after it the max tier's.
 */
async function bakeBuild(spec, parts, pivot) {
  const bone = (n) => BONES.indexOf(n)
  const byName = (n) => parts.find((q) => q.name === n)
  const NB = BONES.length
  const islands = (q) => {
    const root = q.p.map((_, i) => i)
    const find = (i) => (root[i] === i ? i : (root[i] = find(root[i])))
    for (let t = 0; t < q.idx.length; t += 3) {
      root[find(q.idx[t + 1])] = find(q.idx[t])
      root[find(q.idx[t + 2])] = find(q.idx[t])
    }
    const out = []
    for (let t = 0; t < q.idx.length; t += 3) out.push(find(q.idx[t]))
    return out
  }
  const legs = ['thigh0', 'shin0', 'foot0', 'thigh1', 'shin1', 'foot1'].map(bone)
  for (const q of parts) {
    const T = q.idx.length / 3
    const fixed = { head: 'skin', body: 'skin', eyes: 'eye', brows: 'brow', lashes: 'lash', hair: 'hair', shoes: spec.shoe }[q.slot]
    if (fixed) q.tmat = Array(T).fill(fixed)
    else if (q.slot === 'clothes') {
      const isl = islands(q)
      const share = new Map()
      q.idx.forEach((v, k) => {
        const r = isl[Math.floor(k / 3)]
        const s = share.get(r) ?? [0, 0]
        s[0] += legs.reduce((a, b) => a + q.w[v][b], 0)
        s[1]++
        share.set(r, s)
      })
      q.tmat = isl.map((r) => (share.get(r)[0] / share.get(r)[1] > 0.45 ? spec.bottom : spec.top))
    }
  }
  vertexNormals(parts)
  if (spec.shoe === 'boot') {
    // Boot shafts inside the trouser legs poked through the light pattern cloth as dark blots: keep the boot below
    // the trouser hem only (plus a little overlap).
    const cl = byName('clothes'),
      sh = byName('shoes')
    let hemY = Infinity
    cl.idx.forEach((v, k) => cl.tmat[Math.floor(k / 3)] === spec.bottom && (hemY = Math.min(hemY, cl.p[v][1])))
    const keep = []
    for (let t = 0; t < sh.idx.length; t += 3) if (Math.min(...[0, 1, 2].map((j) => sh.p[sh.idx[t + j]][1])) < hemY + 0.02) keep.push(sh.idx[t], sh.idx[t + 1], sh.idx[t + 2])
    console.log(`  boot shafts: ${sh.idx.length / 3} -> ${keep.length / 3} triangles (trouser hem at ${hemY.toFixed(3)} m)`)
    sh.idx = keep
    sh.tmat = Array(keep.length / 3).fill(spec.shoe)
  }
  if (spec.hairShell) {
    // Only the hair shell: the loose cards around it stood off the head as flat slabs at the temples.
    const hair = byName('hair')
    const isl = islands(hair)
    const count = new Map()
    for (const r of isl) count.set(r, (count.get(r) ?? 0) + 1)
    const big = [...count].sort((x, y) => y[1] - x[1])[0][0]
    const keep = []
    for (let t = 0; t < isl.length; t++) if (isl[t] === big) keep.push(hair.idx[3 * t], hair.idx[3 * t + 1], hair.idx[3 * t + 2])
    console.log(`  hair shell: ${isl.length} -> ${keep.length / 3} triangles`)
    hair.idx = keep
    hair.tmat = Array(keep.length / 3).fill('hair')
  }
  // ---- generated details.
  const cloth = byName('clothes')
  if (spec.cap) {
    const hair = byName('hair')
    const k = cap(byName('head'), hair, bone('head'), NB)
    const keep = []
    for (let t = 0; t < hair.idx.length; t += 3) if (![0, 1, 2].every((j) => k.inside(hair.p[hair.idx[t + j]]))) keep.push(t)
    hair.idx = keep.flatMap((t) => [hair.idx[t], hair.idx[t + 1], hair.idx[t + 2]])
    hair.tmat = keep.map(() => 'hair')
    hair.p = hair.p.map(k.flatten)
    k.part.slot = 'gen0'
    parts.push(k.part)
  }
  const topVerts = cloth.idx.filter((_, k) => cloth.tmat[Math.floor(k / 3)] === spec.top).map((v) => cloth.p[v])
  const topHemY = Math.min(...topVerts.map((p) => p[1]))
  const neckY = Math.max(...topVerts.filter((p) => Math.abs(p[0]) < 0.015 && p[2] < pivot.neck[2]).map((p) => p[1]))
  const bottomTop = Math.max(...cloth.idx.filter((_, k) => cloth.tmat[Math.floor(k / 3)] === spec.bottom).map((v) => cloth.p[v][1]))
  const hoodSize = [0.3, 0.27]

  if (spec.hood) {
    const back = pool([cloth], ['torso', 'chest', 'neck', 'clav0', 'clav1'].map(bone), [0, 0, 1])
    const backNeck = Math.min(...back.filter((v) => Math.abs(v.p[0]) < 0.03).map((v) => v.p[1]).sort((a, b) => b - a).slice(0, 3))
    const yTop = backNeck - 0.02
    const g = laid(back, {
      at: (s, t) => [(s - 0.5) * hoodSize[0] * (0.78 + 0.3 * Math.sin(Math.PI * Math.min(1, t * 1.6))) * (1 - 0.45 * t * t), yTop - 0.05 * (2 * s - 1) ** 2 * (1 - t) - t * hoodSize[1], 0],
      dir: [0, 0, -1],
      lift: (s, t) => {
        const across = Math.pow(Math.max(0, 1 - (2 * s - 1) ** 2), 0.6)
        return 0.003 + across * (0.02 * Math.exp(-((t / 0.1) ** 2)) + 0.028 * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.04)), 0.8))
      },
      ns: 12,
      nt: 10,
      uv: [0, 0, 1, 1],
      size: hoodSize,
      mat: 'hood',
    })
    parts.push(merge('hood', 'gen1', [g]))
  }
  if (spec.pockets) {
    // Pockets and flaps in the pattern cloth; for the field uniform also sleeve pockets, plain olive hook-and-loop
    // rectangles above the chest pockets and on the sleeves, and the sleeve patch on the left one.
    const items = []
    const loops = []
    const chest = pool([cloth], ['chest', 'torso'].map(bone))
    for (const side of [-1, 1]) {
      const x0 = side * 0.088,
        y0 = pivot.arm0[1] - 0.085,
        W = 0.11,
        H = 0.13
      items.push({ size: [W, H], make: (uv) => laid(chest, { at: (s, t) => [x0 + (s - 0.5) * W, y0 - t * H, 0], dir: [0, 0, 1], lift: (s, t) => 0.0025 + 0.003 * Math.sin(Math.PI * s) * Math.sin(Math.PI * t), ns: 5, nt: 6, uv, size: [W, H], mat: 'pocket' }) })
      items.push({ size: [W + 0.01, 0.048], make: (uv) => laid(chest, { at: (s, t) => [x0 + (s - 0.5) * (W + 0.01), y0 + 0.008 - t * 0.048, 0], dir: [0, 0, 1], lift: (s, t) => 0.0048 + 0.004 * t + 0.0015 * Math.sin(Math.PI * s), ns: 5, nt: 2, uv, size: [W + 0.01, 0.048], mat: 'flap' }) })
      if (spec.field) loops.push({ size: [0.1, 0.028], make: (uv) => laid(chest, { at: (s, t) => [x0 + (s - 0.5) * 0.1, y0 + 0.058 - t * 0.028, 0], dir: [0, 0, 1], lift: () => 0.0032, ns: 3, nt: 1, uv, size: [0.1, 0.028], mat: 'loop' }) })
    }
    for (const i of [0, 1]) {
      const T = pivot['thigh' + i],
        K = pivot['shin' + i]
      const sign = T[0] < 0 ? -1 : 1
      const leg = pool([cloth], ['thigh' + i, 'shin' + i].map(bone))
      const yc = (T[1] + K[1]) / 2,
        zc = (T[2] + K[2]) / 2,
        W = 0.15,
        H = 0.19
      const at = (w, y0, h) => (s, t) => [T[0], y0 - t * h, zc + (s - 0.5) * w * -sign]
      items.push({ size: [W, H], make: (uv) => laid(leg, { at: at(W, yc + 0.07, H), dir: [-sign, 0, 0], lift: (s, t) => 0.003 + 0.005 * Math.sin(Math.PI * s) * Math.sin(Math.PI * t), ns: 6, nt: 7, uv, size: [W, H], mat: 'pocket' }) })
      items.push({ size: [W + 0.012, 0.055], make: (uv) => laid(leg, { at: at(W + 0.012, yc + 0.08, 0.055), dir: [-sign, 0, 0], lift: (s, t) => 0.0055 + 0.005 * t + 0.002 * Math.sin(Math.PI * s), ns: 6, nt: 2, uv, size: [W + 0.012, 0.055], mat: 'flap' }) })
    }
    if (spec.field)
      for (const i of [0, 1]) {
        const S = pivot['arm' + i],
          E = pivot['fore' + i]
        const sign = S[0] < 0 ? -1 : 1
        const arm = pool([cloth], ['arm' + i].map(bone))
        const zc = S[2] + (E[2] - S[2]) * 0.3
        const y0 = S[1] - 0.06
        const at = (w, top, h) => (s, t) => [S[0], top - t * h, zc + (s - 0.5) * w * -sign]
        items.push({ size: [0.09, 0.13], make: (uv) => laid(arm, { at: at(0.09, y0, 0.13), dir: [-sign, 0, 0], lift: (s, t) => 0.0025 + 0.003 * Math.sin(Math.PI * s) * Math.sin(Math.PI * t), ns: 4, nt: 5, uv, size: [0.09, 0.13], mat: 'pocket' }) })
        // The only insignia, the small blue-yellow patch, is sewn onto the olive rectangle of the left sleeve.
        const mat = i === 0 && spec.patch ? 'badge' : 'loop'
        loops.push({ size: [0.078, 0.06], make: (uv) => laid(arm, { at: at(0.078, y0 - 0.012, 0.06), dir: [-sign, 0, 0], lift: () => 0.0058, ns: 6, nt: 4, uv, size: [0.078, 0.06], mat }) })
      }
    /** Shelf-pack rectangles (metres) into the unit square at one common scale, so texel density is uniform. */
    const pack = (list) => {
      const order = [...list].sort((a, b) => b.size[1] - a.size[1])
      const gap = 0.02
      const fit = (k, commit) => {
        let x = gap,
          y = gap,
          row = 0
        for (const it of order) {
          const w = it.size[0] * k,
            h = it.size[1] * k
          if (x + w + gap > 1) ((x = gap), (y += row + gap), (row = 0))
          if (x + w + gap > 1 || y + h + gap > 1) return false
          if (commit) it.uv = [x, 1 - y - h, x + w, 1 - y]
          x += w + gap
          row = Math.max(row, h)
        }
        return true
      }
      let lo = 0.1,
        hi = 20
      for (let i = 0; i < 30; i++) {
        const mid = (lo + hi) / 2
        if (fit(mid, false)) lo = mid
        else hi = mid
      }
      fit(lo, true)
      return list.map((it) => it.make(it.uv))
    }
    parts.push(merge('pockets', 'gen0', pack(items)))
    if (loops.length) parts.push(merge('loops', 'gen1', pack(loops)))
  }
  if (spec.patch && !spec.field) {
    // The only insignia: a small blue-yellow patch just above the cloth of the upper arm on side 0.
    const S = pivot.arm0,
      E = pivot.fore0
    const y = S[1] + (E[1] - S[1]) * 0.42
    let x = S[0]
    cloth.p.forEach((p, i) => {
      if (cloth.w[i][bone('arm0')] > 0.5 && Math.abs(p[1] - y) < 0.04 && Math.abs(p[2] - S[2]) < 0.03) x = Math.min(x, p[0])
    })
    x -= 0.004
    const w = new Float32Array(NB)
    w[bone('arm0')] = 1
    const z = S[2]
    const uv = [
      [0, 1],
      [1, 1],
      [1, 0],
      [0, 0],
    ]
    parts.push({
      name: 'patch',
      slot: 'patch',
      generated: true,
      p: [
        [x, y + 0.035, z + 0.028],
        [x, y + 0.035, z - 0.028],
        [x, y - 0.035, z - 0.028],
        [x, y - 0.035, z + 0.028],
      ],
      n: Array(4).fill([-1, 0, 0]),
      uv,
      loc: uv.map(([u, v]) => [u, 1 - v, 0, 1, 1]),
      w: [w, w, w, w],
      idx: [0, 1, 2, 0, 2, 3],
      tmat: ['patch', 'patch'],
    })
  }
  // Generated triangles face the way their designed normals point.
  for (const q of parts.filter((q) => q.generated))
    for (let t = 0; t < q.idx.length; t += 3) {
      const [a, b, c] = [q.p[q.idx[t]], q.p[q.idx[t + 1]], q.p[q.idx[t + 2]]]
      const f = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])]
      const n = [0, 1, 2].reduce((s, j) => add(s, q.n[q.idx[t + j]]), [0, 0, 0])
      if (f[0] * n[0] + f[1] * n[1] + f[2] * n[2] < 0) [q.idx[t + 1], q.idx[t + 2]] = [q.idx[t + 2], q.idx[t + 1]]
    }
  vertexNormals(parts)
  vertexOcclusion(parts)
  for (const q of parts) q.loc ??= q.p.map(() => [0, 0, 0, 0, 0])

  // ---- layout on the full meshes (both levels of detail use a subset of these vertices).
  const A = spec.atlas
  const G = 4
  const px = (r) => r.map((v) => Math.round(v * A))
  const SLOTS = spec.slots
  const pieces = []
  const box = (q, verts) => {
    let u0 = 1,
      v0 = 1,
      u1 = 0,
      v1 = 0
    for (const i of verts) ((u0 = Math.min(u0, q.uv[i][0])), (u1 = Math.max(u1, q.uv[i][0])), (v0 = Math.min(v0, q.uv[i][1])), (v1 = Math.max(v1, q.uv[i][1])))
    u0 = Math.max(0, u0)
    v0 = Math.max(0, v0)
    return [u0, v0, Math.min(1, Math.max(u1, u0 + 2e-3)), Math.min(1, Math.max(v1, v0 + 2e-3))]
  }
  const loose = []
  for (const q of parts) {
    const all = q.idx.map((_, k) => k).filter((k) => k % 3 === 0).map((k) => k / 3)
    if (q.slot !== 'head' && q.slot !== 'body') {
      const verts = [...new Set(q.idx)]
      pieces.push({ q, verts, tris: q.idx, ids: all, box: box(q, verts), rect: px(SLOTS[q.slot]) })
      continue
    }
    const isl = islands(q)
    const groups = new Map()
    isl.forEach((r, t) => {
      if (!groups.has(r)) groups.set(r, { tris: [], ids: [] })
      groups.get(r).tris.push(q.idx[3 * t], q.idx[3 * t + 1], q.idx[3 * t + 2])
      groups.get(r).ids.push(t)
    })
    let nose = 0
    if (q.slot === 'head') q.p.forEach((p, i) => p[2] < q.p[nose][2] && (nose = i))
    const noseTri = q.idx.indexOf(nose)
    for (const [r, g] of groups) {
      const verts = [...new Set(g.tris)]
      const piece = { q, verts, tris: g.tris, ids: g.ids, box: box(q, verts) }
      if (q.slot === 'head' && r === isl[Math.floor(noseTri / 3)]) piece.rect = px(SLOTS.head)
      else loose.push(piece)
      pieces.push(piece)
    }
  }
  {
    const [rx, ry, rw, rh] = px(SLOTS.skin)
    loose.sort((a, b) => b.box[3] - b.box[1] - (a.box[3] - a.box[1]))
    const lay = (s, commit) => {
      let x = 0,
        y = 0,
        row = 0
      for (const p of loose) {
        const w = Math.max(2 * G + 2, Math.ceil((p.box[2] - p.box[0]) * s) + 2 * G),
          h = Math.max(2 * G + 2, Math.ceil((p.box[3] - p.box[1]) * s) + 2 * G)
        if (x + w > rw) ((x = 0), (y += row), (row = 0))
        if (w > rw || y + h > rh) return false
        if (commit) p.rect = [rx + x, ry + y, w, h]
        x += w
        row = Math.max(row, h)
      }
      return true
    }
    let lo = 1,
      hi = 4 * A
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2
      if (lay(mid, false)) lo = mid
      else hi = mid
    }
    if (!lay(lo, true)) throw new Error('skin islands do not fit')
  }

  // ---- bake.
  const colour = new Uint8Array(A * A * 4)
  const normal = new Uint8Array(A * A * 4)
  for (let k = 0; k < A * A; k++) colour.set([128, 128, 128, 255], k * 4), normal.set([128, 128, 255, 210], k * 4)
  const head = byName('head')
  let nose = head.p[0]
  for (const p of head.p) if (p[2] < nose[2]) nose = p
  let ear = nose
  for (const p of head.p) if (p[1] > nose[1] - 0.02 && p[1] < nose[1] + 0.04 && Math.abs(p[0]) > Math.abs(ear[0])) ear = p
  const near = (p, q, r) => Math.exp(-((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2) / (r * r))
  const sm = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)
  }
  const P = pivot
  const o = {
    colour: spec.colour,
    cap: spec.capColour,
    stubble: spec.stubble ?? 0,
    deep: spec.deep,
    hoodSize,
    face: null,
    hem: (c) => near(c.pos, P.hand0, 0.1) > 0.3 || near(c.pos, P.hand1, 0.1) > 0.3 || c.pos[1] < topHemY + 0.06 || near(c.pos, P.neck, 0.12) > 0.4,
    elbow: (c) => Math.max(near(c.pos, P.fore0, 0.06), near(c.pos, P.fore1, 0.06)),
    cuff: (c) => Math.max(near(c.pos, P.hand0, 0.07), near(c.pos, P.hand1, 0.07), sm(0.14, 0.05, c.pos[1])),
    knee: (c) => Math.max(near(c.pos, add(P.shin0, [0, 0, -0.05]), 0.07), near(c.pos, add(P.shin1, [0, 0, -0.05]), 0.07)) * (c.nrm[2] < 0 ? 1 : 0.3),
    belt: spec.field ? () => false : (c) => c.lum < 0.55 && Math.abs(c.pos[1] - (bottomTop - 0.022)) < 0.022,
    field: spec.field
      ? (c) => {
          const [x, y, z] = c.pos
          const f = { placket: 1, tab: 0, tabEdge: 1 }
          // Covered placket on the front of the jacket, its edge 1.8 cm right of the centre line.
          if (c.nrm[2] < -0.2 && y > topHemY && y < neckY && c.tmat === spec.top) f.placket = Math.abs(x - 0.018)
          // Cuff tabs on the outer side of each sleeve end, 2 cm wide, from the cuff 6 cm up.
          for (const H of [P.hand0, P.hand1]) {
            const side = H[0] < 0 ? -1 : 1
            const up = y - H[1],
              across = Math.abs(z - H[2])
            if ((x - H[0]) * side > -0.005 && up > 0.0 && up < 0.06 && across < 0.011) {
              f.tab = 1
              f.tabEdge = Math.min(0.011 - across, 0.06 - up)
            }
          }
          return f
        }
      : null,
    toe: (c) => Math.min(1, Math.max(0, ((c.pos[0] < 0 ? P.foot0 : P.foot1)[2] - c.pos[2]) / 0.2)),
    sockY: P.foot0[1] + 0.035,
    hairShade: spec.hairShade,
    hairTint: spec.hairTint,
    hemY: topHemY,
    front:
      spec.front === 'hoodie'
        ? (c) => {
            const [x, y] = c.pos
            const f = { pocket: 0, pocketEdge: 0, pocketD: 1, string: 0, eyelet: 0 }
            if (c.nrm[2] > -0.15) return f
            const y0 = topHemY + 0.06,
              y1 = topHemY + 0.24
            const half = 0.15 - ((y - y0) / (y1 - y0)) * 0.03
            const side = half - Math.abs(x) - (y - y0) * 0.35
            if (y > y0 && y < y1 && side > 0) {
              f.pocket = 1
              f.pocketD = Math.min(y - y0, y1 - y, side)
              f.pocketEdge = side < 0.012 && y > y0 + 0.03 ? 1 - side / 0.012 : 0
            }
            for (const s of [-1, 1]) {
              const sx = s * (0.045 + (neckY - y) * 0.06)
              if (y < neckY - 0.012 && y > neckY - 0.17 && Math.abs(x - sx) < 0.0035) f.string = Math.max(f.string, 1 - Math.abs(x - sx) / 0.0035)
              const e = Math.hypot(x - s * 0.045, y - (neckY - 0.012))
              if (e < 0.005) f.eyelet = 1
            }
            return f
          }
        : null,
    handWeight: (c) => c.hand,
  }
  o.face = { nose, ear: Math.abs(ear[0] - nose[0]), earZ: ear[2] - nose[2] }
  for (const q of parts) q.hand = q.w.map((w) => w[bone('hand0')] + w[bone('hand1')])
  {
    // Scalp under hair: hair within 2.5 cm outwards along the skin normal and close sideways. Above the brows only.
    const hair = byName('hair')
    const hv = []
    for (let t = 0; t < hair.idx.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((j) => hair.p[hair.idx[t + j]])
      hv.push(a, b, c, [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2])
    }
    head.hairD = head.p.map((p, i) => {
      if (p[1] < nose[1] + 0.03) return 1
      const n = head.n[i]
      let d = 1
      for (const h of hv) {
        const e = [h[0] - p[0], h[1] - p[1], h[2] - p[2]]
        const along = e[0] * n[0] + e[1] * n[1] + e[2] * n[2]
        if (along < -0.003 || along > 0.025) continue
        d = Math.min(d, Math.hypot(e[0] - n[0] * along, e[1] - n[1] * along, e[2] - n[2] * along))
      }
      return d + (p[1] < nose[1] + 0.05 ? (nose[1] + 0.05 - p[1]) * 0.5 : 0)
    })
  }
  const raw = async (img) => {
    const { data, info } = await img.ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    return { data, w: info.width, h: info.height }
  }
  const pat = {}
  for (const piece of pieces) {
    const { q, rect } = piece
    const [sx, sy, sw, sh] = rect
    const iw = sw - 2 * G,
      ih = sh - 2 * G
    const [u0, v0, u1, v1] = piece.box
    const lx = (u) => G + ((u - u0) / (u1 - u0)) * iw,
      ly = (v) => G + ((v1 - v) / (v1 - v0)) * ih
    const X = []
    for (const i of piece.verts) X[i] = [lx(q.uv[i][0]), ly(q.uv[i][1])]
    q.uvA ??= q.uv.map((x) => [...x])
    for (const i of piece.verts) q.uvA[i] = [(sx + X[i][0]) / A, 1 - (sy + X[i][1]) / A]
    const r = raster(sw, sh, X, piece.tris)
    // Source maps cropped to this piece and resized into its rectangle, as the medium-tier pipeline did.
    const load = async (file, grey) => {
      if (!file) return null
      const m = await sharp(file).metadata()
      const left = Math.floor(u0 * m.width),
        top = Math.floor((1 - v1) * m.height)
      const width = Math.max(1, Math.min(m.width - left, Math.ceil((u1 - u0) * m.width))),
        height = Math.max(1, Math.min(m.height - top, Math.ceil((v1 - v0) * m.height)))
      let img = sharp(file).extract({ left, top, width, height }).resize(iw, ih, { fit: 'fill' }).extend({ top: G, bottom: G, left: G, right: G, extendWith: 'copy' })
      if (grey) img = img.removeAlpha()
      return raw(img)
    }
    const src = await load(q.diffuse)
    const srcN = await load(q.normal)
    const srcAO = await load(q.ao, true)
    // Islands of this piece: own texel density, own mean brightness.
    const isl = islands(q)
    const byIsland = new Map()
    piece.ids.forEach((t, j) => {
      const id = isl[t]
      if (!byIsland.has(id)) byIsland.set(id, [])
      byIsland.get(id).push(piece.tris[3 * j], piece.tris[3 * j + 1], piece.tris[3 * j + 2])
    })
    const mpt = new Map([...byIsland].map(([id, tris]) => [id, density(q.p, X, tris)]))
    const lum = new Float32Array(sw * sh).fill(1)
    if (src) for (let k = 0; k < sw * sh; k++) lum[k] = (0.299 * src.data[k * 4] + 0.587 * src.data[k * 4 + 1] + 0.114 * src.data[k * 4 + 2]) / 255
    const mean = new Map()
    for (let k = 0; k < sw * sh; k++) {
      if (!r.covered[k]) continue
      const id = isl[piece.ids[r.tri[k]]]
      const m = mean.get(id) ?? [0, 0]
      m[0] += lum[k]
      m[1]++
      mean.set(id, m)
    }
    if (spec.pattern?.includes(q.slot)) {
      // Pattern scale of this rectangle: metres per texel along each atlas axis, weighted by covered texels.
      const acc = (pat[q.slot] ??= { x: 0, y: 0, n: 0, rect })
      for (const [id, [n0, n1]] of mean) ((acc.x += mpt.get(id)[0] * n1), (acc.y += mpt.get(id)[1] * n1), (acc.n += n1))
    }
    const avgMpt = [...mpt.values()].reduce((s, m) => s + (m[0] + m[1]) / 2, 0) / Math.max(1, mpt.size)
    let low = lum
    if (src) {
      const sigma = Math.min(40, Math.max(1, 0.012 / avgMpt))
      const l8 = Buffer.from(lum.map((x) => Math.min(255, Math.round(x * 255))))
      const b = await sharp(l8, { raw: { width: sw, height: sh, channels: 1 } }).blur(sigma).raw().toBuffer()
      low = Float32Array.from(b, (x) => x / 255)
    }
    const H = new Float32Array(sw * sh)
    const rough = new Float32Array(sw * sh).fill(0.8)
    const out = new Float32Array(sw * sh * 4)
    let fill = [0, 0, 0],
      fills = 0
    for (let y = 0; y < sh; y++)
      for (let x = 0; x < sw; x++) {
        const k = y * sw + x
        const t = r.tri[k]
        if (t < 0) continue
        const tid = piece.ids[t]
        const a = piece.tris[3 * t],
          b = piece.tris[3 * t + 1],
          c3 = piece.tris[3 * t + 2]
        const l1 = r.b1[k],
          l2 = r.b2[k],
          l0 = 1 - l1 - l2
        const lerp = (arr) => arr[a].map((v, i) => v * l0 + arr[b][i] * l1 + arr[c3][i] * l2)
        const id = isl[tid]
        const [mx, my] = mpt.get(id)
        const m = mean.get(id)
        const mm = m ? m[0] / m[1] : 1
        const ctx = {
          x,
          y,
          mx: x * mx,
          my: y * my,
          dm: r.dist[k] * (mx + my) * 0.5,
          pos: lerp(q.p),
          nrm: lerp(q.n),
          ao: q.occ[a] * l0 + q.occ[b] * l1 + q.occ[c3] * l2,
          hand: q.hand[a] * l0 + q.hand[b] * l1 + q.hand[c3] * l2,
          hairD: q.hairD ? q.hairD[a] * l0 + q.hairD[b] * l1 + q.hairD[c3] * l2 : 1,
          loc: lerp(q.loc),
          src: src ? [src.data[k * 4], src.data[k * 4 + 1], src.data[k * 4 + 2]] : [128, 128, 128],
          lum: lum[k] / mm,
          lumLow: low[k] / mm,
        }
        const mat = q.tmat[tid]
        ctx.tmat = mat
        const res = (shaders[mat] ?? shaders[mat.replace(/-edge$/, '')])(ctx, mat === 'skin' && q.slot === 'head' ? o : { ...o, face: null })
        let ao = ctx.ao
        if (srcAO) ao *= 0.45 + 0.55 * Math.max(0.35, srcAO.data[k * 4] / 255)
        const dim = 1 - res.cavity * 0.65 * (1 - ao)
        out[k * 4] = res.col[0] * dim
        out[k * 4 + 1] = res.col[1] * dim
        out[k * 4 + 2] = res.col[2] * dim
        out[k * 4 + 3] = q.alpha ? (src ? src.data[k * 4 + 3] : 255) : Math.max(64, Math.round(ao * 255))
        if (q.slot === 'lashes') out[k * 4 + 3] = Math.min(255, Math.max(0, (out[k * 4 + 3] - 20) * 1.15))
        if (q.slot === 'brows') out[k * 4 + 3] = Math.min(255, out[k * 4 + 3] * 1.7)
        H[k] = res.h
        rough[k] = res.rough
        if (r.covered[k]) ((fill = add(fill, res.col)), fills++)
      }
    fill = fill.map((v) => v / Math.max(1, fills))
    if (q.alpha) {
      let sum = [0, 0, 0],
        sa = 0
      for (let k = 0; k < sw * sh; k++) if (r.tri[k] >= 0) ((sum = add(sum, [out[k * 4], out[k * 4 + 1], out[k * 4 + 2]], out[k * 4 + 3])), (sa += out[k * 4 + 3]))
      fill = sum.map((v) => v / Math.max(1, sa))
      for (let k = 0; k < sw * sh; k++) {
        const f = Math.max(0, 1 - out[k * 4 + 3] / 200)
        for (let ch = 0; ch < 3; ch++) out[k * 4 + ch] += (fill[ch] - out[k * 4 + ch]) * f
      }
    }
    const [mx0, my0] = [avgMpt, avgMpt]
    for (let y = 0; y < sh; y++)
      for (let x = 0; x < sw; x++) {
        const k = y * sw + x
        const o4 = ((sy + y) * A + sx + x) * 4
        if (r.tri[k] < 0) {
          colour.set([fill[0], fill[1], fill[2], q.alpha ? 0 : 255].map(Math.round), o4)
          normal.set([128, 128, 255, 210], o4)
          continue
        }
        for (let ch = 0; ch < 4; ch++) colour[o4 + ch] = Math.min(255, Math.max(0, Math.round(out[k * 4 + ch])))
        const hx = (H[y * sw + Math.min(sw - 1, x + 1)] - H[y * sw + Math.max(0, x - 1)]) / (2 * mx0),
          hy = (H[Math.min(sh - 1, y + 1) * sw + x] - H[Math.max(0, y - 1) * sw + x]) / (2 * my0)
        let n = [0, 0, 1]
        if (srcN) n = [srcN.data[k * 4] / 127.5 - 1, srcN.data[k * 4 + 1] / 127.5 - 1, Math.max(0.2, srcN.data[k * 4 + 2] / 127.5 - 1)]
        // Field uniform: the stock twill of the normal map turned into diagonal hatching over the printed pattern.
        if (srcN && spec.field && q.slot === 'clothes') n = [n[0] * 0.35, n[1] * 0.35, n[2]]
        const v = [n[0] / n[2] - hx, n[1] / n[2] + hy, 1]
        const l = Math.hypot(...v)
        normal[o4] = Math.round((v[0] / l) * 127.5 + 127.5)
        normal[o4 + 1] = Math.round((v[1] / l) * 127.5 + 127.5)
        normal[o4 + 2] = Math.round((v[2] / l) * 127.5 + 127.5)
        normal[o4 + 3] = Math.round(Math.min(1, Math.max(0, rough[k])) * 255)
      }
  }
  for (const piece of pieces) if (piece.q.slot === 'hair') hairPass(colour, A, piece.rect)
  // Hair, brows and lashes draw without a normal map: their rectangles stay flat (and cheap).
  for (const { q, rect } of pieces)
    if (q.alpha) for (let y = rect[1]; y < rect[1] + rect[3]; y++) for (let x = rect[0]; x < rect[0] + rect[2]; x++) normal.set([128, 128, 255, 160], (y * A + x) * 4)
  await sharp(colour, { raw: { width: A, height: A, channels: 4 } })
    .webp({ quality: spec.quality ?? 80, alphaQuality: 50, effort: 6, smartSubsample: true })
    .toFile(join(out, spec.name + '.webp'))
  const NA = spec.normalAtlas ?? A
  await sharp(normal, { raw: { width: A, height: A, channels: 4 } })
    .resize(NA, NA)
    .webp({ quality: spec.normalQuality ?? 78, alphaQuality: 50, effort: 6, smartSubsample: true })
    .toFile(join(out, spec.name + '_n.webp'))

  // Pixel pattern printed at load (mh.ts): per rectangle [u0, v0, u1, v1, sx, sy], uv times (sx, sy) in tiles of
  // CAMO pixels of 4.5 mm.
  const pattern = (spec.pattern ?? []).map((slot) => {
    const { x, y, n, rect } = pat[slot]
    const [rx, ry, rw, rh] = rect
    const tile = 256 * 0.0045
    return [rx / A, 1 - (ry + rh) / A, (rx + rw) / A, 1 - ry / A, ((A * x) / n) / tile, ((A * y) / n) / tile].map((v) => +v.toFixed(5))
  })
  if (pattern.length) console.log('  pattern', JSON.stringify(pattern))
  // ---- levels of detail: max from the full meshes, medium from max, both indexing the same vertices.
  for (const q of parts) {
    const pos = new Float32Array(q.p.flat())
    const attr = new Float32Array(q.uvA.flat())
    const simplify = (idx, target) =>
      target && idx.length / 3 > target ? [...MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(idx), pos, 3, attr, 2, [0.5, 0.5], null, target * 3, q.alpha ? 0.02 : 0.08, q.slot === 'head' || q.slot === 'body' ? ['LockBorder'] : [])[0]] : idx
    q.max = simplify(q.idx, spec.max[q.slot])
    q.med = simplify(q.max, spec.tris[q.slot])
    console.log(`  ${q.name}: ${q.idx.length / 3} -> max ${q.max.length / 3}, medium ${q.med.length / 3} triangles`)
  }
  parts.sort((a, b) => (a.alpha ? 1 : 0) - (b.alpha ? 1 : 0))
  const pos = [],
    nrm = [],
    uv = [],
    wt = [],
    lists = { med: [], max: [] },
    opaque = { med: 0, max: 0 }
  for (const q of parts) {
    const used = [...new Set(q.max)]
    const map = new Map(used.map((v, i) => [v, i + pos.length]))
    for (const v of used) (pos.push(q.p[v]), nrm.push(q.n[v]), uv.push(q.uvA[v]), wt.push(q.w[v]))
    for (const l of ['med', 'max']) {
      lists[l].push(...q[l].map((v) => map.get(v)))
      if (!q.alpha) opaque[l] = lists[l].length
    }
  }
  const min = [0, 1, 2].map((a) => Math.min(...pos.map((p) => p[a])))
  const size = [0, 1, 2].map((a) => Math.max(...pos.map((p) => p[a])) - min[a])
  const V = pos.length
  if (V > 65535) throw new Error('too many vertices')
  const bp = new Uint16Array(V * 3),
    bn = new Int8Array(V * 4),
    bu = new Uint16Array(V * 2),
    bj = new Uint8Array(V * 4),
    bw = new Uint8Array(V * 4)
  for (let i = 0; i < V; i++) {
    for (let a = 0; a < 3; a++) bp[i * 3 + a] = Math.round(((pos[i][a] - min[a]) / size[a]) * 65535)
    for (let a = 0; a < 3; a++) bn[i * 4 + a] = Math.round(nrm[i][a] * 127)
    bu[i * 2] = Math.round(Math.min(1, Math.max(0, uv[i][0])) * 65535)
    bu[i * 2 + 1] = Math.round(Math.min(1, Math.max(0, uv[i][1])) * 65535)
    const order = [...wt[i].keys()].sort((a, b) => wt[i][b] - wt[i][a]).slice(0, 4)
    const sum = order.reduce((s, b) => s + Math.max(0, wt[i][b]), 0) || 1
    let left = 255
    order.forEach((b, s) => {
      if (s === 0) return void (bj[i * 4] = b)
      const qv = Math.round((Math.max(0, wt[i][b]) / sum) * 255)
      bj[i * 4 + s] = qv ? b : 0
      bw[i * 4 + s] = qv
      left -= qv
    })
    bw[i * 4] = left
  }
  const bones = BONES.map((n, i) => {
    const p = pivot[n],
      q = PARENT[i] < 0 ? [0, 0, 0] : pivot[BONES[PARENT[i]]]
    return { name: n, parent: PARENT[i], at: add(p, q, -1).map((x) => +x.toFixed(5)) }
  })
  const height = Math.max(...pos.map((p) => p[1]))
  const json = Buffer.from(
    JSON.stringify({ vertices: V, indices: lists.med.length, opaque: opaque.med, min, size, bones, height: +height.toFixed(3), detail: { indices: lists.max.length, opaque: opaque.max }, ...(spec.pattern ? { pattern } : {}) }),
  )
  const pad = (b) => Buffer.concat([Buffer.from(b.buffer, b.byteOffset, b.byteLength), Buffer.alloc((4 - (b.byteLength % 4)) % 4)])
  const headBuf = Buffer.alloc(8)
  headBuf.write('TCH1')
  headBuf.writeUInt32LE(json.length, 4)
  writeFileSync(join(out, spec.name + '.bin'), Buffer.concat([headBuf, pad(json), pad(bp), pad(bn), pad(bu), pad(bj), pad(bw), pad(new Uint16Array(lists.med)), pad(new Uint16Array(lists.max))]))
  console.log(`${spec.name}: medium ${lists.med.length / 3}, max ${lists.max.length / 3} triangles, ${V} vertices, height ${height.toFixed(2)} m`)
}

/** Repaint rectangles of a cropped texture (fractions of its size) in one colour, keeping only soft shading. */
const plain =
  (tint, radius, rects = [[0, 0, 1, 1]], range = [0.3, 1.5]) =>
  async (img) => {
    const { data, info } = await img.ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    const lum = await sharp(data, { raw: info }).removeAlpha().greyscale().blur(radius).raw().toBuffer({ resolveWithObject: true })
    const ch = lum.info.channels
    const inside = (x, y) => rects.some(([x0, y0, x1, y1]) => x >= x0 * info.width && x < x1 * info.width && y >= y0 * info.height && y < y1 * info.height)
    let sum = 0,
      n = 0
    for (let y = 0; y < info.height; y += 3) for (let x = 0; x < info.width; x += 3) if (inside(x, y) && lum.data[(y * info.width + x) * ch] > 12) ((sum += lum.data[(y * info.width + x) * ch]), n++)
    const mean = sum / Math.max(1, n) || 1
    for (let y = 0; y < info.height; y++)
      for (let x = 0; x < info.width; x++) {
        if (!inside(x, y)) continue
        const k = Math.min(range[1], Math.max(range[0], lum.data[(y * info.width + x) * ch] / mean))
        const o = (y * info.width + x) * 4
        for (let c = 0; c < 3; c++) data[o + c] = Math.min(255, Math.round(tint[c] * k))
      }
    return sharp(data, { raw: info })
  }
const male = (age) => [
  [`macrodetails/universal-male-${age}-averagemuscle-averageweight`, 1],
  [`macrodetails/caucasian-male-${age}`, 1],
]
const female = (young, old) =>
  [
    ['macrodetails/universal-female-young-averagemuscle-averageweight', young],
    ['macrodetails/caucasian-female-young', young],
    ['macrodetails/universal-female-old-averagemuscle-averageweight', old],
    ['macrodetails/caucasian-female-old', old],
  ].filter((t) => t[1] > 0)
/** Atlas layout and sizes of the two heroes (bake pipeline). */
const hero = {
  atlas: 2048,
  normalAtlas: 1024,
  slots: {
    head: [0, 0, 0.5, 0.5],
    clothes: [0.5, 0, 0.5, 1],
    skin: [0, 0.5, 0.25, 0.5],
    hair: [0.25, 0.5, 0.25, 0.125],
    gen0: [0.25, 0.625, 0.125, 0.125],
    gen1: [0.375, 0.625, 0.125, 0.125],
    shoes: [0.25, 0.75, 0.25, 0.125],
    brows: [0.25, 0.875, 0.25, 0.0625],
    eyes: [0.25, 0.9375, 0.0625, 0.0625],
    lashes: [0.3125, 0.9375, 0.125, 0.0625],
    patch: [0.4375, 0.9375, 0.0625, 0.0625],
  },
}
const specs = [
  {
    name: 'mh-runner',
    targets: male('young'),
    skin: 'young_caucasian_male/young_lightskinned_male_diffuse.png',
    // A long-sleeved top and jeans, baked into a blue hoodie with a hood on the back, jeans and white trainers;
    // the pink cap and the hood are built here.
    clothes: ['male_casualsuit02', 'shoes05'],
    hair: 'short02',
    brows: 'eyebrow001',
    lashes: 'eyelashes01',
    eyes: 'brown',
    ...hero,
    bake: true,
    top: 'jersey',
    bottom: 'denim',
    shoe: 'trainer',
    front: 'hoodie',
    colour: [46, 92, 168],
    capColour: [234, 56, 138],
    hairTint: [64, 46, 34],
    cap: true,
    hood: true,
    tris: { head: 2400, body: 650, clothes: 3400, shoes: 700, hair: 900, gen0: 260, gen1: 160 },
    max: { head: 5200, body: 2000, clothes: 4200, shoes: 1600, hair: 1800, gen0: 1200, gen1: 700 },
  },
  {
    name: 'mh-chaser',
    targets: male('young'),
    skin: 'middleage_caucasian_male/middleage_lightskinned_male_diffuse.png',
    // Shirt and trousers baked into a field uniform: shading only, the invented pixel pattern is printed at load.
    // Pockets, hook-and-loop rectangles and the sleeve patch are built here.
    clothes: ['male_casualsuit01', 'shoes03'],
    hair: 'short04',
    brows: 'eyebrow010',
    lashes: 'eyelashes01',
    eyes: 'blue',
    ...hero,
    bake: true,
    top: 'uniform',
    bottom: 'uniform',
    shoe: 'boot',
    colour: [128, 128, 128],
    field: true,
    pattern: ['clothes', 'gen0'],
    stubble: 0.7,
    hairTint: [30, 28, 28],
    hairShell: true,
    pockets: true,
    patch: true,
    tris: { head: 2400, body: 650, clothes: 3300, shoes: 750, hair: 1050, gen0: 300, gen1: 120 },
    max: { head: 5200, body: 2000, clothes: 7500, shoes: 1800, hair: 1050, gen0: 1100, gen1: 260 },
  },
  {
    name: 'mh-grandmother',
    targets: female(0.35, 0.65),
    skin: 'old_caucasian_female/old_lightskinned_female_diffuse.png',
    clothes: ['female_elegantsuit01', 'shoes04'],
    hair: 'bob02',
    brows: 'eyebrow006',
    lashes: 'eyelashes02',
    eyes: 'grey',
    atlas: 1024,
    tris: { head: 1900, body: 1000, clothes: 2100, shoes: 700, hair: 1000 },
  },
  {
    name: 'mh-woman',
    targets: female(1, 0),
    skin: 'young_caucasian_female/young_lightskinned_female_diffuse.png',
    clothes: ['female_casualsuit01', 'shoes06'],
    hair: 'ponytail01',
    brows: 'eyebrow008',
    lashes: 'eyelashes03',
    eyes: 'green',
    atlas: 1024,
    tris: { head: 1900, body: 1000, clothes: 2100, shoes: 700, hair: 1000 },
    paint: {
      clothes: plain(
        [216, 205, 184],
        30,
        [
          [0, 0, 1, 0.4],
          [0.73, 0.55, 1, 0.87],
        ],
        [0.8, 1.12],
      ),
      shoes: plain([52, 66, 104], 5),
    },
  },
]
const only = process.argv.slice(2)
for (const s of specs) if (!only.length || only.includes(s.name)) await build(s)
