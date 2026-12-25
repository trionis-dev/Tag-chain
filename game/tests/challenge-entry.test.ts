// The menu's challenge screen: what may be typed or pasted, and which street is played and sent.
import { expect, it } from 'vitest'
import { challengeUrl, goalUrl, parseChallenge, readChallenge, valid } from '../src/challenge'
import { Desk, freshSeed, readEntry } from '../src/challenge-entry'
import { open } from '../src/duel'
import { create } from '../src/recordings'
import { current } from '../src/routes'
import { strings } from '../src/strings'

const page = 'https://example.org/game/'
const goal = { metres: 400, ticks: 4000, wallet: 50, set: 18 }

it('reads a number with the side chosen on the screen, bounds included', () => {
  for (const seed of [1, 12345, 999999]) for (const role of ['runner', 'chaser'] as const) expect(readEntry(String(seed), role)).toEqual({ seed, role })
  for (const text of [' 12345\n', '№ 12345', '#12345', '012345']) expect(readEntry(text, 'chaser')).toEqual({ seed: 12345, role: 'chaser' })
})

it('names what is wrong with a number', () => {
  for (const text of ['', '  ', '\n']) expect(readEntry(text, 'runner')).toBe('empty')
  for (const text of ['0', '-1', '+1', '1.5', '1000000', '99999999999999999999', '1 2', '№']) expect(readEntry(text, 'runner')).toBe('seed')
  for (const seed of [3, 5, 8, 27, 56]) {
    expect(readEntry(String(seed), 'runner')).toBe('reserved')
    expect(readEntry(`${page}?challenge=${seed}`, 'runner')).toBe('reserved')
  }
})

it('reads a link exactly as the page address does, and its own side wins', () => {
  const links = [
    challengeUrl(12345, 'chaser', page),
    challengeUrl(12345, 'runner', page),
    challengeUrl(12345, undefined, page),
    page + '?tier=lite&seed=77',
    goalUrl(3, 'chaser', goal, '', page),
    goalUrl(12345, 'runner', goal, 'AbC-_9', page),
    goalUrl(12345, 'runner', { ...goal, metres: 99999 }, '', page),
  ]
  for (const link of links) {
    const read = readChallenge(link.slice(link.indexOf('?')))
    expect(read).not.toBeNull()
    for (const role of ['runner', 'chaser'] as const) expect(readEntry(link, role)).toEqual(read)
  }
  expect(readEntry('?challenge=12345&role=chaser', 'runner')).toEqual({ seed: 12345, role: 'chaser' })
})

it('finds the link inside a shared message', () => {
  const link = goalUrl(12345, 'runner', goal, 'AbC-_9', page)
  const read = readChallenge(link.slice(link.indexOf('?')))
  for (const text of [`Beat my 400 m\n${link}`, `Ready? (${link}).`, `«${link}»`, `Really?! ${page}?from=chat ${link}#top`]) expect(readEntry(text, 'chaser')).toEqual(read)
})

it('refuses other links and words without throwing', () => {
  for (const text of [
    page,
    page + '?role=runner',
    page + '?challenge=',
    page + '?challenge=abc',
    page + '?challenge=1&challenge=2',
    page + '?challenge=1&seed=2',
    page + '?goal=1.2.3.4',
    page + '?challenge=%E0%A4%A',
    'hello',
    '12a',
    '<img src=x>',
    '?'.repeat(5000),
  ])
    expect(readEntry(text, 'runner')).toBe('link')
})

it('keeps the route set a duel was recorded on, and knows when this build lacks it', () => {
  const read = readEntry(goalUrl(12345, 'runner', goal, '', page), 'chaser')
  if (typeof read === 'string') throw Error(read)
  expect(open(read)!.other.setId).toBe('city-18')
  const later = readEntry(goalUrl(12345, 'runner', { ...goal, set: 99 }, '', page), 'chaser')
  if (typeof later === 'string') throw Error(later)
  expect(open(later)).toBeNull()
})

it('draws only seeds that a link can name', () => {
  // 3, 5, 8, 27 and 56 belong to the scripted opponents: the draw goes on past them.
  const draws = [3, 5, 8, 27, 56, 4242].map((n) => (n - 0.5) / 999999)
  expect(freshSeed(() => draws.shift()!)).toBe(4242)
  expect(freshSeed(() => 0)).toBe(1)
  expect(freshSeed(() => 1 - Number.EPSILON)).toBe(999999)
})

it('plays the street it sends, for either side, until another is asked for', () => {
  const draws = [0.5, 0.5, 0.25]
  const desk = new Desk('runner', () => draws.shift()!)
  for (const role of ['runner', 'chaser'] as const) {
    desk.role = role
    const link = desk.link(page + '?debug&challenge=9#x')
    expect(link).toBe(`${page}?challenge=${desk.seed}&role=${role}`)
    expect(readChallenge(link.slice(link.indexOf('?')))).toEqual(desk.run())
    expect(parseChallenge(link.slice(link.indexOf('?')))).toEqual({ seed: desk.seed })
  }
  const old = desk.seed
  // The second draw gives the same street again and is skipped.
  desk.another()
  expect(desk.seed).not.toBe(old)
  expect(valid(desk.seed)).toBe(true)
})

it('starts a new challenge on the current route set', () => {
  const { role, seed } = new Desk('runner', () => 0.5).run()
  expect(create(role, undefined, seed)).toMatchObject({ seed, setId: current })
})

it('has every message in both languages', () => {
  const { uk, en } = strings
  expect(Object.keys(uk.dare)).toEqual(Object.keys(en.dare))
  expect(Object.keys(uk.dare.problems)).toEqual(Object.keys(en.dare.problems))
  for (const s of [uk, en]) {
    expect(s.dare.text).toContain('{n}')
    for (const text of [...Object.values(s.dare.problems), s.dare.name, s.dare.entry]) expect(text).toBeTruthy()
  }
})
