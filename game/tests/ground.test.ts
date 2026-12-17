// Ground detail (view only, visual/ground.ts): seeded placement on the open-air asphalt, clear of a crossing's zebras
// and stop lines, and the tier kits (lite draws nothing).
import { expect, it } from 'vitest'
import { groundHalf, groundMarks, junctionReach, markKinds, markReach, puddleFrom, zebraFrom } from '../src/visual/ground'
import { groundDrawn, groundKitFor } from '../src/visual/tiers'
import { crossHalf, zebraBars } from '../src/scenery'
import { length } from '../src/routes'

const max = groundKitFor('max', true),
  medium = groundKitFor('medium', true),
  lite = groundKitFor('lite', true)
const kinds = ['street', 'turn', 'crossing', 'courtyard']
/** A section of a kind with a cross road in the middle for a crossing, a van street on the right for a turn. */
const section = (index: number, kind: string) => ({
  index,
  kind,
  roads: kind === 'crossing' ? [index * length + 54] : [],
  van: kind === 'turn' ? { side: 1, z: index * length + 60 } : undefined,
})

it('is seeded: the same route seed and section give the same marks, other sections and seeds differ', () => {
  for (const kind of kinds) {
    expect(groundMarks(7, section(12, kind), max)).toEqual(groundMarks(7, section(12, kind), max))
    const a = JSON.stringify(groundMarks(7, section(12, kind), max).filter((m) => m.kind !== 'kerb').map((m) => [m.x, m.d - 12 * length]))
    expect(JSON.stringify(groundMarks(7, section(13, kind), max).filter((m) => m.kind !== 'kerb').map((m) => [m.x, m.d - 13 * length]))).not.toBe(a)
    expect(JSON.stringify(groundMarks(8, section(12, kind), max).filter((m) => m.kind !== 'kerb').map((m) => [m.x, m.d - 12 * length]))).not.toBe(a)
  }
})

it('keeps every mark on the asphalt of its own section; tyre marks only on the cross road', () => {
  for (let i = 0; i < 120; i++)
    for (const kind of kinds) {
      const s = section(i, kind)
      for (const m of groundMarks(3, s, max)) {
        const along = (Math.abs(Math.sin(m.yaw)) * m.w + Math.abs(Math.cos(m.yaw)) * m.l) / 2
        expect(m.d - along).toBeGreaterThanOrEqual(i * length)
        expect(m.d + along).toBeLessThanOrEqual((i + 1) * length)
        if (m.kind === 'tyre' || (m.kind === 'stain' && m.tone === 1 && Math.abs(m.yaw) > 1)) {
          // Along the cross road, inside its width (the side streets carry on as asphalt).
          expect(s.roads.some((zc) => Math.abs(m.d - zc) + m.w / 2 < crossHalf)).toBe(true)
          expect(Math.abs(m.x) + markReach(m)).toBeLessThan(groundHalf + 1)
        } else expect(Math.abs(m.x) + markReach(m)).toBeLessThanOrEqual(groundHalf)
        expect(markKinds).toContain(m.kind)
      }
    }
})

it('keeps zebras and stop lines clear on a crossing; worn paint sits exactly on zebra bars', () => {
  for (let i = 0; i < 200; i++) {
    const s = section(i, 'crossing'),
      zc = s.roads[0],
      bars = zebraBars(zc)
    for (const m of groundMarks(5, s, max)) {
      const along = (Math.abs(Math.sin(m.yaw)) * m.w + Math.abs(Math.cos(m.yaw)) * m.l) / 2,
        gap = Math.abs(m.d - zc)
      if (m.kind === 'wear') {
        expect(bars.some(([x0, x1, z0, z1]) => Math.abs(m.x - (x0 + x1) / 2) < 1e-9 && Math.abs(m.d - (z0 + z1) / 2) < 1e-9 && m.w <= x1 - x0 + 1e-9 && m.l <= z1 - z0 + 1e-9)).toBe(true)
        continue
      }
      // Nothing else reaches into the band of zebra and stop line on either side of the cross road.
      expect(gap + along <= zebraFrom || gap - along >= junctionReach).toBe(true)
    }
  }
})

it('leaves the kerb open where a side street meets it, and puddles clear of the runner path', () => {
  for (let i = 0; i < 200; i++) {
    const turn = section(i, 'turn')
    for (const m of groundMarks(9, turn, max)) {
      if ((m.kind === 'kerb' || m.kind === 'grate') && m.x > 0) expect(Math.abs(m.d - turn.van!.z)).toBeGreaterThan(crossHalf + 0.5)
      if (m.kind === 'puddle') expect(Math.abs(m.x) - markReach(m)).toBeGreaterThanOrEqual(puddleFrom - 1e-9)
    }
    const yard = groundMarks(9, section(i, 'courtyard'), max)
    for (const m of yard.filter((m) => m.kind === 'puddle')) expect(Math.abs(m.x) - markReach(m)).toBeGreaterThanOrEqual(puddleFrom - 1e-9)
  }
})

it('tiers: lite draws none, medium a reduced set of max, other section types none', () => {
  expect(groundDrawn(lite)).toBe(false)
  expect(groundKitFor('max', false)).toBe(lite)
  expect(groundDrawn(medium)).toBe(true)
  const count = (kit: typeof max, kind: string) => {
    const seen = new Map<string, number>()
    for (let i = 0; i < 100; i++) for (const m of groundMarks(4, section(i, kind), kit)) seen.set(m.kind, (seen.get(m.kind) ?? 0) + 1)
    return seen
  }
  for (const kind of kinds) expect(groundMarks(4, section(5, kind), lite)).toEqual([])
  for (const kind of ['park', 'pavement', 'underpass', 'arcade', 'station']) expect(groundMarks(4, section(5, kind), max)).toEqual([])
  expect(groundMarks(4, section(-1, 'street'), max)).toEqual([])
  const crossMax = count(max, 'crossing'),
    crossMedium = count(medium, 'crossing'),
    streetMax = count(max, 'street')
  for (const k of ['manhole', 'grate', 'patch', 'seam', 'stain', 'kerb', 'puddle']) expect(streetMax.get(k)).toBeGreaterThan(0)
  for (const k of ['wear', 'tyre']) expect(crossMax.get(k)).toBeGreaterThan(0)
  for (const k of ['seam', 'stain', 'wear', 'tyre', 'puddle']) expect(crossMedium.get(k) ?? 0).toBe(0)
  for (const k of ['manhole', 'grate', 'patch', 'kerb']) {
    expect(crossMedium.get(k)).toBeGreaterThan(0)
    expect(crossMedium.get(k)).toBeLessThanOrEqual(crossMax.get(k)!)
  }
  // Grate share near the kit's (75 % max, 50 % medium of kerb slots that are not a side street).
  const grates = (kit: typeof max) => count(kit, 'street').get('grate')! / (100 * 2 * 5)
  expect(grates(max)).toBeGreaterThan(0.65)
  expect(grates(max)).toBeLessThan(0.85)
  expect(grates(medium)).toBeGreaterThan(0.4)
  expect(grates(medium)).toBeLessThan(0.6)
})

it('stays within the mesh capacity for any window of three sections', async () => {
  const { markCapacity } = await import('../src/visual/ground')
  let most = 0
  for (let i = 0; i < 300; i++) {
    const n = (k: string) => groundMarks(11, section(i, k), max).length
    most = Math.max(most, ...kinds.map(n))
  }
  expect(3 * most).toBeLessThanOrEqual(markCapacity)
})
