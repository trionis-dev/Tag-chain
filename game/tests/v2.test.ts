import { it, expect } from 'vitest'
import { actor, advance, course, initial } from '../src/simulation'
import {c,limit,step,scriptedRecordings} from './classic'
import { pose } from '../src/world'
import { steer } from '../src/bot'
import { create, LocalRecordingStore, reader, validate,scriptedRecordings as currentScripts } from '../src/recordings'
import type { RunRecording } from '../src/types'
const idle = { runner: [], chaser: [] }
it('transfers exactly, doubles price, grants immunity then ends on insufficient funds', () => {
  let s = initial(3000, 70)
  function touch() {
    s = step({ ...s, chaser: { ...s.chaser, z: s.runner.z } }, [], idle).state
  }
  touch()
  expect([s.runner.wallet, s.chaser.wallet, s.chaser.taken, s.price]).toEqual([2000, 1070, 1000, 2000])
  expect(s.runner.z - s.chaser.z).toBeCloseTo(1.5 * c.speed.chaser, 2)
  for (let t = 1; t < 120; t++) touch()
  expect(s.price).toBe(2000)
  touch()
  expect([s.runner.wallet, s.chaser.wallet, s.price, s.result]).toEqual([0, 3070, 4000, null])
  for (let t = 0; t < 120; t++) touch()
  expect(s.result).toBe('chaser')
  expect(initial().price).toBe(1000)
})
it('varies cash 2 to 4 per course, mean at most $1,000 per 120 s of running, over 500 courses', () => {
  const counts = [0, 0, 0, 0, 0]
  for (let seed = 0; seed < 500; seed++) {
    const items = course(seed)
    const bundles = items.filter((i) => i.obstacle.kind === 'cash')
    expect(bundles.length).toBeGreaterThanOrEqual(2)
    expect(bundles.length).toBeLessThanOrEqual(4)
    counts[bundles.length]++
    bundles.forEach((b, i) => {
      const t = (b.z - c.lead) / c.speed.runner
      expect(t).toBeGreaterThan(0)
      expect(t).toBeLessThan(c.seconds)
      if (i) expect(t - (bundles[i - 1].z - c.lead) / c.speed.runner).toBeGreaterThanOrEqual(3)
      // Safe lane: no officer stands within 6 m of a bundle, in any lane.
      expect(items.some((o) => o.obstacle.kind === 'officer' && Math.abs(o.z - b.z) < 6)).toBe(false)
    })
  }
  const mean = (2 * counts[2] + 3 * counts[3] + 4 * counts[4]) / 500
  expect((mean * c.bundle * 120) / c.seconds).toBeLessThanOrEqual(1000)
  expect(mean).toBeGreaterThan(2.8)
  expect(Math.min(counts[2], counts[3], counts[4])).toBeGreaterThan(50)
  expect(counts[3]).toBeGreaterThan(counts[2] + counts[4])
})
it('telegraphs every change and permits clean runs on 200 seeds while idle runners get hit', () => {
  let hit = 0
  for (let seed = 0; seed < 200; seed++) {
    const items = course(seed),
      a = actor(c.lead),
      b = actor(c.lead)
    for (const i of items)
      for (const m of i.moves ?? []) {
        const p = pose(i, m.tick - 21)
        if (p.lean === 0 || p.lane + p.lean !== m.lane) throw Error(String(seed))
      }
    let collided = false
    for (let t = 1; t <= limit; t++) {
      advance(a, 'runner', steer(a, 'runner', items, t), items, () => {}, t)
      advance(b, 'runner', [], items, () => {}, t)
      if (a.hit) throw Error('hit ' + seed + ' at ' + t)
      if (b.hit) collided = true
    }
    expect(a.wallet).toBe(items.filter((i) => i.obstacle.kind === 'cash').length * c.bundle)
    if (collided) hit++
  }
  expect(hit).toBeGreaterThan(180)
})
it('opens the same lane for both actors and restores blocking after three seconds', () => {
  const item = course(42).find((i) => i.strike)!
  for (const role of ['runner', 'chaser'] as const)
    for (const delta of [-1, 0, 179, 180]) {
      const t = item.strike! + delta
      const a = { ...actor(item.z - 0.1), lane: pose(item, t).lane }
      advance(a, role, [], [item], () => {}, t)
      expect(a.hit === 0).toBe(delta >= 0 && delta < 180)
    }
})
it('ignores legacy storage, keeps inputs ordered and continues beyond the recording', async () => {
  const data = new Map([['tag-chain.v1', '[{"v":1}]']])
  const store = new LocalRecordingStore({ getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) })
  const r = create('runner')
  r.startWallet = 1100
  r.inputs = [
    [0, 'L'],
    [0, 'S'],
    [1, 'J'],
  ]
  r.durationTicks = 2
  expect(() => validate({ ...r, v: 1 })).toThrow()
  for (const startWallet of [-1, NaN, 1.5]) expect(() => validate({ ...r, startWallet })).toThrow()
  await store.save(r)
  const saved = await store.pickOpponent('chaser', 1000)
  expect(saved).toEqual(r)
  expect(data.get('tag-chain.v1')).toBe('[{"v":1}]')
  const read = reader(saved)
  let s = initial(saved.startWallet)
  for (let i = 0; i < 100; i++) s = step(s, [], { runner: read(i), chaser: [] }).state
  expect(s.runner.lane).toBe(-1)
  expect(s.runner.z).toBeCloseTo(c.lead + (100 * c.speed.runner) / c.hz)
})
function play(r: RunRecording) {
  const read = reader(r),
    items = course(r.seed)
  let s = initial(r.startWallet)
  while (!s.result) s = step(s, items, { runner: read(s.tick), chaser: [] }).state
  return s
}
it('round trips 50 seeded input sequences twice with identical complete state', () => {
  let seed = 341
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0)
  for (let i = 0; i < 50; i++) {
    const r = create('runner', undefined, rand())
    r.startWallet = rand() % 4000
    for (let tick = 0; tick < limit; tick += 10 + (rand() % 80)) r.inputs.push([tick, rand() % 2 ? 'L' : 'R'])
    const end = play(r)
    r.durationTicks = end.tick
    r.result = end.result!
    r.inputs = r.inputs.filter(([t]) => t < end.tick)
    expect(play(validate(JSON.parse(JSON.stringify(r))))).toEqual(end)
  }
})
it('includes scripted payment and assisted passage', () => {
  const runs = scriptedRecordings().filter((r) => r.role === 'runner')
  expect(runs.some((r) => play(r).chaser.taken > 0)).toBe(true)
  expect(
    runs.some((r) => {
      const items = course(r.seed),
        read = reader(r),
        a = actor(c.lead)
      for (let t = 1; t <= limit; t++) {
        const i = items[a.next]
        advance(a, 'runner', read(t - 1), items, () => {}, t)
        if (i && i !== items[a.next] && pose(i, t).open && pose(i, t).lane === a.lane) return true
      }
      return false
    }),
  ).toBe(true)
})
it('makes the opening chase winnable by steering and punishes idle play on both sides', () => {
  for (const r of scriptedRecordings().slice(0, 2)) {
    const role = r.role === 'runner' ? 'chaser' : 'runner'
    for (const moving of [false, true]) {
      const items = course(r.seed),
        read = reader(r)
      let s = initial(r.role === 'runner' ? r.startWallet : 0, r.role === 'chaser' ? r.startWallet : 0)
      while (!s.result) {
        const actions = moving ? steer(s[role], role, items, s.tick + 1) : []
        const other = read(s.tick)
        s = step(
          s,
          items,
          role === 'runner' ? { runner: actions, chaser: other } : { runner: other, chaser: actions },
        ).state
      }
      expect(s.result).toBe(moving ? role : r.role)
    }
  }
})
it('skips stored v2 recordings from an older course revision without deleting them', async () => {
  const old = { ...create('chaser', undefined, 3),v:2 as const,setId:undefined }
  delete old.course
  const stale = JSON.stringify([old, { ...old, course: 99 }])
  const data = new Map([['tag-chain.v2', stale]])
  const store = new LocalRecordingStore({ getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) })
  expect(store.legacy()).toEqual([])
  expect(() => validate(old)).toThrow()
  expect(validate(create('runner')).course).toBe(2)
  const picked = await store.pickOpponent('runner', 1000)
  expect(currentScripts()).toContainEqual(picked)
  expect(await store.list()).toEqual(currentScripts())
  expect(data.get('tag-chain.v2')).toBe(stale)
})
