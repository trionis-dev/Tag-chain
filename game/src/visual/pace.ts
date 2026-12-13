/**
 * Resolution governor for weak phones: counts slow frames in configurable windows and steps the pixel ratio down when a
 * window has too many. It only ever steps down, so it settles and cannot oscillate; the default floor is 1x (or the
 * screen's own ratio when that is lower). No allocation per frame.
 */
export function pacer(
  cap: number,
  floor = 1,
  opts = { window: 90, slowMs: 25, tooMany: 14, step: 0.25 },
  maxWindows = Infinity,
  lateThreshold = Infinity,
) {
  let late = false,
    windows = 0,
    ratio = cap,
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
      if (late || ms > 250) return 0
      if (ms > opts.slowMs) slow++
      if (++count < opts.window) return 0
      windows++
      const bad = slow >= (windows > maxWindows ? lateThreshold : opts.tooMany)
      count = slow = 0
      if (!bad || ratio <= low) return 0
      late = windows > maxWindows
      ratio = Math.max(low, ratio - opts.step)
      return ratio
    },
  }
}

/** Two early windows, then at most one heat-related drop after 30 slow frames in 90. */
export function streetPacer(cap: number, floor = 1.25) {
  return pacer(cap, floor, undefined, 2, 30)
}
