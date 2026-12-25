// Rules 9 input and HUD copy (docs/design/action-rules.md, F11): `S` comes from a swipe up or Space / ArrowUp / W
// only when the route has the dash, play() drops `S` on older sets, and both string tables carry the same keys.
import { expect, it } from 'vitest'
import { Drags, Swipe, admit, dashRules, keyMap } from '../src/input'
import { config } from '../src/config'
import { strings } from '../src/strings'
import { sets } from '../src/routes'
import type { Action } from '../src/types'

const recogniser = (dash?: boolean) => {
  const sent: Action[] = []
  return { sent, swipe: new Swipe((a) => sent.push(a), dash) }
}

it('maps a swipe up to S only with the dash, and only on the move', () => {
  const on = recogniser(true)
  on.swipe.down(1, 200, 500, 0)
  on.swipe.move(1, 203, 500 - config.swipe)
  expect(on.sent).toEqual(['S'])
  // A swipe down, a vertical release without moves, and a cancelled swipe up (home gesture) send nothing.
  on.swipe.down(2, 200, 500, 1000)
  on.swipe.move(2, 200, 500 + config.swipe)
  on.swipe.down(3, 200, 500, 2000)
  on.swipe.up(3, 200, 500 - config.swipe * 2, 2050)
  on.swipe.down(4, 200, 880, 3000)
  on.swipe.move(4, 202, 870)
  on.swipe.up(4, 0, 0, 3100, true)
  // Lane swipes are unchanged.
  on.swipe.down(5, 200, 500, 4000)
  on.swipe.move(5, 200 - config.swipe, 495)
  expect(on.sent).toEqual(['S', 'L'])
  // Default (released sets): the same swipe up is no action.
  for (const off of [recogniser(), recogniser(false)]) {
    off.swipe.down(1, 200, 500, 0)
    off.swipe.move(1, 203, 500 - config.swipe)
    expect(off.sent).toEqual([])
  }
})

it('tells a tap on a round button from a swipe that started there', () => {
  const touch = (...points: [number, number][]) => {
    const d = new Drags()
    d.swiped = true
    d.down(36, 700)
    for (const [x, y] of points) d.move(x, y)
    return d.swiped
  }
  expect(touch()).toBe(false)
  expect(touch([40, 695], [36 + config.swipe - 1, 700])).toBe(false)
  expect(touch([36 + config.swipe, 700])).toBe(true)
  expect(touch([36, 700 - config.swipe])).toBe(true)
  // Out and back is still no tap.
  expect(touch([80, 700], [36, 700])).toBe(true)
})

it('maps Space, ArrowUp and W to S only with the dash', () => {
  const dash = keyMap(true),
    plain = keyMap()
  for (const k of ['Space', 'ArrowUp', 'KeyW']) {
    expect(dash[k]).toBe('S')
    expect(plain[k]).toBeUndefined()
  }
  expect(Object.values(plain)).not.toContain('S')
  for (const k of ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD']) expect(dash[k]).toBe(plain[k])
})

it('play() admits S only on rules >= 9: released sets never record it', () => {
  expect(dashRules).toBe(9)
  // The effective rules of a set's route (a set without `rules` plays rules 1, as Route reads it).
  const rules = (id: string) => sets.get(id).rules ?? 1
  for (const set of sets.all()) {
    expect(admit('S', rules(set.id))).toBe(rules(set.id) >= 9)
    for (const a of ['L', 'R', 'J'] as const) expect(admit(a, rules(set.id))).toBe(true)
  }
  for (const id of ['city-1', 'city-2', 'city-8']) expect(admit('S', rules(id))).toBe(false)
  expect(admit('S', rules('city-9'))).toBe(true)
})

const keys = (o: object, at = ''): string[] =>
  Object.entries(o).flatMap(([k, v]) =>
    v && typeof v === 'object' && !Array.isArray(v) ? keys(v, at + k + '.') : [at + k + (Array.isArray(v) ? '[' + v.length + ']' : '')],
  )

it('has equal key sets in the EN and UA tables, with the dash copy and no banned words', () => {
  expect(keys(strings.en).sort()).toEqual(keys(strings.uk).sort())
  for (const lang of ['uk', 'en'] as const)
    for (const k of ['dashRunner', 'dashChaser', 'dashReady', 'combo'] as const) {
      expect(strings[lang][k].length).toBeGreaterThan(0)
      expect(strings[lang][k]).not.toMatch(/ghost|coin|привид|монет/i)
    }
  expect(strings.en.combo.replace('{n}', '1.5')).toBe('Cash x1.5')
})
