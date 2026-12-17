// Underground ends (view only): the daylight card of a way out shows from inside the hall and is gone before the
// runner's eye rises above the street; the ceiling is brightest at its fixtures.
import { expect, it } from 'vitest'
import { Route, current, length, segments } from '../src/routes'
import { ground, places } from '../src/places'
import { ceilingGlow, exitLight } from '../src/visual/underground'

it('the daylight of a way out shows from inside the hall only, and is gone before the eye reaches the street', () => {
  for (const kind of ['underpass', 'arcade', 'underpass-turn', 'concourse']) {
    const r = new Route(5, current)
    r.typeAt = (i: number) => segments.get(i === 4 ? kind : 'street')
    const start = 4 * length,
      eye = places.get(kind).eye
    expect(exitLight(kind, length - 20), kind).toBeCloseTo(1, 6)
    for (let l = 0; l <= length; l += 0.25) {
      const o = exitLight(kind, l)
      expect(o).toBeGreaterThanOrEqual(0)
      expect(o).toBeLessThanOrEqual(1)
      // The card stands just past the top: once the eye is above street level it would hide the street.
      if (ground(r, start + l) + eye > 0) expect(o, `${kind} at ${l}`).toBe(0)
    }
  }
  // No way out to daylight: the closed metro halls and the escalator down; open air.
  for (const kind of ['station', 'metro-tunnel', 'metro-down', 'street', 'park'])
    for (let l = 0; l <= length; l += 1) expect(exitLight(kind, l)).toBe(0)
  expect(exitLight('metro-up', length - 20)).toBeCloseTo(1, 6)
})

it('an underground ceiling is brightest under its fixtures and darker between them', () => {
  expect(ceilingGlow(0, 10, [0], 10, 6, 1.8)).toBeCloseTo(1, 6)
  expect(ceilingGlow(0, 13, [0], 10, 6, 1.8)).toBeLessThan(0.8)
  expect(ceilingGlow(3, 10, [0], 10, 6, 1.8)).toBeLessThan(ceilingGlow(0, 10, [0], 10, 6, 1.8))
  expect(ceilingGlow(0, 13, [0], 10, 6, 1.8)).toBeGreaterThanOrEqual(0.58)
  expect(ceilingGlow(0, 16, [0], 10, 6, 1.8)).toBeCloseTo(1, 6)
})
