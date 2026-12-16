import {debug} from './debug'
import {Route,length,current,segments} from './routes'
import {undergroundKinds} from './visual/underground'
import {initial,step} from './simulation'
import {steer} from './bot'
import type {render} from './render'
/** Accelerate only the simulation clock and sample the renderer at every section boundary. */
export function endurance(view:ReturnType<typeof render>){
  if (debug.on) {
    debug.stats.tick = 0
    debug.stats.frames.length = 0
  }
  if (debug.on)
    debug.endurance = () => {
      const test = new Route(1, current)
      let run = initial(),
        section = -1
      const samples = []
      while (!run.result) {
        const runner = steer(run.runner, 'runner', test, run.tick + 1)
        run = step(run, test, { runner, chaser: [] }).state
        const index = Math.floor(run.runner.z / length)
        if (section !== index || run.result) {
          section = index
          view.frame(run, 'runner', 0)
          const { geometries, textures, calls, triangles, section: name } = debug.stats
          samples.push({ geometries, textures, calls, triangles, section: name })
        }
      }
      return { samples, tick: run.tick, slots: test.slots.length }
    }
  if (debug.on) {
    debug.preview = preview
    // Calls and triangles of each underground variant at its entry, middle and exit (tools/budget.mjs), at the first
    // section of each type in the run's own city-6 route (no override: the types are part of the set).
    debug.underground = () => {
      const run = initial(),
        samples = []
      for (const [, i] of first()) {
        for (const l of [3, 30, 54, 80, 101]) {
          debug.distance = i * length + l
          view.frame(run, 'runner', 0)
          view.frame(run, 'runner', 0)
          const { geometries, textures, calls, triangles, section: name } = debug.stats
          samples.push({ geometries, textures, calls, triangles, section: name })
        }
      }
      debug.distance = null
      return samples
    }
  }
}
/** First section index of each underground variant in the current run's own route (from section 2 on). */
function first(types: string[] = undergroundKinds) {
  const route = debug.route
  if (!route) return []
  const out: [string, number][] = []
  for (const type of types)
    for (let i = 2; i < 2000; i++)
      if (route.typeAt(i).id === type) {
        out.push([type, i])
        break
      }
  return out
}
/**
 * Capture-only override of the current run's route (debug.route): from section `from` - 1 on, each given type
 * follows a street section; earlier and later sections keep the set's own types. No released set is changed. Returns the
 * section index of each type. Used by tools/shots.mjs ("underground") and tools/budget.mjs.
 */
function preview(types: string[] = undergroundKinds, from = 4) {
  const route = debug.route
  if (!route) return []
  const own = Route.prototype.typeAt
  route.typeAt = function (this: Route, i: number) {
    const k = i - from
    if (k < -1 || k >= 2 * types.length) return own.call(this, i)
    return segments.get(k >= 0 && k % 2 === 0 ? types[k / 2] : 'street')
  }
  return types.map((type, k) => [type, from + 2 * k] as [string, number])
}
