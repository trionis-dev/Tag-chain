// Real footprints (docs/collisions/README.md): a hit is what it looks like, and released sets keep their rules.
import { expect, it } from 'vitest'
import { autopilot } from '../src/bot'
import { config as c } from '../src/config'
import { content } from '../src/content'
import { across, clearance, depth, reachOf } from '../src/footprint'
import { ride } from '../src/hazards'
import { width } from '../src/path'
import { playback } from '../src/playback'
import { create } from '../src/recordings'
import { current, dailySet, length, Route, sets, solid26 } from '../src/routes'
import { kerbCars, scooterRoom } from '../src/scenery'
import { actor, advance, blocks, initial, step, type Actor } from '../src/simulation'
import type { Action, Role } from '../src/types'
import { liteSizes } from '../src/visual/litecar'
import { cars as fleet } from '../src/visual/fleet'
import { cars, pose, type Item } from '../src/world'

const roles = ['runner', 'chaser'] as const
/** A route whose only encounter is the item (sections, widths and laws stay the set's own). */
function only(item: Item, set: string, seed = 1) {
  const route = new Route(seed, set)
  route.ahead = (z, consumed) => (item.z > consumed && item.z >= z - 1e-8 ? item : undefined)
  return route
}
/** Run from `from` past the item, with inputs by tick; the state at the hit, or null without one. */
function pass(route: Route, item: Item, role: Role, a: Actor, tick: number, press: Record<number, Action> = {}) {
  const heard: string[] = []
  for (let k = 0; a.z < item.z + 6; k++) {
    advance(a, role, press[k] ? [press[k]] : [], route, (name) => heard.push(name), tick + k)
    if (a.hit) return { a, tick: tick + k, heard }
  }
  return null
}
const obstacle = (id: string) => content.obstacles.get(id)

it('new runs collide with real footprints, the daily run too; everything else is city-24', () => {
  expect([current, dailySet]).toEqual(['city-26', 'city-27'])
  for (const s of sets.all()) expect(!!s.solid, s.id).toBe(['city-26', 'city-27'].includes(s.id))
  const { solid, edge: _a, id: _b, ...now } = sets.get('city-26')
  const { edge: _c, id: _d, ...before } = sets.get('city-24')
  expect(solid).toBe(solid26)
  expect(now).toEqual(before)
  expect({ ...sets.get('city-27'), id: 'city-26' }).toEqual(sets.get('city-26'))
})

it('no scooter passes through a kerb-parked car, on streets and turns, on any tier', () => {
  const seen = { street: 0, turn: 0 }
  let kept = 0
  // The longest and widest car any tier parks there, and the scooter from wheel to wheel.
  const long = Math.max(liteSizes.street.length, ...fleet.all().map((t) => t.length)) / 2,
    wide = Math.max(liteSizes.street.width, ...fleet.all().map((t) => t.width)) / 2
  for (const set of ['city-13', 'city-24', current, dailySet])
    for (let seed = 0; seed < 150; seed++) {
      const route = new Route(seed, set)
      for (let i = 1; i < 60; i++) {
        route.focus(i * length)
        const s = route.at(i)
        if (s.type.id !== 'street' && s.type.id !== 'turn') continue
        const parked = [i - 1, i, i + 1].flatMap((j) => kerbCars(route.at(j)))
        kept += parked.length
        for (const item of s.items) {
          if (item.ride === undefined) continue
          seen[s.type.id]++
          const reach = ride.kerb * width(route, item.z) + 0.67
          // They would touch across the road, so none may stand along it.
          expect(reach).toBeGreaterThan(4.6 - wide)
          for (const k of parked) expect(Math.abs(k.d - item.z)).toBeGreaterThan(long + 0.3)
        }
      }
    }
  expect(scooterRoom).toBeGreaterThan(long + 0.3)
  expect(Math.min(seen.street, seen.turn)).toBeGreaterThan(500)
  expect(kept).toBeGreaterThan(50000)
}, 60000)

/** A crossing car between two lanes: half a lane past the middle, so its nose is in the next one. */
function crossingCar(set: string, u = 0.45) {
  const route = new Route(3, set)
  for (let i = 1; ; i++) {
    route.focus(i * length)
    const item = route.at(i).items.find((a) => a.flow?.dir === 1)
    if (!item) continue
    const out = new Float64Array(8)
    for (let tick = 5000; ; tick++) {
      const n = cars(item, tick, out, 4)
      if (n === 1 && Math.abs(out[0] - u) < 0.03) return { item: { ...item }, tick, u: out[0] }
    }
  }
}

it('the hood and trunk of a crossing car hit in the lane beside its middle on city-26 and not on city-24', () => {
  for (const role of roles)
    for (const [u, lane] of [[0.45, 1], [-0.45, -1]] as const) {
      const meet = (set: string, off: number) => {
        const { item, tick } = crossingCar(set, u)
        const a = Object.assign(actor(item.z + off), { lane, lastZ: item.z - 50 })
        expect(pose(item, tick).lane).toBe(0)
        advance(a, role, [], only(item, set), () => {}, tick)
        return a.hit
      }
      // At its middle line, and at both ends of its width along the path.
      for (const off of [-0.95, -0.18, 0.5]) expect(meet('city-26', off), `${role} ${lane} ${off}`).toBe(c.hitTicks)
      expect(meet('city-26', -1.3)).toBe(0)
      expect(meet('city-24', -0.18)).toBe(0)
    }
})

it('nobody gets through a drawn car: a run past a cross road is clean only if the bodies never overlapped', () => {
  let hits = 0,
    clean = 0
  for (const role of roles)
    for (let n = 0; n < 1500; n++) {
      const { item, seed } = crossed[n % crossed.length]
      const lane = (n % 3) - 1,
        route = only(item, current, seed),
        w = width(route, item.z)
      expect(w).toBeCloseTo(2.8)
      const a = Object.assign(actor(item.z - 3), { lane, lastZ: item.z - 50 })
      const out = new Float64Array(8)
      let least = Infinity,
        hit = false
      for (let tick = 3000 + n * 37; a.z < item.z + 2 && !hit; tick++) {
        advance(a, role, [], route, () => {}, tick)
        hit = a.hit > 0
        if (hit || Math.abs(a.z - item.z) >= solid26.car.width / 2) continue
        for (let k = 0, m = cars(item, tick, out, 4); k < m; k++) least = Math.min(least, Math.abs(item.flow!.dir * out[2 * k] - lane) * w - solid26.car.length / 2)
      }
      if (hit) hits++
      else {
        clean++
        expect(least).toBeGreaterThan(0)
      }
    }
  expect(Math.min(hits, clean)).toBeGreaterThan(300)
})
const crossed = (() => {
  const out: { item: Item; seed: number }[] = []
  for (let seed = 1; out.length < 40; seed++) {
    const route = new Route(seed, current)
    for (let i = 12; i < 40; i++) {
      route.focus(i * length)
      for (const item of route.at(i).items) if (item.flow) out.push({ item, seed })
    }
  }
  return out
})()

it('a scooter between two lanes hits in both', () => {
  const item: Item = { z: 200, lane: 0, ride: 0, obstacle: obstacle('scooter') }
  // Half a lane right of the middle.
  const tick = (ride.kerb + 0.5) * ride.pace
  for (const role of roles)
    for (const [lane, hit] of [[0, 1], [1, 1], [-1, 0]]) {
      const meet = (set: string) => {
        // A pavement-wide lane, where the scooter spans the gap.
        const route = only(item, set)
        const a = Object.assign(actor(199.9), { lane, lastZ: 0 })
        advance(a, role, [], route, () => {}, tick)
        return a.hit > 0
      }
      const w = width(new Route(1, current), item.z)
      expect(clearance(item, tick, lane, w, solid26) < 0).toBe(meet('city-26'))
      if (w < 1.44) expect(meet('city-26')).toBe(!!hit)
    }
})

const parked: Item = { z: 300, lane: 0, vehicle: false, obstacle: obstacle('car'), moves: [] }
it('a parked car is met at its bumper, over its whole length and from the side', () => {
  const half = solid26.car.length / 2
  for (const role of roles) {
    const front = pass(only(parked, 'city-26'), parked, role, { ...actor(290), lastZ: 0 }, 100)!
    // The setback starts where the bumper is.
    expect(front.a.z + c.penalty - (300 - half - solid26.body.z)).toBeGreaterThanOrEqual(-1e-6)
    expect(front.a.z + c.penalty - (300 - half - solid26.body.z)).toBeLessThan(0.2)
    // Beside it all the way: a near miss as the back goes by, and no hit.
    const heard: string[] = []
    const a = Object.assign(actor(290), { lane: 1, lastZ: 0 }),
      route = only(parked, 'city-26')
    for (let k = 0; a.z < 305; k++) {
      advance(a, role, [], route, (name) => heard.push(name), k)
      expect(a.lastZ === 300).toBe(a.z >= 300 + depth(parked, solid26))
    }
    expect([a.hit, heard]).toEqual([0, ['nearMiss']])
    // Into its side after its middle: the released sets let that through.
    const into = (set: string) => {
      const b = Object.assign(actor(300.1), { lane: 1, lastZ: set === 'city-24' ? 300 : 0 })
      return pass(only(parked, set), parked, role, b, 100, { 0: 'L' })
    }
    expect(into('city-26')).not.toBeNull()
    expect(into('city-24')).toBeNull()
  }
})

it('a swerve counts from where the body is: too late still hits, in time does not, and into something only on contact', () => {
  const officer: Item = { z: 300, lane: 0, obstacle: obstacle('navy'), moves: [] }
  for (const item of [parked, officer])
    for (const role of roles) {
      const w = width(new Route(1, 'city-26'), 300),
        route = only(item, 'city-26'),
        front = 300 - depth(item, solid26)
      let first = 0
      for (let ticks = 0; ticks < 14; ticks++) {
        // `ticks` of the slide are done as the front is reached.
        const a = { ...actor(front - (ticks * c.speed.runner) / c.hz - 1e-6), lastZ: 0 }
        const hit = pass(route, item, role, a, 100, { 0: 'R' })
        if (hit) expect(Math.abs(across(hit.a)) * w).toBeLessThan(1.1)
        else first ||= ticks
      }
      // A tick or two before an officer, half the slide before a car: never the whole of it.
      expect(first).toBeGreaterThanOrEqual(item === parked ? 3 : 1)
      expect(first).toBeLessThanOrEqual(6)
      // The released set lets the same swerve on the very last tick go.
      const last = { ...actor(300 - 0.1), lastZ: 0 }
      expect(pass(only(item, 'city-24'), item, role, last, 100, { 0: 'R' })).toBeNull()
      // Into it from the side: hit on the tick the bodies meet, not on the press.
      const b = Object.assign(actor(300 - 0.15), { lane: 1, lastZ: 0 })
      const side = pass(route, item, role, { ...b, z: front + 0.01 }, 100, { 0: 'L' })
      if (item === parked) expect(side!.tick - 100).toBeGreaterThanOrEqual(3)
      else expect(side).toBeNull()
    }
})

it('every hit of a run is an overlap of the bodies, and every overlap is a hit', () => {
  let hits = 0
  for (let seed = 1; seed <= 8; seed++) {
    const route = new Route(seed, current)
    let s = initial(),
      r = seed
    while (s.tick < 60 * 240) {
      r = (Math.imul(r, 1664525) + 1013904223) >>> 0
      const press = (n: number): Action[] => (r % n === 0 ? [r & 4096 ? 'L' : 'R'] : [])
      const was = s
      s = step({ ...s, immuneUntil: Infinity }, route, { runner: press(41), chaser: press(43) }).state
      for (const role of roles) {
        const a = s[role],
          b = was[role]
        // Where he was before a setback.
        const z = a.hit === c.hitTicks ? a.z + c.penalty : a.z
        const touching = route.slots
          .flatMap((q) => q.items)
          .filter((i) => i.z > b.lastZ && Math.abs(i.z - z) <= reachOf(solid26) && i.obstacle.kind !== 'cash' && blocks(i, role, route.rules) && (!i.fork || i.fork === a.fork))
          .filter((i) => i.z - depth(i, solid26) <= z + 1e-9 && clearance(i, s.tick, across(a), width(route, i.z), solid26) < 0)
        if (a.hit === c.hitTicks) hits++
        if (Math.abs(b.z - was.runner.z) < length) expect(touching.length > 0 || a.absorbed === s.tick, `${seed} ${role} ${s.tick}`).toBe(a.hit === c.hitTicks || a.absorbed === s.tick)
      }
    }
  }
  expect(hits).toBeGreaterThan(200)
}, 60000)

it('two quick swipes slide on across both lanes, without a jump', () => {
  const route = new Route(1, current)
  route.ahead = () => undefined
  for (const [from, presses] of [[-1, 'RR'], [1, 'LL'], [0, 'RL'], [0, 'LR']] as const)
    for (let gap = 0; gap < 12; gap++) {
      const a = Object.assign(actor(200), { lane: from })
      let x = across(a)
      for (let k = 0; k < 40; k++) {
        const now = [...(k === 0 ? [presses[0]] : []), ...(k === gap ? [presses[1]] : [])] as Action[]
        advance(a, 'runner', now, route, () => {}, k)
        expect(Math.abs(across(a) - x)).toBeLessThanOrEqual(1 / 9 + 1e-9)
        x = across(a)
      }
      expect([x, a.lean]).toEqual([a.lane, 0])
      expect(a.lane).toBe(from + [...presses].reduce((n, p) => n + (p === 'R' ? 1 : -1), 0))
    }
})

it('what lies on the road is clear of every footprint, so nothing is taken late', () => {
  for (let seed = 0; seed < 60; seed++) {
    const route = new Route(seed, current)
    for (let i = 0; i < 100; i++) {
      route.focus(i * length)
      const { items } = route.at(i)
      const taken = items.filter((a) => a.obstacle.kind === 'cash' || a.obstacle.kind === 'power')
      for (const a of items) if (!taken.includes(a)) for (const b of taken) if (!a.fork || a.fork === b.fork) expect(Math.abs(a.z - b.z)).toBeGreaterThan(depth(a, solid26))
    }
  }
})

/** Six bot runs with random presses among them, as a number; `inputs` of the last one too. */
function digest(set: string) {
  let h = 0x811c9dc5
  const add = (text: string) => {
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  }
  for (let seed = 1; seed <= 6; seed++) {
    const route = new Route(seed, set)
    const inputs: Record<Role, [number, Action][]> = { runner: [], chaser: [] }
    let s = initial(c.bribe, 0),
      r = seed
    while (!s.result && s.tick < 60 * 600) {
      r = (Math.imul(r, 1664525) + 1013904223) >>> 0
      const p = { runner: autopilot(s, 'runner', route), chaser: autopilot(s, 'chaser', route) }
      if (r % 97 === 0) p.runner.push('L')
      if (r % 89 === 0) p.runner.push('R')
      if (r % 83 === 0) p.chaser.push(r & 1024 ? 'L' : 'R')
      for (const role of roles) for (const a of p[role]) inputs[role].push([s.tick, a])
      s = step(s, route, p).state
    }
    if (s.result) {
      const [runner, chaser] = roles.map((role) =>
        Object.assign(create(role, undefined, seed), { setId: set, startWallet: role === 'runner' ? c.bribe : 0, durationTicks: s.tick, inputs: inputs[role], result: s.result }),
      )
      expect(playback(runner, chaser)).toEqual(s)
    }
    add(JSON.stringify([s, inputs]))
  }
  return (h >>> 0).toString(16)
}
it('released sets replay to the tick, as before the footprints', () => {
  expect(digest('city-24')).toBe('d0f35738')
  expect(digest('city-22')).toBe('ca6a5b4e')
  // Frozen once released, like the others.
  expect(digest('city-26')).toBe(digest('city-27'))
}, 60000)
