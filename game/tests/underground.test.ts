import { expect, it, vi } from 'vitest'
import * as T from 'three'
import { Route, current, length, segments, sets, undergroundWeights } from '../src/routes'
import { ceilingAt, ground, placeAt, places, stairs, underground } from '../src/places'
import { frame } from '../src/path'
import { scenery } from '../src/scenery'
import { strings } from '../src/strings'
import { daylight, streetTiles, tileLights } from '../src/visual/tiles'
import { undergroundFixtures, undergroundKinds } from '../src/visual/underground'

const kinds = ['arcade', 'underpass-turn', 'concourse']
/** A course of the current set whose section `from` (and every second one after it) is an underground variant, with streets around them. */
function course(list: string[], from = 4, seed = 3) {
  const r = new Route(seed, current)
  const own = Route.prototype.typeAt
  r.typeAt = function (this: Route, i: number) {
    const k = i - from
    if (k < -1 || k >= 2 * list.length) return own.call(this, i)
    return segments.get(k >= 0 && k % 2 === 0 ? list[k / 2] : 'street')
  }
  return r
}
/** Lite scenery of the course built for distance z: its meshes and its box props. */
function built(r: Route, z: number) {
  const scene = new T.Scene()
  const city = scenery(scene, r, 'lite')
  r.focus(z)
  city.rebuild(z)
  const meshes: T.Mesh[] = []
  let props: T.InstancedMesh | undefined
  scene.traverse((n) => {
    if (n instanceof T.InstancedMesh) props ??= n
    else if (n instanceof T.Mesh) meshes.push(n)
  })
  return { meshes, props: props! }
}

it('registers three underground variants, each with a place, a tunnel light and a sign, in city-6 and city-7 only', () => {
  expect(undergroundKinds).toEqual(kinds)
  for (const id of kinds) {
    const type = segments.get(id)
    expect(type.bend).toBe(id === 'underpass-turn')
    expect(type.cars).toBe(false)
    expect(type.width).toBeGreaterThanOrEqual(1.8)
    expect(type.crowd).toBeLessThan(5)
    const p = places.get(id)
    expect(underground(p)).toBe(true)
    expect(p.sky).toBe(0)
    expect(p.eye).toBeLessThan(p.ceiling - 0.4)
    // The hall's ceiling stays below the street level over it.
    expect(p.floor + p.ceiling).toBeLessThanOrEqual(0.15)
    expect(tileLights.get(id).mode).toBe('tunnel')
    for (const lang of ['uk', 'en'] as const) {
      const signs: Record<string, string> = strings[lang].signs
      for (const key of id === 'underpass-turn' ? ['underpass-left', 'underpass-right'] : [id]) expect(signs[key]).toBeTruthy()
    }
    expect(undergroundWeights[id]).toBeGreaterThan(0)
  }
  // city-1 to city-5 never draw them; city-6, city-7, city-8 (city-7's data, by stage) and city-9 (city-8's data) draw
  // them with the suggested weights.
  for (const set of sets.all())
    for (const id of kinds)
      expect(set.weights[id]).toBe(['city-6', 'city-7', 'city-8', 'city-9', 'city-10', 'city-11', 'city-12', 'city-13', 'city-14', 'city-15', 'city-16', 'city-17', 'city-18', 'city-19', 'city-20', 'city-21', 'city-22', 'city-23', 'city-24', 'city-25', 'city-26', 'city-27'].includes(set.id) ? undergroundWeights[id] : undefined)
  for (const set of ['city-1', 'city-2', 'city-3', 'city-4', 'city-5'])
    for (let seed = 0; seed < 20; seed++) {
      const r = new Route(seed, set)
      for (let i = 0; i < 200; i++) expect(kinds).not.toContain(r.typeAt(i).id)
    }
  // Each variant differs from the underpass in its cross-section or its light.
  const u = places.get('underpass')
  for (const id of kinds) {
    const p = places.get(id)
    expect([p.walls[0] !== u.walls[0], p.ceiling !== u.ceiling, p.light !== u.light, p.fog[1] !== u.fog[1], segments.get(id).bend].filter(Boolean).length).toBeGreaterThanOrEqual(2)
  }
})

it('takes ground and camera down the stairs into each variant and keeps the camera under its ceiling', () => {
  const r = course(kinds)
  for (const [k, id] of kinds.entries()) {
    const start = (4 + 2 * k) * length,
      p = places.get(id)
    expect(r.typeAt(4 + 2 * k).id).toBe(id)
    expect(ground(r, start + 0.5)).toBeGreaterThan(-0.6)
    expect(ground(r, start + stairs)).toBeCloseTo(p.floor, 6)
    expect(ground(r, start + 54)).toBeCloseTo(p.floor, 6)
    for (let l = stairs; l <= length - stairs; l += 2) expect(ground(r, start + l) + placeAt(r, start + l).eye).toBeLessThan(ceilingAt(r, start + l))
    expect(placeAt(r, start + 54).light).toBeCloseTo(p.light, 6)
    expect(placeAt(r, start + 1).light).toBeGreaterThan(0.85)
  }
})

it('keeps every column, stall, booth and bench out of the lanes and off the walkers', () => {
  for (const id of kinds) {
    const lanes = 1.5 * segments.get(id).width,
      p = places.get(id)
    for (let index = 0; index < 12; index++)
      for (const f of undergroundFixtures(id, index)) {
        const inner = Math.abs(f.x) - f.w / 2,
          outer = Math.abs(f.x) + f.w / 2
        expect(inner, id + ' ' + f.kind).toBeGreaterThan(lanes + 0.3)
        expect(outer).toBeLessThanOrEqual(p.walls[0] + 1e-9)
        // Side walkers and the jogging walker (0.7 m inside a far walking line) pass clear of it.
        for (const walk of [p.walk[0], p.walk[0] > 5 ? p.walk[0] - 0.7 : p.walk[0]]) expect(walk + 0.3 < inner || walk - 0.3 > outer).toBe(true)
        expect(f.d - f.l / 2).toBeGreaterThan(stairs)
        expect(f.d + f.l / 2).toBeLessThan(length - stairs)
      }
  }
  expect(undergroundFixtures('arcade', 0).filter((f) => f.kind === 'column').length).toBeGreaterThan(10)
  expect(undergroundFixtures('concourse', 0).filter((f) => f.kind === 'column').length).toBeGreaterThan(10)
  // The built lite scenery: nothing at body height stands over a lane between the stairs (straight variants).
  const r = course(['arcade', 'concourse'])
  for (const [k, id] of ['arcade', 'concourse'].entries()) {
    const i = 4 + 2 * k,
      start = i * length,
      z = start + 54,
      floor = places.get(id).floor,
      lanes = 1.5 * segments.get(id).width
    const { meshes, props } = built(r, z)
    const path = frame(r, z)
    expect(path(1, start + 60)).toEqual({ x: 1, z: -(start + 60), yaw: 0 })
    const inside = (wz: number) => -wz > start + stairs + 0.01 && -wz < start + length - stairs - 0.01
    const m = new T.Matrix4(),
      at = new T.Vector3(),
      size = new T.Vector3(),
      q = new T.Quaternion()
    let standing = 0
    for (let n = 0; n < props.count; n++) {
      props.getMatrixAt(n, m)
      m.decompose(at, q, size)
      if (!inside(at.z) || at.y - size.y / 2 > floor + 2 || at.y + size.y / 2 < floor + 0.05) continue
      standing++
      expect(Math.abs(at.x) - size.x / 2).toBeGreaterThan(lanes + 0.3)
    }
    expect(standing).toBeGreaterThan(20)
    for (const mesh of meshes) {
      const pos = mesh.geometry.getAttribute('position')
      for (let v = 0; v < pos.count; v++) {
        const x = pos.getX(v),
          y = pos.getY(v),
          wz = pos.getZ(v)
        if (inside(wz) && y > floor + 0.05 && y < floor + 2) expect(Math.abs(x), id).toBeGreaterThan(lanes + 0.3)
      }
    }
  }
})

it('underpass-turn: the tunnel walls follow the bend piece to piece with no gap, and the exit is hidden at the entry', () => {
  for (const seed of [3, 4, 5, 8]) {
    const r = course(['underpass-turn'], 4, seed),
      start = 4 * length,
      z = start + 54,
      p = places.get('underpass-turn'),
      w = p.walls[0]
    r.focus(z)
    expect(r.at(4).turn).not.toBe(0)
    const { meshes } = built(r, z)
    // Lower tiled band of both walls: vertical quads from the floor to 1.4 m.
    const ends = new Map<string, number>()
    let pieces = 0
    for (const mesh of meshes) {
      const pos = mesh.geometry.getAttribute('position')
      for (let v = 0; v + 3 < pos.count; v += 4) {
        const ys = [0, 1, 2, 3].map((k) => pos.getY(v + k))
        if (Math.abs(ys[0] - p.floor) > 1e-6 || Math.abs(ys[1] - p.floor) > 1e-6 || Math.abs(ys[2] - p.floor - 1.4) > 1e-6) continue
        pieces++
        for (const k of [0, 1]) {
          const key = pos.getX(v + k).toFixed(5) + ',' + pos.getZ(v + k).toFixed(5)
          ends.set(key, (ends.get(key) ?? 0) + 1)
        }
      }
    }
    expect(pieces).toBe(2 * Math.ceil((length - 2 * stairs) / 3))
    // Every joint is shared by two pieces: only the four ends at the stairs are single.
    expect([...ends.values()].filter((n) => n === 1).length).toBe(4)
    expect([...ends.values()].every((n) => n <= 2)).toBe(true)
    // The bend turns the hall through 90 degrees; a straight sight line from the foot of the stairs down to the
    // foot of the stairs up leaves the tunnel through its wall.
    const path = frame(r, z)
    expect(Math.abs(path(0, start + length - stairs).yaw - path(0, start + stairs).yaw)).toBeCloseTo(Math.PI / 2, 6)
    const a = path(0, start + stairs + 1),
      b = path(0, start + length - stairs)
    let farthest = 0
    for (let t = 0; t <= 1; t += 0.05) {
      const x = a.x + (b.x - a.x) * t,
        wz = a.z + (b.z - a.z) * t
      let near = Infinity
      for (let d = start + stairs; d <= start + length - stairs; d += 0.25) {
        const c = path(0, d)
        near = Math.min(near, Math.hypot(c.x - x, c.z - wz))
      }
      farthest = Math.max(farthest, near)
    }
    expect(farthest).toBeGreaterThan(3 * w)
  }
})

it('bakes a tunnel tile for each variant, the bend one along its arc, with lamp pools and lit patches', async () => {
  const render = vi.fn()
  const renderer = {
    initRenderTarget() {},
    compileAsync: async () => {},
    getRenderTarget: () => null,
    setRenderTarget: vi.fn(),
    render,
  }
  const tiles = streetTiles(renderer as unknown as T.WebGLRenderer)
  await tiles.warm(new T.Scene(), new T.Camera())
  for (const [i, kind] of kinds.entries()) {
    tiles.section(i, kind, 0, -108 * i, 0, kind === 'underpass-turn' ? 1 : 0)
    tiles.pool(0, 108 * i + 20, 3, 0.95)
    tiles.patch(-3, 108 * i + 30, 3, 108 * i + 33, 0.6)
    tiles.advance(i, false)
    expect(render).toHaveBeenCalledTimes(i + 1)
    const [bake] = render.mock.calls[i] as [T.Scene]
    const drawn = bake.children.filter((m) => m.visible).map((m) => (m as T.Mesh).geometry.drawRange.count)
    // Base and light layers: the stairs' daylight, the pool and the patch.
    expect(drawn.length).toBe(2)
    expect(drawn[1]).toBeGreaterThanOrEqual(24 + 72 + 6)
    tiles.advance(i, false)
    expect(tiles.weights.getComponent(i)).toBeGreaterThan(0)
  }
  tiles.dispose()
})
it('no daylight inside an underground hall: past the foot of the stairs every lamp pool and lit patch stays under the daylight value', () => {
  const r = course(kinds)
  const city = scenery(new T.Scene(), r, 'medium')
  const lights: { d0: number; d1: number; v: number }[] = []
  const none = () => {}
  city.illuminate({
    attach: none, section: none, roof: none, across: none, canopy: none, advance: none,
    pool: (_x: number, d: number, rr: number, v = 0.6) => lights.push({ d0: d - rr * 1.2, d1: d + rr * 1.2, v }),
    patch: (_x0: number, d0: number, _x1: number, d1: number, v0: number, v1 = v0) => {
      lights.push({ d0, d1: d0, v: v0 })
      lights.push({ d0: d1, d1, v: v1 })
    },
  } as unknown as Parameters<typeof city.illuminate>[0])
  let inside = 0
  for (const [k, kind] of kinds.entries()) {
    const start = (4 + 2 * k) * length
    lights.length = 0
    r.focus(start + 50)
    city.rebuild(start + 50)
    for (const l of lights) {
      // The hall from 3 m past the foot of the stairs down to 3 m before the foot of the stairs up.
      if (l.d1 < start + stairs + 3 || l.d0 > start + length - stairs - 3) continue
      inside++
      expect(l.v, `${kind} light at ${(l.d0 - start).toFixed(1)} m`).toBeLessThan(daylight)
    }
  }
  expect(inside).toBeGreaterThan(20)
})
