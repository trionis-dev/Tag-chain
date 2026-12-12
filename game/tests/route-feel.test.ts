import { it, expect } from 'vitest'
import { Route, length, sets, segments, ambush, sample, current } from '../src/routes'
import { places, ground, placeAt, ceilingAt, stairs, blendLength } from '../src/places'
import { config as cfg } from '../src/config'
import { pose, type Item } from '../src/world'
import { actor, advance, initial, step } from '../src/simulation'
import { validate } from '../src/recordings'
import { playback } from '../src/playback'
import { content } from '../src/content'
import { looks } from '../src/skins/cast'
import { pixelColors, patchColors, pixelSquares } from '../src/pixel'
import { crossRoads, crossHalf } from '../src/scenery'
import { crossX, vanState } from '../src/crowd'
import city4 from './fixtures/city-4.json'

const types = ['street', 'pavement', 'crossing', 'turn', 'courtyard', 'park', 'underpass']
/** First section of a kind on a course of the given set, with its window focused. */
function find(kind: string, seed = 3, set = 'city-4', from = 1) {
  const r = new Route(seed, set)
  let i = from
  while (i < 600 && r.typeAt(i).id !== kind) i++
  expect(i).toBeLessThan(600)
  r.focus(i * length)
  return { r, i, s: r.at(i) }
}
const arrival = (z: number) => Math.round(((z - cfg.lead) * cfg.hz) / cfg.speed.runner)

it('every type has its own cross-section: ground, walls, sky, ceiling, light, fog or camera differ from the street', () => {
  const street = places.get('street')
  for (const id of types) {
    const p = places.get(id)
    expect(p.eye).toBeGreaterThan(1.5)
    if (p.ceiling) expect(p.eye).toBeLessThan(p.ceiling - 0.4)
    if (id === 'street' || id === 'turn') continue
    const differences = [
      p.level !== street.level || p.floor !== street.floor,
      p.walls[0] !== street.walls[0] || p.walls[1] !== street.walls[1],
      p.ceiling !== street.ceiling,
      p.sky !== street.sky,
      p.light !== street.light,
      p.fog[0] !== street.fog[0] || p.fog[1] !== street.fog[1],
      p.eye !== street.eye,
    ].filter(Boolean).length
    expect(differences, id).toBeGreaterThanOrEqual(id === 'crossing' ? 3 : 4)
  }
  const pavement = places.get('pavement'),
    underpass = places.get('underpass'),
    park = places.get('park'),
    courtyard = places.get('courtyard')
  expect(pavement.level).toBeGreaterThan(0.1)
  expect(pavement.walls[1]).toBeLessThan(street.walls[1])
  expect(pavement.walls[0]).toBeGreaterThan(street.walls[0])
  expect(underpass.floor).toBeLessThanOrEqual(-2.5)
  expect(underpass.walls[0]).toBeLessThan(4)
  expect(underpass.sky).toBe(0)
  expect(underpass.light).toBeLessThan(0.6)
  expect(underpass.fog[1]).toBeLessThan(0.6)
  expect(park.sky).toBe(1)
  expect(park.walls[0]).toBeGreaterThan(20)
  expect(park.fog[1]).toBeGreaterThan(1)
  expect(courtyard.light).toBeLessThan(street.light)
  expect(courtyard.sky).toBeLessThan(street.sky)
})
it('pavement: ground at kerb height with a step at the entry and back down at the exit', () => {
  let checked = 0
  for (let seed = 0; seed < 40; seed++) {
    const { r, i } = find('pavement', seed)
    const start = i * length
    expect(ground(r, start + 0.5)).toBeCloseTo(0.15, 6)
    expect(ground(r, start + 54)).toBeCloseTo(0.15, 6)
    expect(ground(r, start + 0.01)).toBeCloseTo(places.get(r.typeAt(i - 1).id).level, 1)
    const after = places.get(r.typeAt(i + 1).id)
    if (after.level === 0 && r.typeAt(i + 1).id !== 'underpass') {
      expect(ground(r, start + length + 0.01)).toBeGreaterThan(0.12)
      expect(ground(r, start + length + 1)).toBe(0)
      checked++
    }
  }
  expect(checked).toBeGreaterThan(20)
})
it('underpass: stairs take ground and camera down 3 m and up again; the camera stays under the tunnel ceiling', () => {
  for (let seed = 0; seed < 40; seed++) {
    const { r, i } = find('underpass', seed)
    const start = i * length
    const level = (l: number) => ground(r, start + l)
    expect(level(0.5)).toBeGreaterThan(-0.5)
    expect(level(stairs)).toBeCloseTo(-3, 6)
    expect(level(54)).toBeCloseTo(-3, 6)
    expect(level(length - 0.5)).toBeGreaterThan(-0.5)
    for (let l = 0.5; l < stairs; l += 0.5) expect(level(l)).toBeLessThan(level(l - 0.5) + 1e-9)
    for (let l = length - stairs + 0.5; l < length; l += 0.5) expect(level(l)).toBeGreaterThan(level(l - 0.5) - 1e-9)
    for (let l = stairs; l <= length - stairs; l += 2) {
      const d = start + l
      const eye = ground(r, d) + placeAt(r, d).eye
      expect(eye).toBeLessThan(ceilingAt(r, d))
    }
    expect(ceilingAt(r, start + 2)).toBe(Infinity)
    // Light and fog fade in over the stairs: open air at the top, tunnel dark in the middle.
    expect(placeAt(r, start + 1).light).toBeGreaterThan(0.85)
    expect(placeAt(r, start + 54).light).toBeCloseTo(places.get('underpass').light, 6)
    expect(placeAt(r, start + length - 1).light).toBeGreaterThan(0.85)
  }
})
it('light, fog, sky and camera blend over a short piece at every boundary, no jumps', () => {
  for (let seed = 0; seed < 60; seed++) {
    const r = new Route(seed, current)
    for (let i = 1; i < 30; i++) {
      const d = i * length
      const a = placeAt(r, d - 1e-6),
        b = placeAt(r, d + 1e-6)
      for (const key of ['light', 'sky', 'eye', 'mix'] as const) expect(Math.abs(a[key] - b[key])).toBeLessThan(1e-3)
      expect(Math.abs(a.fog[1] - b.fog[1])).toBeLessThan(1e-3)
      const inside = placeAt(r, d + blendLength + 1)
      if (r.typeAt(i).id !== 'underpass') expect(inside.light).toBeCloseTo(places.get(r.typeAt(i).id).light, 6)
    }
  }
})
it('crossing: no car ever moves along a zebra; every car crosses the path on its own cross road', () => {
  let cars = 0
  for (const set of ['city-3', 'city-4'])
    for (let seed = 0; seed < 100; seed++) {
      const r = new Route(seed, set)
      for (let i = 1; i < 40; i++) {
        r.focus(i * length)
        const s = r.at(i)
        for (const item of s.items.filter((a) => a.obstacle.kind === 'car')) {
          if (!item.vehicle) {
            // Parked: never moves at all.
            expect(item.traffic).toBeUndefined()
            expect(item.moves ?? []).toHaveLength(0)
            continue
          }
          cars++
          expect(s.type.id).toBe('crossing')
          // Its distance along the path is a constant: it only moves sideways, across the lanes.
          expect(crossRoads(s)).toContain(item.z)
          const w = segments.get('crossing').width
          const xs = Array.from({ length: 210 }, (_, t) => crossX(item, item.traffic! + t, w))
          const dir = item.dir ?? 1
          let sideways = true,
            onSimulation = true
          for (let t = 1; t < 210; t++) sideways &&= dir * (xs[t] - xs[t - 1]) > 0
          // Inside the lanes the drawn car is exactly where the simulation has it.
          for (let t = 0; t < 210; t++) {
            const p = pose(item, item.traffic! + t)
            if (Math.abs(p.lane) <= 1) onSimulation &&= Math.abs(xs[t] - (p.lane + p.slide) * w) < 1e-6
          }
          expect(sideways).toBe(true)
          expect(onSimulation).toBe(true)
        }
      }
    }
  expect(cars).toBeGreaterThan(500)
}, 30000)
it('crossing: cars cross in timed gaps, both directions; crossing in a gap is safe, a collision costs distance', () => {
  const dirs = new Set<number>()
  let safe = 0,
    hits = 0
  for (let seed = 0; seed < 60; seed++) {
    const { s } = find('crossing', seed)
    for (const car of s.items.filter((a) => a.vehicle)) {
      dirs.add(car.dir ?? 1)
      for (const lane of [-1, 0, 1]) {
        const open = Array.from({ length: 210 }, (_, t) => pose(car, t).open || pose(car, t).lane !== lane)
        expect(open.filter(Boolean).length).toBeGreaterThan(100)
        expect(open.filter((o) => !o).length).toBeGreaterThan(20)
      }
      for (let t = 0; t < 210; t += 7) {
        const a = actor(car.z - 0.1)
        a.lane = 0
        const p = pose(car, t)
        advance(a, 'runner', [], [car], () => {}, t)
        if (p.open || p.lane !== 0) {
          expect(a.hit).toBe(0)
          safe++
        } else {
          expect(a.hit).toBe(cfg.hitTicks)
          expect(a.z).toBeCloseTo(car.z - 0.1 + cfg.speed.runner / cfg.hz - cfg.penalty, 6)
          hits++
        }
      }
    }
  }
  expect(dirs).toEqual(new Set([1, -1]))
  expect(safe).toBeGreaterThan(0)
  expect(hits).toBeGreaterThan(0)
})
it('van spawn rules: only turns and crossings, never early, never two within the gap, about one per 2 to 4 minutes', () => {
  const gaps: number[] = []
  for (let seed = 0; seed < 500; seed++) {
    const r = new Route(seed, 'city-4')
    let last = -Infinity
    for (let i = 0; i < 184; i++) {
      const v = r.van(i)
      if (!v) continue
      expect(['turn', 'crossing']).toContain(r.typeAt(i).id)
      expect(i).toBeGreaterThanOrEqual(3)
      expect(i - last).toBeGreaterThan(ambush.gap)
      if (last > 0) gaps.push(((i - last) * length) / cfg.speed.runner)
      last = i
      expect(v.z).toBeGreaterThan(i * length)
      expect(v.z).toBeLessThan((i + 1) * length)
      expect(Math.abs(v.side)).toBe(1)
      // Warning: the van rolls out and stands still before the doors open, well before the runner arrives.
      expect(v.roll).toBeLessThan(v.stop)
      expect(v.stop).toBeLessThan(v.open)
      expect(arrival(v.z) - v.open).toBeGreaterThanOrEqual(4 * cfg.hz)
    }
  }
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length
  console.log('van interval seconds: mean', mean.toFixed(1), 'min', Math.min(...gaps).toFixed(1), 'vans', gaps.length)
  expect(mean).toBeGreaterThan(120)
  expect(mean).toBeLessThan(240)
  expect(Math.min(...gaps)).toBeGreaterThan(60)
  // Released sets stay frozen: no van, no two-way traffic before city-4.
  for (const set of ['city-1', 'city-2', 'city-3'])
    for (let seed = 0; seed < 50; seed++) {
      const r = new Route(seed, set)
      for (let i = 0; i < 60; i++) {
        expect(r.van(i)).toBeUndefined()
        r.focus(i * length)
        expect(r.at(i).items.some((a) => a.dir !== undefined || a.enter !== undefined)).toBe(false)
      }
    }
})
it('van officers: 2 to 4 in the pixel uniform, posts after the van clear of cash, out before anyone arrives, one stoppable', () => {
  let vans = 0
  const counts = new Set<number>()
  for (let seed = 0; seed < 300; seed++) {
    const r = new Route(seed, 'city-4')
    for (let i = 3; i < 120; i++) {
      if (!r.van(i)) continue
      r.focus(i * length)
      const s = r.at(i),
        v = s.van!
      vans++
      counts.add(v.officers.length)
      expect(v.officers.length).toBeGreaterThanOrEqual(2)
      expect(v.officers.length).toBeLessThanOrEqual(4)
      expect(v.officers.filter((o) => o.helper).length).toBe(1)
      // The van blocks its cross road: no car there.
      expect(s.items.some((a) => a.vehicle && Math.abs(a.z - v.z) < crossHalf)).toBe(false)
      const cash = s.items.filter((a) => a.obstacle.kind === 'cash')
      for (const o of v.officers) {
        expect(s.items).toContain(o)
        expect(o.obstacle.id).toBe('pixel')
        expect(o.obstacle.kind).toBe('officer')
        expect(o.z).toBeGreaterThan(v.z)
        expect(o.z).toBeLessThan((i + 1) * length)
        expect(cash.every((b) => Math.abs(b.z - o.z) >= 6)).toBe(true)
        expect(o.from).toEqual({ z: v.z, side: v.side, tick: expect.any(Number) })
        expect(o.from!.tick).toBeGreaterThanOrEqual(v.open)
        expect(o.enter!).toBeGreaterThan(o.from!.tick)
        expect(arrival(o.z) - o.enter!).toBeGreaterThanOrEqual(cfg.hz)
        // On the way from the van he blocks nobody; at his post he follows the usual rules: lanes -1..1 only
        // (never through a wall), a lean warning before each sidestep.
        expect(pose(o, o.enter! - 1).open).toBe(true)
        expect(pose(o, o.enter!).open).toBe(false)
        let inLanes = true
        for (let t = o.enter!; t < arrival(o.z) + 1200; t += 5) inLanes &&= Math.abs(pose(o, t).lane) <= 1
        expect(inLanes).toBe(true)
        for (const m of o.moves!) {
          expect(m.tick).toBeGreaterThan(o.enter!)
          expect(Math.abs(pose(o, m.tick - 27).lean)).toBe(1)
        }
        if (o.helper) {
          expect(o.strike!).toBeGreaterThan(o.enter!)
          expect(pose(o, o.strike!).open).toBe(true)
        }
      }
      // Other rows are cleared from the stretch the officers guard.
      const others = s.items.filter((a) => !v.officers.includes(a) && a.obstacle.kind !== 'cash')
      for (const a of others) expect(a.z <= v.z - 4 || a.z >= v.z + ambush.first + ambush.spacing * ambush.posts).toBe(true)
    }
  }
  expect(vans).toBeGreaterThan(300)
  expect(counts).toEqual(new Set([2, 3, 4]))
}, 30000)
it('van officers follow the existing rules for both roles: blocked lane costs distance, a stopped officer lets both pass', () => {
  let checked = 0
  for (let seed = 0; seed < 200 && checked < 40; seed++) {
    const r = new Route(seed, 'city-4')
    for (let i = 3; i < 60; i++) {
      if (!r.van(i)) continue
      r.focus(i * length)
      for (const o of r.at(i).van!.officers) {
        const t = arrival(o.z) + 1
        const p = pose(o, t)
        for (const role of ['runner', 'chaser'] as const) {
          const a = actor(o.z - 0.05)
          a.lane = p.lane
          advance(a, role, [], [o], () => {}, t)
          if (p.open) expect(a.hit).toBe(0)
          else expect(a.hit).toBe(cfg.hitTicks)
        }
        if (o.helper) {
          const a = actor(o.z - 0.05)
          a.lane = pose(o, o.strike! + 10).lane
          advance(a, 'chaser', [], [o], () => {}, o.strike! + 10)
          expect(a.hit).toBe(0)
        }
        checked++
      }
    }
  }
  expect(checked).toBeGreaterThanOrEqual(40)
})
it('determinism over 500 seeds: vans, officers and traffic come from the seed and set alone, in any traversal order', () => {
  for (let seed = 0; seed < 500; seed++) {
    const a = new Route(seed, 'city-4'),
      b = new Route(seed, 'city-4')
    const order = [12, 3, 40, 7, 25, 18, 33, 5]
    const forward: unknown[] = [],
      shuffled = new Map<number, unknown>()
    for (let i = 3; i < 45; i++) {
      a.focus(i * length)
      forward.push(JSON.stringify([a.at(i).van, a.at(i).items]))
    }
    for (const i of order) {
      b.focus(i * length)
      shuffled.set(i, JSON.stringify([b.at(i).van, b.at(i).items]))
    }
    for (const i of order) expect(shuffled.get(i)).toBe(forward[i - 3])
    expect(sample(seed, 9, 7)).toBe(sample(seed, 9, 7))
  }
})
it('city-4 is the current set and is frozen: its stored fixture pair, which meets two vans, replays to the recorded state', () => {
  expect(current).toBe('city-4')
  expect(sets.get('city-4').rules).toBe(4)
  const [r, c] = [validate(city4.runner), validate(city4.chaser)]
  expect(r.setId).toBe('city-4')
  const route = new Route(r.seed, 'city-4')
  const met = Array.from({ length: 40 }, (_, i) => route.van(i)).filter(Boolean)
  expect(met.length).toBeGreaterThanOrEqual(2)
  expect(playback(r, c)).toEqual({ ...city4.state, result: 'chaser' })
  // Same pair, stepped by hand, ends identically (no hidden state in the van or the traffic).
  let state = initial(r.startWallet, c.startWallet)
  const items = new Route(r.seed, 'city-4')
  const at = (rec: typeof r, tick: number) => rec.inputs.filter(([t]) => t === tick).map(([, a]) => a)
  while (!state.result) state = step(state, items, { runner: at(r, state.tick), chaser: at(c, state.tick) }, 'runner', 24000, 'chaser').state
  expect(state).toEqual({ ...city4.state, result: 'chaser' })
})
it('pixel uniform: van officers wear the chaser colours and pattern, only the blue-yellow patch; background runners never enter the simulation', () => {
  const chaser = content.characters.get('chaser')
  expect(chaser.pixel).toBe(true)
  expect(looks.pixel.coat[0]).toBe(chaser.jacket)
  expect(looks['hoodie-pixel'].coat[0]).toBe(chaser.jacket)
  expect(new Set(pixelSquares(9).map((q) => q.color))).toEqual(new Set(pixelColors))
  expect(patchColors).toEqual([0x1374ea, 0xffd632])
  expect(content.obstacles.get('hoodie').kind).toBe('runner')
  for (let seed = 0; seed < 100; seed++) {
    const r = new Route(seed, 'city-4')
    for (let i = 0; i < 40; i++) {
      r.focus(i * length)
      expect(r.at(i).items.some((a) => a.obstacle.kind === 'runner')).toBe(false)
    }
  }
})
it('the van is visible before its doors open: it rolls in, stops at the kerb outside the lanes, then the door slides', () => {
  const { r, i } = (() => {
    for (let seed = 0; ; seed++) {
      const r = new Route(seed, 'city-4')
      for (let i = 3; i < 60; i++) if (r.van(i)) return { r, i }
    }
  })()
  r.focus(i * length)
  const v = r.at(i).van!
  expect(vanState(v, v.roll - 1)).toBeUndefined()
  const rolling = vanState(v, Math.round((v.roll + v.stop) / 2))!
  expect(Math.abs(rolling.x)).toBeGreaterThan(ambush.side)
  const stopped = vanState(v, v.stop)!
  expect(stopped.x).toBeCloseTo(v.side * ambush.side, 6)
  expect(stopped.door).toBe(0)
  expect(vanState(v, v.open - 1)!.door).toBe(0)
  expect(vanState(v, v.open + 30)!.door).toBe(1)
  // Its near end stays clear of the lanes.
  expect(ambush.side - 2.6).toBeGreaterThan(1.5 * segments.get('crossing').width + 0.3)
  const item: Item = v.officers[0]
  expect(item.from!.tick).toBeGreaterThanOrEqual(v.open)
})

it('crossing: zebra bars run along the street and never overlap the cross road where cars drive', async () => {
  const { zebraBars, crossHalf } = await import('../src/scenery')
  const zc = 100
  const bars = zebraBars(zc)
  expect(bars.length).toBeGreaterThan(8)
  for (const [x0, x1, z0, z1] of bars) {
    expect(z1 - z0).toBeGreaterThan((x1 - x0) * 3) // long along the street, narrow across it
    expect(z1 <= zc - crossHalf || z0 >= zc + crossHalf).toBe(true) // clear of the cross road
  }
  expect(bars.some(([, , z0]) => z0 < zc)).toBe(true) // one set before the junction
  expect(bars.some(([, , z0]) => z0 > zc)).toBe(true) // one set after it
})
