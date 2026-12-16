import { expect, it } from 'vitest'
import * as T from 'three'
import { Route, length, segments, ambush, ambushFor, undergroundWeights } from '../src/routes'
import { config as c } from '../src/config'
import { actor, advance } from '../src/simulation'
import { cars, pose } from '../src/world'
import { crowd, flowReach, flowX } from '../src/crowd'
import { width } from '../src/path'
import { stairs } from '../src/places'

const kinds = Object.keys(undergroundWeights)
/** Nominal (earliest) runner arrival tick at a distance. */
const arrival = (z: number) => Math.round(((z - c.lead) * c.hz) / c.speed.runner)
/** A route of a set whose section 5 is the given type (the rest keeps the set's own types). */
function with5(set: string, type: string) {
  const r = new Route(1, set)
  const own = Route.prototype.typeAt
  r.typeAt = function (this: Route, i: number) {
    return i === 5 ? segments.get(type) : own.call(this, i)
  }
  return r
}

it('city-6 adjacency: never two bends in a row (turn, underpass-turn), never two types with stairs in a row, never stairs next to a crossing', () => {
  const before = new Map<string, Set<string>>(),
    after = new Map<string, Set<string>>()
  // Broken pairs are collected and asserted once: one expect per pair (368,000 calls with a message each) took
  // about 3 s here and passed the 5 s test limit on a slow CI runner. Same seeds, same pairs, same four rules.
  const broken: string[] = []
  for (let seed = 0; seed < 500; seed++) {
    const r = new Route(seed, 'city-6')
    for (let i = 1; i < 184; i++) {
      const a = r.typeAt(i - 1),
        b = r.typeAt(i)
      const same = a.id === b.id,
        bends = a.bend && b.bend,
        stairs = a.stairs && b.stairs,
        crossing = (a.stairs && b.traffic) || (a.traffic && b.stairs)
      if (same || bends || stairs || crossing) broken.push(`seed ${seed} section ${i}: ${a.id} then ${b.id}`)
      if (!before.has(b.id)) before.set(b.id, new Set())
      if (!after.has(a.id)) after.set(a.id, new Set())
      before.get(b.id)!.add(a.id)
      after.get(a.id)!.add(b.id)
    }
  }
  expect(broken).toEqual([])
  // Every type with stairs is entered from and left to each street-level type but the crossing (triangle
  // budgets); the bent underpass to the four of them that are not a bend.
  const level = ['street', 'pavement', 'turn', 'courtyard', 'park']
  for (const id of ['underpass', ...kinds]) {
    const allowed = level.filter((t) => !(segments.get(id).bend && segments.get(t).bend))
    expect([...before.get(id)!].sort()).toEqual(allowed.sort())
    expect([...after.get(id)!].sort()).toEqual(allowed.sort())
  }
})

it('city-6 type shares over 2,000 seeds: each type with stairs about 5.5 %, together about 22 %, crossings above 10 %', () => {
  const n: Record<string, number> = {}
  let total = 0
  for (let seed = 0; seed < 2000; seed++) {
    const r = new Route(seed, 'city-6')
    for (let i = 1; i < 184; i++) {
      const id = r.typeAt(i).id
      n[id] = (n[id] ?? 0) + 1
      total++
    }
  }
  const share = (id: string) => n[id] / total
  console.log('city-6 shares', Object.entries(n).map(([k, v]) => `${k} ${((100 * v) / total).toFixed(1)} %`).join(', '))
  expect(Object.keys(n).length).toBe(10)
  for (const id of ['underpass', ...kinds]) {
    expect(share(id)).toBeGreaterThan(0.045)
    expect(share(id)).toBeLessThan(0.07)
  }
  const below = ['underpass', ...kinds].reduce((a, id) => a + share(id), 0)
  expect(below).toBeGreaterThan(0.2)
  expect(below).toBeLessThan(0.25)
  // Street-level types keep at least 10 % each, crossings (cross traffic, vans) included (city-5: 13.7 %).
  for (const id of ['street', 'pavement', 'crossing', 'turn', 'courtyard', 'park']) expect(share(id)).toBeGreaterThan(0.1)
})

it('stairs slow both roles in every type with stairs on rules 6; up to rules 5 only the underpass slows', () => {
  for (const set of ['city-5', 'city-6'])
    for (const type of ['underpass', ...kinds, 'street'])
      for (const role of ['runner', 'chaser'] as const)
        for (const local of [2, stairs + 10, length - 3]) {
          const route = with5(set, type)
          const a = actor(5 * length + local)
          advance(a, role, [], route, () => {}, 1)
          expect(a.hit).toBe(0)
          const full = (role === 'chaser' ? c.route.chaseSpeed : c.speed[role]) / c.hz
          const slow = local < stairs || local > length - stairs
          const slowed = slow && (type === 'underpass' || (set === 'city-6' && type !== 'street'))
          expect(a.z - (5 * length + local), `${set} ${type} ${role} at ${local}`).toBeCloseTo(slowed ? full * 0.55 : full, 9)
        }
})

it('city-6 van timing: doors open 35 m ahead, officers run out at 10 m/s and are posted at least 1.5 s before the runner; earlier sets keep theirs', () => {
  expect(ambushFor(5)).toBe(ambush)
  expect(ambushFor(4)).toBe(ambush)
  const t = ambushFor(6)
  expect([t.roll, t.stop, t.open, t.stagger, t.run, t.first, t.spacing]).toEqual([-5.2 * c.hz, -4.2 * c.hz, -3.2 * c.hz, 0.25 * c.hz, 10, 6, 6])
  let vans = 0,
    least = Infinity
  for (const set of ['city-5', 'city-6'])
    for (let seed = 0; seed < 300; seed++) {
      const r = new Route(seed, set)
      for (let i = 3; i < 120; i++) {
        if (!r.van(i)) continue
        r.focus(i * length)
        const v = r.at(i).van!,
          at = arrival(v.z)
        if (set === 'city-5') {
          expect([v.roll - at, v.stop - at, v.open - at]).toEqual([-7.5 * c.hz, -6 * c.hz, -4.6 * c.hz])
          continue
        }
        vans++
        expect([v.roll - at, v.stop - at, v.open - at]).toEqual([t.roll, t.stop, t.open])
        // Doors open 35.2 m ahead of a runner at full speed (was 50.6 m).
        expect(((at - v.open) * c.speed.runner) / c.hz).toBeCloseTo(35.2, 6)
        for (const [n, o] of v.officers.entries()) {
          expect(o.from!.tick).toBe(v.open + Math.round(n * t.stagger))
          expect(o.z).toBeGreaterThanOrEqual(v.z + t.first)
          const run = Math.hypot(o.z - v.z, ambush.side)
          expect(run / ((o.enter! - o.from!.tick - 12) / c.hz)).toBeLessThanOrEqual(t.run)
          least = Math.min(least, (arrival(o.z) - o.enter!) / c.hz)
          // Posted before the runner arrives with at least 1.5 s to spare; every later sidestep leans first.
          expect(arrival(o.z) - o.enter!).toBeGreaterThanOrEqual(1.5 * c.hz)
          for (const m of o.moves!) {
            expect(m.tick).toBeGreaterThan(o.enter!)
            expect(Math.abs(pose(o, m.tick - 27).lean)).toBe(1)
          }
        }
      }
    }
  console.log('city-6 vans', vans, 'least warning for a posted officer (s)', least.toFixed(2))
  expect(vans).toBeGreaterThan(200)
  expect(least).toBeLessThan(2.2)
})

it('max cross traffic: at most six cars unless more are within 12 m of the path, and every one of those is drawn (all that show through the cross street)', () => {
  const out = new Float64Array(24)
  let frames = 0,
    capped = 0
  for (let seed = 0; seed < 16; seed++) {
    const route = new Route(seed, 'city-6')
    const draw = crowd(new T.Scene(), route, true, undefined, undefined, undefined, 'max')
    for (let i = 3; i < 24; i++) {
      if (route.typeAt(i).id !== 'crossing') continue
      for (let z = i * length - 70; z < (i + 1) * length - 10; z += 3) {
        route.focus(z)
        const tick = arrival(z)
        const drawn = new Set<number>()
        let used = 0
        const fleet = {
          begin() {},
          car(_at: unknown, _y: number, _yaw: number, _t: number, _s: number, key: number, blocks = false) {
            used++
            if (blocks) drawn.add(key)
          },
          van() {},
          end() {},
          room: () => 16 - used,
        }
        draw(z, 0, tick, { x: 1e4, z: 1e4 }, fleet)
        // Every cross car of the frame (the crowd's own lookup), with its place along the cross road.
        let all = 0,
          shown = 0,
          near = 0
        for (const s of route.slots)
          for (const item of s.items) {
            if (!item.flow || item.z - z < -7 || item.z - z > 80) continue
            const w = width(route, item.z)
            const n = cars(item, tick, out, flowReach(w))
            for (let k = 0; k < n; k++) {
              const cx = flowX(item, out[2 * k], w)
              if (Math.abs(cx) >= 40) continue
              all++
              const key = Math.round(item.z * 100) + out[2 * k + 1]
              if (drawn.has(key)) shown++
              if (Math.abs(cx) <= 12) near++
              if (Math.abs(cx) <= 12) expect(drawn.has(key), `seed ${seed} z ${z} x ${cx}`).toBe(true)
            }
          }
        frames++
        if (all > shown) capped++
        // Far cars fill up to six (53,408 triangles for eight took the max scene over budget); near ones are never cut.
        expect(shown).toBeLessThanOrEqual(Math.max(6, near))
      }
    }
  }
  console.log('max crossing frames', frames, 'over the cap', capped)
  expect(capped).toBeGreaterThan(frames / 20)
})
