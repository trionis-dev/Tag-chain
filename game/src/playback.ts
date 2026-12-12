import { classic } from './world'
import { Route } from './routes'
import { reader } from './recordings'
import type { RunRecording } from './types'
import { initial, step, course } from './simulation'
/** Replay a pair on its frozen course. Earlier catches take precedence over a recorded finish. */
export function playback(r: RunRecording, c: RunRecording) {
  if (r.role !== 'runner' || c.role !== 'chaser' || r.seed !== c.seed || r.v !== c.v || r.setId !== c.setId)
    throw Error('pair')
  const items = r.v === 2 ? course(r.seed) : new Route(r.seed, r.setId ?? 'city-1')
  const left = reader(r),
    right = reader(c)
  let state = initial(r.startWallet, c.startWallet)
  const end =
    r.v === 2
      ? classic.seconds * classic.hz
      : Math.min(...[r, c].filter((a) => a.result === 'chaser').map((a) => a.durationTicks))
  while (!state.result)
    state = step(
      state,
      items,
      { runner: left(state.tick), chaser: right(state.tick) },
      'runner',
      end,
      r.v === 2 ? 'runner' : 'chaser',
    ).state
  return state
}
