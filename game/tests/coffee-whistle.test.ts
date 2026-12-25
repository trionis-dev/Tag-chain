// Coffee and whistle (docs/coffee-whistle/README.md): what they do, where they lie, and that released sets have neither.
import { expect, it } from 'vitest'
import { config as c, pickup24, pickup9 } from '../src/config'
import { content } from '../src/content'
import { autopilot } from '../src/bot'
import { current, dailySet, length, Route, sets } from '../src/routes'
import { actor, advance, initial, step, type Actor } from '../src/simulation'
import type { Role } from '../src/types'
import { mark, marked, spread, warmth, wave } from '../src/visual/brew'
import { particles, type Seen } from '../src/visual/particles'
import * as T from 'three'

const ids = (seed: number, set: string, sections = 60) => {
  const route = new Route(seed, set),
    out: string[] = []
  for (let i = 0; i < sections; i++) {
    route.focus(i * length)
    for (const it of route.at(i).items) if (it.obstacle.kind === 'power') out.push(it.obstacle.id)
  }
  return out
}
/** An actor that steps over one pickup in its lane at tick 100. */
function take(id: string, role: Role, energy: number, set = current) {
  const route = new Route(1, set),
    a: Actor = { ...actor(20), dashE: energy }
  route.ahead = (_z, consumed) => (consumed < 20.05 ? { z: 20.05, lane: 0, obstacle: content.obstacles.get(id) } : undefined)
  const heard: string[] = []
  advance(a, role, [], route, (name, data) => name === 'pickup' && heard.push((data as { id: string }).id), 100)
  return { a, heard }
}

it('new runs have both; the daily run is the same set under its own name', () => {
  expect([current, dailySet]).toEqual(['city-24', 'city-25'])
  expect(sets.get(current).pickups).toEqual({ ...pickup9, coffee: 1000, whistle: 1000 })
  expect({ ...sets.get(dailySet), id: current }).toEqual(sets.get(current))
})

it('a coffee fills the runner\'s meter and a whistle the chaser\'s; the other role passes them', () => {
  const max = sets.get(current).dash!.max
  expect(pickup24.coffee).toBe(max)
  for (const [id, role, other] of [['coffee', 'runner', 'chaser'], ['whistle', 'chaser', 'runner']] as const) {
    const { a, heard } = take(id, role, 120)
    expect([a.dashE, a.perk, heard]).toEqual([max, 100, [id]])
    const passed = take(id, other, 120)
    expect([passed.a.dashE, passed.a.perk, passed.heard]).toEqual([120, undefined, []])
  }
})

it('they lie on the road in new sets only, and no radio does there', () => {
  const now = new Set<string>()
  for (let seed = 1; seed <= 12; seed++) for (const id of ids(seed, current)) now.add(id)
  expect([...now].sort()).toEqual(['coffee', 'magnet', 'shield', 'whistle'])
  for (const s of sets.all()) {
    if (s.pickups?.coffee) continue
    for (let seed = 1; seed <= 3; seed++) for (const id of ids(seed, s.id, 40)) expect(['shield', 'magnet', 'radio'], s.id).toContain(id)
  }
})

it('a run with both replays to the tick', () => {
  const play = () => {
    const route = new Route(5, current)
    let s = initial(c.bribe, 0)
    let cups = 0
    for (let i = 0; i < 60 * 180 && !s.result; i++) {
      route.focus(s.runner.z)
      const n = step(s, route, { runner: autopilot(s, 'runner', route), chaser: autopilot(s, 'chaser', route) })
      if (n.state.runner.perk !== s.runner.perk) cups++
      s = n.state
    }
    return { s, cups }
  }
  const a = play()
  expect(a.cups).toBeGreaterThan(0)
  expect(play()).toEqual(a)
})

it('the trail is warm from the cup to the end of the first sprint after it', () => {
  const warm = warmth()
  expect(warm({ dashT: 10 }, 1)).toBe(false)
  expect(warm({ dashT: 0, perk: 20 }, 20)).toBe(false)
  expect(warm({ dashT: 72, perk: 20 }, 50)).toBe(true)
  expect(warm({ dashT: 1, perk: 20 }, 121)).toBe(true)
  expect(warm({ dashT: 0, perk: 20 }, 122)).toBe(false)
  expect(warm({ dashT: 72, perk: 20 }, 400)).toBe(false)
  expect(warm({ dashT: 72, perk: 500 }, 500)).toBe(true)
})

it('the wave runs out to its reach, and the runner is lit for a moment after it', () => {
  expect([spread(0), spread(wave.ticks)]).toEqual([0, wave.reach])
  expect([marked(0), marked(mark.from + 20), marked(mark.to + 1)]).toEqual([0, 1, 0])
})

it('steam, wave and light stay inside the particle pool', () => {
  for (const tier of ['medium', 'max'] as const) {
    const p = particles(tier)!,
      at = [new T.Vector3(), new T.Vector3()]
    const s = { tick: 0, result: null, runner: { hit: 0, wallet: 0, z: 0, dashT: 0, shieldUntil: 900 }, chaser: { hit: 0, wallet: 0, z: 0 } } as Seen
    let kinds = new Set<number>()
    for (s.tick = 1; s.tick < 140; s.tick++) {
      if (s.tick === 10) s.runner.perk = s.chaser.perk = 10
      s.runner.dashT = s.tick > 20 && s.tick < 90 ? 90 - s.tick : 0
      at[0].z -= 0.18
      at[1].z = at[0].z + 4
      p.watch(s, at[0], at[1], 1 / 60)
      expect(p.mesh.count).toBeLessThanOrEqual(p.cap)
      for (let i = 0; i < p.mesh.count; i++) kinds.add(p.mesh.instanceMatrix.array[i * 16 + 1])
    }
    // Bubble, light, wave and steam (visual/particles.ts).
    for (const k of [12, 13, 14, 15]) expect(kinds, tier).toContain(k)
    p.dispose()
  }
})
