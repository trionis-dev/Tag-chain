import { expect, it, vi } from 'vitest'
import * as T from 'three'
import { day, dayKeys, dayLook, dayQuery, floor, lookAt, newLook, readability, runDay, startSpread, sunset, weathers } from '../src/visual/daytime'
import { streetTiles } from '../src/visual/tiles'

const parts = (l: ReturnType<typeof newLook>) => [...l.sun.toArray(), ...l.fill.toArray(), ...l.sky.toArray(), ...l.fog.toArray(), l.far, l.lamp]

it('is a deterministic function of the route seed and the tick; runs differ in start and weather', () => {
  for (const seed of [1, 56, 9001])
    for (const tick of [0, 3600 * 7 + 13, 3600 * 29])
      expect(parts(dayLook(seed, tick, newLook()))).toEqual(parts(dayLook(seed, tick, newLook())))
  const runs = Array.from({ length: 40 }, (_, i) => runDay(i * 7919 + 3))
  const starts = runs.map((r) => r.start)
  expect(Math.max(...starts) - Math.min(...starts)).toBeGreaterThan(startSpread / 2)
  expect(starts.every((s) => s >= 0 && s < startSpread)).toBe(true)
  expect(new Set(runs.map((r) => r.weather.id)).size).toBe(weathers.all().length)
})

it('is continuous: no component moves more than 0.01 between consecutive seconds of a 30 minute run', () => {
  for (const w of weathers.all()) {
    const a = newLook(),
      b = newLook()
    let worst = 0
    for (let s = 0; s < (startSpread + 31) * 60; s++) {
      const p = parts(lookAt(s / 60, w, a)),
        q = parts(lookAt((s + 1) / 60, w, b))
      for (let k = 0; k < p.length; k++) worst = Math.max(worst, Math.abs(p[k] - q[k]))
    }
    expect(worst, w.id).toBeLessThan(0.01)
  }
})

it('passes through every key of the table; the afternoon in clear weather is the look of before', () => {
  const clear = weathers.get('clear')
  for (const key of dayKeys) {
    const l = lookAt(key.at, clear, newLook())
    expect(parts(l).map((v) => +v.toFixed(6))).toEqual([...key.sun, ...key.fill, ...key.sky, ...key.fog, key.far, key.lamp])
  }
  expect(parts(lookAt(0, clear, newLook()))).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0])
  // Afternoon, golden hour by minute 10, dusk by 20, night with lamps by 25 to 30.
  expect(dayKeys.map((k) => [k.at, k.name]).slice(0, 5)).toEqual([[0, 'afternoon'], [10, 'golden'], [18, 'dusk'], [21, 'sunset'], [25, 'night']])
  // The tiles switch from shade to lamp pools at sunset, when neither the sun nor the lamps give light.
  for (const w of weathers.all()) {
    const l = lookAt(sunset, w, newLook())
    expect(l.sun.toArray().concat(l.lamp)).toEqual([0, 0, 0, 0])
    expect(l.night).toBe(true)
    expect(lookAt(sunset - 1e-6, w, newLook()).night).toBe(false)
  }
})

it('meets the readability floor at every minute of a run in every weather', () => {
  for (const w of weathers.all())
    for (let m = 0; m <= startSpread + 30; m += 0.5) {
      const r = readability(lookAt(m, w, newLook()))
      expect(r.ambient, `${w.id} ${m}`).toBeGreaterThanOrEqual(floor.ambient)
      expect(r.contrast, `${w.id} ${m}`).toBeGreaterThanOrEqual(floor.contrast)
      // Night from minute 25: the lamps are full.
      if (m >= 25) expect(r.lamp, `${w.id} ${m}`).toBeGreaterThanOrEqual(floor.lamp)
    }
})

it('stays in the view: the simulation, routes, world and bot never read the time of day', () => {
  const sources = import.meta.glob<string>('../src/*.ts', { query: '?raw', import: 'default', eager: true })
  for (const file of ['simulation', 'routes', 'world', 'bot']) {
    expect(sources[`../src/${file}.ts`]).toBeTruthy()
    expect(sources[`../src/${file}.ts`]).not.toMatch(/daytime/)
  }
})

it('bakes the lamp pools of sun tiles after sunset, again in place without a fade, and leaves tunnels alone', async () => {
  const seen: boolean[][] = []
  const render = vi.fn((bake: T.Scene) => void seen.push(bake.children.map((m) => m.visible)))
  const renderer = { initRenderTarget() {}, compileAsync: async () => {}, getRenderTarget: () => null, setRenderTarget: vi.fn(), render }
  const tiles = streetTiles(renderer as unknown as T.WebGLRenderer)
  await tiles.warm(new T.Scene(), new T.Camera())
  const drawn = (call: number) => seen[call]
  day.night = false
  tiles.section(0, 'street', 0, 0, 0)
  tiles.roof(-8.5, 0, 12, 14)
  tiles.streetLamp(-5.3, 12)
  tiles.section(1, 'underpass', 0, -108, 0)
  tiles.advance(0, false)
  tiles.advance(0, false)
  // By day: the shade layer only, as before.
  expect(drawn(0).slice(0, 3)).toEqual([true, false, false])
  for (let i = 0; i < 7; i++) tiles.advance(0, false)
  expect(tiles.weights.x).toBe(1)
  const before = render.mock.calls.length
  day.night = true
  tiles.advance(0, false)
  expect(render.mock.calls.length).toBe(before + 1)
  // After sunset: the dark base and the pools, the shade hidden; the weight is kept.
  expect(drawn(before).slice(0, 3)).toEqual([false, true, true])
  expect(tiles.weights.x).toBe(1)
  tiles.advance(0, false)
  tiles.advance(0, false)
  // The underpass tile was baked once and is not baked again for the night.
  expect(render.mock.calls.length).toBe(before + 1)
  day.night = false
  tiles.dispose()
})

it('reads the playtest clock and weather from the query: clamped minute, known weather only', () => {
  expect(dayQuery('?debug&minute=28&weather=haze')).toEqual({ minute: 28, weather: 'haze' })
  expect(dayQuery('?debug&minute=99&weather=snow')).toEqual({ minute: 30, weather: null })
  expect(dayQuery('?debug&minute=x')).toEqual({ minute: null, weather: null })
  expect(dayQuery('?debug')).toEqual({ minute: null, weather: null })
})
