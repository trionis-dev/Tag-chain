/**
 * Resolution governor for weak phones: counts slow frames in windows and steps the pixel ratio down when a
 * window has too many. It only ever steps down, so it settles and cannot oscillate; the floor is 1x (or the
 * screen's own ratio when that is lower). No allocation per frame.
 */
export function pacer(cap: number, floor = 1, opts = { window: 90, slowMs: 25, tooMany: 14, step: 0.25 }) {
  let ratio = cap,
    count = 0,
    slow = 0
  const low = Math.min(floor, cap)
  return {
    get ratio() {
      return ratio
    },
    /** Feed one frame time; returns the new pixel ratio when it changes, else 0. */
    frame(ms: number) {
      // A long stall (tab in the background, a shader compile) says nothing about the resolution.
      if (ms > 250) return 0
      if (ms > opts.slowMs) slow++
      if (++count < opts.window) return 0
      const bad = slow >= opts.tooMany
      count = slow = 0
      if (!bad || ratio <= low) return 0
      ratio = Math.max(low, ratio - opts.step)
      return ratio
    },
  }
}
