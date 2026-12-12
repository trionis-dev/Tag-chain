import {debug} from './debug'
import {Route,length,current} from './routes'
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
          view.frame(run, 'runner', 0, 0)
          const { geometries, textures, calls, triangles, section: name } = debug.stats
          samples.push({ geometries, textures, calls, triangles, section: name })
        }
      }
      return { samples, tick: run.tick, slots: test.slots.length }
    }
}
