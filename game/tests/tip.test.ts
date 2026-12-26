// The advice after a short run (tip.ts): one line, from what the runner did.
import { expect, it } from 'vitest'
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
