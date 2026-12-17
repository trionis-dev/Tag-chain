import { it, expect } from 'vitest'
import { Route } from '../src/routes'
import { config as c, dash9 } from '../src/config'
import { initial, step } from '../src/simulation'
import { autopilot, dash, lungeGap, sprintClear } from '../src/bot'
import { create, opponent, scriptedRecordings, validate } from '../src/recordings'
import { encode } from '../src/wire'
import { playback } from '../src/playback'
import { content } from '../src/content'
import type { Item } from '../src/world'
import type { RunRecording } from '../src/types'
import simulationText from '../src/simulation.ts?raw'
import botText from '../src/bot.ts?raw'
import routesText from '../src/routes.ts?raw'
import recordingsText from '../src/recordings.ts?raw'
import wireText from '../src/wire.ts?raw'
import playbackText from '../src/playback.ts?raw'

type State = ReturnType<typeof initial>
/** A city-9 route whose only rows are `rows` (ascending z), so a test controls every encounter. */
function lab(rows: Item[] = [], set = 'city-9') {
  const route = new Route(1, set)
  route.ahead = (z, consumed) => rows.find((it) => it.z > consumed && it.z >= z - 1e-8)
  return route
}
const officer = (z: number, lane: number): Item => ({ z, lane, obstacle: content.obstacles.get('leather') })
/** A state with both meters at `energy`, the runner at z 40 and the chaser `gap` metres behind in `lane`. */
function at(gap: number, lane = 0, energy = 1000): State {
  const s = initial(0, 0)
  s.tick = 600
  s.runner.z = 40
  s.runner.dashE = s.chaser.dashE = energy
  s.chaser.z = 40 - gap
  s.chaser.lane = lane
  return s
}

it('bot dash is pure: same state, same output; it mutates nothing; the runner never reads the chaser (F2)', () => {
  const route = lab([officer(55, 1), officer(90, 0)])
  const cases = [at(2, 0), at(2.5, 0, 700), at(5, 1), at(1, -1, 999)]
  for (const s of cases)
    for (const role of ['runner', 'chaser'] as const) {
      const copy = structuredClone(s)
      const first = dash(s, role, route)
      expect(dash(copy, role, route)).toEqual(first)
      expect(dash(s, role, route)).toEqual(first)
      expect(s).toEqual(copy)
    }
  // Whatever the chaser does, the runner's decision stays the same.
  for (const s of cases) {
    const want = dash(s, 'runner', route)
    for (const chaser of [{ z: 0 }, { z: 39.9, lane: 0 }, { z: 39, lane: 1, dashE: 0 }, { z: 60, dashT: 10 }])
      expect(dash({ ...s, chaser: { ...s.chaser, ...chaser } }, 'runner', route)).toEqual(want)
  }
})

it('runner sprints on a full meter when his lane is clear for 30 m; never on rules <= 8', () => {
  expect(dash(at(9), 'runner', lab())).toEqual(['S'])
  expect(dash(at(9, 0, 999), 'runner', lab())).toEqual([])
  // A row in his lane within 30 m stops it; one beyond 30 m or in another lane does not.
  expect(dash(at(9), 'runner', lab([officer(40 + sprintClear - 1, 0)]))).toEqual([])
  expect(dash(at(9), 'runner', lab([officer(40 + sprintClear + 1, 0)]))).toEqual(['S'])
  expect(dash(at(9), 'runner', lab([officer(50, 1)]))).toEqual(['S'])
  // A row behind the first one is looked at too.
  expect(dash(at(9), 'runner', lab([officer(45, 1), officer(60, 0)]))).toEqual([])
  // No second press while a sprint runs.
  const running = at(9)
  running.runner.dashT = 10
  expect(dash(running, 'runner', lab())).toEqual([])
  for (let n = 1; n <= 8; n++) expect(dash(at(2), 'runner', lab([], 'city-' + n))).toEqual([])
})

it('chaser lunges in the runner\'s lane 2.6 m or closer with the lunge\'s energy and a clear 3 m; else no press', () => {
  const cost = dash9.lunge.cost
  expect(lungeGap).toBe(2.6)
  expect(dash(at(2.6), 'chaser', lab())).toEqual(['S'])
  expect(dash(at(1.2, 0, cost), 'chaser', lab())).toEqual(['S'])
  expect(dash(at(2.7), 'chaser', lab())).toEqual([])
  expect(dash(at(2, 1), 'chaser', lab())).toEqual([])
  expect(dash(at(2, 0, cost - 1), 'chaser', lab())).toEqual([])
  expect(dash(at(-0.5), 'chaser', lab())).toEqual([])
  // A woman against the chaser 2 m ahead of him stops it; an officer (rules 5: he blocks only the runner) does not.
  expect(dash(at(2), 'chaser', lab([{ ...officer(40, 0), against: 'chaser' }]))).toEqual([])
  expect(dash(at(2), 'chaser', lab([officer(40, 0)]))).toEqual(['S'])
  const recovering = at(2)
  recovering.chaser.dashRec = 5
  expect(dash(recovering, 'chaser', lab())).toEqual([])
  for (let n = 1; n <= 8; n++) expect(dash(at(2), 'chaser', lab([], 'city-' + n))).toEqual([])
})

it('autopilot adds the dash on city-9 only (city-1..8 autopilots are unchanged, pinned in rules5-8 tests)', () => {
  const route = lab()
  expect(autopilot(at(9), 'runner', route)).toContain('S')
  expect(autopilot(at(2), 'chaser', route)).toContain('S')
  expect(autopilot(at(9), 'runner', lab([], 'city-8'))).not.toContain('S')
})

it('scripted city-9 recordings validate from the wire and replay identically; scripted chasers lunge at replay', () => {
  const made = scriptedRecordings(false, 'city-9')
  expect(made.map((r) => [r.role, r.seed, r.v, r.setId])).toEqual([
    ['chaser', 3, 4, 'city-9'],
    ['runner', 56, 4, 'city-9'],
    ['chaser', 5, 4, 'city-9'],
    ['runner', 27, 4, 'city-9'],
    ['chaser', 8, 4, 'city-9'],
  ])
  const wire = (r: RunRecording) => validate(JSON.parse(JSON.stringify(encode(r))))
  for (const r of made) {
    expect(wire(r)).toEqual(r)
    expect(r.meta).toMatchObject(r.role === 'chaser' ? { bot: true } : {})
  }
  // The scripted runners are the autopilot from the first tick: their recordings end (about 70 s) before a full meter
  // (150 s), so they hold no S; the autopilot that continues a recording sprints (checked below).
  for (const r of made.filter((r) => r.role === 'runner')) expect(r.inputs.some(([, a]) => a === 'S')).toBe(false)
  // City-8 scripted chasers are live bots too (open-loop inputs fall away instead of tagging).
  for (const r of scriptedRecordings())
    expect(r.meta).toEqual(r.role === 'chaser' ? { rating: c.rating, depth: 0, bot: true } : { rating: c.rating, depth: 0 })
  let lunges = 0,
    sprints = 0
  for (const chaser of made.filter((r) => r.role === 'chaser')) {
    // A runner who presses nothing for 3 minutes (so the chaser gets close) and carries enough cash to keep paying
    // bribes, then the autopilot.
    const runner = create('runner', chaser)
    Object.assign(runner, { startWallet: 2 ** 20 * c.bribe, durationTicks: 3 * 60 * c.hz, result: 'chaser' })
    const items = new Route(chaser.seed, 'city-9'),
      left = opponent(runner, items),
      right = opponent(chaser, items)
    let s = initial(runner.startWallet, chaser.startWallet)
    while (!s.result) {
      const next = step(s, items, { runner: left(s), chaser: right(s) })
      if ((next.state.chaser.dashE ?? 0) < (s.chaser.dashE ?? 0)) lunges++
      if ((next.state.runner.dashT ?? 0) > (s.runner.dashT ?? 0)) sprints++
      s = next.state
    }
    expect(playback(runner, chaser)).toEqual(s)
    expect(playback(wire(runner), wire(chaser))).toEqual(s)
  }
  expect(lunges).toBeGreaterThan(0)
  expect(sprints).toBeGreaterThan(0)
}, 120000)

it('simulation files hold no clock or unseeded random (Date.now, Math.random, performance.now)', () => {
  const files = { simulationText, botText, routesText, recordingsText, wireText, playbackText }
  for (const [name, text] of Object.entries(files)) {
    expect(text.length, name).toBeGreaterThan(500)
    expect(text, name).not.toMatch(/Date\.now|Math\.random|performance\.now/)
  }
})
