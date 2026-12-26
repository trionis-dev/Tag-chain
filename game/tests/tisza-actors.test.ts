import { expect, it } from 'vitest'
import * as T from 'three'
import { boat, riverActor } from '../src/cities/tisza-actors'
import { actor } from '../src/simulation'
import { config } from '../src/config'

it('keeps the signature cap, lenses and moustache on the same head throughout a crawl', () => {
  const { root, slots, update } = riverActor('runner')
  const state = actor(14)
  const face = slots.head.children[0] as T.Mesh
  const colors = face.geometry.getAttribute('color')
  const tints = new Set<number>()
  for (let i = 0; i < colors.count; i++) tints.add(new T.Color().fromBufferAttribute(colors, i).getHex())
  for (const tint of [0xff2284, 0x396679, 0x251d1c]) expect(tints.has(tint)).toBe(true)
  let left = false, right = false
  for (let tick = 0; tick < 60; tick++) {
    update(state, tick * 0.23, 1)
    root.updateMatrixWorld()
    const head = new T.Box3().setFromObject(slots.head)
    expect(head.min.y).toBeGreaterThan(0)
    expect(slots.head.children[0]).toBe(face)
    const kick = slots.feet[0].rotation.x - slots.feet[1].rotation.x
    if (kick < -0.3) left = true
    if (kick > 0.3) right = true
  }
  expect(left && right).toBe(true)
  expect(state).toEqual(actor(14))
})

it('keeps the hull afloat inside one lane and seats the chaser above it', () => {
  const hull = new T.Box3().setFromObject(boat())
  expect(hull.min.y).toBeLessThan(0)
  expect(hull.max.y).toBeGreaterThan(0)
  expect(hull.max.x - hull.min.x).toBeLessThan(config.lane)
  const chaser = riverActor('chaser')
  const state = actor(0)
  for (const grab of [0, 1]) {
    chaser.update(state, Math.PI, 1, null, grab)
    chaser.root.updateMatrixWorld()
    expect(new T.Box3().setFromObject(chaser.slots.head).min.y).toBeGreaterThan(hull.max.y)
  }
  expect(state).toEqual(actor(0))
})
