// City-20 and its daily run city-21 (docs/fork/README.md): a road that parts into a shortcut and a long way.
import { expect, it } from 'vitest'
import { autopilot } from '../src/bot'
import { config as c } from '../src/config'
import { alley, fork, parted, swing } from '../src/fork'
import { playback } from '../src/playback'
import { create } from '../src/recordings'
import { current, dailySet, edge20, fork20, length, Route, sets, stages20 } from '../src/routes'
import { actor, advance, apart, initial, step } from '../src/simulation'
import type { Action, Role } from '../src/types'

/** The forks among the first 80 sections of a course: section index and course. */
function forks(seed: number, set = current) {
  const route = new Route(seed, set)
  return { route, at: Array.from({ length: 80 }, (_, i) => i).filter((i) => route.typeAt(i).id === 'fork') }
}
/** A course whose fork has nothing in the way, and where that section starts. */
function clear(seed = 1) {
  const { route, at } = forks(seed),
    start = at[0] * length
  route.focus(start)
  route.ahead = () => undefined as never
  return { route, start }
}

it('city-20 is city-18 with forks and an edge of its own; no earlier set has a fork, and new runs keep it', () => {
  for (const id of [current, dailySet]) expect(sets.get(id).fork).toBe(fork20)
  const { id: _a, edge, stages, weights, fork: law, ...now } = sets.get('city-20')
  const { id: _b, edge: _c, stages: _d, weights: old, ...before } = sets.get('city-18')
  expect(now).toEqual(before)
  expect([edge, stages, law]).toEqual([edge20, stages20, fork20])
  expect(weights).toEqual({ ...old, fork: 3 })
  expect({ ...sets.get('city-21'), id: 'city-20' }).toEqual(sets.get('city-20'))
  for (const s of sets.all()) {
    if (s.fork) continue
    for (let seed = 1; seed <= 5; seed++) expect(forks(seed, s.id).at, s.id).toEqual([])
  }
})

it('forks start after the first stage and come about every eighth section, with the shortcut on either side', () => {
  const sides = { [-1]: 0, 1: 0 } as Record<number, number>
  let count = 0
  for (let seed = 1; seed <= 40; seed++) {
    const { route, at } = forks(seed)
    count += at.length
    for (const i of at) {
      expect(i).toBeGreaterThanOrEqual(stages20[1].from)
      sides[route.shortcut(i * length)]++
    }
  }
  expect((40 * 80) / count).toBeGreaterThan(5)
  expect((40 * 80) / count).toBeLessThan(14)
  expect(Math.min(sides[-1], sides[1]) / count).toBeGreaterThan(0.4)
})

it('the shortcut has more officers and no cash, the long way a trail of five; nothing stands where the alleys part or meet', () => {
  const officers = { short: 0, long: 0 }
  for (let seed = 1; seed <= 20; seed++) {
    const { route, at } = forks(seed)
    for (const i of at) {
      route.focus(i * length)
      const { items } = route.at(i),
        short = route.shortcut(i * length)
      for (const a of items) {
        expect(Math.abs(a.fork!)).toBe(1)
        expect(a.z - i * length).toBeGreaterThanOrEqual(fork.first)
        expect(a.z - i * length).toBeLessThanOrEqual(fork.last)
        if (a.against !== 'chaser' && a.obstacle.kind !== 'cash') officers[a.fork === short ? 'short' : 'long']++
      }
      expect(items.filter((a) => a.fork === short && a.obstacle.kind === 'cash')).toEqual([])
      expect(items.filter((a) => a.fork === -short && a.trail !== undefined).map((a) => a.trail)).toEqual([0, 1, 2, 3, 4])
    }
  }
  expect(officers.long).toBeGreaterThan(0)
  expect(officers.short).toBeGreaterThan(officers.long * 1.5)
})

it('the lane at the parting picks the alley, the middle lane the long way, and a later change of lane does not change it', () => {
  const { route, start } = clear()
  const short = route.shortcut(start)
  for (const [lane, side] of [[-1, -1], [1, 1], [0, -short]]) {
    const a = { ...actor(start + fork.from - 0.2), lane }
    for (let k = 0; k < 60; k++) advance(a, 'runner', k === 30 ? [lane > 0 ? 'L' : 'R'] : [], route, () => {}, 5000 + k)
    expect(route.side(a)).toBe(side)
    a.z = start + fork.to + 0.1
    expect(route.side(a)).toBe(0)
    a.z = start + length + 20
    advance(a, 'runner', [], route, () => {}, 6000)
    expect(a.fork).toBe(0)
  }
})

it('the shortcut gains its speed for both roles', () => {
  const { route, start } = clear()
  const short = route.shortcut(start)
  for (const role of ['runner', 'chaser'] as const) {
    const [fast, slow] = [short, -short].map((side) => {
      const a = { ...actor(start + 40), fork: side }
      for (let k = 0; k < c.hz; k++) advance(a, role, [], route, () => {}, 5000 + k)
      return a.z
    })
    expect(fast - slow).toBeCloseTo(fork20.speed, 6)
  }
})

it('nobody is touched across the island; a chaser who is ahead where the alleys meet makes the tag', () => {
  const { route, start } = clear()
  const at = (z: number, side: number) => ({ ...actor(z), lane: 0, fork: side })
  const state = (same: boolean) => ({ ...initial(0), tick: 9000, runner: at(start + 90, -1), chaser: at(start + 90.5, same ? -1 : 1) })
  const quiet = { runner: [], chaser: [] }
  expect(step(state(true), route, quiet).state.result).toBe('chaser')
  let s = step(state(false), route, quiet).state
  expect([s.result, apart(route, s.runner, s.chaser)]).toEqual([null, true])
  while (s.runner.z < start + fork.to - 0.5) s = step(s, route, quiet).state
  expect(s.result).toBe(null)
  for (let k = 0; k < 60 && !s.result; k++) s = step(s, route, quiet).state
  expect(s.result).toBe('chaser')
})

it('the alleys leave the road and come back without a jump, and clear each other between', () => {
  const { route, start } = clear()
  expect([swing(route, start, 1), swing(route, start + length, 1), swing(route, start + 50)]).toEqual([0, 0, 0])
  expect(swing(route, start + 50, -1)).toBe(-alley)
  for (let l = 0; l < length; l += 0.1) expect(Math.abs(parted(l + 0.1) - parted(l))).toBeLessThan(0.02)
})

it('runs on city-20 use both alleys and replay to the tick', () => {
  let h = 0x811c9dc5
  const taken = { short: 0, long: 0 }
  for (let seed = 1; seed <= 6; seed++) {
    const route = new Route(seed, 'city-20')
    const inputs: Record<Role, [number, Action][]> = { runner: [], chaser: [] }
    let s = initial(0, 0),
      on = 0
    while (!s.result) {
      const pressed = { runner: autopilot(s, 'runner', route), chaser: autopilot(s, 'chaser', route) }
      for (const role of ['runner', 'chaser'] as const) for (const a of pressed[role]) inputs[role].push([s.tick, a])
      s = step(s, route, pressed).state
      const side = route.side(s.runner)
      if (side && !on) taken[side === route.shortcut(s.runner.z) ? 'short' : 'long']++
      on = side
    }
    const [runner, chaser] = (['runner', 'chaser'] as const).map((role) =>
      Object.assign(create(role, undefined, seed), { setId: 'city-20', startWallet: 0, durationTicks: s.tick, inputs: inputs[role], result: s.result }),
    )
    expect(playback(runner, chaser)).toEqual(s)
    const text = JSON.stringify([s, inputs])
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  }
  expect(Math.min(taken.short, taken.long)).toBeGreaterThan(2)
  // Frozen once released: a change here means saved runs and duel links no longer replay.
  expect((h >>> 0).toString(16)).toBe('1a28d1aa')
}, 60000)
