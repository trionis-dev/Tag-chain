// Builds the max-tier characters from MakeHuman sources (all CC0, see game/ASSETS.md).
// Usage: MH_SRC=<folder> node tools/make-humans.mjs [name ...]
// <folder>/makehuman is a checkout of github.com/makehumancommunity/makehuman, <folder>/sys the unpacked
// makehuman_system_assets_cc0.zip. Sources are never committed. Output: src/visual/humans/<name>.bin (mesh,
// skeleton, weights), <name>.webp (colour atlas) and <name>_n.webp (normal atlas).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { MeshoptSimplifier } from 'meshoptimizer'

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
    if (q.normal) {
      const n = await crop(q.normal)
      await place(sharp(q.normal).extract(n.region).removeAlpha(), normal, { r: 128, g: 128, b: 255, alpha: 1 })
    }
  }
  const sheet = (bg, list) => sharp({ create: { width: A, height: A, channels: 4, background: bg } }).composite(list)
  await sharp(await sheet({ r: 128, g: 128, b: 128, alpha: 0 }, colour).png().toBuffer())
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
const specs = [
  {
    name: 'mh-runner',
    targets: male('young'),
    skin: 'young_caucasian_male/young_lightskinned_male_diffuse.png',
    clothes: ['male_casualsuit05', 'shoes05'],
    hair: 'short02',
    brows: 'eyebrow001',
    lashes: 'eyelashes01',
    eyes: 'brown',
    atlas: 2048,
    normalAtlas: 1024,
    tris: { head: 2600, body: 700, clothes: 3600, shoes: 800, hair: 1300 },
    paint: { shoes: plain([205, 205, 200], 5) },
  },
  {
    name: 'mh-chaser',
    targets: male('young'),
    skin: 'middleage_caucasian_male/middleage_lightskinned_male_diffuse.png',
    clothes: ['male_casualsuit01', 'shoes03'],
    hair: 'short04',
    brows: 'eyebrow003',
    lashes: 'eyelashes01',
    eyes: 'blue',
    atlas: 2048,
    normalAtlas: 1024,
    patch: true,
    tris: { head: 2600, body: 700, clothes: 3600, shoes: 800, hair: 1050 },
    paint: { clothes: plain([74, 84, 62], 1) },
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
