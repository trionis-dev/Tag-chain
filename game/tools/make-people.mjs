// Builds the people in the way (officers, soldiers, grandmothers, women) from the Rocketbox avatar library (MIT, see
// assets-src/visual/rocketbox/SOURCES.md and game/ASSETS.md).
// Usage: RB_SRC=<checkout of github.com/microsoft/Microsoft-Rocketbox> node tools/make-people.mjs
// Sources are never committed. Output in src/visual/people/: people.bin (all figures: meshes, two-bone weights and the
// 13 pivots of skins/poses.ts), people.webp (one 2048 px colour atlas, max) and people-1k.webp (1024 px, medium).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { MeshoptSimplifier } from 'meshoptimizer'
import * as T from 'three'

const here = dirname(fileURLToPath(import.meta.url))
const out = join(here, '../src/visual/people')
const src = process.env.RB_SRC
if (!src) throw new Error('Set RB_SRC to a checkout of the Rocketbox library')
// The loader asks the page for image elements; the textures are read here from the .tga files instead.
Object.assign(globalThis, { window: globalThis, self: globalThis, document: { createElementNS: () => ({ addEventListener() {}, removeEventListener() {} }) } })
const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js')
await MeshoptSimplifier.ready
mkdirSync(out, { recursive: true })

const SIZE = 2048
const CELL = SIZE / 4
/** Bone order of visual/human.ts. */
const B = { body: 0, torso: 1, head: 2, shoulder: [3, 5], elbow: [4, 6], hip: [7, 10], knee: [8, 11], ankle: [9, 12] }

// ---- images: RGB float-free helpers on CELL x CELL tiles, origin at the top left.
/** An uncompressed 24 or 32 bit .tga scaled to w x h. */
async function tga(file, w = CELL, h = CELL) {
  const b = readFileSync(file)
  const width = b.readUInt16LE(12), height = b.readUInt16LE(14), channels = b[16] / 8
  if (b[2] !== 2) throw new Error('Expected an uncompressed image: ' + file)
  const at = 18 + b[0]
  const raw = Buffer.alloc(width * height * 3)
  const down = b[17] & 0x20
  for (let y = 0; y < height; y++)
    for (let x = 0, s = at + (down ? y : height - 1 - y) * width * channels, d = y * width * 3; x < width; x++, s += channels, d += 3) {
      raw[d] = b[s + 2]
      raw[d + 1] = b[s + 1]
      raw[d + 2] = b[s]
    }
  return { w, h, data: await sharp(raw, { raw: { width, height, channels: 3 } }).resize(w, h, { fit: 'fill', kernel: 'lanczos3' }).raw().toBuffer() }
}
/** Cover marks (flags, badges, words) with cloth from `dx, dy` beside them. Rectangles in 600ths of the sheet. */
function cover(img, list) {
  const k = img.w / 600
  for (const [x0, y0, x1, y1, dx, dy] of list) {
    const from = Buffer.from(img.data)
    for (let y = Math.round(y0 * k); y < y1 * k; y++)
      for (let x = Math.round(x0 * k); x < x1 * k; x++) {
        const s = ((y + Math.round(dy * k)) * img.w + x + Math.round(dx * k)) * 3
        from.copy(img.data, (y * img.w + x) * 3, s, s + 3)
      }
  }
}
/** Lines of an old face: forehead, crow's feet, under the eyes and beside the mouth. Places in shares of the sheet. */
function age(img, [eyeU, eyeV, mouthV]) {
  const out = 0.5 - eyeU
  const lines = []
  for (const k of [0.06, 0.078, 0.096]) lines.push([[0.5 - out * 0.9, eyeV - k + 0.006], [0.5, eyeV - k], [0.5 + out * 0.9, eyeV - k + 0.006], 0.16])
  for (const s of [-1, 1]) {
    const x = (d) => 0.5 + s * d
    lines.push([[x(0.026), mouthV - 0.048], [x(0.05), mouthV - 0.02], [x(0.054), mouthV + 0.012], 0.3])
    lines.push([[x(0.042), mouthV + 0.012], [x(0.046), mouthV + 0.03], [x(0.043), mouthV + 0.045], 0.2])
    lines.push([[x(out - 0.026), eyeV + 0.02], [x(out), eyeV + 0.034], [x(out + 0.03), eyeV + 0.022], 0.26])
    for (const e of [-0.014, 0, 0.014]) lines.push([[x(out + 0.036), eyeV + e * 0.5], [x(out + 0.047), eyeV + e], [x(out + 0.058), eyeV + e * 1.5], 0.2])
  }
  const depth = new Float32Array(img.w * img.h)
  for (const [a, b, c, k] of lines)
    for (let t = 0; t <= 1; t += 0.01) {
      const at = [0, 1].map((i) => ((1 - t) ** 2 * a[i] + 2 * t * (1 - t) * b[i] + t * t * c[i]) * (i ? img.h : img.w))
      for (let y = Math.floor(at[1]) - 3; y <= at[1] + 3; y++)
        for (let x = Math.floor(at[0]) - 3; x <= at[0] + 3; x++) {
          const i = y * img.w + x
          depth[i] = Math.max(depth[i], k * Math.exp(-((x - at[0]) ** 2 + (y - at[1]) ** 2) / 2.2) * Math.min(1, 6 * t, 6 * (1 - t)))
        }
    }
  for (let i = 0; i < depth.length; i++) for (let k = 0; k < 3; k++) img.data[i * 3 + k] *= 1 - depth[i]
}
const lum = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b
/** Repaint pixel by pixel: `paint(r, g, b, u, v)` returns the new colour or nothing. u, v run 0..1 from the top left. */
function repaint(img, paint) {
  for (let y = 0; y < img.h; y++)
    for (let x = 0; x < img.w; x++) {
      const i = (y * img.w + x) * 3
      const c = paint(img.data[i], img.data[i + 1], img.data[i + 2], x / img.w, y / img.h)
      if (c) for (let k = 0; k < 3; k++) img.data[i + k] = Math.max(0, Math.min(255, Math.round(c[k])))
    }
}
const grey = (r, g, b, limit) => Math.max(r, g, b) - Math.min(r, g, b) < limit * Math.max(24, r, g, b)
/** The eyeball lies in the lower left corner of every head sheet. */
const eye = (u, v) => u < 0.37 && v > 0.8
/** The shoes and feet of the women's body sheets. */
const foot = (u, v) => Math.abs(Math.abs(u - 0.5) - 0.23) < 0.115 && v < 0.3
const skin = (r, g, b) => r > 95 && r > g * 1.12 && g > b * 1.04 && r - b > 45
const shade = (hex, k) => [(hex >> 16) * k, ((hex >> 8) & 255) * k, (hex & 255) * k]
/** The invented field pattern of the game's uniforms: dark, olive, grey-green, tan and sand by brightness. */
const field = [[0, [30, 33, 24]], [70, [78, 86, 54]], [105, [104, 111, 84]], [135, [134, 122, 90]], [175, [172, 160, 126]], [255, [208, 198, 168]]]
function camo(r, g, b) {
  if (!grey(r, g, b, 0.24) || lum(r, g, b) < 8) return
  const l = lum(r, g, b)
  const n = field.findIndex(([at]) => at >= l)
  const [a, p] = field[Math.max(0, n - 1)], [e, q] = field[Math.max(1, n)]
  const t = (l - a) / (e - a)
  return p.map((x, i) => x + (q[i] - x) * t)
}
/** One cell of the game's fabric atlas (cast, 4 x 4) as a repeating tile. */
const fabric = (() => {
  const cells = ['plain', 'jersey', 'leather', 'twill', 'ripstop', 'quilted', 'puffer', 'headscarf', 'tote', 'net', 'wool', 'denim', 'hair', 'tweed', 'newspaper', 'check']
  return async (name) => {
    const i = cells.indexOf(name)
    const { data, info } = await sharp(join(here, '../src/skins/assets/cast.webp')).extract({ left: (i % 4) * 128, top: Math.floor(i / 4) * 128, width: 128, height: 128 }).removeAlpha().raw().toBuffer({ resolveWithObject: true })
    return (u, v) => {
      const x = Math.floor((((u % 1) + 1) % 1) * info.width), y = Math.floor((((v % 1) + 1) % 1) * info.height)
      const at = (y * info.width + x) * 3
      return [data[at], data[at + 1], data[at + 2]]
    }
  }
})()
const headscarf = await fabric('headscarf'), quilted = await fabric('quilted')
const times = (tile, k, gain = 1) => tile.map((x) => x * k * gain)

/**
 * The cast by obstacle id. `tall` is the height in metres with shoes (headwear included), `head` and `body` triangle targets.
 * `old` ages the face: the left eye's u and v and the mouth's v.
 * `body` and `face` retouch the two sheets; loose equipment (radios, weapons) is left out; every mark, word and flag is covered.
 */
const cast = [
  {
    id: 'navy', dir: 'Professions/Police_Male_03', code: 'm172', suffix: '', tall: 1.88, tris: [1700, 1000],
    marks: [[256, 108, 344, 152, 0, -46], [342, 326, 386, 354, 0, 34], [168, 288, 192, 318, 30, 60], [404, 288, 434, 318, -30, 60]],
    headMarks: [[394, 548, 440, 574, -60, 0]],
    // Lifted from near black to a navy that stays readable underground.
    body: (r, g, b, u, v) => (grey(r, g, b, 0.35) && lum(r, g, b) < 120 && !(v > 0.83 && Math.abs(Math.abs(u - 0.5) - 0.21) < 0.09) ? [r * 1.15 + 6, g * 1.3 + 12, b * 1.65 + 26] : undefined),
    face: (r, g, b, u, v) => (v > 0.5 && !eye(u, v) && grey(r, g, b, 0.35) && lum(r, g, b) < 120 ? [r * 1.15 + 6, g * 1.3 + 12, b * 1.65 + 26] : undefined),
  },
  {
    id: 'leather', dir: 'Professions/Security_Male_01', code: 'm171', suffix: '', tall: 1.85, tris: [1700, 1000],
    marks: [[72, 290, 114, 336, 0, 60], [494, 290, 538, 336, 0, 60], [318, 268, 352, 285, 0, -20]],
    headMarks: [],
    body: (r, g, b) => (grey(r, g, b, 0.3) && lum(r, g, b) > 55 ? [r * 1.0, g * 1.08, b * 1.22] : undefined),
  },
  {
    id: 'cap', dir: 'Professions/Military_Male_02', code: 'sm024', suffix: '_acu', tall: 1.82, tris: [1900, 1100],
    marks: [[74, 312, 132, 382, 0, 72], [476, 312, 520, 382, 0, 72], [236, 324, 268, 364, 0, 60], [286, 346, 318, 374, 0, 50], [340, 324, 372, 364, 0, 60]],
    headMarks: [[500, 342, 572, 368, 0, 30]],
    body: camo, face: (r, g, b, u, v) => (v > 0.45 && !eye(u, v) ? camo(r, g, b) : undefined),
  },
  {
    id: 'pixel', dir: 'Professions/Military_Male_05', code: 'sm022', suffix: '_acu', tall: 1.84, tris: [1900, 1100],
    marks: [[80, 300, 128, 368, 0, 72], [476, 300, 518, 370, 0, 72], [234, 324, 280, 344, 0, 50], [300, 324, 354, 344, 0, 50], [286, 348, 316, 376, 0, 40]],
    headMarks: [[500, 342, 572, 368, 0, 30]],
    body: camo, face: (r, g, b, u, v) => (v > 0.45 && !eye(u, v) ? camo(r, g, b) : undefined),
  },
  {
    // A long coat and a headscarf: quilted dark green and a flowered cloth in the game's own fabrics.
    id: 'scarf', dir: 'Adults/Female_Adult_06', code: 'f202', suffix: '', tall: 1.6, tris: [1900, 1000],
    // Dark thick stockings and shoes under the coat.
    body: (r, g, b, u, v) => foot(u, v) || (v > 0.6 && Math.abs(u - 0.5) > 0.2) ? shade(0x3a3234, lum(r, g, b) / 110) : (!skin(r, g, b) || b < 90 ? times(quilted(u * 7, v * 7), lum(r, g, b) / 95).map((x, i) => x * [0.42, 0.56, 0.5][i]) : undefined),
    face: (r, g, b, u, v) => (!eye(u, v) && grey(r, g, b, 0.2) && lum(r, g, b) > 60 ? times(headscarf(u * 5, v * 5), lum(r, g, b) / 215, 1.15) : skin(r, g, b) ? [r * 0.97, g * 0.95, b * 0.96] : undefined),
    old: [0.43, 0.275, 0.405], bag: 'tote',
  },
  {
    id: 'beret', dir: 'Professions/Business_Female_03', code: 'f016', suffix: '', tall: 1.62, tris: [1900, 1000],
    // Brown wool; thick dark tights on the bare legs (the lower corners of the sheet).
    body: (r, g, b, u, v) => {
      if (foot(u, v)) return shade(0x33282a, lum(r, g, b) / 150)
      if (v > 0.7 && skin(r, g, b)) return shade(0x4a3a36, lum(r, g, b) / 190)
      return skin(r, g, b) ? undefined : [r * 1.25, g * 1.05, b * 0.92]
    },
    // Grey hair.
    face: (r, g, b, u, v) => {
      if (v > 0.56 || (Math.abs(u - 0.5) < 0.17 && v > 0.255)) return
      const l = lum(r, g, b)
      return l < 74 && r - b < 40 ? shade(0xd6d2cc, Math.min(1, 0.42 + l / 62)) : skin(r, g, b) ? [r * 0.97, g * 0.95, b * 0.97] : undefined
    },
    old: [0.44, 0.275, 0.4], beret: true, bag: 'tote',
  },
  {
    id: 'trench', dir: 'Adults/Female_Adult_09', code: 'f009', suffix: '', tall: 1.7, tris: [1900, 1100],
    // The long cardigan becomes a beige coat; trousers stay dark.
    body: (r, g, b, u, v) => foot(u, v) ? shade(0x5e4034, lum(r, g, b) / 130) : (!skin(r, g, b) && lum(r, g, b) > 52 && lum(r, g, b) < 150 ? shade(0xd8c2a2, lum(r, g, b) / 92) : undefined),
    bag: 'leather',
  },
  {
    id: 'puffer', dir: 'Adults/Female_Adult_14', code: 'f017', suffix: '', tall: 1.7, tris: [1900, 1100],
    body: (r, g, b) => (grey(r, g, b, 0.3) && lum(r, g, b) > 75 ? shade(0xd23a4a, lum(r, g, b) / 150) : undefined),
    bag: 'leather',
  },
]

// ---- meshes.
const upper = { Head: B.head, Neck: B.torso, Spine: B.torso, Pelvis: B.body }
function kind(name) {
  const n = name.replace(/^Bip01_?/, '')
  const side = n.startsWith('L_') ? 0 : n.startsWith('R_') ? 1 : -1
  if (side >= 0) {
    const part = n.slice(2)
    if (part.startsWith('Clavicle')) return B.torso
    if (part.startsWith('UpperArm')) return B.shoulder[side]
    if (/^(Forearm|Hand|Finger)/.test(part)) return B.elbow[side]
    if (part.startsWith('Thigh')) return B.hip[side]
    if (part.startsWith('Calf')) return B.knee[side]
    if (/^(Foot|Toe)/.test(part)) return B.ankle[side]
  }
  for (const [start, bone] of Object.entries(upper)) if (n.startsWith(start)) return bone
  return n ? B.head : B.body
}
/** Read one avatar, stand it in the rest pose of skins/poses.ts (arms and legs straight down, facing -z). */
function read(spec) {
  const file = join(src, 'Assets/Avatars', spec.dir, 'Export', spec.dir.split('/')[1] + '.fbx')
  const b = readFileSync(file)
  const root = new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '')
  root.updateMatrixWorld(true)
  let mesh
  root.traverse((n) => n.isSkinnedMesh && (mesh = n))
  // The source faces +z in centimetres.
  const face = new T.Matrix4().makeRotationY(Math.PI)
  const bones = mesh.skeleton.bones
  const at = (name) => new T.Vector3().setFromMatrixPosition(bones.find((x) => x.name === 'Bip01_' + name).matrixWorld).applyMatrix4(face)
  const pivots = Array(13)
  pivots[B.body] = at('Pelvis')
  pivots[B.torso] = at('Spine')
  pivots[B.head] = at('Head')
  const down = new T.Vector3(0, -1, 0)
  // Straighten each limb link about its joint; what hangs on it follows.
  const move = Array.from({ length: 13 }, () => new T.Matrix4())
  const chain = (names, ids) => {
    let before = new T.Matrix4()
    for (let k = 0; k < ids.length; k++) {
      const a = at(names[k]).applyMatrix4(before)
      pivots[ids[k]] = a
      if (names[k + 1]) {
        const dir = at(names[k + 1]).applyMatrix4(before).sub(a).normalize()
        const turn = new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(dir, down))
        before = new T.Matrix4().makeTranslation(a).multiply(turn).multiply(new T.Matrix4().makeTranslation(a.clone().negate())).multiply(before)
        move[ids[k]] = before.clone()
      } else {
        // The foot keeps its own direction, set down flat below the shin.
        const own = at(names[k])
        move[ids[k]] = new T.Matrix4().makeTranslation(a.clone().sub(own))
      }
    }
  }
  for (const [k, s] of ['L', 'R'].entries()) {
    chain([s + '_UpperArm', s + '_Forearm', s + '_Hand'], [B.shoulder[k], B.elbow[k]])
    chain([s + '_Thigh', s + '_Calf', s + '_Foot'], [B.hip[k], B.knee[k], B.ankle[k]])
  }
  const g = mesh.geometry
  const position = g.getAttribute('position'), normal = g.getAttribute('normal'), uv = g.getAttribute('uv')
  const joint = g.getAttribute('skinIndex'), weight = g.getAttribute('skinWeight')
  const place = new T.Matrix4().multiplyMatrices(face, mesh.matrixWorld)
  const kinds = bones.map((x) => kind(x.name))
  const names = [].concat(mesh.material).map((m) => m.name)
  const parts = { body: [], head: [] }
  const vertices = [], seen = new Map()
  const p = new T.Vector3(), n = new T.Vector3(), q = new T.Vector3(), sum = new T.Vector3(), turned = new T.Vector3()
  for (const group of g.groups) {
    const name = names[group.materialIndex]
    const part = name.endsWith('_body') ? 'body' : name.endsWith('_head') ? 'head' : null
    if (!part) continue
    for (let i = group.start; i < group.start + group.count; i++) {
      const w = new Float32Array(13)
      for (let k = 0; k < 4; k++) w[kinds[joint.getComponent(i, k)]] += weight.getComponent(i, k)
      p.fromBufferAttribute(position, i).applyMatrix4(place)
      n.fromBufferAttribute(normal, i).transformDirection(place)
      sum.setScalar(0)
      turned.setScalar(0)
      let total = 0
      for (let k = 0; k < 13; k++) if (w[k]) {
        total += w[k]
        sum.addScaledVector(q.copy(p).applyMatrix4(move[k]), w[k])
        turned.addScaledVector(q.copy(n).transformDirection(move[k]), w[k])
      }
      sum.divideScalar(total)
      turned.normalize()
      const top = [...w.keys()].sort((x, y) => w[y] - w[x]).slice(0, 2)
      const share = w[top[1]] / (w[top[0]] + w[top[1]])
      const v = { p: sum.toArray(), n: turned.toArray(), uv: [uv.getX(i), uv.getY(i)], part, a: top[0], b: top[1], w: share }
      const key = [part, ...v.p.map((x) => x.toFixed(3)), ...v.uv.map((x) => x.toFixed(5)), v.a].join()
      if (!seen.has(key)) {
        seen.set(key, vertices.length)
        vertices.push(v)
      }
      parts[part].push(seen.get(key))
    }
  }
  const hand = pivots[B.elbow[1]].clone().addScaledVector(down, at('R_Forearm').distanceTo(at('R_Hand')) + 8)
  return { vertices, parts, pivots, hand }
}
/** Fewer triangles, keeping texture seams and creases. */
function simplify(vertices, index, goal) {
  if (index.length / 3 <= goal) return index
  const position = new Float32Array(vertices.flatMap((v) => v.p))
  const extra = new Float32Array(vertices.flatMap((v) => [...v.uv, ...v.n]))
  const [r] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(index), position, 3, extra, 5, [1, 1, 0.25, 0.25, 0.25], null, goal * 3, 0.2, [])
  return [...r]
}
/** Append a small solid (bag, beret) that hangs on one bone; uv is a rectangle of the atlas in cells. */
function attach(figure, geometry, bone, [u0, v0, u1, v1]) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry
  g.computeVertexNormals()
  const p = g.getAttribute('position'), n = g.getAttribute('normal'), uv = g.getAttribute('uv')
  for (let i = 0; i < p.count; i++) {
    figure.index.push(figure.vertices.length)
    figure.vertices.push({ p: [p.getX(i), p.getY(i), p.getZ(i)], n: [n.getX(i), n.getY(i), n.getZ(i)], at: [u0 + uv.getX(i) * (u1 - u0), v0 + (1 - uv.getY(i)) * (v1 - v0)], a: bone, b: 0, w: 0 })
  }
}
const atlas = Buffer.alloc(SIZE * SIZE * 3)
function paste(img, x0, y0) {
  for (let y = 0; y < img.h; y++) img.data.copy(atlas, ((y0 + y) * SIZE + x0) * 3, y * img.w * 3, (y + 1) * img.w * 3)
}
/** Bleed colour into the black margins round the used parts, so mipmaps draw no dark seams. */
function bleed(img, used) {
  const { w, h, data } = img
  const known = Uint8Array.from(used)
  let ring = []
  for (let i = 0; i < w * h; i++) if (known[i]) ring.push(i)
  for (let step = 0; step < 24 && ring.length; step++) {
    const next = []
    for (const i of ring) {
      const x = i % w, y = (i - x) / w
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = x + dx, b = y + dy
        if (a < 0 || b < 0 || a >= w || b >= h) continue
        const j = b * w + a
        if (known[j]) continue
        known[j] = 1
        data.copy(data, j * 3, i * 3, i * 3 + 3)
        next.push(j)
      }
    }
    ring = next
  }
}
/** Texels under the triangles of one part. */
function covered(vertices, index, w, h) {
  const used = new Uint8Array(w * h)
  for (let t = 0; t < index.length; t += 3) {
    const c = [0, 1, 2].map((k) => { const v = vertices[index[t + k]].uv; return [v[0] * w, (1 - v[1]) * h] })
    const x0 = Math.max(0, Math.floor(Math.min(...c.map((p) => p[0])))), x1 = Math.min(w - 1, Math.ceil(Math.max(...c.map((p) => p[0]))))
    const y0 = Math.max(0, Math.floor(Math.min(...c.map((p) => p[1])))), y1 = Math.min(h - 1, Math.ceil(Math.max(...c.map((p) => p[1]))))
    const side = (a, b, x, y) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const s = [side(c[0], c[1], x + 0.5, y + 0.5), side(c[1], c[2], x + 0.5, y + 0.5), side(c[2], c[0], x + 0.5, y + 0.5)]
      if (s.every((k) => k >= -1) || s.every((k) => k <= 1)) used[y * w + x] = 1
    }
  }
  return used
}

/** Small cloths for the bags and the beret, in a corner that the beret figure's head sheet leaves empty (atlas cells). */
const swatch = 52
const corner = [340, 420]
const swatches = { tote: 0, leather: 1, wool: 2 }
async function paintSwatches(img) {
  const tiles = { tote: await fabric('tote'), leather: await fabric('leather'), wool: await fabric('wool') }
  const tint = { tote: [1, 1, 1], leather: [0.42, 0.26, 0.18], wool: [0.62, 0.22, 0.32] }
  for (const [name, k] of Object.entries(swatches))
    for (let y = 0; y < swatch; y++)
      for (let x = 0; x < swatch; x++) {
        const c = tiles[name](x / swatch, y / swatch)
        for (let i = 0; i < 3; i++) img.data[((corner[1] + y) * CELL + corner[0] + k * swatch + x) * 3 + i] = Math.round(c[i] * tint[name][i])
      }
}
const swatchRect = (name, [cx, cy]) => {
  const x = cx + (corner[0] + swatches[name] * swatch + 3) / CELL, y = cy + (corner[1] + 3) / CELL, side = (swatch - 6) / CELL
  return [x, y, x + side, y + side]
}

const figures = []
const beretCell = [(cast.findIndex((c) => c.beret) % 2) * 2 + 1, Math.floor(cast.findIndex((c) => c.beret) / 2)]
for (const [n, spec] of cast.entries()) {
  const { vertices, parts, pivots, hand } = read(spec)
  const texture = (name) => join(src, 'Assets/Avatars', spec.dir, 'Textures', name + '.tga')
  // Two cells per person: body, then head.
  const cells = { body: [(n % 2) * 2, Math.floor(n / 2)], head: [(n % 2) * 2 + 1, Math.floor(n / 2)] }
  const sheets = { body: await tga(texture(spec.code + '_body_color' + spec.suffix)), head: await tga(texture(spec.code + '_head_color' + spec.suffix)) }
  cover(sheets.body, spec.marks ?? [])
  cover(sheets.head, spec.headMarks ?? [])
  if (spec.body) repaint(sheets.body, spec.body)
  if (spec.face) repaint(sheets.head, spec.face)
  if (spec.old) age(sheets.head, spec.old)
  const figure = { spec, vertices, index: [], pivots }
  for (const [k, part] of ['body', 'head'].entries()) {
    bleed(sheets[part], covered(vertices, parts[part], CELL, CELL))
    if (part === 'head' && spec.beret) await paintSwatches(sheets.head)
    paste(sheets[part], cells[part][0] * CELL, cells[part][1] * CELL)
    figure.index.push(...simplify(vertices, parts[part], spec.tris[k]))
  }
  for (const v of vertices) v.at = [cells[v.part][0] + v.uv[0], cells[v.part][1] + 1 - v.uv[1]]
  // Things worn and carried (centimetres, as the source).
  if (spec.beret) {
    const top = Math.max(...figure.index.map((i) => vertices[i].p[1]))
    attach(figure, new T.SphereGeometry(1, 14, 8).scale(11.8, 5.4, 12.2).rotateZ(0.16).rotateX(0.16).translate(0.8, top - 3.6, 2.4), B.head, swatchRect('wool', beretCell))
  }
  if (spec.bag) {
    const [w, h, d] = spec.bag === 'tote' ? [30, 34, 15] : [26, 20, 9]
    const rect = swatchRect(spec.bag, beretCell)
    // Carried along the leg: the wide side faces sideways.
    attach(figure, new T.BoxGeometry(d, h, w, 1, 1, 1).translate(hand.x + 3, hand.y - 12 - h / 2, hand.z), B.elbow[1], rect)
    for (const e of [-1, 1]) attach(figure, new T.BoxGeometry(1.2, 14, 1.6).translate(hand.x + 3, hand.y - 6, hand.z + e * w * 0.16), B.elbow[1], swatchRect('leather', beretCell))
  }
  figures.push(figure)
}

// ---- write: one header and one block of arrays per figure.
const align = (n) => (n + 3) & ~3
const blocks = []
const heads = []
for (const { spec, vertices, index, pivots } of figures) {
  const order = new Map()
  const kept = []
  const corners = index.map((i) => {
    if (!order.has(i)) {
      order.set(i, kept.length)
      kept.push(vertices[i])
    }
    return order.get(i)
  })
  // Soles on the ground, hips at 0.94 m (the walk of visual/pedestrians.ts); `scale` gives the real height back.
  const low = Math.min(...kept.map((v) => v.p[1]))
  const unit = 0.94 / (pivots[B.body].y - low)
  const put = (p) => [p[0] * unit, (p[1] - low) * unit, p[2] * unit]
  const points = kept.map((v) => put(v.p))
  const min = [0, 1, 2].map((k) => points.reduce((m, p) => Math.min(m, p[k]), Infinity))
  const size = [0, 1, 2].map((k) => points.reduce((m, p) => Math.max(m, p[k]), -Infinity) - min[k])
  const position = new Uint16Array(kept.length * 3), normal = new Int8Array(kept.length * 4), uv = new Uint16Array(kept.length * 2)
  const bones = new Uint8Array(kept.length * 4)
  kept.forEach((v, i) => {
    for (let k = 0; k < 3; k++) {
      position[i * 3 + k] = Math.round(((points[i][k] - min[k]) / size[k]) * 65535)
      normal[i * 4 + k] = Math.round(v.n[k] * 127)
    }
    uv[i * 2] = Math.round((v.at[0] / 4) * 65535)
    uv[i * 2 + 1] = Math.round((1 - v.at[1] / 4) * 65535)
    bones.set([v.a, v.b, Math.round((1 - v.w) * 255), Math.round(v.w * 255)], i * 4)
  })
  const arrays = [position, normal, uv, bones, Uint16Array.from(corners)]
  heads.push({ id: spec.id, vertices: kept.length, indices: corners.length, min, size, scale: spec.tall / size[1], carry: !!spec.bag, pivots: pivots.map((p) => put(p.toArray()).map((x) => +x.toFixed(5))) })
  for (const a of arrays) {
    const bytes = Buffer.alloc(align(a.byteLength))
    Buffer.from(a.buffer, a.byteOffset, a.byteLength).copy(bytes)
    blocks.push(bytes)
  }
  console.log(spec.id, corners.length / 3, 'triangles', kept.length, 'vertices')
}
let header = Buffer.from(JSON.stringify(heads))
header = Buffer.concat([header, Buffer.alloc(align(header.length) - header.length, 32)])
const lead = Buffer.alloc(8)
lead.write('TCP1')
lead.writeUInt32LE(header.length, 4)
writeFileSync(join(out, 'people.bin'), Buffer.concat([lead, header, ...blocks]))
const sheet = () => sharp(atlas, { raw: { width: SIZE, height: SIZE, channels: 3 } })
// sharp writes no metadata unless asked to.
await sheet().webp({ quality: 82, effort: 6, smartSubsample: true }).toFile(join(out, 'people.webp'))
await sheet().resize(SIZE / 2, SIZE / 2, { kernel: 'lanczos3' }).webp({ quality: 80, effort: 6, smartSubsample: true }).toFile(join(out, 'people-1k.webp'))
// The distant figures of officers and soldiers, from the file just written.
await import('./make-people-far.mjs')
