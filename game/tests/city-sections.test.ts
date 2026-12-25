// Sections only one city has (docs/city-sections/README.md): Kyiv's bridge and Lviv's narrow streets, in the picture alone.
import { expect, it } from 'vitest'
import * as T from 'three'
import { lviv, streetOf } from '../src/cities/lviv'
import { plainStart } from '../src/cities/restyle'
import type { City } from '../src/city'
import { frame } from '../src/path'
import { ground, placeAt, places } from '../src/places'
import { current, dailySet, length, Route, sets } from '../src/routes'
import { runScenery, scenery, shown } from '../src/scenery'
import { strings } from '../src/strings'
import { lineOf, walkAt } from '../src/visual/joints'

await runScenery()
const cities = [
  { id: 'bridge', town: undefined, from: ['street'] },
  { id: 'lane', town: lviv, from: ['street', 'pavement', 'underpass', 'arcade', 'concourse', 'metro-down', 'station', 'metro-tunnel', 'metro-up'] },
] as { id: string; town?: City; from: string[] }[]
const texture = () => new T.Texture()
const look = { asphalt: texture(), setts: texture(), facades: texture(), paving: texture(), normal: texture(), tiles: texture(), detail: async () => texture() } as never

it('no course has them: every set draws the types it always drew, and a view leaves the course alone', () => {
  for (const set of sets.all())
    for (const { id, town, from } of cities)
      for (let seed = 1; seed <= 3; seed++) {
        const r = new Route(seed, set.id),
          plain = new Route(seed, set.id),
          v = shown(r, town)
        for (let i = 0; i < 150; i++) {
          expect(r.typeAt(i)).toBe(plain.typeAt(i))
          expect(r.typeAt(i).id).not.toBe(id)
          if (v.typeAt(i).id !== id) continue
          expect(from).toContain(r.typeAt(i).id)
          expect(r.van(i)).toBeUndefined()
          expect(v.typeAt(i).bend).toBe(false)
        }
      }
})

it.each(cities)('$id: comes up in the first four minutes of most runs, is named in both languages, and stays off the plain start', ({ id, town }) => {
  let early = 0,
    count = 0
  for (const set of [current, dailySet])
    for (let seed = 1; seed <= 50; seed++) {
      const v = shown(new Route(seed, set), town),
        at = Array.from({ length: 60 }, (_, i) => i).filter((i) => v.typeAt(i).id === id)
      count += at.length
      if (at[0] <= 24) early++
      if (!at.length) continue
      if (id === 'bridge') {
        expect(at[0] * length).toBeGreaterThanOrEqual(plainStart)
        // Never one bridge straight after another.
        at.forEach((i, k) => k && expect(i - at[k - 1]).toBeGreaterThan(1))
      } else for (const i of at) expect(streetOf(i).narrow).toBe(true)
    }
  expect(early).toBeGreaterThan(50)
  expect(count / 100).toBeGreaterThan(2)
  expect(count / 100).toBeLessThan(9)
  for (const lang of ['uk', 'en'] as const) expect((strings[lang].signs as Record<string, string>)[id]).toBeTruthy()
})

/** One place for each neighbour the city's section really has, before and after it. */
function joints(id: string, town?: City) {
  const out = new Map<string, { seed: number; at: number }>()
  for (let seed = 1; seed <= 30; seed++) {
    const v = shown(new Route(seed, current), town)
    for (let i = 1; i < 120; i++) {
      const [a, b] = [v.typeAt(i - 1).id, v.typeAt(i).id]
      if ((a !== id && b !== id) || !lineOf(places.get(a), true) || !lineOf(places.get(b), false)) continue
      if (!out.has(a + ' > ' + b)) out.set(a + ' > ' + b, { seed, at: i })
    }
  }
  return out
}

it.each(cities.flatMap((c) => (['lite', 'medium'] as const).map((tier) => ({ ...c, tier }))))('$id, $tier: no hole at any joint', ({ id, town, tier }) => {
  const from = new T.Vector3(),
    way = new T.Vector3(),
    ray = new T.Raycaster(),
    holes: string[] = [],
    found = joints(id, town)
  // It meets open streets and crossings only (route-transitions.test.ts).
  expect(found.size).toBeGreaterThan(5)
  for (const [key, { seed, at }] of found) {
    const v = shown(new Route(seed, current), town),
      scene = new T.Scene(),
      city = scenery(scene, v, tier, tier === 'lite' ? undefined : look, town)
    for (const back of [60, 24, 8, 3]) {
      const z = at * length - back
      v.focus(z)
      city.rebuild(z)
      scene.updateMatrixWorld(true)
      const path = frame(v, z),
        eye = path(0, z - 5.7),
        meshes: T.Object3D[] = []
      scene.traverse((n) => { if (n instanceof T.Mesh && !(n instanceof T.InstancedMesh)) meshes.push(n) })
      from.set(eye.x, ground(v, z) + placeAt(v, z).eye, eye.z)
      // The road and what lies beside it, 8 to 40 m ahead of the eye: the ground is closed from wall to wall.
      for (const ahead of [8, 12, 20, 40])
        for (let x = -5; x <= 5; x += 0.5) {
          const d = z - 5.7 + ahead,
            p = path(x, d)
          way.set(p.x, ground(v, d) - 0.02, p.z).sub(from).normalize()
          ray.set(from, way)
          if (!ray.intersectObjects(meshes, false).length) holes.push(`${key} ${back} m, ${ahead} m ahead, x ${x}`)
        }
    }
    city.dispose()
  }
  expect(holes).toEqual([])
}, 120000)

it.each(cities)('$id: walkers stay on its footways, across the joints too', ({ id, town }) => {
  for (const { seed, at } of joints(id, town).values()) {
    const v = shown(new Route(seed, current), town)
    v.focus(at * length)
    for (let l = -length; l < length; l += 0.5)
      for (const side of [-1, 1]) {
        const d = at * length + l,
          type = v.typeAt(Math.floor(d / length)).id
        if (type !== id) continue
        const x = Math.abs(walkAt(v, d, side))
        expect(x).toBeLessThan((id === 'bridge' ? 8.4 : places.get(id).walls[0]) - 0.3)
      }
  }
})
