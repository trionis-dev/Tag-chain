import * as T from 'three'
import type { Model } from '../look'
import type { Role } from '../types'

const skin = 0xc47a4c, hair = 0x251d1c, pink = 0xff2284, ink = 0x12202c
const cloth = 0x213d5c, seam = 0x446388, uniform = 0x637143, vest = 0x3f4b39

// One vertex-coloured mesh per moving part. Temporary primitives never reach the renderer.
class Part {
  private xyz: number[] = []
  private rgb: number[] = []
  private normals: number[] = []

  private stamp(g: T.BufferGeometry, color: number) {
    const { position: p, normal: n } = g.attributes
    const c = new T.Color(color)
    for (let i = 0; i < (g.index?.count ?? p.count); i++) {
      const j = g.index ? g.index.getX(i) : i
      this.xyz.push(p.getX(j), p.getY(j), p.getZ(j))
      this.normals.push(n.getX(j), n.getY(j), n.getZ(j))
      this.rgb.push(c.r, c.g, c.b)
    }
  }

  box(c: number, x: number, y: number, z: number, w: number, h: number, d: number, tilt = 0) {
    this.stamp(new T.BoxGeometry(w, h, d).rotateX(tilt).translate(x, y, z), c)
  }

  oval(c: number, x: number, y: number, z: number, w: number, h: number, d: number, tilt = 0) {
    this.stamp(new T.SphereGeometry(1, 9, 6).scale(w, h, d).rotateX(tilt).translate(x, y, z), c)
  }

  hull(c: number, y: number, w: number, depth: number) {
    const g = new T.CylinderGeometry(1, 0.88, depth, 12)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i)
      p.setXYZ(i, w * p.getX(i) * (1 + z * 0.22), p.getY(i) + y + 0.12 * Math.max(0, -z), Math.min(1.05, 1.4 * z))
    }
    g.computeVertexNormals()
    this.stamp(g, c)
  }

  add(parent: T.Group) {
    const g = new T.BufferGeometry()
    for (const [name, values] of [['position', this.xyz], ['color', this.rgb], ['normal', this.normals]] as const)
      g.setAttribute(name, new T.Float32BufferAttribute(values, 3))
    parent.add(new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true })))
  }
}

/** Open skiff facing -Z, water at zero. The seat is 0.37 m above the waterline. */
export function boat(tint = 0x284655): T.Group {
  const root = new T.Group()
  const p = new Part()
  p.hull(tint, 0.04, 0.555, 0.34)
  p.hull(0xf6a027, 0.215, 0.57, 0.065)
  p.hull(tint, 0.264, 0.58, 0.065)
  p.hull(0xe4ddbc, 0.307, 0.59, 0.025)
  p.hull(0x243637, 0.322, 0.515, 0.014)
  p.box(0xb87542, 0, 0.35, 0, 0.96, 0.048, 0.31)
  p.box(0xb87542, 0, 0.35, 0.66, 0.76, 0.048, 0.21)
  p.box(ink, 0, 0.366, 0.99, 0.33, 0.38, 0.27)
  p.box(0xb13c28, 0, 0.47, 0.99, 0.342, 0.045, 0.28)
  p.add(root)
  return root
}

function joint(parent: T.Group, x = 0, y = 0, z = 0) {
  const node = new T.Group()
  node.position.set(x, y, z)
  parent.add(node)
  return node
}

function face(head: T.Group, swimmer: boolean) {
  const p = new Part()
  p.oval(skin, 0, 0, 0, 0.151, 0.19, 0.155)
  p.oval(hair, 0, 0.04, 0.056, 0.158, 0.159, 0.135)
  p.oval(skin, 0, -0.035, -0.151, 0.028, 0.04, 0.036)
  for (const e of [-1, 1]) {
    p.oval(skin, e * 0.149, -0.002, 0, 0.025, 0.046, 0.031)
    if (swimmer) {
      p.oval(ink, e * 0.066, 0.008, -0.142, 0.069, 0.047, 0.028)
      p.oval(0x396679, e * 0.066, 0.012, -0.155, 0.054, 0.035, 0.019)
      p.box(ink, e * 0.138, 0.025, -0.062, 0.02, 0.019, 0.17)
      p.oval(hair, e * 0.032, -0.079, -0.141, 0.047, 0.023, 0.019)
    } else p.box(hair, e * 0.061, 0.02, -0.14, 0.045, 0.017, 0.018)
  }
  const cap = swimmer ? pink : uniform
  p.oval(cap, 0, 0.124, 0, 0.19, 0.137, 0.21)
  p.oval(cap, 0, 0.085, -0.172, 0.185, 0.023, 0.158, -0.11)
  p.oval(swimmer ? 0xf489ba : vest, 0, 0.258, 0, 0.023, 0.013, 0.023)
  p.box(swimmer ? 0x78143d : ink, 0, 0.084, 0.198, 0.107, 0.024, 0.014)
  p.add(head)
}

function swim(root: T.Group): Model {
  const torso = joint(root, 0, 0.095, 0)
  const head = joint(torso, 0, 0.284, -0.333)
  face(head, true)
  const p = new Part()
  p.oval(cloth, 0, 0, 0, 0.31, 0.207, 0.51, 0.27)
  p.oval(seam, 0, 0.173, -0.139, 0.236, 0.122, 0.222)
  p.oval(cloth, 0, 0.195, -0.13, 0.214, 0.135, 0.208)
  p.add(torso)
  const limbs = [-1, 1].map(e => {
    const arm = joint(torso, e * 0.253, 0.059, -0.233)
    const upper = new Part()
    upper.oval(cloth, 0, 0, -0.151, 0.105, 0.106, 0.234)
    upper.add(arm)
    const elbow = joint(arm, 0, 0, -0.345)
    const lower = new Part()
    lower.oval(cloth, 0, 0, -0.146, 0.085, 0.084, 0.208)
    lower.oval(seam, 0, 0, -0.294, 0.067, 0.061, 0.038)
    lower.oval(skin, 0, 0, -0.385, 0.066, 0.039, 0.101)
    lower.add(elbow)
    const foot = joint(torso, e * 0.128, -0.178, 0.3)
    const leg = new Part()
    leg.oval(0x192f4e, 0, 0, 0.32, 0.112, 0.117, 0.46)
    leg.oval(0xe5dcc4, 0, 0.014, 0.779, 0.089, 0.065, 0.176)
    leg.add(foot)
    return { arm, elbow, foot }
  })
  function stroke(t: number) {
    torso.rotation.z = 0.235 * Math.cos(t)
    torso.position.y = 0.095 + 0.025 * Math.sin(2 * t)
    head.rotation.x = 0.21 + 0.13 * Math.max(0, Math.sin(t))
    head.rotation.y = -0.88 * Math.max(0, Math.sin(t))
    head.rotation.z = -torso.rotation.z * 0.8
    for (let i = 0; i < 2; i++) {
      const { arm, elbow, foot } = limbs[i]
      const theta = t + i * Math.PI
      const lift = Math.max(0, Math.sin(theta))
      arm.rotation.set(theta, (i ? -1 : 1) * (0.32 + lift * 0.64), 0)
      elbow.rotation.x = lift * 1.23
      foot.rotation.x = 0.03 + 0.23 * Math.sin(3 * theta)
    }
  }
  return {
    root, slots: { head, torso, feet: limbs.map(l => l.foot), fx: joint(root) },
    animate: (_, phase) => stroke(-phase),
    update: (_, phase) => stroke(-phase * 0.53),
  }
}

function pursuit(root: T.Group): Model {
  const hull = boat()
  root.add(hull)
  const torso = joint(hull, 0, 0.4, 0)
  const p = new Part()
  p.oval(uniform, 0, 0.277, 0, 0.251, 0.354, 0.18)
  p.box(vest, 0, 0.334, 0, 0.407, 0.38, 0.353)
  for (const e of [-1, 1]) {
    p.box(ink, e * 0.147, 0.415, 0.178, 0.055, 0.36, 0.038)
    p.oval(vest, 0.133 * e, 0.031, -0.214, 0.125, 0.11, 0.299)
  }
  p.add(torso)
  const head = joint(torso, 0, 0.709, -0.062)
  face(head, false)
  const arms = [-1, 1].map(e => {
    const arm = joint(torso, e * 0.241, 0.463, 0)
    const sleeve = new Part()
    sleeve.oval(uniform, 0, 0, -0.24, 0.106, 0.098, 0.354)
    sleeve.oval(skin, 0, 0, -0.601, 0.075, 0.075, 0.103)
    sleeve.add(arm)
    return arm
  })
  function steer(phase: number, grab = 0) {
    hull.rotation.x = 0.021 * Math.sin(phase)
    torso.rotation.x = -0.19 - grab * 0.22
    arms[0].rotation.x = -0.48
    arms[1].rotation.x = -0.48 + grab * 0.85
  }
  return {
    root, slots: { head, torso, feet: [-1, 1].map(e => joint(torso, e * 0.134, 0, -0.443)), fx: joint(root) },
    animate: (_, phase) => steer(phase),
    update: (_, phase, _blend, _result, grab) => steer(phase * 0.29, grab),
  }
}

/** River models use the same path transform and timing as the street models. */
export function riverActor(role: Role): Model {
  const root = new T.Group()
  return role === 'runner' ? swim(root) : pursuit(root)
}
