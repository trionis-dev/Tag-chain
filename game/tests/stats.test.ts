import { describe, expect, it } from 'vitest'
import { FrameWindow, dropped, formatReport, percentile, uaFamily, windowMs } from '../src/stats'

describe('stats overlay, pure parts', () => {
  it('nearest-rank percentiles', () => {
    const v = Array.from({ length: 100 }, (_, i) => i + 1)
    expect(percentile(v, 50)).toBe(50)
    expect(percentile(v, 95)).toBe(95)
    expect(percentile(v, 100)).toBe(100)
    expect(percentile(v, 0)).toBe(1)
    expect(percentile([7], 95)).toBe(7)
    expect(percentile([], 50)).toBe(0)
  })

  it('counts skipped 60 Hz frames per interval', () => {
    expect(dropped(16.7)).toBe(0)
    expect(dropped(20)).toBe(0)
    expect(dropped(33.4)).toBe(1)
    expect(dropped(50)).toBe(2)
  })

  it('keeps only the last 5 s of frames', () => {
    const w = new FrameWindow()
    let t = 1000
    for (let i = 0; i < 600; i++) w.push((t += 16))
    w.push((t += 50))
    const s = w.summary()
    // 50 ms plus 310 intervals of 16 ms fit in the 5 s window.
    expect(s.frames).toBe(311)
    expect(50 + 310 * 16).toBeLessThanOrEqual(windowMs + 16)
    expect(s.p50).toBe(16)
    expect(s.p95).toBe(16)
    expect(s.dropped).toBe(2)
    expect(s.fps).toBeGreaterThan(61)
    expect(s.fps).toBeLessThan(63)
    expect(new FrameWindow().summary()).toEqual({ fps: 0, p50: 0, p95: 0, dropped: 0, frames: 0 })
  })

  it('reduces a user agent to browser and OS family, no version or model', () => {
    const android =
      'Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.81 Mobile Safari/537.36'
    expect(uaFamily(android)).toBe('Chrome / Android')
    expect(uaFamily(android.replace('SM-A546B)', 'SM-A546B; wv)'))).toBe('Android WebView / Android')
    expect(uaFamily('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1')).toBe(
      'Safari / iOS',
    )
    expect(uaFamily('Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0')).toBe('Firefox / Linux')
    expect(uaFamily('')).toBe('other / other')
    expect(uaFamily(android)).not.toMatch(/\d/)
  })

  it('formats a short plain-text report without identifiers', () => {
    const text = formatReport({
      tier: 'medium',
      frames: { fps: 58.24, p50: 16.66, p95: 21.04, dropped: 3, frames: 291 },
      calls: 21,
      triangles: 15344,
      dpr: 2.75,
      viewport: [393, 780],
      ua: 'Chrome / Android',
      telegram: true,
    })
    expect(text.split('\n')).toEqual([
      'Tag Chain stats',
      'tier: medium',
      'fps: 58.2 (291 frames, last 5 s)',
      'frame ms p50/p95: 16.7 / 21.0',
      'dropped frames: 3',
      'draw calls: 21',
      'triangles: 15344',
      'JS heap: n/a',
      'pixel ratio: 2.75',
      'viewport: 393x780',
      'browser: Chrome / Android (Telegram frame)',
    ])
    expect(formatReport({ tier: 'lite', frames: { fps: 0, p50: 0, p95: 0, dropped: 0, frames: 0 }, calls: 0, triangles: 0, heap: 52428800, dpr: 1, viewport: [1, 1], ua: 'x', telegram: false })).toContain(
      'JS heap: 50.0 MiB',
    )
  })
})
