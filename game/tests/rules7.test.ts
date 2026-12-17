import { it, expect } from 'vitest'
import { Route, length, sets, granny, sample, stages7, edge7, edgeAt, chaseTick, calm, undergroundWeights, pressure7 } from '../src/routes'
import { config as c, capTicks } from '../src/config'
import { pose } from '../src/world'
import { actor, advance, blocks, initial, step, pressureAt } from '../src/simulation'
import { steer, autopilot } from '../src/bot'
import { scriptedRecordings } from '../src/recordings'

/** FNV-1a digest of a set's first 40 sections for 50 seeds and of a 60 s bot match on 10 seeds (as in rules6.test.ts). */
function digest(set: string) {
  let h = 0x811c9dc5
  const eat = (s: string) => {
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193)
  }
  for (let seed = 0; seed < 50; seed++) {
    const r = new Route(seed, set)
    for (let i = 0; i < 40; i++) {
      r.focus(i * length)
      eat(JSON.stringify([r.at(i).van, r.at(i).items]))
    }
  }
  for (let seed = 0; seed < 10; seed++) {
    const route = new Route(seed, set)
    let s = initial()
    while (!s.result && s.tick < 3600) {
      const inputs = { runner: s.tick % 5 ? steer(s.runner, 'runner', route, s.tick + 1) : [], chaser: steer(s.chaser, 'chaser', route, s.tick + 1) }
      s = step(s, route, inputs).state
    }
    eat(JSON.stringify(s))
  }
  return (h >>> 0).toString(16)
}
const stageOf = (i: number) => stages7.reduce((k, st, n) => (i >= st.from ? n : k), 0)

it('city-7 (released): the city-6 weights, rules 7, the stage table and the chaser edge; city-8 scripted recordings stay on city-8', () => {
  // S12: current moved to city-9. This assertion stays on city-7 and city-8.
  expect(sets.get('city-7')).toMatchObject({ rules: 7, weights: { ...sets.get('city-5').weights, crossing: 4, ...undergroundWeights }, stages: stages7, edge: edge7 })
  expect(scriptedRecordings(false, 'city-8').every((r) => r.setId === 'city-8')).toBe(true)
  // Earlier sets have no stages and no edge, so they take the same code paths as before.
  for (const n of [1, 2, 3, 4, 5, 6]) {
    const r = new Route(1, 'city-' + n)
    expect([r.stages, r.edge]).toEqual([undefined, undefined])
  }
})

it('city-7 routes and bot matches are deterministic: digest of the phase 2 content (changes only on purpose)', () => {
  expect(digest('city-7')).toBe('5a9a7288')
}, 60000)

it('city-7 stage table: stages in order, rows, people, vans, cash and the edge never fall from one stage to the next', () => {
  for (let k = 1; k < stages7.length; k++) {
    const [a, b] = [stages7[k - 1], stages7[k]]
    expect(b.from).toBeGreaterThan(a.from)
    for (const t of a.types) expect(b.types).toContain(t)
    for (const key of ['rows', 'granny', 'ambush', 'cash'] as const) expect(b[key]).toBeGreaterThanOrEqual(a[key])
  }
  for (let k = 1; k < edge7.length; k++) {
    expect(edge7[k][0]).toBeGreaterThan(edge7[k - 1][0])
    expect(edge7[k][1]).toBeGreaterThanOrEqual(edge7[k - 1][1])
  }
  // Something new at least every 5 minutes up to minute 20 (a runner at full speed passes 6.1 sections a minute).
  const perMinute = (c.speed.runner * 60) / length
  const news = stages7.filter((s, k) => k === 0 || s.types.length > stages7[k - 1].types.length || (s.ambush > 0 && !stages7[k - 1].ambush) || (s.cash > 0 && !stages7[k - 1].cash)).map((s) => s.from / perMinute)
  for (let m = 0; m < 20; m += 5) expect(news.some((t) => t >= m && t < m + 5)).toBe(true)
})

it('city-7 sections: each type only from its stage on, every stage draws its new types, rules 6 adjacency holds', () => {
  const firstSeen: Record<string, number> = {}
  for (let seed = 0; seed < 200; seed++) {
    const r = new Route(seed, 'city-7')
    for (let i = 1; i < 190; i++) {
      const [a, b] = [r.typeAt(i - 1), r.typeAt(i)]
      expect(stages7[stageOf(i)].types).toContain(b.id)
      expect(b.id).not.toBe(a.id)
      expect(a.bend && b.bend).toBeFalsy()
      expect(a.stairs && (b.stairs || b.traffic)).toBeFalsy()
      expect(a.traffic && b.stairs).toBeFalsy()
      firstSeen[b.id] = Math.min(firstSeen[b.id] ?? Infinity, i)
      // Vans only where the stage has them.
      if (r.van(i)) expect(stages7[stageOf(i)].ambush).toBeGreaterThan(0)
    }
  }
  for (const st of stages7) for (const t of st.types) expect(firstSeen[t]).toBeLessThan(st.from + 15)
})

it('city-7 rows: officer rows by stage (calm sections one fewer), bundles at least 66 m apart and no row within 6 m of one, extra cash only in paying stages', () => {
  const rowsBy: number[][] = stages7.map(() => [])
  for (let seed = 0; seed < 60; seed++) {
    const r = new Route(seed, 'city-7')
    let last = -Infinity
    for (let i = 0; i < 190; i++) {
      r.focus(i * length)
      const s = r.at(i),
        k = stageOf(i)
      const bundles = s.items.filter((a) => a.obstacle.kind === 'cash')
      for (const b of bundles) {
        expect(b.z - last).toBeGreaterThanOrEqual(66 - 1e-9)
        // A bundle on a half slot only where the stage pays extra cash.
        if (Math.abs((b.z - c.lead) / ((c.speed.runner * 120 * c.bundle) / 1000) % 1 - 0.5) < 1e-6) expect(stages7[k].cash).toBeGreaterThan(0)
        last = b.z
      }
      for (const a of s.items)
        if (a.obstacle.kind === 'officer' && !a.from && a.moves?.length !== 1) for (const b of bundles) expect(Math.abs(a.z - b.z)).toBeGreaterThanOrEqual(6)
      if (!s.type.cars && s.type.id !== 'park' && !s.van && i - stages7[k].from >= calm && i > 0)
        rowsBy[k].push(s.items.filter((a) => a.obstacle.kind === 'officer' && !a.from).length)
    }
  }
  rowsBy.forEach((list, k) => {
    const mean = list.reduce((a, b) => a + b, 0) / list.length
    // Rows are dropped next to bundles (more in paying stages), so the mean sits up to about 1.5 rows under the table.
    expect(mean).toBeLessThanOrEqual(stages7[k].rows + 1e-9)
    expect(mean).toBeGreaterThan(stages7[k].rows - 1.5)
  })
})

it('city-7 people against the chaser step in 1.2 s before his nominal arrival with the edge', () => {
  let n = 0
  for (let seed = 0; seed < 40; seed++) {
    const r = new Route(seed, 'city-7')
    for (let i = 2; i < 160; i += 3) {
      r.focus(i * length)
      for (const a of r.at(i).items)
        if (a.against) {
          n++
          expect(a.moves![0].tick).toBe(Math.max(40, chaseTick(edge7, a.z) - granny.lead))
        }
    }
  }
  expect(n).toBeGreaterThan(500)
  // The nominal time matches the chaser's simulated pace on a clear course (stairs and rows set aside).
  const z = 9000
  let t = 0,
    at = 0
  while (at < z) at += (c.speed.runner + edgeAt(edge7, ++t)) / c.hz
  expect(Math.abs(chaseTick(edge7, z) - t)).toBeLessThanOrEqual(1)
})

it('city-7 chaser edge: on a route the chaser runs at the runner speed plus the edge of the minute; city-6 keeps 11.04', () => {
  const r7 = new Route(4, 'city-7'),
    r6 = new Route(4, 'city-6')
  for (const [minute, edge] of edge7) {
    const tick = minute * 60 * c.hz + 30
    for (const [route, speed] of [[r7, c.speed.runner + edge], [r6, c.route.chaseSpeed]] as const) {
      // A spot in the middle of a section without stairs.
      let i = 1
      while (route.typeAt(i).stairs) i++
      const a = actor(i * length + 50)
      a.lastZ = i * length + length
      const before = a.z
      advance(a, 'chaser', [], route, () => {}, tick)
      expect(a.z - before).toBeCloseTo(speed / c.hz, 9)
    }
  }
})

it('city-7 load (fast sample): runner and chaser meet blocking rows within 0.83 to 1.2 of each other in every stage from minute 3 on', () => {
  // As `balance.mjs --curve` (load pass): both bots skip 6 % of rows, catches off; a row counts when the role passes it
  // while it stands in a lane. 12 seeds up to minute 25 (the tool uses 40 seeds and 30 minutes).
  const met = stages7.map(() => ({ runner: 0, chaser: 0 }))
  for (let seed = 0; seed < 12; seed++) {
    const route = new Route(seed, 'city-7')
    let s = initial()
    while (s.tick < 25 * 60 * c.hz) {
      const inputs = { runner: [] as ReturnType<typeof steer>, chaser: [] as ReturnType<typeof steer> }
      for (const role of ['runner', 'chaser'] as const) {
        const row = route.ahead(s[role].z, s[role].lastZ)
        inputs[role] = row && sample(seed, Math.floor(row.z), role === 'runner' ? 42 : 43) < 0.06 ? [] : steer(s[role], role, route, s.tick + 1)
      }
      const before = s
      s = step({ ...s, immuneUntil: Infinity }, route, inputs).state
      for (const role of ['runner', 'chaser'] as const) {
        if (s[role].lastZ === before[role].lastZ) continue
        const item = route.ahead(before[role].z, before[role].lastZ)!
        if (item.obstacle.kind === 'cash' || !blocks(item, role, route.rules)) continue
        const p = pose(item, s.tick)
        if (!p.open && Math.abs(p.lane) <= 1) met[stageOf(Math.floor(item.z / length))][role]++
      }
    }
  }
  const three = (3 * c.speed.runner * 60) / length
  stages7.forEach((st, k) => {
    if (st.from < three - 7 || !met[k].chaser) return
    const ratio = met[k].runner / met[k].chaser
    expect(ratio).toBeGreaterThanOrEqual(0.83)
    expect(ratio).toBeLessThanOrEqual(1.2)
  })
}, 120000)

it('city-7 casual runner (skips 20 % of rows) against the autopilot chaser: median run 1.5 to 3 minutes (200 seeds, $0 wallet)', () => {
  const lengths: number[] = []
  for (let seed = 0; seed < 200; seed++) {
    const route = new Route(seed, 'city-7')
    let s = initial()
    while (!s.result) {
      const row = route.ahead(s.runner.z, s.runner.lastZ)
      const runner = row && sample(seed, Math.floor(row.z), 42) < 0.2 ? [] : steer(s.runner, 'runner', route, s.tick + 1)
      s = step(s, route, { runner, chaser: autopilot(s, 'chaser', route) }).state
    }
    lengths.push(s.tick / (60 * c.hz))
  }
  lengths.sort((a, b) => a - b)
  const median = lengths[100]
  expect(median).toBeGreaterThanOrEqual(1.5)
  expect(median).toBeLessThanOrEqual(3)
  expect(lengths.at(-1)!).toBeLessThanOrEqual(capTicks / (60 * c.hz))
}, 120000)

it('city-7 generation comes from the seed alone in any traversal order', () => {
  for (let seed = 0; seed < 40; seed++) {
    const a = new Route(seed, 'city-7'),
      b = new Route(seed, 'city-7')
    const forward: string[] = []
    for (let i = 0; i < 130; i++) {
      a.focus(i * length)
      forward.push(JSON.stringify([a.at(i).van, a.at(i).items]))
    }
    for (const i of [93, 2, 129, 31, 0, 62, 12]) {
      b.focus(i * length)
      expect(JSON.stringify([b.at(i).van, b.at(i).items])).toBe(forward[i])
    }
  }
})

it('city-7 touch: a runner set back to or behind the chaser is touched whatever the lanes (seed 95, tick 6388); city-6 keeps the lane rule', () => {
  // The case found with the bots: the steering runner (6 % rows skipped) hits a row in his lane and the
  // 3 m penalty puts him behind the autopilot chaser, who stands in the next lane.
  const route = new Route(95, 'city-7')
  let s = initial()
  while (s.tick < 6387) {
    const row = route.ahead(s.runner.z, s.runner.lastZ)
    const runner = row && sample(95, Math.floor(row.z), 42) < 0.06 ? [] : steer(s.runner, 'runner', route, s.tick + 1)
    s = step(s, route, { runner, chaser: autopilot(s, 'chaser', route) }).state
  }
  expect(s.result).toBeNull()
  expect(s.runner.z).toBeGreaterThan(s.chaser.z)
  const row = route.ahead(s.runner.z, s.runner.lastZ)
  const runner = row && sample(95, Math.floor(row.z), 42) < 0.06 ? [] : steer(s.runner, 'runner', route, s.tick + 1)
  const next = step(s, route, { runner, chaser: autopilot(s, 'chaser', route) })
  expect(next.state.runner.hit).toBe(c.hitTicks)
  expect(next.state.runner.lane).not.toBe(next.state.chaser.lane)
  const touched = next.state.result === 'chaser' || next.state.price > s.price
  expect(touched).toBe(true)
  // The overtaking case without a setback: the chaser draws level in another lane (edge only), no wallet.
  for (const [set, rule] of [['city-7', 'chaser'], ['city-6', null]] as const) {
    const r = new Route(3, set)
    const a = { ...initial(), tick: 600 }
    a.runner = { ...a.runner, z: 30, lane: 1 }
    a.chaser = { ...a.chaser, z: 30 - 1e-4, lane: -1 }
    const after = step(a, r, { runner: [], chaser: [] }).state
    expect(after.chaser.z).toBeGreaterThan(after.runner.z - (set === 'city-7' ? 0 : 1))
    expect(after.result).toBe(rule)
  }
})

it('city-7 pressure: the chaser gains on an error-free runner, capped; a hit or a bribe resets it; none on rules 6 and earlier', () => {
  const route = new Route(5, 'city-7')
  const minute = 60 * c.hz
  const at = (tick: number, free?: number) => pressureAt(route, { ...initial(), tick, free })
  expect(at(0)).toBe(0)
  expect(at(minute)).toBeCloseTo(pressure7.rate, 12)
  expect(at(2 * minute, minute)).toBeCloseTo(pressure7.rate, 12)
  expect(at(60 * minute)).toBe(pressure7.cap)
  for (let n = 1; n <= 6; n++) expect(pressureAt(new Route(5, 'city-' + n), { ...initial(), tick: 20 * minute })).toBe(0)
  // A hit resets it: a steering runner who skips a fifth of the rows, against the autopilot chaser.
  let s = initial()
  while (s.runner.hit !== c.hitTicks) {
    const row = route.ahead(s.runner.z, s.runner.lastZ)
    const runner = row && sample(5, Math.floor(row.z), 42) < 0.2 ? [] : steer(s.runner, 'runner', route, s.tick + 1)
    s = step(s, route, { runner, chaser: autopilot(s, 'chaser', route) }).state
  }
  expect(s.free).toBe(s.tick)
  // A bribe resets it: the chaser touches a runner who can pay.
  const b = { ...initial(c.bribe), tick: 5 * minute }
  b.runner = { ...b.runner, z: 40, lane: 0 }
  b.chaser = { ...b.chaser, z: 39.5, lane: 0 }
  const paid = step(b, route, { runner: [], chaser: [] }).state
  expect(paid.price).toBe(2 * c.bribe)
  expect(paid.free).toBe(paid.tick)
  // The chaser runs faster by the pressure: same spot and tick, error-free for 3 minutes against fresh.
  const tick = 10 * minute + 30
  let i = 1
  while (route.typeAt(i).stairs) i++
  const run = (free: number) => {
    const a = actor(i * length + 50)
    a.lastZ = i * length + length
    advance(a, 'chaser', [], route, () => {}, tick, pressureAt(route, { ...initial(), tick, free }))
    return a.z - (i * length + 50)
  }
  expect(run(tick - 3 * minute) - run(tick)).toBeCloseTo((3 * pressure7.rate) / c.hz, 9)
  // City-6 keeps its state shape: no pressure field is set.
  const six = new Route(5, 'city-6')
  let t = initial()
  for (let k = 0; k < 600; k++) t = step(t, six, { runner: steer(t.runner, 'runner', six, t.tick + 1), chaser: [] }).state
  expect(t.free).toBeUndefined()
})
