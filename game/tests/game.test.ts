import { expect, it } from 'vitest'
import {c,limit,step} from './classic'
import { CameraDirector } from '../src/camera'
import { Bus, type Role, type RunRecording } from '../src/types'
import { create, load, LocalRecordingStore, migrate, reader } from '../src/recordings'
import { actor, caught, course, initial } from '../src/simulation'
import { content } from '../src/content'

function local() {
  const data = new Map<string, string>()
  return new LocalRecordingStore({
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v)
    },
  })
}
function play(opponent: RunRecording) {
  const read = reader(opponent)
  const items = course(opponent.seed)
  let state = initial(
    opponent.role === 'runner' ? opponent.startWallet : 0,
    opponent.role === 'chaser' ? opponent.startWallet : 0,
  )
  const path = []
  while (!state.result) {
    const inputs = read(state.tick)
    const next = step(
      state,
      items,
      opponent.role === 'runner' ? { runner: inputs, chaser: [] } : { runner: [], chaser: inputs },
    )
    state = next.state
    path.push([state.runner.z, state.runner.lane, state.chaser.z, state.chaser.lane])
  }
  return { state, path }
}
it('has five scripted recordings, supports either role and repeats every tick', async () => {
  const store = local()
  expect(await store.list()).toHaveLength(5)
  for (const role of ['runner', 'chaser'] as Role[]) {
    const opponent = await store.pickOpponent(role, 1000)
    expect(opponent.role).not.toBe(role)
    expect(opponent.inputs.length).toBeGreaterThan(0)
    const run = play(opponent)
    expect(run).toEqual(play(JSON.parse(JSON.stringify(opponent))))
    expect(run.state.tick).toBeLessThanOrEqual(limit)
  }
  expect(course(4)).not.toEqual(course(5))
})
it('uses strict distance, either order, same lane, after both actions', () => {
  const a = actor(0),
    b = actor(c.catchDistance)
  expect(caught(a, b)).toBe(false)
  b.z -= 0.001
  expect(caught(b, a)).toBe(true)
  b.z = 1
  b.lane = 1
  expect(caught(a, b)).toBe(false)
  const state = { ...initial(), runner: a, chaser: b, tick: limit - 1 }
  expect(step(state, [], { runner: ['R'], chaser: [] }).state.result).toBe('chaser')
  expect(step(state, [], { runner: ['R'], chaser: ['L'] }).state.result).toBe('runner')
  expect(a.lane).toBe(0)
})
it('ends at exactly 2400 ticks when the runner is out of reach', () => {
  let state = initial()
  while (!state.result) state = step(state, [], { runner: state.tick ? [] : ['R'], chaser: [] }).state
  expect([state.tick, state.result]).toEqual([2400, 'runner'])
})
it('round trips a finished recording and selects it for the other role', async () => {
  const store = local()
  const opponent = await store.pickOpponent('runner', 1000)
  const r = create('runner', opponent)
  r.inputs = [
    [0, 'L'],
    [0, 'J'],
    [40, 'R'],
  ]
  const inputs = reader(r),
    other = reader(opponent),
    items = course(r.seed)
  let state = initial()
  while (!state.result) state = step(state, items, { runner: inputs(state.tick), chaser: other(state.tick) }).state
  r.durationTicks = state.tick
  r.result = state.result
  await store.save(r)
  const saved = await store.pickOpponent('chaser', 1000)
  expect(saved).toEqual(r)
  expect(saved).not.toBe(r)
  expect(reader(saved)(0)).toEqual(['L', 'J'])
  expect(create('chaser', saved).meta.depth).toBe(2)
  expect(load(saved).equipment).toHaveLength(5)
})
it('passes the current version through migrate and rejects unknown versions', () => {
  const r = create('runner')
  expect(migrate(r)).toBe(r)
  expect(() => migrate({ ...r, v: 4 as 2 })).toThrow()
})
it('dodges only by lane and delivers near misses', () => {
  const bus = new Bus(),
    camera = new CameraDirector(bus, 'runner', false)
  const items = [{ lane: 0, z: c.lead + 0.1, obstacle: content.obstacles.get('navy') }]
  for (const action of ['J', 'S', 'L', 'R'] as const) {
    const next = step(initial(), items, { runner: [action], chaser: [] })
    next.events.forEach((send) => send(bus.emit.bind(bus)))
    expect(next.state.runner.hit > 0).toBe(action === 'J' || action === 'S')
  }
  expect(camera.active).toBe(true)
})
const triggers = [
  (bus: Bus) => {
    bus.emit('nearMiss', 'runner')
    bus.emit('nearMiss', 'chaser')
  },
  (bus: Bus) => bus.emit('help', true),
  (bus: Bus) => bus.emit('bribe', 1000),
  (bus: Bus) => bus.emit('help', false),
]
it('plays the final orbit for the runner even inside the event cooldown, never for the chaser', () => {
  for (const role of ['runner', 'chaser'] as const) {
    const bus = new Bus(),
      d = new CameraDirector(bus, role, false),
      off = new CameraDirector(bus, role, true)
    bus.emit('nearMiss', role === 'runner' ? 'chaser' : 'runner')
    expect(d.active).toBe(false)
    bus.emit('bribe', 1000)
    d.update(2)
    bus.emit('runEnded', 'runner')
    expect([d.active, off.active]).toEqual([role === 'runner', false])
  }
})
it.each(triggers.map((trigger, i) => ({ trigger, i })))(
  'orbit $i eases, cools down and respects settings',
  ({ trigger }) => {
    const bus = new Bus(),
      director = new CameraDirector(bus, 'runner', false)
    const reduced = new CameraDirector(bus, 'runner', true),
      chaser = new CameraDirector(bus, 'chaser', false)
    trigger(bus)
    expect(director.active).toBe(true)
    expect(reduced.active).toBe(false)
    expect(chaser.active).toBe(false)
    director.update(0.8)
    expect(director.scale).toBe(0.25)
    expect(director.angle).toBeCloseTo(Math.PI)
    director.update(0.79)
    expect(director.angle).toBeCloseTo(2 * Math.PI)
    director.update(3.4)
    trigger(bus)
    expect(director.active).toBe(false)
    director.update(0.02)
    trigger(bus)
    expect(director.active).toBe(true)
  },
)

it('keeps earlier recordings eligible when two runners play before a chaser', async () => {
  const store = local()
  for (const seed of [3, 9]) await store.save(create('runner', undefined, seed))
  expect((await store.pickOpponent('chaser', 1000)).seed).toBe(9)
  expect((await store.pickOpponent('chaser', 1000)).seed).toBe(3)
  expect((await store.pickOpponent('chaser', 1000)).seed).toBe(9)
})

it('resolves a different opponent city and cosmetic without changing local authorship', () => {
  const localAuthor = create('runner')
  const theme = load(localAuthor).theme
  content.themes.register({ ...theme, id: 'test-map', cityId: 'test-city', buildings: [0x445566] })
  content.cosmetics.register({ id: 'test-cap', slot: 'cap', tint: 0x112233 })
  const opponent = create('chaser')
  opponent.cityId = 'test-city'
  opponent.mapThemeId = 'test-map'
  opponent.cosmetics.cap = 'test-cap'
  expect(load(opponent).theme.id).toBe('test-map')
  expect(load(opponent).theme.buildings).not.toEqual(theme.buildings)
  expect(load(opponent).equipment.find((item) => item.slot === 'cap')?.tint).toBe(0x112233)
  expect(create('runner', opponent).cityId).toBe(localAuthor.cityId)
})
