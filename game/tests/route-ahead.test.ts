import { it, expect } from 'vitest'
import { Route, length } from '../src/routes'
import type { Item } from '../src/world'

/** What `ahead` must return: the first matching encounter in the section under the query and the next one. */
function focused(route: Route, z: number, consumed: number) {
  const from = Math.max(z, consumed)
  const i = Math.max(0, Math.floor(from / length))
  for (let j = i; j <= i + 1; j++) {
    route.focus(j * length)
    const item = route.at(j).items.find((it) => it.z > consumed && it.z >= z - 1e-8)
    if (item) return item
  }
}

const sets = ['city-1', 'city-6', 'city-8', 'city-9'] as const

it('distant ahead matches a focused window while the live slots stay put', () => {
  for (const set of sets)
    for (const seed of [1, 7, 42]) {
      const route = new Route(seed, set)
      route.focus(0)
      const window = route.slots.map((s) => ({ slot: s, index: s.index, items: s.items.slice() }))
      const oracle = new Route(seed, set)
      const far = 180 * length
      // Fine steps: `consumed` advances inside a section, which used to rebuild it every call.
      for (let z = far; z < far + 6 * length; z += 4.5) {
        for (const consumed of [z - 30, z - 0.4, z, Math.max(0, z - 80)]) {
          expect(route.ahead(z, consumed), `${set} ${seed} ${z} ${consumed}`).toEqual(focused(oracle, z, consumed))
        }
      }
      // One step per encounter, consumed walking forward, then back to an earlier query.
      let consumed = far + 8 * length
      const seen: Item[] = []
      for (let n = 0; n < 80; n++) {
        const item = route.ahead(consumed, consumed)
        expect(item, `${set} walk ${n}`).toEqual(focused(oracle, consumed, consumed))
        if (!item) break
        seen.push(item)
        consumed = item.z
      }
      expect(seen.length).toBe(80)
      const again = route.ahead(far + 8 * length, far + 8 * length)
      expect(again).toEqual(focused(oracle, far + 8 * length, far + 8 * length))
      // The three live slots are the same objects, still the sections focus(0) built.
      window.forEach((row, i) => {
        expect(route.slots[i]).toBe(row.slot)
        expect(route.slots[i].index).toBe(row.index)
        expect(route.slots[i].items.length).toBe(row.items.length)
        row.items.forEach((it, k) => expect(route.slots[i].items[k]).toBe(it))
      })
      // An encounter inside the window is the slot's own item, not a cached copy.
      const live = route.at(0).items.find((it) => it.z > 1)
      expect(live).toBeTruthy()
      expect(route.ahead(live!.z - 0.2, 0)).toBe(live)
      expect(route.ahead(live!.z - 0.05, live!.z - 1)).toBe(live)
    }
})

it('keeps at most two distant sections however far a scan runs', () => {
  const route = new Route(3, 'city-9')
  route.focus(0)
  let consumed = 60 * length
  for (let n = 0; n < 500; n++) {
    const item = route.ahead(consumed, consumed)
    expect(item).toBeTruthy()
    consumed = item!.z
  }
  const held = (route as unknown as { held: ({ index: number } | undefined)[] }).held
  expect(held).toHaveLength(2)
  const indexes = held.map((s) => s?.index ?? -1)
  expect(Math.min(...indexes)).toBeGreaterThan(60)
  expect(Math.max(...indexes)).toBeGreaterThan(Math.min(...indexes))
})

function median(run: () => number) {
  const xs = [0, 0, 0].map(() => run()).sort((a, b) => a - b)
  return xs[1]
}

it('sequential distant lookups with advancing consumed are at least 5x faster than a rebuild per call', () => {
  const step = 0.5
  const n = 1600
  const origin = 220 * length
  const hotRoute = new Route(11, 'city-1')
  hotRoute.focus(0)
  const coldRoute = new Route(11, 'city-1')
  coldRoute.focus(0)
  // Warm both routes so the timed loops are not paying for first-call compilation.
  for (let i = 0; i < 40; i++) hotRoute.ahead(origin + i * step, origin + i * step)
  for (let i = 0; i < 8; i++) coldRoute.ahead(origin + i * 3 * length, origin + i * 3 * length)
  const hot = median(() => {
    let sink = 0
    const t = performance.now()
    for (let i = 0; i < n; i++) {
      const z = origin + 30 + i * step
      sink += hotRoute.ahead(z, z - step * 0.25)?.z ?? 0
    }
    return sink > 0 ? performance.now() - t : 1e9
  })
  // Each query lands three sections past the last, so neither retained section hits and the section is rebuilt.
  const cold = median(() => {
    let sink = 0
    const t = performance.now()
    for (let i = 0; i < n; i++) {
      const z = origin + 400 * length + ((i * 3) % 48) * length + 4
      sink += coldRoute.ahead(z, z - 0.5)?.z ?? 0
    }
    return sink > 0 ? performance.now() - t : 1e9
  })
  expect(cold / hot, `cold ${cold.toFixed(1)} ms, hot ${hot.toFixed(1)} ms`).toBeGreaterThanOrEqual(5)
})
