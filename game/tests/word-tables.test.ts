// The words of the goals and of the challenge duels: the same lines and placeholders in Ukrainian and English.
import { describe, expect, it } from 'vitest'
import { duelWords } from '../src/duel-strings'
import { goalStrings } from '../src/goal-strings'

/** Every line of a table under its path ("tasks.bribes.runner"). Anything but text and tables of text is an error. */
const lines = (table: object, at = ''): [string, string][] =>
  Object.entries(table).flatMap(([key, v]: [string, unknown]) => {
    if (typeof v === 'string') return [[at + key, v] as [string, string]]
    if (!v || typeof v !== 'object') throw Error(at + key)
    return lines(v, at + key + '.')
  })
const marks = (text: string) => (text.match(/\{[^{}]*\}/g) ?? []).sort()
/** What differs between the two sides, as readable lines; empty when they match. */
function differences(uk: object, en: object) {
  const a = new Map(lines(uk)), b = new Map(lines(en))
  const out: string[] = []
  for (const key of new Set([...a.keys(), ...b.keys()])) {
    const x = a.get(key), y = b.get(key)
    if (x === undefined || y === undefined) out.push(`${key}: missing in ${x === undefined ? 'uk' : 'en'}`)
    else if (!x.trim() || !y.trim()) out.push(`${key}: empty in ${x.trim() ? 'en' : 'uk'}`)
    else if (marks(x).join() !== marks(y).join()) out.push(`${key}: ${marks(x).join() || 'none'} in uk, ${marks(y).join() || 'none'} in en`)
  }
  return out
}

describe('words in both languages', () => {
  it('of the goals and the wardrobe match', () => {
    expect(lines(goalStrings.uk).length).toBeGreaterThan(30)
    expect(differences(goalStrings.uk, goalStrings.en)).toEqual([])
  })
  // duelWords() lays the duel table over the common one, so both are walked here.
  it('of the challenge, the daily run and sharing match', () => {
    expect(lines(duelWords('uk')).map(([key]) => key)).toEqual(expect.arrayContaining(['duelShort', 'dayTry', 'cardShare', 'tips.hits.touch']))
    expect(differences(duelWords('uk'), duelWords('en'))).toEqual([])
  })
  it('are told apart when a line, its text or a placeholder is on one side only', () => {
    const uk = { a: '{n} з {m}', b: { c: 'так', d: 'ні' } }
    expect(differences(uk, { a: '{m} of {n}', b: { c: 'yes', d: 'no' } })).toEqual([])
    expect(differences(uk, { a: '{n} of {n}', b: { c: ' ' }, e: 'more' })).toEqual([
      'a: {m},{n} in uk, {n},{n} in en', 'b.c: empty in en', 'b.d: missing in en', 'e: missing in uk',
    ])
  })
})
