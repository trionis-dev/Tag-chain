// Triangle load ladder of the look-dev slice (?lookdev&load=<triangles>): the plan of added vehicles.
import { expect, it } from 'vitest'
import * as T from 'three'
import { addLoad, loadParam, loadSlots, planLoad, ratioParam, slowFrames } from '../src/visual/load'

it('adds nothing without a load parameter, or for a load at or under the scene itself', () => {
  expect(loadParam(new URLSearchParams('lookdev&tier=medium&view=run'))).toBeUndefined()
  expect(loadParam(new URLSearchParams('lookdev&load=abc'))).toBeUndefined()
  expect(loadParam(new URLSearchParams('lookdev&load=0'))).toBeUndefined()
  expect(loadParam(new URLSearchParams('lookdev&load=90000'))).toBe(90000)
  expect(planLoad(40000, 41370, 1364, 1310, 104)).toEqual({ sedans: 0, vans: 0, added: 0, total: 41370 })
  const scene = new T.Scene()
  addLoad(scene, planLoad(0, 41370, 1364, 1310, 104), [], { meshes: [], triangles: 1364 }, { meshes: [], triangles: 1310 })
  expect(scene.children).toHaveLength(0)
})

it('plans vehicles to within 5% of the requested triangles on every tier, with a mix of sedans and vans', () => {
  // Per-vehicle triangles of lite, medium and max (body plus see-through layer on max) and slice bases.
  const tiers = [
    { base: 9503, sedan: 612, van: 544 },
    { base: 41370, sedan: 1364, van: 1310 },
    { base: 70036, sedan: 6674, van: 6156 },
  ]
  const slots = loadSlots(100, 113).length
  for (const t of tiers)
    for (const target of [45000, 60000, 90000, 120000, 150000]) {
      const p = planLoad(target, t.base, t.sedan, t.van, slots)
      if (target <= t.base || t.sedan * slots + t.base < target) continue
      expect(p.sedans * t.sedan + p.vans * t.van).toBe(p.added)
      expect(Math.abs(p.total - target) / target, JSON.stringify({ t, target, p, slots })).toBeLessThan(0.05)
      if (p.sedans + p.vans >= 6) expect(p.vans).toBeGreaterThan(0)
      expect(p.sedans + p.vans).toBeLessThanOrEqual(slots)
    }
})

it('places the slots off the runners line and the cross road, spread along the street', () => {
  const d0 = 100,
    zc = 113
  const slots = loadSlots(d0, zc)
  expect(slots.length).toBeGreaterThanOrEqual(100)
  for (const s of slots) {
    expect(Math.abs(s.x)).toBeGreaterThan(2.5)
    if (Math.abs(s.x) < 9) expect(Math.abs(s.d - zc)).toBeGreaterThan(6.2)
  }
  const ds = slots.map((s) => s.d)
  expect(Math.max(...ds) - Math.min(...ds)).toBeGreaterThan(100)
})

it('builds a few instanced meshes holding the planned vehicles', () => {
  const scene = new T.Scene()
  const body = new T.Mesh(new T.BoxGeometry(), new T.MeshStandardMaterial())
  const plan = planLoad(150000, 41370, 1364, 1310, 104)
  const group = addLoad(scene, plan, loadSlots(100, 113), { meshes: [body], triangles: 1364 }, { meshes: [body], triangles: 1310 })
  const inst = group.children as T.InstancedMesh[]
  expect(inst).toHaveLength(2)
  expect(inst[0].count + inst[1].count).toBe(plan.sedans + plan.vans)
})

it('counts slow frames over the last 300 and pins the pixel ratio only when asked', () => {
  const slow = slowFrames(300, 20)
  for (let i = 0; i < 300; i++) slow.frame(i < 10 ? 30 : 16)
  expect(slow.count).toBe(10)
  for (let i = 0; i < 10; i++) slow.frame(16)
  expect(slow.count).toBe(0)
  expect(ratioParam(new URLSearchParams('lookdev'), 3)).toBeUndefined()
  expect(ratioParam(new URLSearchParams('ratio=1.25'), 3)).toBe(1.25)
  expect(ratioParam(new URLSearchParams('ratio=4'), 2)).toBe(2)
})
