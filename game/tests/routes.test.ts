import { it, expect } from 'vitest'
import { Route, length, current } from '../src/routes'
import city1 from './fixtures/city-1.json'
import city2 from './fixtures/city-2.json'
import { frame } from '../src/path'
import { pose } from '../src/world'
import { initial, step } from '../src/simulation'
import { steer } from '../src/bot'
import { create, validate, scriptedRecordings } from '../src/recordings'
import { encode } from '../src/wire'
import { playback } from '../src/playback'
import { Quality, readSetting, writeSetting } from '../src/tier'
import { action } from '../src/skins/poses'

it('reconstructs every segment independent of traversal order and recycles three slots', () => {
  const route = new Route(3, 'city-1'),
    slots = [...route.slots]
  const kinds = new Set<string>()
  for (const i of [1, 2, 9, 77, 5, 4, 0, 13, 16, 11, 15, 2]) {
    route.focus(i * length)
    const copy = new Route(3, 'city-1')
    copy.focus(i * length)
    expect(route.at(i)).toEqual(copy.at(i))
    expect(slots.includes(route.at(i))).toBe(true)
    kinds.add(route.at(i).type.id)
  }
  expect(kinds.size).toBe(4)
})
for (const kind of ['street', 'crossing', 'pavement', 'turn'])
  it(kind + ' obeys encounter and geometry policy', () => {
    const r = new Route(3, 'city-1')
    let i = 0
    while (i < 100 && r.typeAt(i).id !== kind) i++
    expect(i).toBeLessThan(100)
    const d = i * length
    r.focus(d)
    const { type, items } = r.at(i)
    if (kind === 'turn') {
      const p = frame(r, d + 54)
      expect(Math.abs(p(0, d + 108).yaw - p(0, d).yaw)).toBeCloseTo(Math.PI / 2)
    }
    if (kind === 'pavement') {
      expect(type.width).toBeLessThan(r.typeAt(0).width)
      expect(type.crowd).toBeGreaterThan(r.typeAt(0).crowd)
    }
    if (kind === 'crossing') {
      const car = items.find((a) => a.vehicle)!
      const cycle = Array.from({ length: 210 }, (_, t) => pose(car, t).open)
      expect(cycle).toContain(true)
      expect(cycle).toContain(false)
    }
    if (kind === 'street') {
      const officer = items.find((a) => a.moves?.length)!
      expect(Math.abs(pose(officer, officer.moves![0].tick - 27).lean)).toBe(1)
    }
  })
it('v2 fixture stays on the straight course, a recorded catch ends a v3 match', () => {
  const [c, r] = [create('chaser'), create('runner')]
  Object.assign(c, { v: 2, setId: undefined, durationTicks: 2400 })
  Object.assign(r, { v: 2, setId: undefined, durationTicks: 2400 })
  const old = playback(r, c)
  expect(old.tick).toBeLessThanOrEqual(2400)
  expect(playback(validate(JSON.parse(JSON.stringify(r))), validate(JSON.parse(JSON.stringify(c))))).toEqual(old)
  const a = create('runner'),
    b = create('chaser')
  Object.assign(a, { durationTicks: 93, result: 'chaser' })
  expect(playback(a, b)).toMatchObject({ tick: 93, result: 'chaser' })
  expect(scriptedRecordings().every((s) => s.durationTicks > 2400 && s.setId === current)).toBe(true)
})
it('survives 40 s, caps at 30 min and replays the compressed pair exactly', () => {
  const r = create('runner'),
    c = create('chaser'),
    route = new Route(r.seed, r.setId!)
  let state = initial()
  while (!state.result) {
    const runner = steer(state.runner, 'runner', route, state.tick + 1)
    for (const key of runner) r.inputs.push([state.tick, key])
    state = step(state, route, { runner, chaser: [] }).state
    if (state.tick === 2400) expect(state.result).toBeNull()
  }
  expect(state).toMatchObject({ tick: 108000, result: 'runner' })
  r.durationTicks = c.durationTicks = state.tick
  const wire = JSON.stringify(encode(r))
  console.log('30 min bytes', wire.length, 'inputs', r.inputs.length)
  expect(wire.length).toBeLessThan(50000)
  expect(playback(validate(JSON.parse(wire)), c)).toEqual(state)
  expect(route.slots).toHaveLength(3)
}, 20000)
it('persists manual, resumes auto and latches pressure', () => {
  let value = ''
  const storage = {
    getItem: () => value,
    setItem: (_: string, s: string) => {
      value = s
    },
  }
  writeSetting(storage, 'medium')
  const q = new Quality(readSetting(storage), { cores: 8, memory: 8 })
  const sample = (ms: number, rate = 12) => {
    for (let i = 0; i < 240; i++) q.sample(ms, rate)
  }
  sample(10)
  expect(q.selected).toBe('medium')
  writeSetting(storage, 'auto')
  q.choose(readSetting(storage))
  sample(10, 2)
  expect(q.selected).toBe('medium')
  sample(10)
  expect(q.selected).toBe('max')
  sample(24)
  sample(10)
  expect(q.locked).toBe(true)
  expect(q.selected).not.toBe('max')
  expect(new Quality('auto', { saveData: true }).selected).toBe('lite')
})
it('drives impact and recovery from ticks alone', () => {
  const a = initial().runner
  expect([57, 38, 19, 0].map((knock) => action({ ...a, knock }, null, 'runner').pose)).toEqual([
    'fall',
    'rise',
    'stumble',
    'run',
  ])
})
it('city-2 includes step 2 types and underpass stairs slow in simulation', () => {
  const r = new Route(3, 'city-2')
  const kinds = new Set<string>()
  for (let i = 0; i < 40; i++) kinds.add(r.typeAt(i).id)
  expect(kinds.has('courtyard')).toBe(true)
  expect(kinds.has('park')).toBe(true)
  expect(kinds.has('underpass')).toBe(true)
  const u = new Route(42, 'city-2')
  let ui = 0
  while (ui < 100 && u.typeAt(ui).id !== 'underpass') ui++
  expect(ui).toBeLessThan(100)
  const state = initial()
  state.runner.z = ui * length + 2
  const slow = step(state, u, { runner: [], chaser: [] }, 'runner', 2).state.runner.z - state.runner.z
  state.runner.z = ui * length + 50
  const normal = step(state, u, { runner: [], chaser: [] }, 'runner', 2).state.runner.z - state.runner.z
  expect(slow).toBeLessThan(normal * 0.7)
})
for (const [set, f] of [['city-1', city1], ['city-2', city2]] as const)
  it(set + ' is frozen: its stored fixture pair replays to the recorded state', () => {
    // city-1.json was recorded with the step 1 code (commit 5937783), city-2.json with the step 2 code (7bba747).
    const [r, c] = [validate(f.runner), validate(f.chaser)]
    expect(r.setId).toBe(set)
    expect(playback(r, c)).toEqual({ ...f.state, result: 'chaser' })
  })
