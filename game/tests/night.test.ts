import { expect, it } from 'vitest'
import { lookAt, newLook, weathers } from '../src/visual/daytime'
import { windowHash, windowOn, windowShare } from '../src/visual/night'
import { skylineSeed } from '../src/skins/kyiv'

/** Mean lit share of a block of windows (world cells, floors, window index) at a glow. */
function share(glow: number) {
  let sum = 0,
    n = 0
  for (let x = -40; x < 40; x++)
    for (let f = 1; f < 5; f++)
      for (let k = 0; k < 6; k++) {
        sum += windowOn(windowHash(x * 3, -x * 7 + 1, f * 8 + k), glow)
        n++
      }
  return sum / n
}

it('lights no window by day, some at dusk and the intended share at night', () => {
  const clear = weathers.get('clear')
  const glow = (minute: number) => lookAt(minute, clear, newLook()).glow
  expect(glow(2)).toBe(0)
  expect(glow(10)).toBe(0)
  expect(share(glow(2))).toBe(0)
  const dusk = share(glow(19)),
    night = share(glow(27))
  expect(dusk).toBeGreaterThan(0.05)
  expect(dusk).toBeLessThan(night)
  expect(glow(27)).toBe(1)
  expect(Math.abs(night - windowShare)).toBeLessThan(0.05)
})

it('keeps one hash per window: the same cell always gives the same light, neighbours differ', () => {
  const a = windowHash(12, -3401, 17),
    b = windowHash(12, -3401, 17)
  expect(a).toBe(b)
  expect(a).toBeGreaterThanOrEqual(0)
  expect(a).toBeLessThan(1)
  const row = Array.from({ length: 40 }, (_, i) => windowHash(i, -3401, 17))
  expect(new Set(row.map((h) => h < windowShare)).size).toBe(2)
})

it('gives sections their own skyline offset and mirror, the same every time', () => {
  const seeds = Array.from({ length: 200 }, (_, i) => skylineSeed(i))
  expect(skylineSeed(37)).toEqual(skylineSeed(37))
  expect(seeds.every((s) => s.city >= 0 && s.city < 2 && s.far >= 0 && s.far < 2 && s.clouds >= 0 && s.clouds < 2)).toBe(true)
  const mirrored = seeds.filter((s) => s.mirror < 0).length
  expect(mirrored).toBeGreaterThan(60)
  expect(mirrored).toBeLessThan(140)
  expect(new Set(seeds.map((s) => Math.round(s.city * 8))).size).toBeGreaterThan(12)
})
