// Visual overhaul, look-dev slice: the new bodies are smooth surfaces inside per-part triangle caps, people are
// skinned on the pivots of the existing poses, and the same pose always gives the same bones.
import { expect, it } from 'vitest'
import * as T from 'three'
import { chaserOutfit, grandmotherOutfit, human, runnerOutfit, womanOutfit } from '../src/visual/human'
import { decode } from '../src/visual/mh'
import { sedan, van } from '../src/visual/vehicles'

/** Share of the surface area whose normal lies within 2 degrees of a coordinate axis: 1 for a box-built model. */
function axisShare(g: T.BufferGeometry) {
  const p = g.getAttribute('position')
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3()
  let total = 0,
    aligned = 0
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i)
    b.fromBufferAttribute(p, i + 1).sub(a)
    c.fromBufferAttribute(p, i + 2).sub(a)
    const n = b.cross(c),
      area = n.length() / 2
    if (area < 1e-12) continue
    n.normalize()
    total += area
    if (Math.max(Math.abs(n.x), Math.abs(n.y), Math.abs(n.z)) > Math.cos((2 * Math.PI) / 180)) aligned += area
  }
  return aligned / total
}
const finite = (g: T.BufferGeometry) => [...g.getAttribute('position').array, ...g.getAttribute('normal').array].every(Number.isFinite)

it('builds the sedan and the van as smooth bodies, not boxes, inside the triangle caps of both details', () => {
  for (const [make, cap, liteCap] of [
    [(d: number) => sedan(false, 0x8f1d22, d), 1400, 650],
    [(d: number) => van(false, d), 1400, 650],
  ] as const) {
    const full = make(1),
      lite = make(0)
    expect(full.triangles).toBeLessThanOrEqual(cap)
    expect(lite.triangles).toBeLessThanOrEqual(liteCap)
    for (const shape of [full, lite]) {
      const g = shape.build()
      expect(finite(g)).toBe(true)
      expect(axisShare(g)).toBeLessThan(0.5)
      expect(g.getAttribute('position').count).toBe(shape.triangles * 3)
    }
  }
})
it('faces every closed body outward (normals agree with the triangle winding)', () => {
  const g = sedan(false, 0xffffff, 1).build()
  const p = g.getAttribute('position'),
    n = g.getAttribute('normal')
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3(),
    m = new T.Vector3()
  let agree = 0,
    faces = 0
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i)
    b.fromBufferAttribute(p, i + 1).sub(a)
    c.fromBufferAttribute(p, i + 2).sub(a)
    const face = b.cross(c)
    if (face.length() < 1e-10) continue
    m.fromBufferAttribute(n, i).add(c.fromBufferAttribute(n, i + 1)).add(a.fromBufferAttribute(n, i + 2))
    faces++
    if (face.dot(m) > 0) agree++
  }
  expect(agree / faces).toBeGreaterThan(0.99)
})
it('skins each person on the 13 pose pivots with weights that sum to one', () => {
  for (const outfit of [runnerOutfit, chaserOutfit, grandmotherOutfit, womanOutfit])
    for (const [detail, cap] of [
      [1, 2700],
      [0, 1200],
    ] as const) {
      const person = human(outfit, false, detail)
      expect(person.triangles).toBeLessThanOrEqual(cap)
      const mesh = person.root.children.find((n) => n instanceof T.SkinnedMesh) as T.SkinnedMesh
      expect(mesh.skeleton.bones.length).toBe(13)
      const w = mesh.geometry.getAttribute('skinWeight'),
        k = mesh.geometry.getAttribute('skinIndex')
      for (let i = 0; i < w.count; i++) {
        expect(w.getX(i) + w.getY(i)).toBeCloseTo(1, 5)
        expect(Math.max(k.getX(i), k.getY(i))).toBeLessThan(13)
      }
      expect(axisShare(mesh.geometry)).toBeLessThan(0.25)
    }
})
it('poses a person as a pure function of pose, phase and time', () => {
  const state = (phase: number) => {
    const person = human(chaserOutfit, false, 1)
    person.animate('fall', 0, 0.5)
    person.animate('run', phase, 0)
    person.root.updateMatrixWorld(true)
    return person.rig.legs.flatMap((l) => [...l.knee.matrixWorld.elements, ...l.ankle.matrixWorld.elements])
  }
  expect(state(1.3)).toEqual(state(1.3))
  expect(state(1.3)).not.toEqual(state(2.1))
})

// ---- max-tier characters (MakeHuman based), read from the shipped files.
const humanFiles = import.meta.glob<string>('../src/visual/humans/*.bin', { query: '?inline', import: 'default', eager: true })
const humanNames = ['mh-runner', 'mh-chaser', 'mh-grandmother', 'mh-woman']
function loadHuman(n: string) {
  const text = atob(humanFiles[`../src/visual/humans/${n}.bin`].split(',')[1])
  const bytes = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i)
  return decode(bytes.buffer)
}
it('every max-tier character decodes to a skinned mesh on the 13 pivots of the pose rig', () => {
  for (const n of humanNames) {
    const d = loadHuman(n)
    expect(d.header.bones.map((b) => b.name)).toEqual(['hips', 'torso', 'head', 'arm0', 'fore0', 'arm1', 'fore1', 'thigh0', 'shin0', 'foot0', 'thigh1', 'shin1', 'foot1'])
    expect(d.index.length).toBe(d.header.indices)
    let top = 0,
      bad = 0
    for (const i of d.index) top = Math.max(top, i)
    expect(top).toBeLessThan(d.header.vertices)
    for (let i = 0; i < d.header.vertices; i++) {
      if (d.weights[i * 4] + d.weights[i * 4 + 1] + d.weights[i * 4 + 2] + d.weights[i * 4 + 3] !== 255) bad++
      if (Math.max(d.joints[i * 4], d.joints[i * 4 + 1], d.joints[i * 4 + 2], d.joints[i * 4 + 3]) >= 13) bad++
    }
    expect(bad).toBe(0)
    // Hips at the height the poses expect, feet on the ground, side 0 on the negative x side.
    expect(d.header.bones[0].at[1]).toBeCloseTo(0.94, 2)
    expect(d.header.min[1]).toBeCloseTo(0, 2)
    expect(d.header.bones[3].at[0]).toBeLessThan(0)
    expect(d.header.bones[5].at[0]).toBeGreaterThan(0)
  }
})
it('the four max-tier characters together leave room for the street inside the max triangle limit', () => {
  const total = humanNames.reduce((s, n) => s + loadHuman(n).header.indices / 3, 0)
  expect(total).toBeLessThanOrEqual(35000)
})
