import { it, expect } from 'vitest'
import { Route, length, sets, segments, metroKinds, metroLaw, stages7, stages8, stageIndex, edge7, pressure7 } from '../src/routes'
import { config as c } from '../src/config'
import { actor, advance, initial, step } from '../src/simulation'
import { steer } from '../src/bot'
import { ceilingAt, ground, head, metroFloor, placeAt, places, tail, underground } from '../src/places'
import { tileLights } from '../src/visual/tiles'
import { strings } from '../src/strings'
import { playtest } from '../src/debug'
import { trial } from '../src/trial'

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
/** FNV-1a digest of the section types of sections 0..189 for 100 seeds. */
function types(set: string) {
  let h = 0x811c9dc5
  for (let seed = 0; seed < 100; seed++) {
    const r = new Route(seed, set)
    for (let i = 0; i < 190; i++) for (const ch of r.typeAt(i).id + ',') h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193)
  }
  return (h >>> 0).toString(16)
}
const metro = new Set<string>(metroKinds)

it('city-8 is city-7 plus rules 8 and the metro stage chance', () => {
  // S12: current moved to city-9. This assertion stays on city-8.
  expect(sets.get('city-8').rules).toBe(8)
  const [a, b] = [sets.get('city-7'), sets.get('city-8')]
  expect(b).toMatchObject({ rules: 8, weights: a.weights, edge: edge7, pressure: pressure7, ambush: a.ambush, granny: a.granny })
  expect(b.stages!.map(({ metro: _, ...s }) => s)).toEqual(stages7)
  expect(stages8.map((s) => s.metro)).toEqual([0, 0, 0.15, 0.15, 0.15, 0.15, 0.15])
  // No set draws a metro type by weight or stage list: a metro run is placed only as a unit.
  for (const set of sets.all()) {
    for (const id of metroKinds) expect(set.weights[id]).toBeUndefined()
    for (const st of set.stages ?? []) for (const id of metroKinds) expect(st.types).not.toContain(id)
  }
})

it('registers the four metro types with a place, a tunnel light and a sign; only the escalators carry stairs', () => {
  for (const id of metroKinds) {
    const t = segments.get(id),
      p = places.get(id)
    expect([t.metro, t.cars, t.bend, t.traffic]).toEqual([true, false, false, undefined])
    expect(!!t.stairs).toBe(id === 'metro-down' || id === 'metro-up')
    expect(underground(p)).toBe(true)
    expect(p.sky).toBe(0)
    expect(p.eye).toBeLessThan(p.ceiling - 0.4)
    expect(tileLights.get(id).mode).toBe('tunnel')
    for (const lang of ['uk', 'en'] as const) expect((strings[lang].signs as Record<string, string>)[id]).toBeTruthy()
  }
  expect([head(places.get('metro-down')), tail(places.get('metro-down'))]).toEqual([0, metroFloor])
  expect([head(places.get('metro-up')), tail(places.get('metro-up'))]).toEqual([metroFloor, 0])
  for (const id of ['station', 'metro-tunnel']) expect([head(places.get(id)), tail(places.get(id))]).toEqual([metroFloor, metroFloor])
})

it('metro runs: descent, station, one or two tunnels, ascent; only from a stage with metro; neighbours keep the street rules', () => {
  let runs = 0,
    two = 0
  const firstStart: number[] = []
  // Every condition is checked for every section of every seed; failures are collected and asserted once (an
  // `expect` per check made the test pass the 5 s limit on a CI runner).
  const bad: string[] = []
  const check = (ok: unknown, what: string, seed: number, i: number) => {
    if (!ok) bad.push(`${what} seed ${seed} section ${i}`)
  }
  for (let seed = 0; seed < 300; seed++) {
    const r = new Route(seed, 'city-8')
    let first = -1
    for (let i = 1; i < 190; i++) {
      const [a, b] = [r.typeAt(i - 1), r.typeAt(i)]
      const run = r.metro(i)
      check(metro.has(b.id) === !!run, 'metro type without a run or a run without a metro type', seed, i)
      if (run) {
        const want = run.k === 0 ? 'metro-down' : run.k === 1 ? 'station' : run.k === run.length - 1 ? 'metro-up' : 'metro-tunnel'
        check(b.id === want, 'order inside the run', seed, i)
        check(run.length === 4 || run.length === 5, 'run length', seed, i)
        if (run.k === 0) {
          runs++
          if (run.length === 5) two++
          if (first < 0) first = i
          check(stages8[stageIndex(stages8, i)].metro! > 0, 'run in a stage without metro', seed, i)
          // The whole run is ahead of the street on both sides: nothing with stairs, no crossing, no other metro.
          for (const n of [r.typeAt(i - 1), r.typeAt(i + run.length)]) {
            check(!n.metro, 'metro next to a run', seed, i)
            check(!(n.stairs || n.traffic), 'stairs or a crossing next to a run', seed, i)
          }
        }
      } else check(stages8[stageIndex(stages8, i)].types.includes(b.id), 'type outside its stage', seed, i)
      // Rules 6 adjacency still holds everywhere (the two escalators are never neighbours).
      check(!(b.id === a.id && !b.metro), 'same type twice', seed, i)
      check(!(a.bend && b.bend), 'two bends', seed, i)
      check(!(a.stairs && (b.stairs || b.traffic)), 'stairs before stairs or a crossing', seed, i)
      check(!(a.traffic && b.stairs), 'a crossing before stairs', seed, i)
      // A metro section's neighbours inside the run are metro sections at the lower level.
      if (a.metro && b.metro) check(tail(places.get(a.id)) === head(places.get(b.id)), 'level inside the run', seed, i)
    }
    if (first > 0) firstStart.push(first)
  }
  expect(bad).toEqual([])
  // Each length about half the time; runs at most one per `gap` + 1 sections.
  expect(two / runs).toBeGreaterThan(0.4)
  expect(two / runs).toBeLessThan(0.6)
  expect(runs / 300).toBeLessThan(190 / (metroLaw.gap + 1))
  // The first metro: a runner at full speed passes 6.1 sections a minute. Median about 3 minutes in, 9 in 10 by 5 minutes.
  const perMinute = (c.speed.runner * 60) / length
  const minutes = firstStart.map((i) => i / perMinute).sort((x, y) => x - y)
  expect(firstStart.length).toBe(300)
  expect(minutes[0]).toBeGreaterThanOrEqual(stages8[2].from / perMinute)
  expect(minutes[150]).toBeGreaterThan(2.5)
  expect(minutes[150]).toBeLessThan(3.5)
  expect(minutes[Math.floor(300 * 0.9)]).toBeLessThan(5)
})

it('metro runs are deterministic: same seed, any traversal order, same types and items', () => {
  for (let seed = 0; seed < 20; seed++) {
    const forward = new Route(seed, 'city-8'),
      backward = new Route(seed, 'city-8'),
      fresh = new Route(seed, 'city-8')
    const ids = (r: Route, list: number[]) => list.map((i) => r.typeAt(i).id)
    const up = Array.from({ length: 120 }, (_, i) => i)
    const shuffled = up.slice().sort((x, y) => ((x * 7919 + seed) % 120) - ((y * 7919 + seed) % 120))
    const a = ids(forward, up)
    expect(ids(backward, up.slice().reverse()).reverse()).toEqual(a)
    expect(shuffled.map((i) => fresh.typeAt(i).id)).toEqual(shuffled.map((i) => a[i]))
    const items = (r: Route, order: number[]) => {
      const out: Record<number, string> = {}
      for (const i of order) {
        r.focus(i * length)
        out[i] = JSON.stringify(r.at(i).items)
      }
      return out
    }
    expect(items(backward, up.slice(0, 60).reverse())).toEqual(items(forward, up.slice(0, 60)))
  }
})

it('city-8 digest (changes only on purpose); city-1 to city-7 digests unchanged', () => {
  expect(digest('city-8')).toBe('d189aedf')
  expect(types('city-8')).toBe('3f0ebde9')
  // Released and current sets: the same values as rules6.test.ts and rules7.test.ts, plus city-1 and city-2 and the
  // section types of all seven (taken at the base commit 73560d1).
  expect(['city-1', 'city-2', 'city-3', 'city-4', 'city-5', 'city-6', 'city-7'].map(digest)).toEqual(['c1d1361', '647fe4d7', '6508bcd4', '4ae3f6f2', '2369c157', '61e64e85', '5a9a7288'])
  expect(['city-1', 'city-2', 'city-3', 'city-4', 'city-5', 'city-6', 'city-7'].map(types)).toEqual(['4f3657c9', 'e8c9256', '51dcfbe7', '51dcfbe7', '51dcfbe7', '1058b58c', '8c4a46e6'])
}, 120000)

it('escalators slow both roles like stairs; station and tunnel do not; no cars below the street', () => {
  const r = new Route(3, 'city-8')
  let i = 2
  while (!r.metro(i) || r.metro(i)!.k !== 0) i++
  const run = r.metro(i)!
  const speedAt = (z: number, role: 'runner' | 'chaser') => {
    const a = actor(z)
    advance(a, role, [], r, () => {}, 1)
    return (a.z - z) * c.hz
  }
  for (const role of ['runner', 'chaser'] as const) {
    const open = speedAt((i - 1) * length + 50, role)
    expect(speedAt(i * length + 3, role)).toBeCloseTo(open * 0.55, 6)
    expect(speedAt(i * length + 54, role)).toBeCloseTo(open, 6)
    expect(speedAt((i + 1) * length + 3, role)).toBeCloseTo(open, 6)
    expect(speedAt((i + run.length - 1) * length + 104, role)).toBeCloseTo(open * 0.55, 6)
  }
  for (let seed = 0; seed < 40; seed++) {
    const route = new Route(seed, 'city-8')
    for (let j = 10; j < 80; j++) {
      if (!route.metro(j)) continue
      route.focus(j * length)
      expect(route.at(j).items.some((a) => a.vehicle || a.flow || a.traffic !== undefined)).toBe(false)
    }
  }
})

it('ground runs down the escalator to the lower level and back up, continuous, the camera always under the ceiling', () => {
  const r = new Route(3, 'city-8')
  let i = 2
  while (!r.metro(i) || r.metro(i)!.k !== 0) i++
  const n = r.metro(i)!.length
  const from = i * length,
    to = (i + n) * length
  expect(ground(r, from + 1)).toBeCloseTo(0, 6)
  expect(ground(r, from + length - 1)).toBeCloseTo(metroFloor, 6)
  expect(ground(r, to - 1)).toBeCloseTo(0, 6)
  let last = ground(r, from - 0.5)
  for (let d = from - 0.5; d < to + 0.5; d += 0.25) {
    const y = ground(r, d)
    // Escalator slope 16 m over 104 m (0.04 per step); kerb ramps of 0.15 m at street boundaries.
    expect(Math.abs(y - last)).toBeLessThan(0.16)
    last = y
    const p = placeAt(r, d)
    if (d > from + 12 && d < to - 12) {
      // Below the street, no daylight: the place has no sky (so no time of day, see render.ts `atmosphere`).
      expect(p.sky).toBe(0)
      expect(y + p.eye).toBeLessThan(ceilingAt(r, d) - 0.25)
    }
  }
  // Station and tunnel are closed at both ends: their look is their own all through.
  for (let k = 1; k < n - 1; k++) {
    const id = r.typeAt(i + k).id
    for (const l of [12, 54, 96]) expect(placeAt(r, (i + k) * length + l).light).toBeCloseTo(places.get(id).light, 6)
  }
})

it('debug playtest hooks: set, stage and metro parse only with ?debug; the metro start lands 1 to 2 sections before a descent', () => {
  expect(playtest('?debug&set=city-8')).toEqual({ stage: null, set: 'city-8', metro: false })
  expect(playtest('?debug&set=city-8&stage=4&metro')).toEqual({ stage: 4, set: 'city-8', metro: true })
  expect(playtest('?set=city-8&stage=4&metro')).toEqual({ stage: null, set: null, metro: false })
  expect(playtest('?debug&set=../x&stage=0')).toEqual({ stage: null, set: null, metro: false })
  expect(trial('city-99', 5, null, false)).toBeNull()
  expect(trial('city-8', 5, 3, false)).toEqual({ set: 'city-8', seed: 5, stage: 3 })
  for (const [seed, stage] of [[1, null], [42, null], [7, 5], [9, 1]] as const) {
    const t = trial('city-8', seed, stage, true)!
    expect(t.seed).toBeGreaterThanOrEqual(seed)
    const k = t.stage! - 1
    expect(stages8[k].metro).toBeGreaterThan(0)
    if (stage && stages8[stage - 1].metro) expect(t.stage).toBe(stage)
    const r = new Route(t.seed, 'city-8')
    const at = [1, 2].find((n) => r.metro(stages8[k].from + n)?.k === 0)
    expect(at).toBeDefined()
  }
})
