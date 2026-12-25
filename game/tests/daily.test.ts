import { expect, it } from 'vitest'
import { dailyKey, dayKey, dayOf, markDaily, nextStreak, readDaily, readDay, recordDay, seedOf, shownStreak } from '../src/daily'
import { create, dailyOpponent, validate, LocalRecordingStore } from '../src/recordings'
import { encode } from '../src/wire'
import { playback } from '../src/playback'
import { capTicks } from '../src/config'
import { strings } from '../src/strings'
import type { Role } from '../src/types'

const days = ['2025-01-01', '2025-06-30', '2026-02-28', '2026-03-29', '2026-10-25']

it('date -> seed is pure, pinned, in 100000..999999, and differs from day to day', () => {
  expect(days.map(seedOf)).toEqual(days.map(seedOf))
  expect(days.map(seedOf)).toEqual([666374, 462909, 921913, 305303, 519895])
  const year = Array.from({ length: 3 * 366 }, (_, i) => dayOf(new Date(2025, 0, 1 + i)))
  const seeds = year.map(seedOf)
  for (const s of seeds) expect(s >= 100000 && s <= 999999 && Number.isInteger(s)).toBe(true)
  for (let i = 1; i < seeds.length; i++) expect(seeds[i]).not.toBe(seeds[i - 1])
  expect(new Set(seeds.slice(0, 365)).size).toBe(365)
})

it('the day is the local calendar day, around midnight and across daylight saving', () => {
  expect(dayOf(new Date(2026, 2, 28, 23, 59, 59, 999))).toBe('2026-03-28')
  expect(dayOf(new Date(2026, 2, 29, 0, 0, 0, 0))).toBe('2026-03-29')
  expect(dayOf(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31')
  expect(dayOf(new Date(2027, 0, 1, 0, 1))).toBe('2027-01-01')
  // Same local day, any hour: the same seed.
  expect(seedOf(dayOf(new Date(2026, 9, 25, 0, 30)))).toBe(seedOf(dayOf(new Date(2026, 9, 25, 23, 30))))
})

it('streak: next day adds one, same day counts once, a gap resets to 1, best is kept, a day back changes nothing', () => {
  let s = nextStreak({ last: '', streak: 0, best: 0 }, '2026-03-28')
  expect(s).toEqual({ last: '2026-03-28', streak: 1, best: 1 })
  s = nextStreak(s, '2026-03-28')
  expect(s.streak).toBe(1)
  // Across the daylight saving change (a 23-hour local day) and a month end.
  s = nextStreak(nextStreak(nextStreak(s, '2026-03-29'), '2026-03-30'), '2026-03-31')
  expect(s).toEqual({ last: '2026-03-31', streak: 4, best: 4 })
  s = nextStreak(s, '2026-04-01')
  expect(s.streak).toBe(5)
  s = nextStreak(s, '2026-04-03')
  expect(s).toEqual({ last: '2026-04-03', streak: 1, best: 5 })
  expect(nextStreak(s, '2026-04-02')).toBe(s)
  expect(shownStreak(s, '2026-04-04')).toEqual({ streak: 1, best: 5 })
  expect(shownStreak(s, '2026-04-05')).toEqual({ streak: 0, best: 5 })
})

it('streak storage: round trip, corrupt data and throwing storage are tolerated', () => {
  const data = new Map<string, string>()
  const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) }
  markDaily(storage, '2026-12-31')
  markDaily(storage, '2027-01-01')
  expect(JSON.parse(data.get(dailyKey)!)).toEqual({ last: '2027-01-01', streak: 2, best: 2 })
  expect(readDaily(storage)).toEqual({ last: '2027-01-01', streak: 2, best: 2 })
  for (const bad of ['{', '[]', '7', 'null', '{"last":3}', '{"last":"x","streak":-4,"best":"a"}']) {
    data.set(dailyKey, bad)
    expect(readDaily(storage).streak).toBe(0)
    expect(markDaily(storage, '2027-01-02').streak).toBe(1)
  }
  const broken = {
    getItem: () => {
      throw Error('private')
    },
    setItem: () => {
      throw Error('quota')
    },
  }
  expect(readDaily(broken)).toEqual({ last: '', streak: 0, best: 0 })
  expect(markDaily(broken, '2027-01-02').streak).toBe(1)
  expect(readDaily(undefined).streak).toBe(0)
})

it('F1: validate accepts the daily opponent for several days and both roles (city-27, v4, within the cap)', () => {
  for (const day of days.slice(0, 3))
    for (const role of ['runner', 'chaser'] as Role[]) {
      const r = dailyOpponent(role, seedOf(day))
      expect(r).toMatchObject({ v: 4, setId: 'city-27', seed: seedOf(day), role })
      expect(r.durationTicks).toBe(role === 'runner' ? 3696 : capTicks)
      expect(validate(JSON.parse(JSON.stringify(encode(r))))).toEqual(r)
      // Deterministic: everyone gets the same opponent that day.
      expect(dailyOpponent(role, seedOf(day))).toEqual(r)
    }
}, 60000)

it('a daily run against the daily opponent ends within the cap (player side on the autopilot from tick 0)', () => {
  const seed = seedOf(days[0])
  for (const role of ['runner', 'chaser'] as Role[]) {
    const other = dailyOpponent(role, seed)
    const player = create(role === 'runner' ? 'chaser' : 'runner', other)
    expect(player).toMatchObject({ v: 4, setId: 'city-27', seed })
    const end = role === 'runner' ? playback(other, player) : playback(player, other)
    expect(end.result).not.toBeNull()
    expect(end.tick).toBeLessThanOrEqual(capTicks)
  }
}, 60000)

it('a stored daily (city-9) recording is kept and listed but never matched while the current set is city-26', async () => {
  const data = new Map<string, string>()
  const store = new LocalRecordingStore({ getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) })
  const r = create('runner', dailyOpponent('chaser', seedOf(days[1])))
  r.durationTicks = 600
  await store.save(r)
  expect((await store.list())[0]).toEqual(r)
  for (let i = 0; i < 4; i++) expect(await store.pickOpponent('chaser', r.meta.rating)).toMatchObject({ setId: 'city-26' })
})

it('daily strings exist in both languages', () => {
  for (const lang of ['uk', 'en'] as const)
    for (const k of ['daily', 'dailyPick', 'dailyStreak'] as const) expect(strings[lang][k].length).toBeGreaterThan(0)
  expect(Object.keys(strings.en).sort()).toEqual(Object.keys(strings.uk).sort())
})

it('best of the day: the farthest run, the quickest catch, every try counted, a new day starts clean', () => {
  const data = new Map<string, string>()
  const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) }
  const day = '2026-12-31'
  expect(recordDay(storage, day, 'runner', 'chaser', 812.9)).toEqual({ before: 0, best: 812, beaten: true, tries: 1 })
  expect(recordDay(storage, day, 'runner', 'chaser', 812.2)).toEqual({ before: 812, best: 812, beaten: false, tries: 2 })
  expect(recordDay(storage, day, 'runner', 'chaser', 900)).toEqual({ before: 812, best: 900, beaten: true, tries: 3 })
  // A chaser is better with fewer metres, and only with a catch.
  expect(recordDay(storage, day, 'chaser', 'runner', 9000)).toMatchObject({ best: 0, beaten: false })
  expect(recordDay(storage, day, 'chaser', 'chaser', 1500)).toMatchObject({ before: 0, best: 1500, beaten: true })
  expect(recordDay(storage, day, 'chaser', 'chaser', 1600)).toMatchObject({ best: 1500, beaten: false })
  expect(recordDay(storage, day, 'chaser', 'runner', 100)).toMatchObject({ best: 1500, beaten: false })
  expect(recordDay(storage, day, 'chaser', 'chaser', 1400)).toMatchObject({ before: 1500, best: 1400, beaten: true })
  expect(readDay(storage, day)).toEqual({ day, tries: 8, runner: 900, chaser: 1400 })
  expect(readDay(storage, '2027-01-01')).toEqual({ day: '2027-01-01', tries: 0, runner: 0, chaser: 0 })
  expect(recordDay(storage, '2027-01-01', 'runner', 'chaser', 10)).toEqual({ before: 0, best: 10, beaten: true, tries: 1 })
})
it('best of the day: corrupt data and throwing storage read as a first try', () => {
  const data = new Map<string, string>()
  const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) }
  for (const bad of ['{', '7', 'null', '[]', '{"day":"2026-12-31","tries":-1,"runner":"x","chaser":1.5}']) {
    data.set(dayKey, bad)
    expect(readDay(storage, '2026-12-31')).toEqual({ day: '2026-12-31', tries: 0, runner: 0, chaser: 0 })
  }
  const broken = { getItem: () => { throw new Error('no') }, setItem: () => { throw new Error('no') } }
  expect(recordDay(broken, '2026-12-31', 'runner', 'chaser', 5)).toMatchObject({ beaten: true, tries: 1 })
})
