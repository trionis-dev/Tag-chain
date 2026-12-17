import { it, expect } from 'vitest'
import { Route, length, sets, granny, carriageways, undergroundWeights } from '../src/routes'
import { config as c } from '../src/config'
import { pose, cars, entry, flow, type Item } from '../src/world'
import { actor, advance, blocks, initial, step } from '../src/simulation'
import { steer } from '../src/bot'
import { flowX, flowReach, crossCars } from '../src/crowd'
import { crossRoads } from '../src/scenery'
import { width } from '../src/path'

/** FNV-1a digest of a set's first 40 sections for 50 seeds and of a 60 s bot match on 10 seeds. */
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
/** Every non-cash item of sections 0..n of a route, with the section index. */
function rows(route: Route, n = 40) {
  const out: { i: number; item: Item }[] = []
  for (let i = 0; i < n; i++) {
    route.focus(i * length)
    for (const item of route.at(i).items) if (item.obstacle.kind !== 'cash') out.push({ i, item })
  }
  return out
}
/** Lane-entry ticks of a carriageway between two ticks (absolute), from its pose. */
function entries(item: Item, from: number, to: number) {
  const out: number[] = []
  for (let t = from; t < to; t++) if (!pose(item, t).open && pose(item, t - 1).open) out.push(t)
  return out
}

it('released sets stay bit-identical: city-3, city-4 and city-5 routes and bot matches (digests taken at c5a3d1b)', () => {
  expect(['city-3', 'city-4', 'city-5'].map(digest)).toEqual(['6508bcd4', '4ae3f6f2', '2369c157'])
}, 60000)

it('city-6 routes and bot matches are deterministic: digest of the preview content (underground variants, stairs, van timing)', () => {
  // city-6 is released (PR #36) and frozen: this digest must not change; new content goes into a new set.
  expect(digest('city-6')).toBe('61e64e85')
}, 60000)

it('city-6 is city-5 law plus rules 6; the phase 2 curve is city-7 and the metro is city-8', () => {
  // S12: current moved to city-9. This assertion stays on city-6 (and names city-8 as the metro set).
  expect(sets.get('city-8').rules).toBe(8)
  // The city-5 weights plus the three underground variants, crossing 4 (city-6 content step).
  expect(sets.get('city-6')).toMatchObject({ rules: 6, ambush: 0.3, granny: 0.6, weights: { ...sets.get('city-5').weights, crossing: 4, ...undergroundWeights } })
  expect(sets.get('city-5')).toMatchObject({ rules: 5, granny: 0.34 })
})

it('city-6 generation comes from the seed alone in any traversal order', () => {
  for (let seed = 0; seed < 60; seed++) {
    const a = new Route(seed, 'city-6'),
      b = new Route(seed, 'city-6')
    const forward: string[] = []
    for (let i = 0; i < 30; i++) {
      a.focus(i * length)
      forward.push(JSON.stringify([a.at(i).van, a.at(i).items]))
    }
    for (const i of [17, 2, 29, 9, 0, 23]) {
      b.focus(i * length)
      expect(JSON.stringify([b.at(i).van, b.at(i).items])).toBe(forward[i])
    }
  }
})

it('rules 6 traffic: two carriageways per cross road, one per direction, irregular bounded gaps, two in a row, both sides at once, three paces', () => {
  let roads = 0,
    both = 0,
    convoys = 0
  const gaps: number[] = [],
    paces = new Set<number>()
  for (let seed = 0; seed < 60; seed++) {
    const route = new Route(seed, 'city-6')
    for (let i = 0; i < 40; i++) {
      route.focus(i * length)
      const s = route.at(i)
      const lanes = s.items.filter((a) => a.vehicle)
      if (s.type.id !== 'crossing') {
        expect(lanes.length).toBe(0)
        continue
      }
      for (const zc of crossRoads(s)) {
        if (s.van && zc === s.van.z) continue
        roads++
        const pair = lanes.filter((a) => a.road === zc)
        expect(pair.map((a) => [a.z - zc, a.flow!.dir])).toEqual(carriageways.map((w) => [w.at, w.dir]))
        expect(pair.every((a) => a.traffic === undefined && a.dir === undefined)).toBe(true)
        const t0 = Math.round(((zc - c.lead) * c.hz) / c.speed.runner)
        const [near, far] = pair.map((a) => entries(a, t0, t0 + 3600))
        for (const list of [near, far]) {
          for (let k = 1; k < list.length; k++) gaps.push(list[k] - list[k - 1])
          expect(list.length).toBeGreaterThan(8)
        }
        // A car from each side in the lanes at the same tick.
        for (let t = t0; t < t0 + 3600; t += 4)
          if (!pose(pair[0], t).open && !pose(pair[1], t).open) {
            both++
            break
          }
        const key = pair[0].flow!.key
        for (let k = 0; k < 20; k++) if (entry(key, k, 1) === entry(key, k, 1)) convoys++
        // Pace: ticks a car spends in each lane.
        for (const t of near) {
          let d = 0
          while (pose(pair[0], t + d).lane === pose(pair[0], t).lane) d++
          paces.add(d)
        }
      }
    }
  }
  gaps.sort((a, b) => a - b)
  const share = (lo: number, hi: number) => gaps.filter((g) => g >= lo && g < hi).length / gaps.length
  console.log('rules 6 lane-entry gaps (ticks) min', gaps[0], 'p10', gaps[gaps.length / 10 | 0], 'median', gaps[gaps.length >> 1], 'p90', gaps[(gaps.length * 9) / 10 | 0], 'max', gaps.at(-1), 'roads', roads, 'both sides', both, 'two in a row', convoys)
  expect(roads).toBeGreaterThan(100)
  // Never closer than a car's lane time plus 10 ticks, never longer than two slots plus the jitter.
  expect(gaps[0]).toBeGreaterThanOrEqual(3 * flow.pace[0] + flow.follow[0])
  expect(gaps.at(-1)!).toBeLessThanOrEqual(2 * flow.slot + flow.jitter)
  // Irregular: no gap length holds more than 5 % of the gaps; short, normal and long gaps all occur.
  const counts = new Map<number, number>()
  for (const g of gaps) counts.set(g, (counts.get(g) ?? 0) + 1)
  expect(Math.max(...counts.values()) / gaps.length).toBeLessThan(0.05)
  for (const [lo, hi] of [[0, 150], [150, 260], [300, 500]]) expect(share(lo, hi)).toBeGreaterThan(0.05)
  expect(both / roads).toBeGreaterThan(0.9)
  expect(convoys).toBeGreaterThan(roads)
  expect([...paces].sort()).toEqual([...flow.pace].sort())
})

it('rules 6 traffic is always passable: at most one lane per carriageway, fair warning, a steering runner and chaser never hit by a car', () => {
  let checked = 0
  for (let seed = 0; seed < 30; seed++) {
    const route = new Route(seed, 'city-6')
    for (const { item } of rows(route, 30)) {
      if (!item.flow) continue
      const w = width(route, item.z)
      const t0 = Math.round(((item.z - c.lead) * c.hz) / c.speed.runner)
      const out = new Float64Array(12)
      for (const t of entries(item, t0, t0 + 2400)) {
        // In view on its road (within 40 m) at least 1.5 s before it enters the lanes; the light turns red
        // `flow.warn` ticks before (the crowd's light rule), the car leans the way it drives.
        const before = t - 90
        const n = cars(item, before, out, flowReach(w))
        let seen = false
        for (let j = 0; j < n; j++) if (out[2 * j] < -1.5 && Math.abs(flowX(item, out[2 * j], w)) < 40) seen = true
        expect(seen).toBe(true)
        // The crowd's light rule: red while a car is in the lanes or due in them within flow.warn ticks.
        const red = (tick: number) => !pose(item, tick).open || !pose(item, tick + flow.warn).open
        for (let k = 0; k <= flow.warn; k++) expect(red(t - k)).toBe(true)
        checked++
      }
      // What is drawn is what collides: the car in the lanes sits over the lane pose reports.
      for (let t = t0; t < t0 + 600; t++) {
        const p = pose(item, t)
        const n = cars(item, t, out, 1.5)
        const inside: number[] = []
        for (let j = 0; j < n; j++) if (out[2 * j] < 1.5) inside.push(out[2 * j])
        expect(inside.length).toBeLessThanOrEqual(1)
        if (p.open) expect(inside.length).toBe(0)
        else expect(Math.abs(flowX(item, inside[0], w) / w - p.lane)).toBeLessThanOrEqual(0.5)
      }
    }
  }
  expect(checked).toBeGreaterThan(500)
  // Bots that steer at running speed with the usual 4 m look-ahead are never hit by a car (300 s each).
  let crossings = 0
  for (let seed = 0; seed < 40; seed++) {
    const route = new Route(seed, 'city-6')
    let s = initial()
    s.chaser.z = -300
    for (let t = 0; t < 300 * c.hz && !s.result; t++) {
      const inputs = { runner: steer(s.runner, 'runner', route, s.tick + 1), chaser: steer(s.chaser, 'chaser', route, s.tick + 1) }
      const next = step(s, route, inputs).state
      for (const role of ['runner', 'chaser'] as const) {
        const row = route.ahead(s[role].z, s[role].lastZ)
        if (row?.flow && next[role].lastZ === row.z) {
          crossings++
          expect(next[role].hit).not.toBe(c.hitTicks)
        }
      }
      s = next
    }
  }
  console.log('rules 6 crossings passed by steering bots', crossings)
  expect(crossings).toBeGreaterThan(500)
}, 60000)

it('rules 6: grandmothers and women step into the chaser\'s way about 2 per section, warned, never in the first 10 s, only the chaser collides', () => {
  let sections = 0,
    count = 0
  const looks = new Set<string>()
  for (let seed = 0; seed < 60; seed++) {
    const route = new Route(seed, 'city-6')
    const all = rows(route, 40)
    sections += 40
    for (const { item } of all) {
      if (!item.against) continue
      count++
      looks.add(item.obstacle.id)
      expect(item.against).toBe('chaser')
      expect(item.z).toBeGreaterThanOrEqual(granny.first)
      for (const { item: other } of all) if (other !== item) expect(Math.abs(other.z - item.z)).toBeGreaterThanOrEqual(3)
      const first = item.moves![0]
      const warning = Math.ceil(c.warning * c.hz)
      expect(Math.abs(pose(item, first.tick - 1).lane)).toBe(2)
      expect(pose(item, first.tick - warning).lean).not.toBe(0)
      expect(first.tick).toBe(Math.max(40, Math.round((item.z * c.hz) / c.route.chaseSpeed) - granny.lead))
      expect(blocks(item, 'chaser', 6) && !blocks(item, 'runner', 6)).toBe(true)
      // She stops the chaser in her lane; the runner passes.
      const tick = first.tick + 5
      for (const role of ['chaser', 'runner'] as const) {
        const a = actor(item.z - 0.05)
        a.lane = pose(item, tick).lane
        advance(a, role, [], route, () => {}, tick)
        expect(a.hit).toBe(role === 'chaser' ? c.hitTicks : 0)
      }
    }
  }
  console.log('rules 6 people against the chaser per section', (count / sections).toFixed(2))
  expect(count / sections).toBeGreaterThan(1.5)
  expect(count / sections).toBeLessThan(3)
  expect([...looks].sort()).toEqual([...granny.looks].sort())
}, 60000)

it('rules 6 balance: the chaser meets at least 55 % as many blocking rows per 1,000 m as the runner (city-5: under 20 %)', () => {
  const exposure = (set: string) => {
    const n = { runner: 0, chaser: 0 }
    for (let seed = 0; seed < 40; seed++)
      for (const { item } of rows(new Route(seed, set), 28))
        for (const role of ['runner', 'chaser'] as const) {
          if (!blocks(item, role, new Route(seed, set).rules)) continue
          const t = Math.round(role === 'runner' ? ((item.z - c.lead) * c.hz) / c.speed.runner : (item.z * c.hz) / c.route.chaseSpeed)
          const p = pose(item, t)
          if (!p.open && Math.abs(p.lane) <= 1) n[role]++
        }
    return n.chaser / n.runner
  }
  const [before, after] = [exposure('city-5'), exposure('city-6')]
  console.log('chaser / runner blocking rows', before.toFixed(2), '->', after.toFixed(2))
  expect(before).toBeLessThan(0.2)
  expect(after).toBeGreaterThan(0.55)
  expect(after).toBeLessThan(0.85)
}, 60000)

it('drawn cars move smoothly: no speed jump above 0.002 m per tick between ticks (7.2 m/s²), at most 16 m/s, never backwards', () => {
  // Speed in metres per tick of each drawn car (by its id), sampled every half tick (the renderer draws between ticks).
  const check = (sample: (tick: number, out: Float64Array) => number, dir: number, from: number) => {
    const out = new Float64Array(24)
    const track = new Map<number, number[]>()
    for (let h = 0; h < 2400; h++) {
      const n = sample(from + h / 2, out)
      for (let k = 0; k < n; k++) {
        const xs = track.get(out[2 * k + 1]) ?? []
        xs[h] = out[2 * k]
        track.set(out[2 * k + 1], xs)
      }
    }
    let worst = 0,
      fastest = 0,
      steps = 0
    for (const xs of track.values())
      for (let h = 2; h < xs.length; h++) {
        if (xs[h] === undefined || xs[h - 1] === undefined || xs[h - 2] === undefined) continue
        const v1 = 2 * (xs[h] - xs[h - 1]),
          v0 = 2 * (xs[h - 1] - xs[h - 2])
        expect(dir * v1).toBeGreaterThan(0)
        worst = Math.max(worst, Math.abs(v1 - v0) * 2)
        fastest = Math.max(fastest, Math.abs(v1))
        steps++
      }
    expect(steps).toBeGreaterThan(1000)
    return { worst, fastest }
  }
  let worst = 0,
    fastest = 0,
    roads = 0
  for (const [set, seeds] of [['city-4', 20], ['city-6', 20]] as const)
    for (let seed = 0; seed < seeds; seed++) {
      const route = new Route(seed, set)
      for (const { item } of rows(route, 30)) {
        if (!item.vehicle) continue
        const w = width(route, item.z),
          from = Math.round(((item.z - c.lead) * c.hz) / c.speed.runner)
        const r = item.flow
          ? check((t, out) => {
              const n = cars(item, t, out, flowReach(w))
              for (let k = 0; k < n; k++) out[2 * k] = flowX(item, out[2 * k], w)
              return n
            }, item.flow.dir, from)
          : check((t, out) => crossCars(item, t, w, out), item.dir ?? 1, from)
        worst = Math.max(worst, r.worst)
        fastest = Math.max(fastest, r.fastest)
        roads++
      }
    }
  console.log('drawn cars: largest speed change per tick', worst.toFixed(5), 'm; top speed', (fastest * c.hz).toFixed(1), 'm/s; carriageways', roads)
  expect(roads).toBeGreaterThan(50)
  expect(worst).toBeLessThanOrEqual(0.002)
  expect(fastest * c.hz).toBeLessThanOrEqual(16)
}, 60000)
