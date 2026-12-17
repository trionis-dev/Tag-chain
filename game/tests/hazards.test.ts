import { it, expect } from 'vitest'
import {
  Route,
  length,
  stages9,
  sample,
  stageIndex,
  scooterLaw,
  scooterSpot,
  worksLaw,
  worksCandidate,
  worksOpen,
  worksSpot,
  hazardBlocked,
  worksNeighbors,
} from '../src/routes'
import { content } from '../src/content'
import { pose, lanesOf, type Item } from '../src/world'
import { actor, advance, blocks } from '../src/simulation'
import { steer } from '../src/bot'
import { config as c } from '../src/config'
import { strings } from '../src/strings'

const quiet = () => {}
const put = (id: string, z: number, extra: Partial<Item> = {}): Item => ({ z, lane: extra.lane ?? 0, obstacle: content.obstacles.get(id), ...extra })

/** Every item of the first `sections` of a seed, each section once. */
function sectionsOf(seed: number, set: string, sections = 80) {
  const route = new Route(seed, set)
  const out: { i: number; items: Item[]; type: { stairs?: boolean; metro?: boolean } }[] = []
  for (let i = 0; i < sections; i++) {
    route.focus(i * length)
    const s = route.at(i)
    out.push({ i, items: s.items.slice(), type: s.type })
  }
  return { route, out }
}
/** Van or metro-end, the same predicate the route uses when it places roadworks. */
function endOf(route: Route) {
  return (i: number) => {
    if (i < 0) return false
    if (route.van(i)) return true
    const run = route.metro(i)
    return !!run && run.k === run.length - 1
  }
}

it('registry: an unbranded scooter and a roadworks barrier, both blocking both roles; salts stay clear of row salts', () => {
  expect(content.obstacles.get('scooter').kind).toBe('scooter')
  expect(content.obstacles.get('roadworks').kind).toBe('works')
  expect(content.obstacles.get('scooter').id).not.toMatch(/brand|xiaomi|segway|lime/i)
  for (const id of ['scooter', 'roadworks'])
    for (const role of ['runner', 'chaser'] as const) expect(blocks(put(id, 50), role, 9)).toBe(true)
  // F11: stages9 rows stay <= 8, so row salts (50 + row * 100 + n) stay below the hazard salts.
  for (const st of stages9) expect(Math.ceil(st.rows)).toBeLessThanOrEqual(8)
  expect(scooterLaw.salt).toBeGreaterThanOrEqual(930)
  expect(worksLaw.salt).toBeGreaterThanOrEqual(940)
  expect(scooterLaw.chance).toEqual([0, 0, 0.15, 0.2, 0.25, 0.25, 0.25])
  expect(worksLaw.chance).toEqual([0, 0.1, 0.12, 0.14, 0.16, 0.18, 0.2])
})

it('chances match the tables exactly, and a clash or a forbidden type skips the hazard', () => {
  for (let stage = 0; stage < scooterLaw.chance.length; stage++)
    for (let seed = 0; seed < 30; seed++)
      for (let index = 0; index < 4; index++) {
        const roll = sample(seed, index, scooterLaw.salt) < scooterLaw.chance[stage]
        expect(!!scooterSpot(seed, index, stage, false, [], [])).toBe(roll && scooterLaw.chance[stage] > 0)
        expect(scooterSpot(seed, index, stage, true, [], [])).toBeUndefined()
        const blocked = hazardBlocked(() => stage > 0 && index === 0, index)
        const works = worksCandidate(seed, index, stage, false)
        expect(!!works).toBe(sample(seed, index, worksLaw.salt) < worksLaw.chance[stage] && worksLaw.chance[stage] > 0)
        if (blocked) expect(worksCandidate(seed, index, stage, true)).toBeUndefined()
      }
  // A taken z, or a non-bundle within 3 m, skips the whole hazard.
  let found: { seed: number; z: number } | undefined
  for (let seed = 0; seed < 80 && !found; seed++) {
    const spot = scooterSpot(seed, 20, 4, false, [], [])
    if (spot) found = { seed, z: spot.z }
  }
  expect(found).toBeTruthy()
  expect(scooterSpot(found!.seed, 20, 4, false, [found!.z], [])).toBeUndefined()
  expect(scooterSpot(found!.seed, 20, 4, false, [], [found!.z + 1])).toBeUndefined()
})

it('wide is only lane -1 or 0, and a lane stays reachable when the next row is about 15 m later', () => {
  let earlier: ReturnType<typeof worksCandidate>
  let at = { seed: 0, index: 0 }
  for (let seed = 0; seed < 40 && !earlier; seed++)
    for (let index = 8; index < 16 && !earlier; index++) {
      earlier = worksCandidate(seed, index, 3, false)
      if (earlier) at = { seed, index }
    }
  expect(earlier).toBeTruthy()
  const row = earlier!
  expect([-1, 0]).toContain(row.lane)
  expect(lanesOf(put('roadworks', row.z, { lane: row.lane, wide: 2 }), 0)).toEqual([row.lane, row.lane + 1])
  expect([row.lane, row.lane + 1]).not.toContain(worksOpen(row.lane))
  // An earlier wide row 15 m before this one covers its open lane, so this row yields.
  const open = worksOpen(row.lane)
  const cover = (open === 1 ? 0 : -1) as -1 | 0
  expect([cover, cover + 1]).toContain(open)
  const yielded = worksSpot(at.seed, at.index, 3, false, [], [], [{ z: row.z - worksLaw.apart, lane: cover, index: at.index - 1 }])
  expect(yielded).toBeUndefined()
  // Just beyond 15 m the row stays, and with no neighbour its own open lane is free.
  const kept = worksSpot(at.seed, at.index, 3, false, [], [], [{ z: row.z - (worksLaw.apart + 0.01), lane: cover, index: at.index - 1 }])
  expect(kept).toMatchObject({ z: row.z, lane: row.lane, open })
  expect(lanesOf(put('roadworks', kept!.z, { lane: kept!.lane, wide: 2 }), 0)).not.toContain(kept!.open)
})

it('city-9 places scooters and roadworks by the law; city-1..8 place neither', () => {
  let scooters = 0,
    works = 0
  for (let seed = 0; seed < 12; seed++) {
    const { route, out } = sectionsOf(seed, 'city-9', 60)
    const isEnd = endOf(route)
    const seen = new Set<number>()
    for (const { i, items, type } of out) {
      for (let k = 1; k < items.length; k++) expect(items[k].z).toBeGreaterThan(items[k - 1].z)
      for (const it of items) {
        expect(seen.has(it.z), `shared z ${it.z}`).toBe(false)
        seen.add(it.z)
      }
      const rest = items.filter((it) => it.obstacle.kind !== 'scooter' && it.obstacle.kind !== 'works')
      const taken = rest.map((it) => it.z)
      const busy = rest.filter((it) => it.obstacle.kind !== 'cash').map((it) => it.z)
      const stage = stageIndex(stages9, i)
      const spot = scooterSpot(seed, i, stage, !!(type.stairs || type.metro), taken, busy)
      const got = items.find((it) => it.obstacle.kind === 'scooter')
      if (spot) {
        scooters++
        expect(got).toMatchObject({ z: spot.z, traffic: spot.traffic, dir: spot.dir, pace: 2, knock: 19 })
        expect(got?.vehicle).toBeUndefined()
        expect(got?.obstacle.id).toBe('scooter')
      } else expect(got).toBeUndefined()
      const bar = worksSpot(seed, i, stage, hazardBlocked(isEnd, i), taken, busy, worksNeighbors(seed, i, (n) => stageIndex(stages9, n), isEnd))
      const placed = items.find((it) => it.obstacle.kind === 'works')
      if (bar) {
        works++
        expect(placed).toMatchObject({ z: bar.z, lane: bar.lane, wide: 2 })
        expect([-1, 0]).toContain(placed!.lane)
        expect(worksOpen(placed!.lane as -1 | 0)).toBe(bar.open)
      } else expect(placed).toBeUndefined()
      // Neither a van section nor a metro end, nor the section beside one, holds roadworks.
      if (hazardBlocked(isEnd, i)) expect(placed).toBeUndefined()
      if (type.stairs || type.metro) expect(got).toBeUndefined()
    }
    // A lane stays reachable: no wide row within 15 m covers another's open lane.
    const bars = out.flatMap((s) => s.items.filter((it) => it.obstacle.kind === 'works'))
    for (const bar of bars) {
      const open = worksOpen(bar.lane as -1 | 0)
      expect(lanesOf(bar, 0)).not.toContain(open)
      for (const other of bars)
        if (other !== bar && Math.abs(other.z - bar.z) <= worksLaw.apart)
          expect([other.lane, other.lane + 1]).not.toContain(open)
    }
  }
  expect(scooters).toBeGreaterThan(20)
  expect(works).toBeGreaterThan(20)
  for (let n = 1; n <= 8; n++)
    for (const seed of [1, 4])
      for (const { items } of sectionsOf(seed, 'city-' + n, 24).out)
        expect(items.some((it) => it.obstacle.kind === 'scooter' || it.obstacle.kind === 'works')).toBe(false)
})

it('a scooter crosses twice as fast as a car and knocks 19; pace 1 stays the car cycle', () => {
  const car = put('car', 0, { traffic: 0, vehicle: true })
  const fast = put('scooter', 0, { traffic: 0, pace: 2, dir: 1 })
  const along = (item: Item, tick: number) => {
    const p = pose(item, tick)
    return (item.dir ?? 1) * (p.lane + p.slide)
  }
  expect(along(fast, 18) - along(fast, 0)).toBeCloseTo(1, 8)
  expect(along(car, 18) - along(car, 0)).toBeCloseTo(0.5, 8)
  // Pace omitted: the historical car formula, including the lean.
  for (const dir of [undefined, -1, 1] as const)
    for (const tick of [0, 1, 37, 74, 75, 111, 209, 210, 400]) {
      const item = put('car', 10, { traffic: 3, dir, vehicle: true })
      const t = (((tick - 3) % 210) + 210) % 210
      const x = (t - 75) / 36
      const lane = Math.floor(x + 0.5)
      const d = dir ?? 1
      const p = pose(item, tick)
      expect(p).toEqual({
        lane: d * lane,
        lean: d * (t % 36 >= 0 && x - lane >= -0.25 ? 1 : 0),
        slide: d * (x - lane),
        age: -Infinity,
        open: Math.abs(lane) > 1,
      })
    }
  // Tick 38, traffic 0, pace 2: x just past 0, so the scooter is in lane 0.
  const item = put('scooter', 40, { traffic: 0, pace: 2, knock: 19, dir: 1 })
  expect(pose(item, 38).lane).toBe(0)
  expect(pose(item, 38).open).toBe(false)
  const a = actor(item.z - 0.05)
  advance(a, 'runner', [], [item], quiet, 38)
  expect([a.knock, a.hit]).toEqual([19, c.hitTicks])
  const chaser = actor(item.z - 0.05)
  advance(chaser, 'chaser', [], [item], quiet, 38)
  expect(chaser.knock).toBe(19)
  // A car in the same pose still knocks 57.
  const vehicle = put('car', 40, { traffic: 0, vehicle: true })
  const driver = actor(vehicle.z - 0.05)
  const tick = 75 + 0 // x = 0 at t = 75 when traffic is 0
  expect(pose(vehicle, tick).lane).toBe(0)
  advance(driver, 'runner', [], [vehicle], quiet, tick)
  expect(driver.knock).toBe(57)
})

it('roadworks blocks its two lanes and is a near miss on the open one; the bot steps into that lane', () => {
  const bar = put('roadworks', 50, { lane: -1, wide: 2 })
  expect(lanesOf(bar, 0)).toEqual([-1, 0])
  for (const lane of [-1, 0]) {
    const a = actor(bar.z - 0.05)
    a.lane = lane
    advance(a, 'runner', [], [bar], quiet, 10)
    expect(a.hit, `lane ${lane}`).toBe(c.hitTicks)
    expect(a.knock).toBe(19)
  }
  const open = actor(bar.z - 0.05)
  open.lane = 1
  const heard: string[] = []
  advance(open, 'chaser', [], [bar], (name) => heard.push(name), 10)
  expect([open.hit, heard]).toEqual([0, ['nearMiss']])
  const bot = actor(47)
  bot.lane = -1
  expect(steer(bot, 'runner', [bar], 10)).toEqual(['R'])
  bot.lane = 1
  expect(steer(bot, 'runner', [bar], 10)).toEqual([])
  // A scooter in the actor's lane on arrival is dodged like traffic.
  const scooter = put('scooter', bot.z + 0.01, { traffic: 0, pace: 2, dir: 1, knock: 19 })
  bot.lane = 0
  expect(pose(scooter, 38).lane).toBe(0)
  expect(steer(bot, 'runner', [scooter], 38)).toEqual(['R'])
  bot.lane = 1
  expect(steer(bot, 'runner', [scooter], 38)).toEqual([])
})

it('names the scooter and the roadworks in both languages, with no banned words', () => {
  expect(Object.keys(strings.en).sort()).toEqual(Object.keys(strings.uk).sort())
  expect(strings.en.scooter).toBe('Scooter')
  expect(strings.uk.scooter).toBe('Самокат')
  expect(strings.en.roadworks).toBe('Roadworks')
  expect(strings.uk.roadworks).toBe('Ремонт дороги')
  for (const lang of ['en', 'uk'] as const)
    for (const k of ['scooter', 'roadworks'] as const) expect(strings[lang][k]).not.toMatch(/ghost|coin|привид|монет|lime|xiaomi/i)
})
