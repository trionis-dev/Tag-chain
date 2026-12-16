import * as T from 'three'

/**
 * Instance culling for the instanced subsystems (fleet, near crowd, far crowd, scenery props). View layer only.
 *
 * Each tracked group is one or more InstancedMeshes that share an instance index (a car's body, glass, door and
 * contact shadow). Writers fill their buffers as before; just before each `renderer.render` of a scene set up with
 * `cullScene`, the group's buffers are compacted to the instances whose bounding sphere, grown by a margin
 * (default `MARGIN`), touches the frustum of the camera that render uses, in their original order, and `count`
 * is set to that number. The full set is kept aside, so the next render (another camera, or the same one next frame) starts from it again.
 * While a shadow map is drawn (the one-off street bake), every instance is kept.
 */

/**
 * World metres added to every bounding sphere by default: vertex-shader motion stays inside it (the traffic shader
 * moves a car's rear roof by up to 0.81 model units, rounded wheels stay inside the arch).
 */
export const MARGIN = 1

/** One per-instance array: `stride` numbers per instance. `touch` marks it for upload. */
export interface Channel {
  array: Float32Array
  stride: number
  touch(count: number): void
}

/** Frustum planes of `camera`, 6 x (nx, ny, nz, d), normalised, inside where n.p + d >= 0. */
export function framePlanes(projection: ArrayLike<number>, viewInverse: ArrayLike<number>, out: Float32Array) {
  const a = projection, b = viewInverse
  // m = projection * view (column-major)
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      scratch[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]
  const m = scratch
  for (let p = 0; p < 6; p++) {
    const row = p >> 1, sign = p & 1 ? -1 : 1
    const x = m[3] + sign * m[row], y = m[7] + sign * m[4 + row], z = m[11] + sign * m[8 + row], w = m[15] + sign * m[12 + row]
    const l = Math.sqrt(x * x + y * y + z * z) || 1
    out[p * 4] = x / l
    out[p * 4 + 1] = y / l
    out[p * 4 + 2] = z / l
    out[p * 4 + 3] = w / l
  }
  return out
}
const scratch = new Float32Array(16)

/**
 * World bounding spheres of `count` instances: instance matrices (16 numbers each, column-major) under the object
 * matrix `world`, local sphere `sphere` (centre x, y, z, radius). Writes x, y, z, r per instance into `out`.
 */
export function worldSpheres(matrices: ArrayLike<number>, count: number, world: ArrayLike<number>, sphere: ArrayLike<number>, out: Float32Array) {
  const w = world
  const ws = Math.sqrt(Math.max(w[0] * w[0] + w[1] * w[1] + w[2] * w[2], w[4] * w[4] + w[5] * w[5] + w[6] * w[6], w[8] * w[8] + w[9] * w[9] + w[10] * w[10]))
  const sx = sphere[0], sy = sphere[1], sz = sphere[2], sr = sphere[3]
  for (let i = 0; i < count; i++) {
    const o = i * 16, m = matrices
    // local centre through the instance matrix, then through the object matrix
    const lx = m[o] * sx + m[o + 4] * sy + m[o + 8] * sz + m[o + 12]
    const ly = m[o + 1] * sx + m[o + 5] * sy + m[o + 9] * sz + m[o + 13]
    const lz = m[o + 2] * sx + m[o + 6] * sy + m[o + 10] * sz + m[o + 14]
    const is = Math.sqrt(Math.max(m[o] * m[o] + m[o + 1] * m[o + 1] + m[o + 2] * m[o + 2],
      m[o + 4] * m[o + 4] + m[o + 5] * m[o + 5] + m[o + 6] * m[o + 6], m[o + 8] * m[o + 8] + m[o + 9] * m[o + 9] + m[o + 10] * m[o + 10]))
    out[i * 4] = w[0] * lx + w[4] * ly + w[8] * lz + w[12]
    out[i * 4 + 1] = w[1] * lx + w[5] * ly + w[9] * lz + w[13]
    out[i * 4 + 2] = w[2] * lx + w[6] * ly + w[10] * lz + w[14]
    out[i * 4 + 3] = sr * is * ws
  }
  return out
}

/**
 * Pure test: mark (`marks[i] = 1`) every world sphere (x, y, z, r per instance) that, grown by `margin` metres, is
 * not fully outside one of the `planes`. Marks are only set, never cleared, so several meshes of a group can share
 * them. Returns how many instances it newly marked.
 */
export function markSpheres(spheres: ArrayLike<number>, count: number, planes: ArrayLike<number>, margin: number, marks: Uint8Array) {
  let n = 0
  for (let i = 0; i < count; i++) {
    const x = spheres[i * 4], y = spheres[i * 4 + 1], z = spheres[i * 4 + 2], r = -(spheres[i * 4 + 3] + margin)
    if (planes[0] * x + planes[1] * y + planes[2] * z + planes[3] < r) continue
    if (planes[4] * x + planes[5] * y + planes[6] * z + planes[7] < r) continue
    if (planes[8] * x + planes[9] * y + planes[10] * z + planes[11] < r) continue
    if (planes[12] * x + planes[13] * y + planes[14] * z + planes[15] < r) continue
    if (planes[16] * x + planes[17] * y + planes[18] * z + planes[19] < r) continue
    if (planes[20] * x + planes[21] * y + planes[22] * z + planes[23] < r) continue
    if (!marks[i]) n++
    marks[i] = 1
  }
  return n
}

/** Both steps for one mesh (tests and one-off use): see `worldSpheres` and `markSpheres`. */
export function markVisible(matrices: ArrayLike<number>, count: number, world: ArrayLike<number>, sphere: ArrayLike<number>,
  planes: ArrayLike<number>, margin: number, marks: Uint8Array) {
  return markSpheres(worldSpheres(matrices, count, world, sphere, new Float32Array(count * 4)), count, planes, margin, marks)
}

interface Group {
  /** Channel k < meshes.length is the instance matrix of mesh k. */
  meshes: T.InstancedMesh[]
  channels: Channel[]
  source: Float32Array[]
  seen: Set<T.BufferAttribute>
  spheres: Float32Array[]
  /** Per mesh: world spheres of the full set, and the object matrix they were made with. */
  world: Float32Array[]
  placed: Float64Array[]
  marks: Uint8Array
  shown: Int32Array
  total: number
  visible: number
  version: number
  stamp: number
  margin: number
  /** A writer set `count` since the last cull. */
  written: boolean
}
const groups = new WeakMap<T.Object3D, Group>()

/** Upload only the kept instances; the range object is reused (no garbage per frame). */
function attributeChannel(a: T.BufferAttribute): Channel {
  const range = { start: 0, count: 0 }
  return {
    array: a.array as Float32Array,
    stride: a.itemSize,
    touch(count) {
      range.count = count * a.itemSize
      a.updateRanges.length = 1
      a.updateRanges[0] = range
      a.needsUpdate = true
    },
  }
}

/**
 * Track instanced meshes that share one instance index. Their instance matrices, instance colours and instanced
 * geometry attributes are moved together, plus any `extra` channel (a per-instance texture row). Call once the
 * buffers exist; the writers keep using `count` from zero as before.
 */
export function cullable(meshes: T.InstancedMesh[], extra: Channel[] = [], margin = MARGIN) {
  const channels: Channel[] = meshes.map((mesh) => attributeChannel(mesh.instanceMatrix))
  channels.push(...extra)
  const capacity = meshes[0].instanceMatrix.count
  const spheres = meshes.map((mesh) => {
    const g = mesh.geometry
    if (!g.boundingSphere) g.computeBoundingSphere()
    const s = g.boundingSphere!
    return new Float32Array([s.center.x, s.center.y, s.center.z, s.radius])
  })
  const group: Group = {
    meshes,
    channels,
    source: channels.map((c) => new Float32Array(c.array.length)),
    seen: new Set(meshes.map((m) => m.instanceMatrix)),
    spheres,
    world: meshes.map(() => new Float32Array(capacity * 4)),
    placed: meshes.map(() => new Float64Array(16).fill(NaN)),
    marks: new Uint8Array(capacity),
    shown: new Int32Array(capacity),
    total: 0,
    visible: -1,
    version: -1,
    stamp: -1,
    margin,
    written: true,
  }
  // Instanced geometry attributes (paint, wheel turn, clothes, atlas cell) exist before `cullable` is called.
  for (const mesh of meshes) for (const a of Object.values(mesh.geometry.attributes)) if (a instanceof T.InstancedBufferAttribute) add(group, a)
  for (const mesh of meshes) {
    groups.set(mesh, group)
    // Writers fill from `count = 0`; any write of `count` means the buffers hold a new full set.
    let count = mesh.count
    Object.defineProperty(mesh, 'count', {
      configurable: true,
      enumerable: true,
      get: () => count,
      set(value: number) {
        count = value
        group.written = true
      },
    })
  }
}

/** Take in instance colours, also one made after `cullable` by a lazy `setColorAt`. */
function collect(group: Group) {
  for (let i = 0; i < group.meshes.length; i++) add(group, group.meshes[i].instanceColor)
}
function add(group: Group, a: T.BufferAttribute | null) {
  if (!a || group.seen.has(a) || !(a.array instanceof Float32Array)) return
  group.seen.add(a)
  const channel = attributeChannel(a)
  group.channels.push(channel)
  group.source.push(new Float32Array(channel.array.length))
}

const planes = new Float32Array(24)
let stamp = 0
let keepAll = false

function cull(group: Group) {
  const { meshes, channels, source, marks, shown } = group
  const lead = meshes[0]
  for (let i = 1; i < meshes.length; i++) if (meshes[i].count !== lead.count) return
  // A writer filled the buffers since the last cull: take them as the new full set.
  const fresh = group.written || lead.instanceMatrix.version !== group.version
  if (fresh) {
    collect(group)
    for (let k = 0; k < meshes.length; k++) group.placed[k][0] = NaN
    group.total = lead.count
    for (let c = 0; c < channels.length; c++) {
      const from = channels[c].array, to = source[c]
      for (let q = 0, end = group.total * channels[c].stride; q < end; q++) to[q] = from[q]
    }
  }
  const total = group.total
  marks.fill(0, 0, total)
  let n = 0
  if (keepAll) {
    marks.fill(1, 0, total)
    n = total
  } else
    for (let k = 0; k < meshes.length; k++) {
      // Static sets (scenery) keep their world spheres until they are rewritten or their object moves.
      const at = meshes[k].matrixWorld.elements, placed = group.placed[k]
      let moved = false
      for (let q = 0; q < 16 && !moved; q++) moved = placed[q] !== at[q]
      if (moved) {
        for (let q = 0; q < 16; q++) placed[q] = at[q]
        worldSpheres(source[k], total, at, group.spheres[k], group.world[k])
      }
      n += markSpheres(group.world[k], total, planes, group.margin, marks)
    }
  // Same instances as last time and nothing new written: the buffers already hold them.
  let same = !fresh && n === group.visible
  for (let i = 0, j = 0; i < total; i++)
    if (marks[i]) {
      if (shown[j] !== i) same = false
      shown[j++] = i
    }
  if (same) {
    group.written = false
    return
  }
  // Fresh data with every instance kept is already in place.
  if (!(fresh && n === total)) {
    for (let c = 0; c < channels.length; c++) {
      const { array, stride } = channels[c], from = source[c]
      for (let j = 0; j < n; j++) {
        const s = shown[j] * stride, d = j * stride
        for (let q = 0; q < stride; q++) array[d + q] = from[s + q]
      }
      channels[c].touch(n)
    }
  }
  for (let k = 0; k < meshes.length; k++) meshes[k].count = n
  group.written = false
  group.visible = n
  group.version = lead.instanceMatrix.version
}

function walk(node: T.Object3D) {
  if (!node.visible) return
  const group = groups.get(node)
  if (group && group.stamp !== stamp) {
    group.stamp = stamp
    cull(group)
  }
  const kids = node.children
  for (let i = 0; i < kids.length; i++) walk(kids[i])
}

/** Cull the tracked groups in `scene` against the camera of each render of it. */
export function cullScene(scene: T.Scene) {
  const before = scene.onBeforeRender
  scene.onBeforeRender = function (renderer, s, camera, geometry, material, group) {
    before.call(this, renderer, s, camera, geometry, material, group)
    stamp++
    keepAll = renderer.shadowMap.enabled
    framePlanes(camera.projectionMatrix.elements, camera.matrixWorldInverse.elements, planes)
    walk(scene)
  }
}
