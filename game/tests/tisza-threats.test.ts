import { expect, it } from 'vitest'
import * as T from 'three'
import { content } from '../src/content'
import { offset } from '../src/footprint'
import { current, Route } from '../src/routes'
import { oarAngle, riverLane, riverThreats } from '../src/cities/tisza-threats'

it('winds the blade up several metres ahead, then strikes through the waterline', () => {
  expect(oarAngle(21, 0)).toBeGreaterThan(1)
  expect(oarAngle(21, -1)).toBeLessThan(0.2)
  expect(oarAngle(11, 0)).toBeLessThan(0.2)
  expect(oarAngle(4, 0)).toEqual(oarAngle(11, 0))
  expect(oarAngle(0.3, 0)).toBeGreaterThan(Math.PI / 2)
})

it('matches the collision centre during lane changes, waiting and open intervals', () => {
  for (const item of [
    { lane: -1, z: 32, obstacle: content.obstacles.get('navy'), enter: 10, moves: [{ tick: 20, lane: 0 }], strike: 45 },
    { lane: 0, z: 55, obstacle: content.obstacles.get('scooter'), ride: 7 },
  ]) {
    for (let tick = 0; tick < 220; tick++)
      expect(riverLane(item, tick)).toEqual(offset(item, tick, 0, 1))
  }
})

it('places a duck and a moving rower without mutating their course or growing the batches', () => {
  const route = new Route(123, current)
  const items = route.at(0).items
  items.splice(0, items.length,
    { z: 11, lane: 1, obstacle: content.obstacles.get('navy'), moves: [{ tick: 20, lane: 0 }] },
    { z: 15, lane: -1, obstacle: content.obstacles.get('cap') })
  const before = JSON.stringify(items)
  const scene = new T.Scene()
  const draw = riverThreats(scene, route, false)
  const shapes = scene.children[1] as T.InstancedMesh
  const p = new T.Matrix4()
  draw(0, 0, 0, { x: 0, z: 6 })
  shapes.getMatrixAt(0, p)
  expect(p.elements[12]).toBeGreaterThan(0)
  expect(shapes.count).toBeGreaterThan(10)
  draw(0, 0, 30, { x: 0, z: 6 })
  shapes.getMatrixAt(0, p)
  expect(p.elements[12]).toBeCloseTo(0)
  expect(scene.children).toHaveLength(4)
  expect(JSON.stringify(items)).toEqual(before)
})
