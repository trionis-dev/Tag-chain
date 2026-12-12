/**
 * Opt-in phone telemetry, loaded only with `?stats` in the URL (render.ts imports it lazily). Shows tier, fps,
 * frame time p50/p95 and dropped frames over the last 5 s, draw calls, triangles, JS heap where the browser
 * reports it, pixel ratio, viewport and the user-agent family. "Copy report" puts a short plain-text report on
 * the clipboard. Nothing is sent anywhere; no identifiers, no full user-agent string.
 */

/** Length of the rolling frame window in milliseconds. */
export const windowMs = 5000
/** Frame interval of a 60 Hz display; longer intervals count the frames they skipped as dropped. */
export const frameMs = 1000 / 60

/** Nearest-rank percentile (p in 0..100) of an ascending list; 0 for an empty list. */
export function percentile(sorted: readonly number[], p: number) {
  if (!sorted.length) return 0
  const rank = Math.ceil((Math.min(100, Math.max(0, p)) / 100) * sorted.length)
  return sorted[Math.max(0, rank - 1)]
}

/** Frames a single interval skipped at 60 Hz (0 for an on-time frame; 33 ms counts one, 50 ms two). */
export function dropped(interval: number) {
  return Math.max(0, Math.round(interval / frameMs) - 1)
}

/** Summary of the frame window. */
export interface FrameSummary {
  fps: number
  p50: number
  p95: number
  dropped: number
  frames: number
}

/** Rolling window of frame intervals (timestamps in ms), kept for `windowMs`. */
export class FrameWindow {
  private times: number[] = []
  private intervals: number[] = []
  private last = 0
  /** Record a frame drawn at time `now`. */
  push(now: number) {
    if (this.last) {
      this.times.push(now)
      this.intervals.push(now - this.last)
    }
    this.last = now
    let cut = 0
    while (cut < this.times.length && this.times[cut] < now - windowMs) cut++
    if (cut) {
      this.times.splice(0, cut)
      this.intervals.splice(0, cut)
    }
  }
  /** fps, p50, p95 and dropped frames over the window. */
  summary(): FrameSummary {
    const n = this.intervals.length
    if (!n) return { fps: 0, p50: 0, p95: 0, dropped: 0, frames: 0 }
    const sorted = this.intervals.slice().sort((a, b) => a - b)
    const span = this.intervals.reduce((a, b) => a + b, 0)
    return {
      fps: span > 0 ? (n * 1000) / span : 0,
      p50: percentile(sorted, 50),
      p95: percentile(sorted, 95),
      dropped: this.intervals.reduce((a, b) => a + dropped(b), 0),
      frames: n,
    }
  }
}

/** Browser and OS family from a user-agent string, never the version or device model (for example "Chrome / Android"). */
export function uaFamily(ua: string) {
  const os = /Android/.test(ua)
    ? 'Android'
    : /iPhone|iPad|iPod/.test(ua)
      ? 'iOS'
      : /Windows/.test(ua)
        ? 'Windows'
        : /Mac OS X|Macintosh/.test(ua)
          ? 'macOS'
          : /CrOS/.test(ua)
            ? 'ChromeOS'
            : /Linux/.test(ua)
              ? 'Linux'
              : 'other'
  const browser = /Telegram/i.test(ua)
    ? 'Telegram'
    : /SamsungBrowser/.test(ua)
      ? 'Samsung Internet'
      : /Edg\//.test(ua)
        ? 'Edge'
        : /OPR\/|Opera/.test(ua)
          ? 'Opera'
          : /Firefox|FxiOS/.test(ua)
            ? 'Firefox'
            : /HeadlessChrome/.test(ua)
              ? 'Headless Chrome'
              : /Chrome|CriOS/.test(ua)
                ? /; wv\)/.test(ua)
                  ? 'Android WebView'
                  : 'Chrome'
                : /Safari/.test(ua)
                  ? 'Safari'
                  : 'other'
  return browser + ' / ' + os
}

/** Values of one report. heap is in bytes and absent where the browser does not report it. */
export interface Report {
  tier: string
  frames: FrameSummary
  calls: number
  triangles: number
  heap?: number
  dpr: number
  viewport: [number, number]
  ua: string
  /** Telegram WebApp present (the game runs in the Telegram frame). */
  telegram: boolean
}

/** Short plain-text report, one value per line, for the owner to paste back. */
export function formatReport(r: Report) {
  const f = r.frames
  return [
    'Tag Chain stats',
    `tier: ${r.tier}`,
    `fps: ${f.fps.toFixed(1)} (${f.frames} frames, last ${windowMs / 1000} s)`,
    `frame ms p50/p95: ${f.p50.toFixed(1)} / ${f.p95.toFixed(1)}`,
    `dropped frames: ${f.dropped}`,
    `draw calls: ${r.calls}`,
    `triangles: ${r.triangles}`,
    `JS heap: ${r.heap === undefined ? 'n/a' : (r.heap / 1048576).toFixed(1) + ' MiB'}`,
    `pixel ratio: ${r.dpr}`,
    `viewport: ${r.viewport[0]}x${r.viewport[1]}`,
    `browser: ${r.ua}${r.telegram ? ' (Telegram frame)' : ''}`,
  ].join('\n')
}

/** The overlay: one per page, shared by the title screen and every run. */
export interface Overlay {
  /** Record a drawn frame with the renderer's counters and the tier in effect. */
  frame(now: number, calls: number, triangles: number, tier: string): void
}
let single: Overlay | undefined
/** Create (once) and return the on-screen overlay. Browser only. */
export function overlay(): Overlay {
  if (single) return single
  const frames = new FrameWindow()
  let calls = 0,
    triangles = 0,
    tier = '',
    shown = 0
  const box = document.createElement('div')
  box.id = 'stats'
  box.style.cssText =
    'position:fixed;left:6px;bottom:6px;z-index:99;background:#000c;color:#e8ffe8;font:11px/1.35 monospace;' +
    'padding:6px 8px;border-radius:6px;max-width:70vw;pointer-events:auto'
  const text = document.createElement('pre')
  text.style.cssText = 'margin:0;white-space:pre-wrap'
  const copy = document.createElement('button')
  copy.type = 'button'
  copy.textContent = 'Copy report'
  copy.style.cssText = 'margin-top:4px;font:inherit;padding:4px 8px'
  box.append(text, copy)
  document.body.append(box)
  const report = () => {
    const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
    return formatReport({
      tier,
      frames: frames.summary(),
      calls,
      triangles,
      heap: memory?.usedJSHeapSize,
      dpr: devicePixelRatio,
      viewport: [innerWidth, innerHeight],
      ua: uaFamily(navigator.userAgent),
      telegram: !!(window as Window & { Telegram?: { WebApp?: unknown } }).Telegram?.WebApp,
    })
  }
  copy.onclick = async () => {
    const value = report()
    let ok = false
    try {
      await navigator.clipboard.writeText(value)
      ok = true
    } catch {
      // Older webviews: copy from a temporary selected text area.
      const area = document.createElement('textarea')
      area.value = value
      document.body.append(area)
      area.select()
      try {
        ok = document.execCommand('copy')
      } catch {}
      area.remove()
    }
    copy.textContent = ok ? 'Copied' : 'Copy failed'
    setTimeout(() => (copy.textContent = 'Copy report'), 1500)
  }
  single = {
    frame(now, c, t, name) {
      frames.push(now)
      calls = c
      triangles = t
      tier = name
      // Refresh the text twice a second, not every frame.
      if (now - shown > 500) {
        shown = now
        text.textContent = report()
      }
    },
  }
  return single
}
