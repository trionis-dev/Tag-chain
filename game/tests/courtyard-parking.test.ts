// Cars parked in a courtyard stand in the side lanes only (sets city-10 and city-11); the frozen sets keep theirs.
import { expect, it } from 'vitest'
import { Route, length, sets } from '../src/routes'
import { dailyOpponent, scriptedRecordings } from '../src/recordings'

/** Lanes of the parked cars and everything else in the courtyards of a few routes. */
function yards(set: string, seeds = 12) {
  const lanes = { '-1': 0, 0: 0, 1: 0 } as Record<string, number>, rest: string[] = []
  for (let seed = 1; seed <= seeds; seed++) {
    const route = new Route(seed, set)
    for (let i = 0; i < 60; i++) {
      route.focus(i * length)
      const s = route.at(i)
      const yard = s.type.id === 'courtyard'
      for (const item of s.items) {
        if (yard && item.obstacle.id === 'car') lanes[item.lane]++
        else if (!yard) rest.push([seed, item.z.toFixed(2), item.lane, item.obstacle.id].join())
      }
    }
  }
  return { lanes, rest }
}
it.each([['city-8', 'city-10'], ['city-9', 'city-11']])('%s to %s: no parked car in the middle lane, both sides used, nothing outside the yards moved', (old, now) => {
  const a = yards(old), b = yards(now)
  expect(a.lanes[0]).toBeGreaterThan(20)
  expect(b.lanes[0]).toBe(0)
  expect(b.lanes[-1] + b.lanes[1]).toBe(a.lanes[-1] + a.lanes[0] + a.lanes[1])
  expect(Math.min(b.lanes[-1], b.lanes[1]) / Math.max(b.lanes[-1], b.lanes[1])).toBeGreaterThan(0.7)
  expect(b.rest).toEqual(a.rest)
  expect({ ...sets.get(now), id: old, sideParking: undefined }).toEqual({ ...sets.get(old), sideParking: undefined })
})
it('an officer behind a parked car steps out into the middle, so the far side stays open', () => {
  let officers = 0
  const route = new Route(4, 'city-10')
  for (let i = 0; i < 200; i++) {
    route.focus(i * length)
    const s = route.at(i)
    if (s.type.id !== 'courtyard') continue
    for (const car of s.items.filter((a) => a.obstacle.id === 'car')) {
      const officer = s.items.find((a) => Math.abs(a.z - car.z - 3.2) < 0.01)
      if (!officer) continue
      officers++
      expect(officer.lane).toBe(car.lane)
      expect(officer.moves!.map((m) => m.lane)).toEqual([0])
    }
  }
  expect(officers).toBeGreaterThan(5)
})
it('new runs and the daily run use the new parking', () => {
  expect(new Set(scriptedRecordings().map((r) => r.setId))).toEqual(new Set(['city-22']))
  expect(dailyOpponent('runner', 100001).setId).toBe('city-23')
})
