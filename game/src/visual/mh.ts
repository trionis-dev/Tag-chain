import * as T from 'three'
import type { Pose } from '../look'
import { pose, type Rig } from '../skins/poses'
import { Gait, skeleton, styles, type BoneSpec, type Traits } from './gait'

/**
 * Max-tier characters built by tools/make-humans.mjs from MakeHuman sources (CC0, see game/ASSETS.md):
 * one skinned mesh, a 21-bone skeleton in the rest pose of skins/poses.ts, a colour atlas and a normal atlas.
 * Running is driven by gait.ts (feet planted on the road); the other poses are those of skins/poses.ts.
 */
const files = import.meta.glob<string>('./humans/*.{bin,webp}', { query: '?url', import: 'default', eager: true })
const url = (name: string) => files[`./humans/${name}`]

export type HumanName = 'mh-runner' | 'mh-chaser' | 'mh-grandmother' | 'mh-woman'
/** Standing height in metres; the files are all built with the hips at 0.94 m. */
const heights: Record<HumanName, number> = { 'mh-runner': 1.78, 'mh-chaser': 1.82, 'mh-grandmother': 1.58, 'mh-woman': 1.67 }

export interface HumanHeader {
  vertices: number
  indices: number
  /** Indices before this draw opaque; the rest (hair, brows, lashes) are alpha-tested. */
  opaque: number
  min: [number, number, number]
  size: [number, number, number]
  bones: BoneSpec[]
  height: number
}
/** Split a .bin into its header and typed arrays. Pure, so it runs in tests. */
export function decode(buffer: ArrayBuffer) {
  const view = new DataView(buffer)
  if (new TextDecoder().decode(new Uint8Array(buffer, 0, 4)) !== 'TCH1') throw new Error('not a character file')
  const length = view.getUint32(4, true)
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, length))) as HumanHeader
  let at = 8 + length
  const take = <A>(make: (offset: number, count: number) => A, count: number, bytes: number) => {
    at = (at + 3) & ~3
    const a = make(at, count)
    at += count * bytes
    return a
  }
  const v = header.vertices
  const q = take((o, n) => new Uint16Array(buffer, o, n), v * 3, 2)
  const n8 = take((o, n) => new Int8Array(buffer, o, n), v * 4, 1)
  const uv = take((o, n) => new Uint16Array(buffer, o, n), v * 2, 2)
  const joints = take((o, n) => new Uint8Array(buffer, o, n), v * 4, 1)
  const weights = take((o, n) => new Uint8Array(buffer, o, n), v * 4, 1)
  const index = take((o, n) => new Uint16Array(buffer, o, n), header.indices, 2)
  const position = new Float32Array(v * 3)
  const normal = new Float32Array(v * 3)
  for (let i = 0; i < v; i++)
    for (let a = 0; a < 3; a++) {
      position[i * 3 + a] = header.min[a] + (q[i * 3 + a] / 65535) * header.size[a]
      normal[i * 3 + a] = n8[i * 4 + a] / 127
    }
  return { header, position, normal, uv, joints, weights, index }
}

export async function loadHuman(name: HumanName, anisotropy = 4) {
  const loader = new T.TextureLoader()
  const [buffer, map, normalMap] = await Promise.all([fetch(url(name + '.bin')).then((r) => r.arrayBuffer()), loader.loadAsync(url(name + '.webp')), loader.loadAsync(url(name + '_n.webp'))])
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = anisotropy
  const d = decode(buffer)
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(d.position, 3))
  g.setAttribute('normal', new T.BufferAttribute(d.normal, 3))
  g.setAttribute('uv', new T.BufferAttribute(d.uv, 2, true))
  g.setAttribute('skinIndex', new T.BufferAttribute(new Uint16Array(d.joints), 4))
  g.setAttribute('skinWeight', new T.BufferAttribute(d.weights, 4, true))
  g.setIndex(new T.BufferAttribute(d.index, 1))
  g.addGroup(0, d.header.opaque, 0)
  g.addGroup(d.header.opaque, d.header.indices - d.header.opaque, 1)
  const skin = new T.MeshStandardMaterial({ map, normalMap, roughness: 0.82, metalness: 0 })
  const hair = new T.MeshStandardMaterial({ map, normalMap, roughness: 0.7, metalness: 0, alphaTest: 0.45, alphaToCoverage: true, side: T.DoubleSide })
  // Stock normal maps at full strength read as noise on a phone screen.
  skin.normalScale.set(0.7, 0.7)
  hair.normalScale.set(0.7, 0.7)
  const { root, bones } = skeleton(d.header.bones)
  const mesh = new T.SkinnedMesh(g, [skin, hair])
  mesh.frustumCulled = false
  mesh.castShadow = mesh.receiveShadow = true
  root.add(mesh)
  root.updateMatrixWorld(true)
  mesh.bind(new T.Skeleton(bones))
  const scale = heights[name] / d.header.height
  root.scale.setScalar(scale)
  const by = (n: string) => bones[d.header.bones.findIndex((b) => b.name === n)]
  const rig: Rig = {
    body: by('hips'),
    torso: by('torso'),
    head: by('head'),
    arms: [0, 1].map((s) => ({ shoulder: by('arm' + s), elbow: by('fore' + s) })),
    legs: [0, 1].map((s) => ({ hip: by('thigh' + s), knee: by('shin' + s), ankle: by('foot' + s) })),
  }
  const gait = new Gait(bones, name === 'mh-chaser' ? styles.chaser : styles.runner, scale)
  gait.soles(d.position, d.joints, d.weights, d.header.bones.map((b) => b.name))
  /** Lowest points of the body, as a bone, an offset from it and a radius: nothing of these may sink into the road. */
  const probes: [T.Bone, T.Vector3, number][] = [
    ...['hand0', 'hand1'].map((n): [T.Bone, T.Vector3, number] => [by(n), new T.Vector3(0, -0.08, 0), 0.03]),
    ...['toe0', 'toe1'].map((n): [T.Bone, T.Vector3, number] => [by(n), new T.Vector3(0, 0, -0.05), 0.03]),
    ...['foot0', 'foot1'].map((n): [T.Bone, T.Vector3, number] => [by(n), new T.Vector3(0, -0.03, 0.05), 0.04]),
    ...['shin0', 'shin1', 'fore0', 'fore1'].map((n): [T.Bone, T.Vector3, number] => [by(n), new T.Vector3(), 0.06]),
    [by('chest'), new T.Vector3(0, 0.1, 0), 0.15],
    [by('hips'), new T.Vector3(), 0.14],
    [by('head'), new T.Vector3(0, 0.1, 0), 0.11],
  ]
  const point = new T.Vector3()
  /** Lift the hips so that no probe is under the ground of the character's own root. */
  const ground = () => {
    root.updateMatrixWorld(true)
    let low = 0
    for (const [bone, offset, radius] of probes) low = Math.min(low, root.worldToLocal(bone.localToWorld(point.copy(offset))).y - radius / scale)
    rig.body.position.y -= low
  }
  return {
    root,
    rig,
    triangles: d.header.indices / 3,
    /** World metres per run cycle at a speed: advance the phase by 2π · distance / stride to keep the feet planted. */
    stride: (speed: number) => gait.stride(speed),
    animate: (p: Pose, phase: number, t: number, speed = 11) => {
      gait.relax()
      if (p !== 'run' && p !== 'lean' && p !== 'stumble') {
        pose(rig, p, phase, t)
        return ground()
      }
      gait.run(phase, speed)
      // A lane change and a stumble bend the trunk over legs that keep running.
      if (p === 'lean') rig.torso.rotation.z -= 0.2 * t
      if (p === 'stumble') {
        rig.torso.rotation.x -= 0.5
        rig.arms[0].shoulder.rotation.z = -0.9
        rig.arms[1].shoulder.rotation.z = 0.9
      }
    },
    /** World metres per walking cycle of a passer-by: advance the walk phase by 2π · distance / walkStride. */
    walkStride: (speed: number, walk: Traits) => gait.walkStride(speed, walk),
    /** A passer-by walking, then turning the head (`look`: yaw to the left and pitch down, radians). */
    walk: (phase: number, speed: number, walk: Traits, look?: { yaw: number; pitch: number }) => {
      gait.relax()
      gait.walk(phase, speed, walk)
      if (look) gait.look(look.yaw, look.pitch)
    },
    /** A passer-by standing about at a time in seconds. */
    stand: (t: number, walk: Traits, look?: { yaw: number; pitch: number }) => {
      gait.relax()
      gait.stand(t, walk)
      if (look) gait.look(look.yaw, look.pitch)
    },
    dispose() {
      g.dispose()
      skin.dispose()
      hair.dispose()
      map.dispose()
      normalMap.dispose()
    },
  }
}
