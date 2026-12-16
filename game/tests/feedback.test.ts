import { expect, it } from 'vitest'
import { bestKey, clock, closeCall, closeTicks, popScale, readBest, recordBest, Row, Streak } from '../src/feedback'
import { cashRow } from '../src/audio/sfx'
import { strings } from '../src/strings'

const memory = () => {
  const data = new Map<string, string>()
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data }
}

it('formats the run time as m:ss from 60 Hz ticks', () => {
  expect(clock(0, 60)).toBe('0:00')
  expect(clock(59, 60)).toBe('0:00')
  expect(clock(60 * 83, 60)).toBe('1:23')
  expect(clock(60 * 30 * 60, 60)).toBe('30:00')
  expect(clock(-5, 60)).toBe('0:00')
})

it('keeps the best metres per role and marks a new best', () => {
  const s = memory()
  expect(readBest(s, 'runner')).toBe(0)
  expect(recordBest(s, 'runner', 412.7)).toEqual({ best: 412, beaten: true })
  expect(s.data.get(bestKey('runner'))).toBe('412')
  expect(recordBest(s, 'runner', 300)).toEqual({ best: 412, beaten: false })
  expect(recordBest(s, 'runner', 412.9)).toEqual({ best: 412, beaten: false })
  expect(recordBest(s, 'chaser', 90)).toEqual({ best: 90, beaten: true })
  expect(readBest(s, 'runner')).toBe(412)
  s.data.set(bestKey('chaser'), 'junk')
  expect(readBest(s, 'chaser')).toBe(0)
})

it('tolerates failing or missing storage', () => {
  const broken = {
    getItem: () => {
      throw new Error('denied')
    },
    setItem: () => {
      throw new Error('quota')
    },
  }
  expect(readBest(broken, 'runner')).toBe(0)
  expect(recordBest(broken, 'runner', 50)).toEqual({ best: 50, beaten: true })
  expect(recordBest(undefined, 'chaser', 10)).toEqual({ best: 10, beaten: true })
})

it('counts a near-miss streak within the window and restarts after it', () => {
  const s = new Streak(240)
  expect(s.hit(100)).toBe(1)
  expect(s.hit(300)).toBe(2)
  expect(s.hit(540)).toBe(3)
  expect(s.hit(781)).toBe(1)
})

it('grows the cash pop for a row of pickups within the sound row window', () => {
  const r = new Row()
  expect(r.next(1000)).toBe(0)
  expect(r.next(1000 + cashRow - 1)).toBe(1)
  expect(r.next(1000 + 2 * cashRow - 2)).toBe(2)
  expect(r.next(1000 + 4 * cashRow)).toBe(0)
  expect(popScale(0)).toBe(1)
  expect(popScale(2)).toBeCloseTo(1.16)
  expect(popScale(50)).toBe(1.4)
})

it('has the feedback copy in both languages without banned words', () => {
  const keys = ['time', 'bribesPaid', 'bribesTaken', 'nearMisses', 'best', 'newBest', 'closeCall'] as const
  for (const lang of ['uk', 'en'] as const)
    for (const k of keys) {
      expect(strings[lang][k].length).toBeGreaterThan(0)
      expect(strings[lang][k]).not.toMatch(/ghost|coin|привид|монет/i)
    }
  expect(strings.uk.newBest).toBe('Новий рекорд')
  expect(strings.en.closeCall).toBe('Close!')
})

it('a near miss is a close call only within half a second of the player steering', () => {
  expect(closeTicks).toBe(30)
  expect(closeCall(100, 100)).toBe(true)
  expect(closeCall(130, 100)).toBe(true)
  expect(closeCall(131, 100)).toBe(false)
  // No input yet in the run: passing beside an obstacle is not a close call.
  expect(closeCall(5, -Infinity)).toBe(false)
})
