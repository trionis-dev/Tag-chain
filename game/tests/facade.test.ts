// Facade depth pieces (view only): the window grid of the facade atlas, seeded building looks, and pieces that line
// up with the windows, stay on the wall plane side of the pavement and fit the tier's share.
import { expect, it } from 'vitest'
import { facadeFloors, facadeGrid, facadeLook, facadePieces, facadeStyles, facadeWindows } from '../src/visual/facade'
import { facadeKitFor } from '../src/visual/tiers'

it('window columns of a facade quad sit on the atlas grid: 4 m apart, whole windows only', () => {
  for (const [u0] of facadeStyles) {
    const w = facadeWindows(u0, 12)
    expect(w.map((c) => c.o)).toEqual([2, 6, 10].map((o) => expect.closeTo(o, 6)))
    // Back to the atlas: the column centre is the window centre at u = (2k + 1) / 12 of the style shown.
    for (const c of w) {
      expect(u0 + c.o / facadeGrid.metresPerU).toBeCloseTo(c.u, 9)
      expect(c.u).toBeCloseTo((2 * c.k + 1) / 12, 9)
      expect(c.u).toBeGreaterThanOrEqual(u0)
      expect(c.u).toBeLessThanOrEqual(u0 + 0.5)
    }
  }
  // A wall cut short at a corner keeps only the windows it shows whole.
  expect(facadeWindows(0, 7).map((c) => c.k)).toEqual([0, 1])
  expect(facadeWindows(0, 3.1)).toHaveLength(1)
  expect(facadeWindows(0, 2.9)).toHaveLength(0)
  expect(facadeFloors(14)).toEqual({ floors: [4, 8, 12], top: 16 })
  expect(facadeFloors(20)).toEqual({ floors: [4, 8, 12, 16], top: 20 })
})

it('building looks are seeded: same seed same look, every style used, neighbours rarely repeat a style', () => {
  expect(facadeLook(7, 30, -8.5)).toEqual(facadeLook(7, 30, -8.5))
  const styles = new Set<number>(),
    casts = new Set<number>()
  let repeats = 0
  for (let b = 1; b < 400; b++) {
    const l = facadeLook(11, b, 8.5)
    styles.add(l.style)
    casts.add(l.cast)
    if (l.style === facadeLook(11, b - 1, 8.5).style) repeats++
    expect(facadeStyles.some(([u0, v]) => u0 === l.u0 && v === l.v)).toBe(true)
  }
  expect(styles.size).toBe(4)
  expect(casts.size).toBeGreaterThan(3)
  expect(repeats / 400).toBeLessThan(0.15)
  // Both sides of the street at the same distance are different buildings.
  let same = 0
  for (let b = 0; b < 200; b++) if (facadeLook(3, b, 8.5).style === facadeLook(3, b, -8.5).style) same++
  expect(same / 200).toBeLessThan(0.4)
})

it('pieces line up with the windows, stay inside their wall, out of the lanes, and keep to the tier shares', () => {
  expect(facadePieces(facadeKitFor('lite', true), facadeLook(1, 1, 8.5), 12, 17)).toEqual([])
  expect(facadePieces(facadeKitFor('max', false), facadeLook(1, 1, 8.5), 12, 17)).toEqual([])
  const max = facadeKitFor('max', true),
    medium = facadeKitFor('medium', true)
  let boxes = 0,
    mediumBoxes = 0,
    sills = 0
  for (let b = 0; b < 300; b++)
    for (const [span, h] of [[12, 14], [12, 17], [12, 20], [5.3, 17], [2.2, 14]] as const) {
      const look = facadeLook(5, b, -8.5),
        windows = facadeWindows(look.u0, span),
        { floors, top } = facadeFloors(h),
        pieces = facadePieces(max, look, span, h)
      if (span === 12) {
        boxes += pieces.length
        mediumBoxes += facadePieces(medium, look, span, h).length
      }
      for (const p of pieces) {
        // Along the wall: inside the quad (nothing hangs past a corner into a side street).
        expect(p.o - p.l / 2, `${b} ${span}`).toBeGreaterThanOrEqual(-1e-6)
        expect(p.o + p.l / 2, `${b} ${span}`).toBeLessThanOrEqual(span + 1e-6)
        // Out from the wall: at most 1.1 m, and anything deeper than a ledge is above head height.
        expect(p.out + p.depth / 2).toBeLessThanOrEqual(1.1)
        if (p.out + p.depth / 2 > 0.3) expect(p.y - p.h / 2).toBeGreaterThan(3)
        if (p.depth > 0.6 && p.out > 0 && !p.tilt) expect(p.y).toBeGreaterThan(8)
        // Behind the wall line: only on the roof.
        if (p.out < 0) expect(p.y - p.h / 2).toBeGreaterThanOrEqual(top - 1e-6)
        // A sill sits under a window of the atlas grid, on a floor line.
        if (p.depth === 0.2 && p.h === 0.1) {
          sills++
          expect(windows.some((w) => Math.abs(w.o - p.o) < 1e-9)).toBe(true)
          expect(floors.some((y) => Math.abs(y + facadeGrid.sill - 0.05 - p.y) < 1e-9)).toBe(true)
        }
      }
    }
  expect(sills).toBeGreaterThan(0)
  // Shares per 12 m building (12 triangles a box): max about 7, medium at most 3.
  expect(boxes / 900).toBeLessThan(7.5)
  expect(mediumBoxes / 900).toBeLessThanOrEqual(3)
})
