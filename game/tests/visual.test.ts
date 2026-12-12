// Visual overhaul, look-dev slice: the new bodies are smooth surfaces inside per-part triangle caps, people are
// skinned on the pivots of the existing poses, and the same pose always gives the same bones.
import { expect, it } from 'vitest'
import * as T from 'three'
import { chaserOutfit, grandmotherOutfit, human, runnerOutfit, womanOutfit } from '../src/visual/human'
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
