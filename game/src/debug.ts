/**
 * Test hooks, active only with `?debug` in the URL (used by tools/shots.mjs and tools/budget.mjs).
 * auto lets the autopilot play the local role, angle fixes the orbit angle, tick fixes the drawn tick, paused stops the simulation clock, timeScale speeds it up.
 * stats holds the last frame's draw calls and triangles and recent frame times.
 */
export const debug = {
  on: typeof location !== 'undefined' && new URLSearchParams(location.search).has('debug'),
  endurance: null as null | (() => void),
  distance: null as number | null,
  pose: null as import('./look').Pose | null,
  angle: null as number | null,
  /** Overrides the drawn tick (traffic, van, officers) without running the simulation. */
  tick: null as number | null,
  /** Route of the current run, for tools that look up sections, cars and vans. */
  route: null as import('./routes').Route | null,
  /** Camera position of the look-dev slice (src/visual/slice.ts). */
  view: null as string | null,
  paused: false,
  /** The local role plays itself (runner: the attentive bot, chaser: the autopilot); actions are recorded as inputs. */
  auto: false,
  timeScale: 1,
  stats: {
    bakeMs: 0,
    bakes: 0,
    geometries: 0,
    section: '',
    tick: 0,
    angle: 0,
    scale: 1,
    active: false,
    calls: 0,
    triangles: 0,
    textures: 0,
    frames: [] as number[],
    tier: 'lite' as string,
    /** True once the MakeHuman runner and chaser replaced the photo figures (medium and max). */
    heroes: false,
  },
}
if (debug.on) Object.assign(globalThis, { tagChain: debug })
