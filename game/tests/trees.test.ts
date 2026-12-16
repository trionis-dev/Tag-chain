// Park and courtyard trees and the park lawn (view only, visual/trees.ts): seeded variety, triangles per tier, culling.
import { expect, it } from 'vitest'
import * as T from 'three'
import { Route, current, length, segments } from '../src/routes'
import { scenery } from '../src/scenery'
import type { StreetLook } from '../src/look'
import type { Tier } from '../src/look'
import { MARGIN } from '../src/visual/cull'
import {
  clumpRadius, clumpTriangles, clumpsPerTree, crownGeometry, crownReach, lampReach, lawnCorner, leafTint, leafTints, treeParts, treeSeed, treeShape,
  treeShapes, trunkTriangles,
} from '../src/visual/trees'

it('tree seeds come from the route seed and the place: the same tree every time, another route or place another tree', () => {
  expect(treeSeed(7, 8, 123)).toBe(treeSeed(7, 8, 123))
  expect(treeParts(treeSeed(7, 8, 123), 1.05)).toEqual(treeParts(treeSeed(7, 8, 123), 1.05))
  expect(treeSeed(8, 8, 123)).not.toBe(treeSeed(7, 8, 123))
  expect(treeSeed(7, -8, 123)).not.toBe(treeSeed(7, 8, 123))
  expect(treeSeed(7, 8, 135)).not.toBe(treeSeed(7, 8, 123))
})

it('trees spread over four silhouettes and four leaf tints, with trunk, size and lean spread; neighbours in a row differ', () => {
  const shapes = new Map<string, number>(),
    tints = new Set<number>(),
    trunks = new Set<number>(),
    thick = new Set<number>(),
    leans = new Set<number>()
  let alike = 0,
    rows = 0
  for (let seed = 1; seed <= 6; seed++)
    for (const e of [-1, 1]) {
      let last: readonly [string, number, number, number] | undefined,
        before: number | undefined
      for (let d = 3; d < 20 * length; d += 12) {
        const s = treeSeed(seed, e * 8, d, before),
          parts = treeParts(s),
          trunk = parts[0],
          crown = parts.filter((p) => p.crown)
        shapes.set(treeShape(s), (shapes.get(treeShape(s)) ?? 0) + 1)
        tints.add(leafTint(s))
        trunks.add(Math.round(trunk.h * 20))
        thick.add(Math.round(trunk.w * 100))
        leans.add(Math.round(trunk.tilt * 100))
        // Neighbours in a row never share both silhouette and leaf tint.
        const look = [treeShape(s), leafTint(s), Math.max(...crown.map((p) => p.y)), trunk.tilt] as const
        if (last && look[0] === last[0] && look[1] === last[1]) alike++
        last = look
        before = s
        rows++
      }
    }
  expect([...shapes.keys()].sort()).toEqual([...treeShapes].sort())
  for (const n of shapes.values()) expect(n / rows).toBeGreaterThan(0.1)
  expect(tints.size).toBe(leafTints.length)
  expect(trunks.size).toBeGreaterThan(10)
  expect(thick.size).toBeGreaterThan(8)
  expect(leans.size).toBeGreaterThan(12)
  expect(alike).toBe(0)
})

it('every tree is a two-piece trunk and four clumps, and its crown keeps within its reach of the trunk (off the path)', () => {
  for (let seed = 0; seed < 400; seed++) {
    const s = treeSeed(3, 8, seed * 12),
      scale = 0.85 + (seed % 4) * 0.1,
      parts = treeParts(s, scale)
    expect(parts.filter((p) => !p.crown)).toHaveLength(2)
    expect(parts.filter((p) => p.crown)).toHaveLength(clumpsPerTree)
    for (const p of parts) {
      expect(p.y).toBeGreaterThan(0)
      if (!p.crown) continue
      // Farthest leaf from the trunk's foot, across or along the path.
      const reach = Math.hypot(p.x, p.d) + clumpRadius * Math.max(p.w, p.l)
      expect(reach).toBeLessThanOrEqual(crownReach * scale)
      // Lowest leaves stay above head height.
      expect(p.y - clumpRadius * p.h).toBeGreaterThan(2)
    }
  }
})

it('a clump is 60 triangles inside the bounding sphere the instance culling uses, with the cull margin to spare', () => {
  const g = crownGeometry()
  expect(g.getIndex()!.count / 3).toBe(clumpTriangles)
  const p = g.getAttribute('position')
  let far = 0
  for (let i = 0; i < p.count; i++) far = Math.max(far, new T.Vector3().fromBufferAttribute(p, i).length())
  const sphere = g.boundingSphere!
  // The culling grows this sphere (scaled per instance) by MARGIN metres; the crown has no vertex motion, so it
  // needs none of it: every corner is inside the sphere itself.
  for (let i = 0; i < p.count; i++) expect(new T.Vector3().fromBufferAttribute(p, i).distanceTo(sphere.center)).toBeLessThanOrEqual(sphere.radius + 1e-6)
  expect(sphere.radius).toBeLessThanOrEqual(clumpRadius)
  expect(far).toBeLessThanOrEqual(clumpRadius)
  expect(MARGIN).toBeGreaterThan(0)
  // Every face points out (none lost to back-face culling).
  const idx = g.getIndex()!
  for (let i = 0; i < idx.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => new T.Vector3().fromBufferAttribute(p, idx.getX(i + k)))
    const n = new T.Vector3().subVectors(b, a).cross(new T.Vector3().subVectors(c, a))
    expect(n.dot(a.clone().add(b).add(c))).toBeGreaterThan(0)
  }
})

/** Crown clumps, trunk-and-pole rods and their triangles in a park section built on a tier (stand-in photo maps). */
function park(tier: Tier) {
  const r = new Route(5, current)
  r.typeAt = (i: number) => segments.get(i === 4 ? 'park' : 'street')
  const scene = new T.Scene(),
    map = new T.Texture()
  const look = { asphalt: map, paving: map, facades: map, detail: () => Promise.resolve(map) } as unknown as StreetLook
  const city = scenery(scene, r, tier, tier === 'lite' ? undefined : look)
  const z = 4 * length + 30
  r.focus(z)
  city.rebuild(z)
  const crowns = scene.children.find((m): m is T.InstancedMesh => m instanceof T.InstancedMesh && !!m.geometry.getAttribute('crownLamp'))
  const out = { clumps: crowns?.count ?? 0, per: crowns ? crowns.geometry.getIndex()!.count / 3 : 0, lit: 0 }
  const lamp = crowns?.geometry.getAttribute('crownLamp')
  for (let i = 0; i < out.clumps; i++) if (lamp!.getW(i) > 0) out.lit++
  city.dispose()
  return out
}

it('medium and max draw the same trees (a two-piece trunk and 4 x 60-triangle clumps each); lite keeps its boxes', () => {
  const max = park('max'),
    medium = park('medium')
  expect(max.per).toBe(clumpTriangles)
  expect(medium).toEqual(max)
  expect(max.clumps % clumpsPerTree).toBe(0)
  expect(clumpsPerTree * clumpTriangles + trunkTriangles).toBe(276)
  // Some clumps by the lamps take their light at night, most do not.
  expect(max.lit).toBeGreaterThan(4)
  expect(max.lit).toBeLessThan(max.clumps / 2)
  expect(park('lite').clumps).toBe(0)
})

it('the lawn is worn along the alley and round the benches, shaded under the crowns, and plain elsewhere', () => {
  const wear = ([, g, b]: number[]) => (g - b) / g / 0.4
  const trees = [[17, 50, 2.7]] as const,
    benches = [[6.5, 36]] as const
  expect(wear(lawnCorner(5.72, 10, trees, benches))).toBeGreaterThan(0.7)
  expect(wear(lawnCorner(6.5, 36, trees, benches))).toBeCloseTo(1, 5)
  expect(wear(lawnCorner(9, 10, trees, benches))).toBe(0)
  expect(lawnCorner(17, 50, trees, benches)[1]).toBeLessThan(0.75)
  expect(lawnCorner(25, 10, trees, benches)).toEqual([1, 1, 1])
  expect(lampReach(1)).toBe(1)
  expect(lampReach(4)).toBeGreaterThan(lampReach(5))
  expect(lampReach(7.5)).toBe(0)
})
