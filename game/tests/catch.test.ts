import { expect, it } from 'vitest'
import { config as c, dangerLevel, inView } from '../src/config'
import { steer } from '../src/bot'
import { initial, step } from '../src/simulation'
import { Route } from '../src/routes'
import { opponent, scriptedRecordings } from '../src/recordings'

it('a scripted chaser tags a clean broke runner in view, with the danger bar still up', () => {
  // The open-loop chaser recording drifted into obstacles against a runner who never missed a row:
  // the gap blew out past 100 m, the chaser left the view and the danger meter hit 0, with no tag.
  const rec = scriptedRecordings().find((r) => r.role === 'chaser' && r.seed === 3)!
  const route = new Route(rec.seed, rec.setId!)
  const read = opponent(rec, route)
  let s = initial()
  let closest = Infinity
  let caughtUp = false
  let barReset = false
  while (!s.result && s.tick < 8 * 60 * c.hz) {
    // Cash taken this tick cannot reach the bribe, so a touch is a tag.
    s.runner.wallet = 0
    const gap = s.runner.z - s.chaser.z
    closest = Math.min(closest, gap)
    // Once he has caught up, the bar must not empty again before the tag.
    if (Math.abs(gap) < 4) caughtUp = true
    if (caughtUp && dangerLevel(Math.abs(gap)) === 0) barReset = true
    s = step(s, route, { runner: steer(s.runner, 'runner', route, s.tick + 1), chaser: read(s) }).state
  }
  const behind = s.runner.z - s.chaser.z
  expect(s.result).toBe('chaser')
  expect(closest).toBeLessThan(c.catchDistance + 2)
  expect(caughtUp).toBe(true)
  expect(barReset).toBe(false)
  expect(Math.abs(behind)).toBeLessThan(20)
  expect(inView(behind, s.runner.lane === s.chaser.lane)).toBe(true)
  expect(dangerLevel(Math.abs(behind))).toBeGreaterThan(0.5)
})

it('drawing level or a same-lane catch on an empty wallet is a tag, not a setback', () => {
  const route = new Route(4, 'city-8')
  const level = initial()
  level.tick = 900
  // lastZ ahead of both so a row cannot knock the chaser back before the touch is judged.
  level.runner = { ...level.runner, z: 180, lane: 1, wallet: 0, lastZ: 1e9 }
  level.chaser = { ...level.chaser, z: 180, lane: -1, lastZ: 1e9 }
  const before = level.chaser.z
  const drawn = step(level, route, { runner: [], chaser: [] })
  const names: string[] = []
  drawn.events.forEach((send) => send((name) => names.push(name)))
  expect(drawn.state.result).toBe('chaser')
  expect(names).toContain('caught')
  expect(drawn.state.chaser.z).toBeGreaterThan(before)
  const levelBehind = drawn.state.runner.z - drawn.state.chaser.z
  expect(inView(levelBehind, drawn.state.runner.lane === drawn.state.chaser.lane)).toBe(true)
  expect(dangerLevel(Math.abs(levelBehind))).toBeGreaterThan(0.8)
  const close = initial()
  close.runner = { ...close.runner, z: 12, lane: 0, wallet: 0 }
  close.chaser = { ...close.chaser, z: 12 - 0.4, lane: 0 }
  // 0.4 m behind in the same lane is inside the catch and was hidden by the old 0.25 m cutoff.
  expect(inView(0.4, true)).toBe(true)
  expect(dangerLevel(0.4)).toBeGreaterThan(0.9)
  const tagged = step(close, [], { runner: [], chaser: [] })
  expect(tagged.state.result).toBe('chaser')
  expect(tagged.state.chaser.z).toBeGreaterThan(close.chaser.z)
  const behind = tagged.state.runner.z - tagged.state.chaser.z
  expect(inView(behind, tagged.state.runner.lane === tagged.state.chaser.lane)).toBe(true)
  expect(dangerLevel(Math.abs(behind))).toBeGreaterThan(0.8)
})

it('a same-lane catch stays on screen and the danger bar is not empty', () => {
  // The old cutoff (0.25 m) hid the chaser for the whole same-lane approach, including the tag.
  expect(inView(0.3, true)).toBe(true)
  expect(inView(c.catchDistance, true)).toBe(true)
  expect(inView(6, true)).toBe(false)
  expect(inView(6, false)).toBe(true)
  expect(inView(60, false)).toBe(false)
  expect(dangerLevel(0)).toBe(1)
  expect(dangerLevel(c.catchDistance)).toBeGreaterThan(0.8)
  expect(dangerLevel(c.lead * 1.5)).toBe(0)
})
