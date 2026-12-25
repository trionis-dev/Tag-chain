// City-18 and its daily run city-19 (docs/quicker-chase/README.md): the quickening clock, the slipstream, slaloms and pairs.
import { expect, it } from 'vitest'
import { autopilot } from '../src/bot'
import { config as c } from '../src/config'
import { cycle, pairStep, slalomStep } from '../src/hazards'
import { playback } from '../src/playback'
import { create } from '../src/recordings'
import { draft18, edge18, extras18, length, Route, sets, tempo18, tempoAt } from '../src/routes'
import { actor, advance, initial, step } from '../src/simulation'
import type { Action, Role } from '../src/types'

it('city-18 is city-16 with a clock, a slipstream, new patterns and its own edge; the sets with forks keep them', () => {
  const { id: _a, edge, extras, draft, tempo, ...now } = sets.get('city-18')
  const { id: _b, edge: _c, extras: _d, ...old } = sets.get('city-16')
  expect(now).toEqual(old)
  expect([edge, extras, draft, tempo]).toEqual([edge18, extras18, draft18, tempo18])
  expect({ ...sets.get('city-19'), id: 'city-18' }).toEqual(sets.get('city-18'))
  for (const s of sets.all()) {
    const on = ['city-18', 'city-19', 'city-20', 'city-21', 'city-22', 'city-23', 'city-24', 'city-25', 'city-26', 'city-27'].includes(s.id)
    expect([!!s.draft, !!s.tempo, !!s.extras?.slalom, !!s.extras?.pair], s.id).toEqual([on, on, on, on])
  }
})

it('the clock keeps its pace for half a minute, then quickens without a jump up to 1.3', () => {
  const at = (minute: number) => tempoAt(tempo18, minute * 60 * c.hz)
  expect([at(0), at(0.5), at(3), at(10), at(40)]).toEqual([1, 1, 1.15, 1.3, 1.3])
  for (let tick = 1; tick < 12 * 60 * c.hz; tick++) {
    const more = tempoAt(tempo18, tick) - tempoAt(tempo18, tick - 1)
    expect(more).toBeGreaterThanOrEqual(0)
    expect(more).toBeLessThan(1e-4)
  }
  expect(tempoAt(undefined, 99999)).toBe(1)
})

it('the slipstream pulls after a second in his lane, between its two distances, and ends with a change of lane', () => {
  const route = new Route(1, 'city-18')
  /** Metres of the last of `ticks` ticks of a chaser held `gap` metres behind, on a stretch before the first row. */
  const pace = (gap: number, ticks: number, lane = 0) => {
    const chaser = actor(0),
      runner = actor(gap)
    let moved = 0
    for (let k = 0; k < ticks; k++) {
      runner.lane = k === ticks - 1 ? lane : 0
      runner.z = chaser.z + gap
      const before = chaser.z
      advance(chaser, 'chaser', [], route, () => {}, k, 0, runner)
      moved = chaser.z - before
    }
    return moved * c.hz
  }
  const free = c.speed.runner + edge18[0][1]
  expect(pace(10, draft18.after - 1)).toBeCloseTo(free, 6)
  expect(pace(10, draft18.after)).toBeCloseTo(free + draft18.speed, 6)
  expect(pace(10, draft18.after + 1, 1)).toBeCloseTo(free, 6)
  expect(pace(draft18.near - 0.1, draft18.after + 1)).toBeCloseTo(free, 6)
  expect(pace(draft18.range + 0.1, draft18.after + 1)).toBeCloseTo(free, 6)
  // Alone he is slower than the runner at first, in the slipstream faster.
  expect(free).toBeLessThan(c.speed.runner)
  expect(free + draft18.speed).toBeGreaterThan(c.speed.runner)
})

it('slaloms move their free lane over one lane at a time; pairs of scooters ride from opposite kerbs', () => {
  let slaloms = 0,
    pairs = 0
  for (let seed = 1; seed <= 20; seed++) {
    const route = new Route(seed, 'city-18')
    for (let i = 0; i < 80; i++) {
      route.focus(i * length)
      const items = [...route.at(i).items].sort((a, b) => a.z - b.z)
      const works = items.filter((a) => a.obstacle.id === 'works')
      if (works.length === 4) {
        slaloms++
        const free = (blocks: typeof works) => [-1, 0, 1].filter((l) => !blocks.some((b) => l >= b.lane && l < b.lane + b.wide!))
        const [first, left, right, last] = works
        expect(right.z - left.z).toBeCloseTo(slalomStep, 6)
        const gates = [free([first]), free([left, right]), free([last])]
        expect(gates[1]).toEqual([0])
        expect([gates[0][0], gates[2][0]].sort()).toEqual([-1, 1])
      }
      const rides = items.filter((a) => a.obstacle.id === 'scooter')
      if (rides.length === 2) {
        pairs++
        expect(rides[1].z - rides[0].z).toBeCloseTo(pairStep, 6)
        expect(rides[1].ride! - rides[0].ride!).toBe(cycle / 2)
      }
    }
  }
  expect(slaloms).toBeGreaterThan(20)
  expect(pairs).toBeGreaterThan(20)
}, 60000)

it('runs on city-18 replay to the tick', () => {
  let h = 0x811c9dc5,
    pulled = 0
  for (let seed = 1; seed <= 6; seed++) {
    const route = new Route(seed, 'city-18')
    const inputs: Record<Role, [number, Action][]> = { runner: [], chaser: [] }
    let s = initial(c.bribe, 0)
    while (!s.result) {
      const pressed = { runner: autopilot(s, 'runner', route), chaser: autopilot(s, 'chaser', route) }
      for (const role of ['runner', 'chaser'] as const) for (const a of pressed[role]) inputs[role].push([s.tick, a])
      s = step(s, route, pressed).state
      if ((s.chaser.wake ?? 0) >= draft18.after) pulled++
    }
    const [runner, chaser] = (['runner', 'chaser'] as const).map((role) =>
      Object.assign(create(role, undefined, seed), { setId: 'city-18', startWallet: role === 'runner' ? c.bribe : 0, durationTicks: s.tick, inputs: inputs[role], result: s.result }),
    )
    expect(playback(runner, chaser)).toEqual(s)
    const text = JSON.stringify([s, inputs])
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  }
  expect(pulled).toBeGreaterThan(60)
  // Frozen once released: a change here means saved runs and duel links no longer replay.
  expect((h >>> 0).toString(16)).toBe('a76c3c6f')
}, 60000)
