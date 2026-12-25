// The dawn after 30 minutes and the steps on the way to it (docs/dawn/README.md).
import { expect, it } from 'vitest'
import { cardRows, type CardFacts } from '../src/card'
import { lviv } from '../src/cities/lviv'
import { config } from '../src/config'
import { placeOf } from '../src/dawn'
import { goals, steps } from '../src/goals'
import { current, dailySet, length, Route } from '../src/routes'
import { runScenery, shown } from '../src/scenery'
import { dawnFrom, floor, lookAt, newLook, readability, runLook, weathers } from '../src/visual/daytime'

const numbers = (l: ReturnType<typeof newLook>) => [...l.sun.toArray(), ...l.fill.toArray(), ...l.sky.toArray(), ...l.fog.toArray(), l.far, l.lamp, l.glow]
const starts = [0, 2.5, 10, 24, 28.5]

it('every run ends in the same first light, whatever its hour and weather; before the last minutes nothing changes', () => {
  const ends = starts.flatMap((start) => weathers.all().map((w) => numbers(runLook(start, config.maxMinutes, w, newLook())).map((v) => +v.toFixed(6))))
  for (const end of ends) expect(end).toEqual(ends[0])
  const dawn = runLook(0, config.maxMinutes, weathers.get('overcast'), newLook())
  expect(dawn).toMatchObject({ night: false, lamp: 0 })
  expect(dawn.sun.r).toBeGreaterThan(0.6)
  for (const start of starts)
    for (const w of weathers.all())
      for (const m of [0, 7.3, 20, dawnFrom]) expect(numbers(runLook(start, m, w, newLook()))).toEqual(numbers(lookAt(start + m, w, newLook())))
})
it('the light changes smoothly and stays readable', () => {
  for (const start of starts)
    for (const w of weathers.all()) {
      let before = numbers(runLook(start, dawnFrom - 0.1, w, newLook()))
      for (let s = dawnFrom * 60; s <= config.maxMinutes * 60; s++) {
        const look = runLook(start, s / 60, w, newLook()),
          now = numbers(look)
        // Less than a twelfth of the scale a second.
        now.forEach((v, i) => expect(Math.abs(v - before[i])).toBeLessThan(0.08))
        expect(readability(look).ambient).toBeGreaterThanOrEqual(floor.ambient)
        expect(readability(look).contrast).toBeGreaterThanOrEqual(floor.contrast)
        before = now
      }
    }
})
it('Kyiv ends on a bridge and Lviv before a landmark, on any street of the current sets', async () => {
  await runScenery()
  for (const set of [current, dailySet])
    for (let seed = 1000; seed < 1040; seed++) {
      const end = config.speed.runner * 60 * config.maxMinutes
      const kyiv = new Route(seed, set),
        k = placeOf(kyiv, undefined, end),
        i = Math.floor(k.z / length)
      expect(shown(kyiv).typeAt(i).id).toBe('bridge')
      expect(k.z).toBeGreaterThan(end)
      const course = new Route(seed, set),
        l = placeOf(course, lviv, end),
        j = Math.floor(l.z / length)
      expect(shown(course, lviv).typeAt(j).id).toBe('street')
      expect(course.van(j)).toBeFalsy()
      expect(l.side).toBe(-1)
      expect(['rynok', 'svobody']).toContain(lviv.street(j).id)
    }
})
it('each step on the way opens a piece, and the last step is the end of the run', () => {
  expect(goals.filter((g) => g.kind === 'minutes').map((g) => g.n)).toEqual(steps)
  expect(steps.at(-1)).toBe(config.maxMinutes)
})
it('the card of a free runner says so; a duel keeps its own banner', () => {
  const facts: CardFacts = { role: 'runner', lang: 'uk', metres: 19800, ticks: 108000, hz: 60, bribes: 3, combo: 4, depth: 1, free: true }
  expect(cardRows(facts).verdict).toBe('Мене не спіймали!')
  expect(cardRows({ ...facts, lang: 'en' }).verdict).toBe('Nobody caught me!')
  expect(cardRows({ ...facts, free: undefined }).verdict).toBeUndefined()
  expect(cardRows({ ...facts, duel: { outcome: 'win', margin: 12, goal: 100 } }).verdict).toContain('12')
})
