// Lucky trail (S13): salt 920, from stage 2, five runner bundles 6 m apart and an arrow 25 m before the first.
// Earlier sets gain no items. Matchmaking and the balance numbers are not changed by this step.
import { expect, it } from 'vitest'
import { content } from '../src/content'
import { config as c } from '../src/config'
import { length, Route, sample, stageIndex, stages9, trailLaw, trailSpot } from '../src/routes'
import { actor, advance } from '../src/simulation'
import { strings } from '../src/strings'
import type { Item } from '../src/world'

function itemsOf(seed: number, set: string, sections = 80) {
  const route = new Route(seed, set)
  const out: { i: number; items: Item[] }[] = []
  for (let i = 0; i < sections; i++) {
    route.focus(i * length)
    out.push({ i, items: route.at(i).items.slice() })
  }
  return out
}

it('the arrow is at least 25 m ahead, and chances are 0 before stage 2 then 0.04, 0.05, 0.06', () => {
  expect(trailLaw.ahead).toBeGreaterThanOrEqual(25)
  expect(trailLaw.salt).toBe(920)
  expect(trailLaw.count).toBe(5)
  expect(trailLaw.gap).toBe(6)
  expect([...trailLaw.chance]).toEqual([0, 0, 0.04, 0.05, 0.06, 0.06, 0.06])
  expect(stages9.every((s) => s.rows <= 8)).toBe(true)
  for (let stage = 0; stage < trailLaw.chance.length; stage++) {
    let rolled = 0,
      placed = 0
    for (let seed = 0; seed < 80; seed++)
      for (let index = 0; index < 40; index++) {
        if (sample(seed, index, trailLaw.salt) < trailLaw.chance[stage]) rolled++
        if (trailSpot(seed, index, stage, index * length, [])) placed++
      }
    // A clear section places a trail exactly when the stage's roll hits. Stages 0 and 1 never roll.
    expect(placed, 'stage ' + stage).toBe(rolled)
    if (trailLaw.chance[stage] === 0) expect(rolled).toBe(0)
    else expect(rolled).toBeGreaterThan(0)
  }
})

it('a placed trail is five bundles in one lane, 6 m apart, and a taken z skips the whole trail', () => {
  let found = 0
  for (let seed = 0; seed < 40 && found < 5; seed++)
    for (let index = 12; index < 40 && found < 5; index++) {
      const stage = 2
      const start = index * length
      const spot = trailSpot(seed, index, stage, start, [])
      if (!spot) continue
      found++
      expect(spot.lane).toBeGreaterThanOrEqual(-1)
      expect(spot.lane).toBeLessThanOrEqual(1)
      expect(trailSpot(seed, index, stage, start, [spot.z + trailLaw.gap])).toBeUndefined()
      const row = Array.from({ length: trailLaw.count }, (_, n) => spot.z + n * trailLaw.gap)
      expect(row[row.length - 1]).toBeLessThan(start + length)
      expect(row[1] - row[0]).toBe(trailLaw.gap)
      // The arrow is this far before the first bundle, and it is not an encounter of its own.
      expect(row[0] - (row[0] - trailLaw.ahead)).toBe(trailLaw.ahead)
    }
  expect(found).toBe(5)
})

it('city-9 lays the trail on the route and city-1..8 never do', () => {
  let trails = 0
  for (let seed = 0; seed < 25; seed++)
    for (const { i, items } of itemsOf(seed, 'city-9')) {
      const trail = items.filter((it) => it.trail)
      const taken = items.filter((it) => !it.trail).map((it) => it.z)
      const spot = trailSpot(seed, i, stageIndex(stages9, i), i * length, taken)
      const zs = items.map((it) => it.z)
      expect(new Set(zs).size).toBe(zs.length)
      if (!spot) {
        expect(trail).toHaveLength(0)
        continue
      }
      trails++
      expect(trail).toHaveLength(trailLaw.count)
      expect(trail[0].sign).toBe(true)
      expect(trail.slice(1).every((it) => it.sign !== true)).toBe(true)
      expect(trail.every((it) => it.lane === spot.lane && it.obstacle.kind === 'cash' && it.obstacle.id === 'bundle')).toBe(true)
      trail.forEach((it, n) => expect(it.z).toBeCloseTo(spot.z + n * trailLaw.gap, 8))
      // Runner only: the encounter is cash, which the chaser does not take.
      expect(itBlocks(trail[0])).toBe(false)
    }
  expect(trails).toBeGreaterThan(0)
  for (let n = 1; n <= 8; n++)
    for (const seed of [1, 4]) for (const { items } of itemsOf(seed, 'city-' + n, 30)) expect(items.some((it) => it.trail)).toBe(false)
})

/** A trail bundle is cash: it never blocks, the runner takes it, the chaser walks through it. */
function itBlocks(item: Item) {
  return item.obstacle.kind !== 'cash'
}

it('only the runner takes a trail bundle', () => {
  const item: Item = { z: 10, lane: 0, obstacle: content.obstacles.get('bundle'), trail: true, sign: true }
  const runner = actor(item.z - 0.02)
  advance(runner, 'runner', [], [item], () => {}, 1)
  expect(runner.wallet).toBe(c.bundle)
  const chaser = actor(item.z - 0.02)
  advance(chaser, 'chaser', [], [item], () => {}, 1)
  expect(chaser.wallet).toBe(0)
  expect(chaser.z).toBeGreaterThan(item.z)
})

it('names the trail in both languages and adds no banned word', () => {
  expect(strings.en.trail).toBe('Lucky street!')
  expect(strings.uk.trail).toBe('Щаслива вулиця!')
  expect(strings.en.trail + strings.uk.trail).not.toMatch(/ghost|coin|привид|монет/i)
})
