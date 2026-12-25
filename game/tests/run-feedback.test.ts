import { expect, it } from 'vitest'
import * as T from 'three'
import { crowd, crowdProbe } from '../src/crowd'
import { brushed } from '../src/dodge'
import { frame } from '../src/path'
import { Route, current, length } from '../src/routes'
import { runScenery } from '../src/scenery'
import { actor, blocks } from '../src/simulation'
import { alive, flush, react, roost, startle } from '../src/visual/alive'
import { particles, type Seen } from '../src/visual/particles'
import { pose } from '../src/world'

it('a close call lights the side the obstacle stood on, and nothing when it was in another place', () => {
  const route = new Route(7, current)
  let sides = 0
  for (let i = 1; i < 12; i++) {
    route.focus(i * length)
    for (const item of route.at(i).items) {
      if (!blocks(item, 'runner', route.rules) || item.wide || item.flow) continue
      const tick = Math.round((item.z / 11) * 60),
        { lane, open, slide } = pose(item, tick)
      // Someone on the way from one lane to the next stands beside neither.
      if (open || slide || Math.abs(lane) > 1) continue
      const a = { ...actor(item.z + 0.1), lastZ: item.z }
      if (lane > -1) expect(brushed(route, { ...a, lane: lane - 1 }, 'runner', tick) & 2).toBe(2)
      if (lane < 1) expect(brushed(route, { ...a, lane: lane + 1 }, 'runner', tick) & 1).toBe(1)
      expect(brushed(route, { ...a, lastZ: item.z - 1 }, 'runner', tick)).toBe(0)
      sides++
    }
  }
  expect(sides).toBeGreaterThan(10)
})

it('pigeons sit on free road under the open sky and fly up once, as the runner comes', () => {
  let flocks = 0
  for (const seed of [3, 7, 56]) {
    const route = new Route(seed, current)
    for (let i = 1; i < 25; i++) {
      route.focus(i * length)
      const d = roost(route, i)
      if (d === undefined) continue
      flocks++
      expect(Math.floor(d / length)).toBe(i)
      for (const a of route.at(i).items) if (a.obstacle.kind !== 'cash' && (blocks(a, 'runner', 9) || blocks(a, 'chaser', 9))) expect(Math.abs(a.z - d)).toBeGreaterThan(4.9)
      if (flocks > 3) continue
      const live = alive(route, 'max')
      /** Highest piece, and pieces drawn, with the runner at `front`. */
      const top = (front: number) => {
        let high = 0,
          n = 0
        const put = (_x: number, y: number) => void ((high = Math.max(high, y)), n++)
        live.birds(front, front, 60, 1, put, put)
        return [high, n]
      }
      const far = top(d - 30)
      expect(far[0]).toBeLessThan(0.5)
      expect(far[1]).toBeGreaterThanOrEqual(18)
      const up = top(d - 2)
      expect(up[0]).toBeGreaterThan(1.5)
      // A setback of three metres brings nobody back down.
      expect(top(d - 5)[0]).toBeCloseTo(up[0], 6)
    }
  }
  expect(flocks).toBeGreaterThan(15)
  expect(flush.seconds).toBeLessThan(3)
})

it('passers-by step away from the path and never far, and are calm before and after', () => {
  const route = new Route(7, current)
  let jumps = 0
  for (let who = 0; who < 40; who++)
    for (const side of [-1, 1]) {
      let last = 0
      for (let gap = 40; gap > -12; gap -= 0.2) {
        react(route, who, side, side * 6.9, 30, gap, true)
        expect(startle.step).toBeGreaterThanOrEqual(0)
        expect(startle.step).toBeLessThanOrEqual(0.6)
        expect(Math.abs(startle.step - last)).toBeLessThan(0.08)
        expect(startle.hop).toBeGreaterThanOrEqual(0)
        last = startle.step
        if (gap > 30 || gap < -8) expect([startle.step, startle.hop, startle.look]).toEqual([0, 0, 0])
        if (startle.hop > 0.2) jumps++
      }
    }
  expect(jumps).toBeGreaterThan(20)
})

it('nobody on the street jumps from place to place while the runner comes past', async () => {
  await runScenery()
  for (const tier of ['lite', 'max'] as const) {
    const route = new Route(3, current),
      draw = crowd(new T.Scene(), route, tier !== 'lite', undefined, undefined, undefined, tier)
    let now: [number, number][] = [],
      before = now,
      bad = 0
    crowdProbe.on = (_s, _h, x, d) => void now.push([x, d])
    try {
      for (let tick = 60; tick < 1500; tick++) {
        const z = (tick * 11) / 60
        before = now
        now = []
        route.focus(z)
        const lead = { ...actor(z), shieldUntil: 900 }
        draw(z, 0, tick, frame(route, z)(0, z - 5.7), undefined, undefined, undefined, 0, lead, z, 0)
        const van = [0, 1].map((k) => route.at(Math.floor(z / length) + k).van?.z ?? -99)
        if (tick > 60) for (const [x, d] of now) if (d - z < 30 && van.every((v) => Math.abs(v - d) > 6) && !before.some(([a, b]) => Math.hypot(a - x, b - d) < 0.8)) bad++
      }
    } finally {
      crowdProbe.on = null
    }
    expect(bad, tier).toBe(0)
  }
}, 60000)

const seen = (tick: number, runner: object): Seen => ({ tick, result: null, runner: { hit: 0, wallet: 0, ...runner }, chaser: { hit: 0, wallet: 0 } })
for (const tier of ['medium', 'max'] as const)
  it(`${tier}: the shield is one more quad that follows the runner, and breaks into shards on a hit`, () => {
    const p = particles(tier)!,
      at = new T.Vector3(1, 0, -5),
      away = new T.Vector3(0, 0, 9)
    const kinds = () => Array.from({ length: p.mesh.count }, (_, i) => p.mesh.instanceMatrix.array[i * 16 + 1])
    p.watch(seen(1, {}), at, away, 1 / 60)
    expect(kinds()).toEqual([])
    for (let t = 2; t < 40; t++) p.watch(seen(t, { shieldUntil: 900 }), at, away, 1 / 60)
    expect(kinds()).toEqual([12])
    expect(p.mesh.instanceMatrix.array[12]).toBeCloseTo(1)
    for (let i = 0; i < 40; i++) p.emit('cash', 0, 0, 0, i)
    p.watch(seen(40, { shieldUntil: 900 }), at, away, 0)
    expect(p.mesh.count).toBe(p.cap)
    p.watch(seen(41, { shieldUntil: 0, absorbed: 41 }), at, away, 1 / 60)
    expect(kinds()).not.toContain(12)
    p.watch(seen(42, { shieldUntil: 0, absorbed: 41 }), at, away, 1 / 60)
    expect(kinds().filter((k) => k === 11).length).toBeGreaterThan(6)
    for (let t = 43; t < 120; t++) p.watch(seen(t, { shieldUntil: 0, absorbed: 41 }), at, away, 1 / 60)
    expect(p.mesh.count).toBe(0)
    p.dispose()
  })
