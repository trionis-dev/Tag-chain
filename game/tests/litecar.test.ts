import { expect, it } from 'vitest'
import * as T from 'three'
import { crowd, kerbLimit } from '../src/crowd'
import { Route, length, solid26 } from '../src/routes'
import { kerbCars } from '../src/scenery'
import { blocker, cars } from '../src/visual/fleet'
import { liteCarGeometry, liteCarMaterial, liteNominal, liteSizes } from '../src/visual/litecar'


it('lite car: one shared low-poly body in flat colours, no texture, every face turned outwards', () => {
  const g = liteCarGeometry()
  const pos = g.getAttribute('position'),
    col = g.getAttribute('color')
  expect(g.index).toBeNull()
  expect(pos.count / 3).toBeLessThanOrEqual(100)
  const m = liteCarMaterial()
  expect(m.map).toBeNull()
  expect(m.vertexColors).toBe(true)
  // Unit size: an instance's scale is its length, width and height in metres; wheels on the ground.
  g.computeBoundingBox()
  const box = g.boundingBox!
  expect(box.max.y - box.min.y).toBeCloseTo(1, 2)
  expect(box.min.y).toBeCloseTo(0, 5)
  expect(box.max.z - box.min.z).toBeLessThan(1.01)
  expect(box.max.x - box.min.x).toBeLessThan(1.06)
  let paint = 0
  for (let i = 0; i < col.count; i++) if (col.getX(i) === 1 && col.getY(i) === 1 && col.getZ(i) === 1) paint++
  expect(paint / col.count).toBeGreaterThan(0.1)
  // Head lamps at the front (-z), like the fleet model.
  const s = new T.Vector3(liteNominal.width, liteNominal.height, liteNominal.length)
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3()
  let inward = 0
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i).multiply(s)
    b.fromBufferAttribute(pos, i + 1).multiply(s)
    c.fromBufferAttribute(pos, i + 2).multiply(s)
    const n = b.clone().sub(a).cross(c.clone().sub(a))
    const mid = a.clone().add(b).add(c).divideScalar(3)
    const wheel = Math.abs(mid.x) > 0.5 && mid.y < 0.62 && Math.abs(Math.abs(mid.z) - 0.95) < 0.4
    const from = wheel ? new T.Vector3(Math.sign(mid.x) * 0.67, 0.3, Math.sign(mid.z) * 0.95) : new T.Vector3(0, mid.y > 0.86 ? 1.1 : 0.55, mid.y > 0.86 ? 0.45 : 0)
    if (n.dot(mid.sub(from)) <= 0) inward++
  }
  expect(inward).toBe(0)
})

it('lite draws its cars with the shared body in one instanced batch, kerb cars capped, and no fleet', () => {
  const route = new Route(3, 'city-4')
  let i = 1
  while (route.typeAt(i).id !== 'street' || !kerbCars((route.focus(i * length), route.at(i))).length) i++
  const scene = new T.Scene()
  const draw = crowd(scene, route, false, undefined, undefined, undefined, 'lite')
  const z = i * length + 4
  route.focus(z)
  draw(z, 0, 100, { x: 1e4, z: 1e4 })
  const autos = scene.children.filter((n) => n instanceof T.InstancedMesh && (n.material as T.Material).customProgramCacheKey() === 'lite-car') as T.InstancedMesh[]
  expect(autos.length).toBe(1)
  expect(autos[0].count).toBeGreaterThan(0)
  expect(autos[0].count).toBeLessThanOrEqual(kerbLimit)
  expect(autos[0].visible).toBe(true)
})

it('every car that can collide is drawn as long and as wide as the footprint it collides with, on every tier', () => {
  const { length, width } = solid26.car
  expect([blocker.length, blocker.width]).toEqual([length, width])
  expect([liteSizes.blocker.length, liteSizes.blocker.width]).toEqual([length, width])
  // Kerb and road cars never collide; the blocker is the shortest type.
  expect(Math.min(...cars.all().map((t) => t.length))).toBe(blocker.length)
})
