import * as T from 'three'
import type { Tier } from '../look'
import { fetchBlob, fromBlob } from '../skins/kit'
import type { Rig } from '../skins/poses'

/**
 * The people in the way on medium and max: officers, soldiers, grandmothers and women built by tools/make-people.mjs
 * from the Rocketbox avatars (MIT, see game/ASSETS.md). One file of meshes and one colour atlas for all of them; the
 * near batch (pedestrians.ts) draws them, one call per figure in view.
 */
const files = import.meta.glob<string>('./people/*.{bin,webp}', { query: '?url', import: 'default', eager: true })

interface Header {
  /** Obstacle id. */
  id: string
  vertices: number
  indices: number
  /** Length of the second, short triangle list, for the figure at a distance (officers and soldiers; tools/make-people-far.mjs). */
  far?: number
  min: [number, number, number]
  size: [number, number, number]
  /** World metres per file unit (the hips of every file stand at 0.94). */
  scale: number
  /** Has a bag in the right hand: that arm hangs still. */
  carry: boolean
  /** The 13 pivots of skins/poses.ts in the rest pose, in the figure's own space. */
  pivots: [number, number, number][]
}
/** Part of a geometry's index. */
export interface Range {
  start: number
  count: number
}
export interface Figure {
  id: string
  scale: number
  carry: boolean
  pivots: [number, number, number][]
  /** Holds both triangle lists; its own draw range is the near one. */
  geometry: T.BufferGeometry
  near: Range
  far?: Range
}
export interface People {
  figures: Figure[]
  map: T.Texture
}

/** Split people.bin into its figures. Pure, so it runs in tests. */
export function decodePeople(buffer: ArrayBuffer): Figure[] {
  const text = (at: number, n: number) => new TextDecoder().decode(new Uint8Array(buffer, at, n))
  if (text(0, 4) !== 'TCP1') throw new Error('not a people file')
  const length = new DataView(buffer).getUint32(4, true)
  let at = 8 + length
  const next = (bytes: number) => {
    const from = at
    at += (bytes + 3) & ~3
    return from
  }
  return (JSON.parse(text(8, length)) as Header[]).map((h) => {
    const n = h.vertices
    const q = new Uint16Array(buffer, next(n * 6), n * 3)
    const normal = new Int8Array(buffer, next(n * 4), n * 4)
    const uv = new Uint16Array(buffer, next(n * 4), n * 2)
    const bones = new Uint8Array(buffer, next(n * 4), n * 4)
    // Both lists in one index: a distant figure adds no geometry.
    const index = new Uint16Array(h.indices + (h.far ?? 0))
    index.set(new Uint16Array(buffer, next(h.indices * 2), h.indices))
    if (h.far) index.set(new Uint16Array(buffer, next(h.far * 2), h.far), h.indices)
    const position = new Float32Array(n * 3)
    for (let i = 0; i < n * 3; i++) position[i] = h.min[i % 3] + (q[i] / 65535) * h.size[i % 3]
    const joint = new Uint16Array(n * 4), weight = new Float32Array(n * 4)
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 2; k++) {
        joint[i * 4 + k] = bones[i * 4 + k]
        weight[i * 4 + k] = bones[i * 4 + 2 + k] / 255
      }
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.BufferAttribute(position, 3))
    geometry.setAttribute('normal', new T.BufferAttribute(normal, 4, true))
    geometry.setAttribute('uv', new T.BufferAttribute(uv, 2, true))
    geometry.setAttribute('skinIndex', new T.BufferAttribute(joint, 4))
    geometry.setAttribute('skinWeight', new T.BufferAttribute(weight, 4))
    geometry.setIndex(new T.BufferAttribute(index, 1))
    geometry.setDrawRange(0, h.indices)
    geometry.computeBoundingSphere()
    return { id: h.id, scale: h.scale, carry: h.carry, pivots: h.pivots, geometry, near: { start: 0, count: h.indices }, far: h.far ? { start: h.indices, count: h.far } : undefined }
  })
}

/** Bones of a figure at its own joints, in the order and with the parents of visual/human.ts. */
export function peopleRig({ pivots }: Pick<Figure, 'pivots'>) {
  const parents = [-1, 0, 1, 1, 3, 1, 5, 0, 7, 8, 0, 10, 11]
  const root = new T.Group()
  const bones = pivots.map(() => new T.Bone())
  bones.forEach((bone, i) => {
    const parent = parents[i]
    const from = parent < 0 ? [0, 0, 0] : pivots[parent]
    bone.position.set(pivots[i][0] - from[0], pivots[i][1] - from[1], pivots[i][2] - from[2])
    ;(parent < 0 ? root : bones[parent]).add(bone)
  })
  root.updateMatrixWorld(true)
  const rig: Rig = {
    body: bones[0],
    torso: bones[1],
    head: bones[2],
    arms: [3, 5].map((i) => ({ shoulder: bones[i], elbow: bones[i + 1] })),
    legs: [7, 10].map((i) => ({ hip: bones[i], knee: bones[i + 1], ankle: bones[i + 2] })),
  }
  return { root, rig, skeleton: new T.Skeleton(bones) }
}

const downloads = new Map<string, Promise<unknown>>()
/** One download per file for the page's life; a failed one may be tried again. */
function once<R>(url: string, get: () => Promise<R>) {
  let p = downloads.get(url) as Promise<R> | undefined
  if (!p) {
    p = get()
    downloads.set(url, p)
    p.catch(() => downloads.delete(url))
  }
  return p
}
/** Meshes and atlas for a run: the 2048 px atlas on max, 1024 px on medium. The caller disposes geometry and map. */
export async function loadPeople(tier: Tier): Promise<People> {
  const mesh = files['./people/people.bin'],
    image = files[tier === 'max' ? './people/people.webp' : './people/people-1k.webp']
  const [buffer, blob] = await Promise.all([once(mesh, () => fetchBlob(mesh).then((b) => b.arrayBuffer())), once(image, () => fetchBlob(image))])
  const map = await fromBlob(blob, true)
  map.anisotropy = 4
  return { figures: decodePeople(buffer), map }
}
