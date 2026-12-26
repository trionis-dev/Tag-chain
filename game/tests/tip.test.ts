// The advice after a short run (tip.ts): one line, from what the runner did.
import { expect, it } from 'vitest'
import { duelWords } from '../src/duel-strings'
import { tip, tipText, tipWords, type Doings } from '../src/tip'

const did = (over: Partial<Doings> = {}): Doings => ({ moves: 9, dashes: 1, hits: 1, cash: 2, ...over })

it('names the plainest thing that was missing', () => {
  expect(tip(did({ moves: 0, dashes: 0, hits: 4, cash: 0 }))).toBe('steer')
  // Dashes alone are no steering.
  expect(tip(did({ moves: 3, dashes: 3 }))).toBe('steer')
  expect(tip(did({ hits: 2, cash: 0 }))).toBe('hits')
  expect(tip(did({ cash: 0, dashes: 0 }))).toBe('cash')
  expect(tip(did({ dashes: 0 }))).toBe('dash')
  expect(tip(did())).toBeUndefined()
})
it('has words for a finger and for a keyboard in both languages', () => {
  for (const lang of ['uk', 'en'] as const)
    for (const t of Object.keys(tipWords[lang]) as (keyof (typeof tipWords)['uk'])[])
      for (const finger of [true, false]) {
        const text = tipText(lang, t, 3, finger)
        expect(text).not.toMatch(/[{}]|undefined/)
        expect(text.length).toBeLessThan(68)
        if (!finger) expect(text).not.toMatch(/свайп|swipe/i)
      }
  expect(tipText('en', 'hits', 3, true)).toContain('3 knocks')
})
it('keeps the same lines, variants and numbers in both string tables', () => {
  const uk = duelWords('uk').tips, en = duelWords('en').tips
  expect(Object.keys(uk)).toEqual(['steer', 'hits', 'cash', 'dash'])
  expect(Object.keys(en)).toEqual(Object.keys(uk))
  for (const t of Object.keys(uk) as (keyof typeof uk)[]) {
    const a: Record<string, string> = uk[t], b: Record<string, string> = en[t]
    expect(Object.keys(a), t).toEqual(Object.keys(b))
    for (const k of Object.keys(a)) {
      expect(a[k], t).toMatch(/^Порада: /)
      expect(b[k], t).toMatch(/^Tip: /)
      expect(b[k], t).not.toMatch(/[а-яіїєґ]/i)
      expect(a[k].includes('{n}'), t).toBe(b[k].includes('{n}'))
    }
  }
})
