// Street extras of city-13 (docs/street-extras/README.md): the cash trail, kick scooters and road works.
import { expect, it } from 'vitest'
import { autopilot, steer } from '../src/bot'
import { config as c } from '../src/config'
import { content } from '../src/content'
import { crossing, cycle, ride, rideAt } from '../src/hazards'
import { playback } from '../src/playback'
import { create } from '../src/recordings'
import { edge13, extras13, length, Route, sets, stages9 } from '../src/routes'
import { actor, advance, blocks, initial, step } from '../src/simulation'
import { strings } from '../src/strings'
import type { Action, Role } from '../src/types'
import { pose, type Item } from '../src/world'

/** Sections 0..count of a seed on a set, each with its own copy of the items. */
function sections(seed: number, set: string, count = 80) {
  const route = new Route(seed, set)
  return Array.from({ length: count }, (_, i) => {
    route.focus(i * length)
    const s = route.at(i)
    return { i, type: s.type.id, van: !!s.van, items: s.items.slice() }
  })
}
const isWorks = (a: Item) => a.obstacle.kind === 'works'
const isScooter = (a: Item) => a.obstacle.kind === 'scooter'

it('city-13 is city-12 with the extras, a higher early edge and fewer late half-slot bundles', () => {
  const { id: _a, edge, stages, extras, ...now } = sets.get('city-13')
  const { id: _b, edge: _c, stages: before, ...old } = sets.get('city-12')
  expect(now).toEqual(old)
  expect([edge, extras]).toEqual([edge13, extras13])
  expect(before).toBe(stages9)
  expect(stages!.map(({ cash: _, ...s }) => s)).toEqual(stages9.map(({ cash: _, ...s }) => s))
  for (const s of sets.all()) expect(!!s.extras, s.id).toBe(['city-13', 'city-14', 'city-15', 'city-16', 'city-17', 'city-18', 'city-19', 'city-20', 'city-21', 'city-22', 'city-23', 'city-24', 'city-25', 'city-26', 'city-27'].includes(s.id))
})

it('older sets get none of it', () => {
  for (const set of ['city-1', 'city-8', 'city-10', 'city-11', 'city-12'])
    for (const { items } of sections(3, set, 60)) expect(items.some((a) => isWorks(a) || isScooter(a) || a.trail !== undefined)).toBe(false)
})

it('a trail is five bundles in one lane on a clear stretch, in the first minutes too, and never in a van section', () => {
  const { trail } = extras13
  let trails = 0,
    early = 0
  for (let seed = 0; seed < 60; seed++) {
    const all = sections(seed, 'city-13')
    const items = all.flatMap((s) => s.items)
    for (const s of all) {
      const own = s.items.filter((a) => a.trail !== undefined)
      if (!own.length) continue
      trails++
      if (s.i < 12) early++
      expect(trail.types).toContain(s.type)
      expect(s.i > 0 && !s.van).toBe(true)
      expect(own.map((a) => a.trail)).toEqual([0, 1, 2, 3, 4])
      expect(new Set(own.map((a) => a.lane)).size).toBe(1)
      own.forEach((a, n) => expect(a.z).toBeCloseTo(own[0].z + n * trail.gap, 8))
      const near = items.filter((a) => a.trail === undefined && a.z > own[0].z - trail.clear && a.z < own[4].z + trail.clear)
      expect(near).toEqual([])
    }
  }
  expect(trails).toBeGreaterThan(200)
  // Two minutes of running pass twelve sections: about half of the runs meet a trail by then or more.
  expect(early).toBeGreaterThan(30)
})

it('road works and scooters take the place of an officer row: one lane stays free, rows keep their distance', () => {
  const count = { works: 0, scooter: 0 }
  for (let seed = 0; seed < 40; seed++) {
    const rows: Item[] = []
    for (const s of sections(seed, 'city-13')) {
      const works = s.items.filter(isWorks),
        scooters = s.items.filter(isScooter)
      expect(works.length <= 1 && scooters.length <= 1).toBe(true)
      if (works.length) expect(extras13.works.types).toContain(s.type)
      if (scooters.length) expect(extras13.scooter.types).toContain(s.type)
      // Nothing of either kind in the first minute.
      if (s.i < 6) expect(works.length + scooters.length).toBe(0)
      if (s.van) expect(works.length + scooters.length).toBe(0)
      count.works += works.length
      count.scooter += scooters.length
      rows.push(...s.items.filter((a) => a.obstacle.kind !== 'cash' && blocks(a, 'runner', 9)))
      for (const w of works) expect([w.wide, [-1, 0].includes(w.lane)]).toEqual([2, true])
    }
    rows.forEach((a, k) => {
      if (!isWorks(a) && !isScooter(a)) return
      for (const b of [rows[k - 1], rows[k + 1]]) if (b) expect(Math.abs(a.z - b.z)).toBeGreaterThan(12)
    })
  }
  expect(Math.min(count.works, count.scooter)).toBeGreaterThan(200)
})

it('a scooter rides there and back without a jump, resting at the kerbs, and is in one lane at a time', () => {
  let last = rideAt(0, 0)
  expect(last.u).toBe(-ride.kerb)
  for (let t = 1; t <= 2 * cycle; t++) {
    const now = rideAt(0, t)
    expect(Math.abs(now.u - last.u)).toBeLessThanOrEqual(1 / ride.pace + 1e-9)
    if (!last.rest && !now.rest && now.u !== last.u) expect(Math.sign(now.u - last.u)).toBe(last.dir)
    last = now
  }
  const item: Item = { z: 50, lane: 0, ride: 0, obstacle: content.obstacles.get('scooter') }
  expect(pose(item, 0).open && pose(item, crossing + 1).open).toBe(true)
  expect(pose(item, crossing / 2)).toMatchObject({ lane: 0, open: false })
})

it('road works stop both roles in both lanes and are a near miss beside them; bots go round', () => {
  const works: Item = { z: 50, lane: -1, wide: 2, obstacle: content.obstacles.get('works') }
  for (const role of ['runner', 'chaser'] as const)
    for (const lane of [-1, 0, 1]) {
      const a = Object.assign(actor(49.95), { lane })
      const heard: string[] = []
      advance(a, role, [], [works], (name) => heard.push(name), 10)
      expect([a.hit, heard]).toEqual(lane < 1 ? [c.hitTicks, []] : [0, ['nearMiss']])
      const bot = Object.assign(actor(47), { lane })
      expect(steer(bot, role, [works], 10)).toEqual(lane < 1 ? ['R'] : [])
    }
})

it('a trail bundle pays its share, in whole dollars at every combo, and only the runner takes it', () => {
  const route = new Route(5, 'city-13')
  const { trail, dash } = { trail: extras13.trail, dash: route.dash! }
  for (const v of dash.values) expect(Number.isInteger(v * trail.share)).toBe(true)
  expect(Number.isInteger(dash.cashEnergy * trail.share)).toBe(true)
  let first: Item | undefined
  for (let i = 1; !first; i++) {
    route.focus(i * length)
    first = route.at(i).items.find((a) => a.trail === 0)
  }
  for (const role of ['runner', 'chaser'] as const) {
    const a = Object.assign(actor(first.z - 0.05), { lane: first.lane })
    advance(a, role, [], route, () => {}, 7)
    expect(a.lastZ).toBe(first.z)
    expect(a.wallet).toBe(role === 'runner' ? 40 : 0)
  }
})

it('runs with the extras replay to the tick', () => {
  let h = 0x811c9dc5
  for (let seed = 1; seed <= 6; seed++) {
    const route = new Route(seed, 'city-13')
    const inputs: Record<Role, [number, Action][]> = { runner: [], chaser: [] }
    let s = initial(c.bribe, 0)
    while (!s.result) {
      const pressed = { runner: autopilot(s, 'runner', route), chaser: autopilot(s, 'chaser', route) }
      for (const role of ['runner', 'chaser'] as const) for (const a of pressed[role]) inputs[role].push([s.tick, a])
      s = step(s, route, pressed).state
    }
    const [runner, chaser] = (['runner', 'chaser'] as const).map((role) =>
      Object.assign(create(role, undefined, seed), { setId: 'city-13', startWallet: role === 'runner' ? c.bribe : 0, durationTicks: s.tick, inputs: inputs[role], result: s.result }),
    )
    expect(playback(runner, chaser)).toEqual(s)
    const text = JSON.stringify([s, inputs])
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  }
  // Frozen once released: a change here means saved runs and duel links no longer replay.
  expect((h >>> 0).toString(16)).toBe('791ffecb')
}, 60000)

it('names the extras in both languages', () => {
  for (const lang of ['uk', 'en'] as const) for (const k of ['trail', 'works', 'scooter'] as const) expect(strings[lang].signs[k]).toBeTruthy()
})
