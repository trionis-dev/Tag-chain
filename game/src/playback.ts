import { classic } from './world'
import { Route } from './routes'
import { reader, opponent } from './recordings'
import type { RunRecording } from './types'
import { initial, step, course } from './simulation'
/**
 * Replay a pair on its frozen course. Up to rules 4 earlier catches take precedence over a recorded finish.
 * Rules 5: each side follows its inputs, then the autopilot once its recording has ended; the run ends only by a
 * catch or at the 30 minute cap.
 */
export function playback(r: RunRecording, c: RunRecording) {
  if (r.role !== 'runner' || c.role !== 'chaser' || r.seed !== c.seed || r.v !== c.v || r.setId !== c.setId)
    throw Error('pair')
  const items = r.v === 2 ? course(r.seed) : new Route(r.seed, r.setId ?? 'city-1')
  let state = initial(r.startWallet, c.startWallet)
  if (items instanceof Route && items.rules >= 5) {
    const left = opponent(r, items),
      right = opponent(c, items)
    while (!state.result) state = step(state, items, { runner: left(state), chaser: right(state) }).state
    return state
  }
  const left = reader(r),
    right = reader(c)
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
