import { describe, expect, it } from 'vitest'
import { benchStats, GovernorLog, Histograms, Ring, binMs, jitter, minuteOf, nearestRank, summary } from '../src/perf-stats'
import { Quality } from '../src/tier'

describe('perf overlay statistics', () => {
  it('nearest-rank percentiles', () => {
    const s = Float32Array.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(nearestRank(s, 10, 0.5)).toBe(5)
    expect(nearestRank(s, 10, 0.95)).toBe(10)
    expect(nearestRank(s, 10, 0)).toBe(1)
    expect(nearestRank(s, 0, 0.5)).toBe(0)
  })

  it('ring keeps the last frames only and counts frames over budget past the jitter allowance', () => {
    const ring = new Ring(4)
    for (const ms of [100, 100, 16.7, 16.9, 17 + jitter, 40]) ring.push(ms)
    const out = ring.read(summary())
    expect(out.n).toBe(4)
    expect(out.worst).toBeCloseTo(40, 4)
    expect(out.p50).toBeCloseTo(16.9, 4)
    // 16.7 and 16.9 are vsync wobble, 17.8 and 40 are over 16.7; only 40 is over 33.3.
    expect(out.over).toBe(0.5)
    expect(out.over2).toBe(0.25)
    ring.clear()
    expect(ring.read(summary()).n).toBe(0)
  })

  it('ring wraps past its size any number of times, and starts afresh after clear()', () => {
    const ring = new Ring(3)
    const kept = () => [...ring.values].sort((a, b) => a - b)
    for (let ms = 1; ms <= 3; ms++) ring.push(ms)
    expect([ring.count, ring.head]).toEqual([3, 0])
    for (let ms = 4; ms <= 11; ms++) ring.push(ms)
    expect([ring.count, ring.head]).toEqual([3, 2])
    expect(kept()).toEqual([9, 10, 11])
    expect(ring.read(summary())).toMatchObject({ n: 3, p50: 10, p95: 11, worst: 11 })
    // Reading sorts a copy: the next frame still replaces the oldest one.
    ring.push(12)
    expect(kept()).toEqual([10, 11, 12])
    ring.clear()
    expect([ring.count, ring.head]).toEqual([0, 0])
    // Old frames still lie in the buffer and must not come back with the first new one.
    ring.push(5)
    expect(ring.read(summary())).toMatchObject({ n: 1, p50: 5, p95: 5, worst: 5, over: 0, over2: 0 })
    expect(benchStats(ring)).toEqual({ frames: 1, avgMs: 5, p1LowMs: 5, minMs: 5, maxMs: 5 })
  })

  it('an empty ring reads as zeros, also over an old summary and after clear()', () => {
    const zero = summary()
    const ring = new Ring(4)
    expect(ring.read({ n: 9, p50: 9, p95: 9, worst: 9, over: 9, over2: 9 })).toEqual(zero)
    for (const ms of [50, 60, 70, 80, 90]) ring.push(ms)
    ring.clear()
    expect(ring.read(summary())).toEqual(zero)
    for (const p of [0, 0.5, 0.95, 1]) expect(nearestRank(ring.values, ring.count, p)).toBe(0)
    expect(nearestRank([], 0, 0.5)).toBe(0)
    expect(benchStats(ring)).toEqual({ frames: 0, avgMs: 0, p1LowMs: 0, minMs: 0, maxMs: 0 })
  })

  it('histogram percentiles are within one bin of the exact value and keep the exact worst past the range', () => {
    const h = new Histograms(2)
    const values: number[] = []
    let x = 7
    for (let i = 0; i < 5000; i++) {
      x = (x * 48271) % 2147483647
      const ms = 8 + (x % 3000) / 100
      values.push(ms)
      h.add(0, ms)
    }
    values.sort((a, b) => a - b)
    for (const p of [0.5, 0.95]) {
      const exact = nearestRank(values, values.length, p)
      const q = h.quantile(0, p)
      expect(q).toBeGreaterThanOrEqual(exact)
      expect(q - exact).toBeLessThanOrEqual(binMs)
    }
    h.add(1, 16.6)
    h.add(1, 99.1)
    h.add(1, 99.5)
    h.add(1, 500)
    // Slow frames keep 2 ms bins up to 320 ms (a slow phone still gets a real median), then the exact worst.
    expect(h.quantile(1, 0.5)).toBe(100)
    expect(h.quantile(1, 1)).toBe(500)
    expect(h.read(1, summary())).toMatchObject({ n: 4, over: 0.75, over2: 0.75, worst: 500 })
    h.clear(1)
    expect(h.read(1, summary()).n).toBe(0)
    expect(h.totals[0]).toBe(5000)
  })

  it('per-minute buckets: frames land in the minute of their timestamp, slots outside the range are ignored', () => {
    const h = new Histograms(3)
    expect(minuteOf(59999)).toBe(0)
    expect(minuteOf(60000)).toBe(1)
    for (let t = 0; t < 180000; t += 1000) h.add(minuteOf(t), t < 60000 ? 16 : t < 120000 ? 20 : 30)
    h.add(minuteOf(200000), 99)
    expect([...h.totals]).toEqual([60, 60, 60])
    expect([0, 1, 2].map((m) => h.quantile(m, 0.95))).toEqual([16, 20, 30])
  })

  it('governor log keeps the minute and cause of each change, capped', () => {
    const log = new GovernorLog(2)
    log.add(190000, 'max', 'medium', 'frames')
    log.add(400000, 'medium', 'lite', 'memorypressure')
    log.add(500000, 'lite', 'lite', 'x')
    expect(log.lines()).toEqual(['m3.2 max>medium frames (over 20 ms: 40% in 3 s or 10% in 10 s)', 'm6.7 medium>lite memorypressure', '+1 more'])
  })

  it('the tier governor reports each drop with its cause', () => {
    const q = new Quality('auto', { memory: 8, cores: 8 })
    const seen: string[] = []
    q.watch = (from, to, cause) => seen.push(`${from}>${to} ${cause}`)
    expect(q.selected).toBe('max')
    for (let i = 0; i < 120; i++) q.sample(30, 10)
    q.pressure('memorypressure')
    q.choose('max')
    expect(seen).toEqual(['max>medium frames', 'medium>lite memorypressure', 'lite>max menu'])
  })
})

describe('benchmark frame times', () => {
  it('returns finite zeros for empty and cleared windows', () => {
    const ring = new Ring(4)
    const empty = { frames: 0, avgMs: 0, p1LowMs: 0, minMs: 0, maxMs: 0 }
    expect(benchStats(ring)).toEqual(empty)
    ring.push(16)
    ring.clear()
    expect(benchStats(ring)).toEqual(empty)
  })

  it('uses the slowest sample for short runs and ignores unused capacity', () => {
    const ring = new Ring(100)
    ring.push(25)
    expect(benchStats(ring)).toEqual({ frames: 1, avgMs: 25, p1LowMs: 25, minMs: 25, maxMs: 25 })
    ring.push(5)
    expect(benchStats(ring)).toEqual({ frames: 2, avgMs: 15, p1LowMs: 25, minMs: 5, maxMs: 25 })
  })

  it('uses nearest-rank p99 for 1% low FPS and preserves wrapped samples', () => {
    const ring = new Ring(100)
    ring.push(500)
    for (let ms = 100; ms > 0; ms--) ring.push(ms)
    const before = ring.values.slice()
    const result = benchStats(ring)
    expect(result).toEqual({ frames: 100, avgMs: 50.5, p1LowMs: 99, minMs: 1, maxMs: 100 })
    expect(1000 / result.p1LowMs).toBeCloseTo(10.101, 3)
    expect(ring.values).toEqual(before)
  })
})
