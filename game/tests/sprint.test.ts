// City-12 brought the sprint and the lunge to normal runs (docs/sprint/README.md); later sets keep them.
import { expect, it } from 'vitest'
import { autopilot } from '../src/bot'
import { config as c, dash12, dash9, edge12, pickup9 } from '../src/config'
import { playback } from '../src/playback'
import { create, LocalRecordingStore, scriptedRecordings } from '../src/recordings'
import { current, pilot12, Route, sets } from '../src/routes'
import { apart, initial, lungeReach, step } from '../src/simulation'
import type { Action, Reach, Role } from '../src/types'

/** A whole run of two autopilots on city-12, with what each pressed. */
function run(seed: number, wallet: number) {
  const route = new Route(seed, 'city-12')
  const inputs: Record<Role, [number, Action][]> = { runner: [], chaser: [] }
  let s = initial(wallet, 0),
    firstSprint = Infinity,
    lunges = 0
  while (!s.result) {
    const pressed = { runner: autopilot(s, 'runner', route), chaser: autopilot(s, 'chaser', route) }
    for (const role of ['runner', 'chaser'] as const) for (const a of pressed[role]) inputs[role].push([s.tick, a])
    const next = step(s, route, pressed)
    for (const e of next.events)
      e((name, data) => {
        if (name === 'dash' && data === 'runner') firstSprint = Math.min(firstSprint, next.state.tick)
        if (name === 'dash' && data === 'chaser') lunges++
      })
    s = next.state
  }
  return { s, inputs, firstSprint, lunges }
}

it('city-12 is the daily run of city-11 with its own dash law, edge and autopilot; new runs keep its sprint', () => {
  expect(current).toBe('city-26')
  // The sprint is the same; the lunge of new runs is longer (tests/steady.test.ts).
  expect({ ...sets.get(current).dash, lunge: 0 }).toEqual({ ...dash12, lunge: 0 })
  const { id: _a, dash, edge, pilot, ...now } = sets.get('city-12')
  const { id: _b, dash: oldDash, edge: _c, pilot: _d, ...daily } = sets.get('city-11')
  expect(now).toEqual(daily)
  expect([dash, edge, pilot, now.pickups]).toEqual([dash12, edge12, pilot12, pickup9])
  // The daily run and links made on it keep the first law.
  expect(oldDash).toBe(dash9)
})

it('the tune is the measured one (balance.mjs --curve city-12); released, so it never changes', () => {
  expect(dash12).toEqual({
    max: 1000, start: 600, fill: 9, close: 30, combo: 240, closeEnergy: 0, cashEnergy: 40, values: [100, 150, 150, 200],
    sprint: { cost: 1000, speed: 2.5, ticks: 72 },
    lunge: { cost: 1000, speed: 2.45, ticks: 24, range: 2.7, recover: 36, slow: 0.45 },
  })
  expect(Object.isFrozen(dash12) && Object.isFrozen(dash12.lunge)).toBe(true)
  expect(edge12).toEqual([[0, 0.02], [2, 0.073], [8, 0.091], [20, 0.092]])
  expect(pilot12).toEqual([[0, 0.07], [1, 0.12], [2, 0.18], [3, 0.24], [4, 0.3], [5, 0.38]])
})

it('the first sprint comes inside the first minute or so, and runs with sprints and lunges replay to the tick', () => {
  let lunges = 0,
    h = 0x811c9dc5
  for (let seed = 1; seed <= 6; seed++) {
    const r = run(seed, c.bribe)
    // A full meter needs 60 s at most; the bot may then wait for a clear lane.
    expect(r.firstSprint).toBeLessThan(75 * c.hz)
    lunges += r.lunges
    const [runner, chaser] = (['runner', 'chaser'] as const).map((role) =>
      Object.assign(create(role, undefined, seed), { setId: 'city-12', startWallet: role === 'runner' ? c.bribe : 0, durationTicks: r.s.tick, inputs: r.inputs[role], result: r.s.result }),
    )
    expect(playback(runner, chaser)).toEqual(r.s)
    const text = JSON.stringify([r.s, r.inputs])
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  }
  expect(lunges).toBeGreaterThan(0)
  // Released and frozen: a change here means saved runs and duel links no longer replay. New content goes into a new set.
  expect((h >>> 0).toString(16)).toBe('d36dcc68')
}, 60000)

it('chains saved before the switch stay stored but are not matched; new ones are', async () => {
  const data = new Map<string, string>()
  const store = new LocalRecordingStore({ getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) })
  const old = Object.assign(create('runner', scriptedRecordings(false, 'city-10')[0]), { durationTicks: 600 })
  expect(old).toMatchObject({ v: 3, setId: 'city-10' })
  await store.save(old)
  expect((await store.list())[0]).toEqual(old)
  expect((await store.pickOpponent('chaser', c.rating)).setId).toBe(current)
  const fresh = Object.assign(create('runner', scriptedRecordings()[0]), { durationTicks: 600, inputs: [[590, 'S']] })
  expect(fresh).toMatchObject({ v: 4, setId: current })
  await store.save(fresh)
  expect(await store.pickOpponent('chaser', c.rating)).toEqual(fresh)
})

it('the chaser is told "ready" only when a lunge would start, else whether the distance or the lane is missing', () => {
  const route = new Route(5, current),
    law = route.dash!
  const place = (gap: number, lane: number) => {
    const s = initial()
    s.tick = 60
    s.runner.z = 100
    s.chaser.z = 100 - gap
    s.chaser.lane = lane
    return lungeReach(s.runner, s.chaser, law)
  }
  expect([place(6.4, 0), place(6.4, 1), place(2, 1), place(2, 0), place(law.lunge.range, 0)]).toEqual(['far', 'far', 'lane', 'now', 'far'])
  // Over whole runs with a full meter: "now" always lunges, "lane" never does; the HUD's event carries the same word.
  const seen = { now: 0, lane: 0, far: 0 }
  for (let seed = 1; seed <= 4; seed++) {
    const r = new Route(seed, current)
    let s = initial(c.bribe)
    while (!s.result) {
      if (s.tick) {
        const ready = { ...s, chaser: { ...s.chaser, dashE: law.max, dashT: 0, dashRec: 0 } }
        const reach = lungeReach(s.runner, s.chaser, law, !apart(r, s.runner, s.chaser))
        const pressed = step(ready, r, { runner: [], chaser: ['S'] }, 'chaser')
        let lunged = false
        for (const e of pressed.events) e((name, data) => (lunged ||= name === 'dash' && data === 'chaser'))
        // A runner thrown back into the chaser on this very tick is touched, so there is nothing left to lunge at.
        const touched = pressed.state.price !== s.price || pressed.state.result !== null
        if (reach !== 'far' && !(touched && !lunged)) expect(lunged, `${seed} ${s.tick}`).toBe(reach === 'now')
        seen[reach]++
      }
      const next = step(s, r, { runner: autopilot(s, 'runner', r), chaser: autopilot(s, 'chaser', r).filter((a) => a !== 'S') }, 'chaser')
      let told: Reach | undefined
      for (const e of next.events) e((name, data) => name === 'distanceChanged' && (told = (data as { lunge?: Reach }).lunge))
      expect(told).toBe(lungeReach(next.state.runner, next.state.chaser, law, !apart(r, next.state.runner, next.state.chaser)))
      s = next.state
    }
  }
  expect(Math.min(...Object.values(seen))).toBeGreaterThan(0)
}, 60000)
