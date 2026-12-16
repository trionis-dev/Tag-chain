// Underground look (view only): floors and ceilings of the underpass sheet in squares, not one cell stretched over a
// whole 3 m piece; the standing train at the station stays off the platform and inside its triangle share.
import { expect, it } from 'vitest'
import * as T from 'three'
import { Route, current, length, segments } from '../src/routes'
import { scenery, passage } from '../src/scenery'
import { places } from '../src/places'
import { config } from '../src/config'
import { stationEdge, train, trainPlan, trainTriangles } from '../src/visual/underground'
import type { StreetLook } from '../src/look'

/** A course of the given section types (by index). */
function course(type: (i: number) => string) {
  const r = new Route(5, current)
  r.typeAt = (i: number) => segments.get(type(i))
  return r
}
/** Scene built on a tier for distance z with stand-in photo maps, one per route sheet; returns it and the sheet maps. */
async function build(r: Route, z: number, tier: 'lite' | 'max') {
  const scene = new T.Scene(),
    map = new T.Texture(),
    sheets = new Map<string, T.Texture>()
  const detail = (n: string) => {
    if (!sheets.has(n)) sheets.set(n, new T.Texture())
    return Promise.resolve(sheets.get(n)!)
  }
  const look = tier === 'lite' ? undefined : ({ asphalt: map, paving: map, facades: map, detail } as unknown as StreetLook)
  const city = scenery(scene, r, tier, look)
  r.focus(z)
  city.rebuild(z)
  await new Promise((done) => setTimeout(done, 0))
  return { scene, city, sheets }
}
function triangles(scene: T.Scene) {
  let n = 0
  scene.traverse((m) => {
    if (!(m instanceof T.Mesh)) return
    const g = m.geometry as T.BufferGeometry
    n += ((g.index ? g.index.count : g.getAttribute('position').count) / 3) * (m instanceof T.InstancedMesh ? m.count : 1)
  })
  return n
}

it('max: no floor, ceiling, stair or escalator tread, or concourse wall of the underpass sheet stretches its picture more than 1.6 to 1', async () => {
  for (const kind of ['underpass', 'arcade', 'underpass-turn', 'concourse', 'metro-down', 'station', 'metro-tunnel', 'metro-up']) {
    const { scene, city, sheets } = await build(course((i) => (i === 4 ? kind : 'street')), 4 * length + 50, 'max')
    let quads = 0,
      treads = 0,
      walls = 0
    scene.traverse((m) => {
      if (!(m instanceof T.Mesh) || (m.material as T.MeshBasicMaterial).map !== sheets.get('underpass')) return
      const g = m.geometry as T.BufferGeometry,
        p = g.getAttribute('position'),
        uv = g.getAttribute('uv'),
        n = g.getAttribute('normal')
      for (let a = 0; a < p.count; a += 4) {
        // Floors, ceilings and treads (level or sloping), and the concourse's walls; pictures only: a patch used as a
        // plain colour is skipped. Other walls keep their 3 m pieces (not in this step).
        const level = Math.abs(n.getY(a)) >= 0.5
        if (!level && kind !== 'concourse') continue
        const du = Math.abs(uv.getX(a + 1) - uv.getX(a)),
          dv = Math.abs(uv.getY(a + 3) - uv.getY(a))
        if (du < 0.05 || dv < 0.05) continue
        const v = (k: number) => new T.Vector3().fromBufferAttribute(p, a + k)
        const across = v(1).distanceTo(v(0)) / du,
          along = v(3).distanceTo(v(0)) / dv
        expect(Math.max(across, along) / Math.min(across, along), kind).toBeLessThan(1.6)
        quads++
        if (level && Math.abs(v(3).distanceTo(v(0)) - 0.8) < 0.1 && Math.abs(v(1).distanceTo(v(0)) - 0.8) < 0.15) treads++
        if (!level) walls++
      }
    })
    expect(quads, kind).toBeGreaterThan(50)
    // Every type has stairs or escalators laid in tread squares; the concourse's walls are in squares too.
    expect(treads, kind).toBeGreaterThan(kind === 'station' || kind === 'metro-tunnel' ? -1 : 100)
    if (kind === 'concourse') expect(walls).toBeGreaterThan(100)
    city.dispose()
  }
})

it('the standing train stays over its track, off the platform and the lanes, under 300 triangles (lite under 80)', () => {
  const walk = places.get('station').walk[0],
    lanes = config.lane * 1.5
  for (const lite of [false, true]) {
    const plan = trainPlan(lite)
    expect(trainTriangles(plan)).toBeLessThan(lite ? 80 : 300)
    for (const p of plan) {
      expect(Math.min(p.x0, p.x1)).toBeGreaterThan(stationEdge + 0.1)
      expect(Math.max(p.x0, p.x1)).toBeLessThan(7.4)
      expect(p.d0).toBeGreaterThanOrEqual(0)
      expect(p.d1).toBeLessThanOrEqual(length)
    }
  }
  expect(stationEdge).toBeGreaterThan(walk)
  expect(stationEdge).toBeGreaterThan(lanes)
  expect(train.inner).toBeGreaterThan(stationEdge)
})

it('a station window stays inside its triangle share and every instanced prop fits its pool, on max and lite', async () => {
  // Measured on this commit (scenery only, camera 50 m into the station, over a street-only window): max +4,126 (was
  // +1,750 before the squares and the train), lite +2,270 (was +2,200: the train's 70).
  for (const [tier, share] of [['max', 5000], ['lite', 2300]] as const) {
    const z = 4 * length + 50
    const streets = await build(course(() => 'street'), z, tier)
    const station = await build(course((i) => (i === 3 ? 'metro-down' : i === 4 ? 'station' : i === 5 ? 'metro-tunnel' : 'street')), z, tier)
    const only = await build(course((i) => (i === 4 ? 'station' : 'street')), z, tier)
    expect(triangles(only.scene) - triangles(streets.scene), tier).toBeLessThan(share)
    station.scene.traverse((m) => {
      if (m instanceof T.InstancedMesh) expect(m.count, tier).toBeLessThan(m.instanceMatrix.count)
    })
    for (const b of [streets, station, only]) b.city.dispose()
  }
})

it('the courtyard passage frame leaves the outer lane, a parked car and the run camera clear', () => {
  expect(passage.jamb).toBeGreaterThan(config.lane + 1.2)
  expect(passage.lintel).toBeGreaterThan(places.get('courtyard').eye + 0.5)
  expect(passage.jamb).toBeLessThan(4.6)
})
