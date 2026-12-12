import { patchColors, pixelSquares } from './pixel'
import * as T from 'three'
import { config } from './config'
import type { load } from './recordings'
import type { Actor } from './simulation'
/** Batch rigid parts into one draw call per moving group. */
export class Blocks {
  private parts: { matrix: T.Matrix4; color: T.Color }[] = []
  /** Queue one box: centre, size, colour and roll around z. */
  add(x: number, y: number, z: number, w: number, h: number, d: number, color: number, roll = 0) {
    const part = new T.Object3D()
    part.position.set(x, y, z)
    part.scale.set(w, h, d)
    part.rotation.z = roll
    part.updateMatrix()
    this.parts.push({ matrix: part.matrix, color: new T.Color(color) })
  }
  /** Create one instanced mesh for all queued boxes and add it to the parent. */
  build(parent: T.Object3D) {
    const mesh = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), this.parts.length)
    this.parts.forEach(({ matrix, color }, i) => {
      mesh.setMatrixAt(i, matrix)
      mesh.setColorAt(i, color)
    })
    parent.add(mesh)
    return mesh
  }
}
function group(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const node = new T.Group()
  node.position.set(x, y, z)
  parent.add(node)
  return node
}
type Pose = 'run' | 'jump' | 'slide' | 'flee-react' | 'win-dance'
/** Local -Z is forward. Each foot pivots independently at the hip. */
export function character(parent: T.Scene, design: ReturnType<typeof load>) {
  const { character: def, equipment } = design
  const root = group(parent),
    body = group(root)
  const slots = {
    head: group(body, 0, 1.48),
    torso: group(body),
    feet: [group(body, -0.17, 0.77), group(body, 0.17, 0.77)],
    fx: group(body),
  }
  const arms = [group(body, -0.42, 1.32), group(body, 0.42, 1.32)]
  const tint = (slot: string, base: number) => equipment.find((i) => i.slot === slot)?.tint ?? base
  const jacket = tint('outfit', def.jacket),
    hat = tint('cap', def.hat)
  const skin = 0xffb477,
    dark = 0x291e32,
    white = 0xfff8ea
  const head = new Blocks(),
    torso = new Blocks()
  head.add(0, 0.27, 0, 0.59, 0.56, 0.52, skin)
  head.add(0, 0.37, 0.2, 0.61, 0.36, 0.19, dark)
  head.add(0, 0.6, 0, 0.7, 0.22, 0.66, hat)
  head.add(0, 0.73, 0, 0.53, 0.08, 0.51, hat)
  head.add(0, 0.51, -0.39, 0.69, 0.07, 0.29, hat)
  head.add(0, 0.63, -0.34, 0.14, 0.08, 0.02, white)
  head.add(0, 0.19, -0.29, 0.1, 0.09, 0.09, 0xef8753)
  head.add(0, 0.09, -0.27, 0.14, 0.027, 0.02, dark)
  torso.add(0, 1.1, 0, 0.66, 0.74, 0.45, jacket)
  torso.add(0, 0.78, 0, 0.68, 0.12, 0.48, def.pixel ? 0x303524 : 0x123ea2)
  if (!def.pixel) {
    torso.add(0, 1.43, 0.14, 0.74, 0.25, 0.48, jacket)
    torso.add(0, 1.3, 0.28, 0.52, 0.2, 0.18, 0x1844bd)
    torso.add(0, 0.96, -0.24, 0.47, 0.19, 0.05, 0x123ea2)
  } else {
    torso.add(0, 1.18, -0.245, 0.32, 0.49, 0.07, 0x424e34)
    torso.add(0, 0.78, -0.26, 0.14, 0.09, 0.05, 0xc3ac6a)
  }
  function pixels(b: Blocks, x: number, y: number, z: number, n: number) {
    if (!def.pixel) return
    for (const q of pixelSquares(n))
      for (const side of [-1, 1]) b.add(x + q.x * 0.066, y + q.y * 0.075, side * z, 0.103, 0.08, 0.014, q.color)
  }
  pixels(torso, -0.115, 1.12, 0.23, 13)
  pixels(torso, 0.115, 1.17, 0.23, 11)
  for (const [i, s] of [-1, 1].entries()) {
    head.add(s * 0.13, 0.28, -0.269, 0.066, 0.094, 0.03, dark)
    head.add(s * 0.13, 0.38, -0.27, 0.14, 0.036, 0.03, dark, s * 0.12)
    head.add(s * 0.3, 0.21, 0, 0.09, 0.14, 0.12, skin)
    head.add(s * 0.26, 0.4, 0.01, 0.1, 0.19, 0.45, dark)
    if (!def.pixel) torso.add(s * 0.11, 1.28, -0.24, 0.028, 0.29, 0.03, white)
    const arm = new Blocks(),
      leg = new Blocks()
    arm.add(0, -0.17, 0, 0.23, 0.49, 0.29, jacket)
    arm.add(0, -0.39, -0.115, 0.22, 0.22, 0.32, jacket)
    arm.add(0, -0.4, -0.31, 0.2, 0.19, 0.17, skin)
    if (def.pixel) {
      arm.add(s * 0.12, -0.1, 0, 0.02, 0.07, 0.17, patchColors[0])
      arm.add(s * 0.12, -0.17, 0, 0.02, 0.07, 0.17, patchColors[1])
    }
    arm.build(arms[i])
    leg.add(0, -0.31, 0, 0.28, 0.61, 0.33, def.pants)
    pixels(leg, 0, -0.3, 0.17, 8)
    leg.add(0, -0.64, -0.05, 0.31, 0.2, 0.46, tint('shoes', def.pixel ? dark : white))
    leg.add(0, -0.73, -0.05, 0.32, 0.07, 0.48, def.pixel ? 0x151525 : hat)
    leg.build(slots.feet[i])
  }
  head.build(slots.head)
  torso.build(slots.torso)
  const shadow = new T.Mesh(
    new T.CircleGeometry(0.56, 12),
    new T.MeshBasicMaterial({ color: 0x142141, transparent: true, opacity: 0.32 }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = 0.018
  root.add(shadow)
  function animate(pose: Pose, phase: number, t: number) {
    const jump = pose === 'jump',
      slide = pose === 'slide'
    const swing = jump ? 0.85 : slide ? 1.32 : 0.78 * Math.sin(phase)
    body.position.y = jump ? 1.65 * Math.sin(Math.PI * t) : slide ? 0.03 : 0.105 * Math.abs(Math.sin(phase))
    body.scale.y = slide ? 0.39 : 1
    slots.torso.rotation.x = slide ? -0.25 : 0
    slots.head.rotation.y = 0.07 * Math.sin(phase)
    slots.feet.forEach((foot, i) => {
      foot.rotation.x = slide ? 1.3 : swing * (i ? -1 : 1)
      arms[i].rotation.x = -foot.rotation.x * (jump ? 1.6 : 1)
    })
  }
  function update(a: Actor, phase: number, blend: number, result?: string | null) {
    root.position.x += (a.lane * config.lane - root.position.x) * blend
    root.position.z = -a.z
    body.rotation.z = a.hit ? 0.16 * Math.sin(a.hit) : 0
    const slot = result === def.id ? 'dance' : 'reaction'
    const fallback =
      equipment.find((i) => i.slot === slot)?.animation ?? (slot === 'dance' ? 'win-dance' : 'flee-react')
    animate(result ? fallback : 'run', phase, 0)
  }
  return { root, slots, animate, update }
}
