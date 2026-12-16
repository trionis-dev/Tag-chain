// Park and courtyard look (view only): seeded trees, and the triangles the two places add to the scene on the photo tiers.
import { expect, it } from 'vitest'
import * as T from 'three'
import { Route, current, length, segments } from '../src/routes'
import { scenery, treeParts, unseen } from '../src/scenery'
import type { StreetLook } from '../src/look'

/** Triangles of a tree: 36 per crown clump, 18 per round trunk or limb (see crownGeometry and rodGeometry). */
const treeTriangles = (seed: number, scale = 1) => treeParts(seed, scale).reduce((n, p) => n + (p.crown ? 36 : 18), 0)

it('trees are seeded: the same seed gives the same tree, neighbours differ in height, lean and tint, each under 260 triangles', () => {
  expect(treeParts(42)).toEqual(treeParts(42))
  const tops = new Set<number>(),
    leans = new Set<number>(),
    tints = new Set<number>()
  for (let seed = 0; seed < 40; seed++) {
    const parts = treeParts(seed, 0.85 + (seed % 4) * 0.1)
    tops.add(Math.round(Math.max(...parts.map((p) => p.y)) * 10))
    leans.add(Math.round(parts[0].tilt * 100))
    tints.add(parts.find((p) => p.crown)!.tint)
    expect(parts.filter((p) => p.crown).length).toBeGreaterThanOrEqual(4)
    // Crown clumps stay above the trunk's foot and the crown sits on top of the trunk.
    for (const p of parts) expect(p.y).toBeGreaterThan(0)
    expect(treeTriangles(seed, 1.05)).toBeLessThanOrEqual(252)
  }
  expect(tops.size).toBeGreaterThan(10)
  expect(leans.size).toBeGreaterThan(10)
  expect(tints.size).toBeGreaterThan(3)
})

/** A course of the given section types (by index). */
function course(type: (i: number) => string) {
  const r = new Route(5, current)
  r.typeAt = (i: number) => segments.get(type(i))
  return r
}
/** Triangles in the scene (meshes and instances) after building for distance z, on max with stand-in photo maps. */
function triangles(r: Route, z: number) {
  const scene = new T.Scene(),
    map = new T.Texture()
  const look = { asphalt: map, paving: map, facades: map, detail: () => Promise.resolve(map) } as unknown as StreetLook
  const city = scenery(scene, r, 'max', look)
  r.focus(z)
  city.rebuild(z)
  let n = 0
  scene.traverse((m) => {
    if (!(m instanceof T.Mesh)) return
    const g = m.geometry as T.BufferGeometry
    const per = (g.index ? g.index.count : g.getAttribute('position').count) / 3
    n += per * (m instanceof T.InstancedMesh ? m.count : 1)
  })
  city.dispose()
  return n
}

it('max: the scenery of a park or courtyard stays inside its triangle share; a park behind the camera keeps only its last metres', () => {
  // Built window around section 4 (camera 30 m into it): streets with one park or courtyard at the centre, ahead or behind.
  const z = 4 * length + 30,
    streets = triangles(course(() => 'street'), z),
    only = (kind: string, at: number) => triangles(course((i) => (i === at ? kind : 'street')), z) - streets
  // Measured on this commit: park +12,686, courtyard +1,080, park behind +3,254 (street-only window 4,698).
  const park = only('park', 4)
  expect(park).toBeLessThan(14000)
  expect(only('park', 5)).toBeLessThan(14000)
  expect(only('courtyard', 4)).toBeLessThan(2500)
  expect(only('park', 3)).toBeLessThan(park / 3)
  expect(unseen).toBeGreaterThan(5.7)
})
