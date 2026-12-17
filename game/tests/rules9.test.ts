import { it, expect } from 'vitest'
import { Route, sets, current, length, chaseTick, granny, pilot9 } from '../src/routes'
import { create, validate, migrate, versionFor, scriptedRecordings, opponent, LocalRecordingStore } from '../src/recordings'
import { encode, unpack, alphabet } from '../src/wire'
import { playback } from '../src/playback'
import { config as c, dash9, edge9, type DashLaw } from '../src/config'
import { actor, advance, bundleValue, initial, pressureAt, step, type Actor } from '../src/simulation'
import { autopilot } from '../src/bot'
import { content } from '../src/content'
import type { Item } from '../src/world'
import type { Action, Role, RunRecording } from '../src/types'
import city9 from './fixtures/city-9.json'
import city1 from './fixtures/city-1.json?raw'
import city2 from './fixtures/city-2.json?raw'
import city3 from './fixtures/city-3.json?raw'
import city4 from './fixtures/city-4.json?raw'

/** A memory store that exposes its raw storage, so a test can check what stays there. */
function local() {
  const data = new Map<string, string>()
  const store = new LocalRecordingStore({
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v)
    },
  })
  return { store, data }
}
/** A finished recording on a set, as a run on that set would make it. */
function finished(role: RunRecording['role'], setId: string, inputs: [number, Action][] = []) {
  const r = create(role, { ...create(role === 'runner' ? 'chaser' : 'runner'), setId, seed: 7 })
  Object.assign(r, { durationTicks: 600, inputs, result: 'chaser' })
  return r
}

it('city-9 is city-8 data plus rules 9, the dash law, its own edge and autopilot; new runs use city-9', () => {
  expect(current).toBe('city-9')
  const { id: _a, rules: r8, ...eight } = sets.get('city-8')
  const { id: _b, rules: r9, dash, edge, pickups: _p, ...nine } = sets.get('city-9')
  expect([r8, r9]).toEqual([8, 9])
  // S12 tuned city-9's edge and autopilot; the rest of the route data stays city-8's (pickups aside).
  expect({ ...nine, edge: eight.edge, pilot: eight.pilot, stages: nine.stages!.map(({ power: _w, radio: _r, ...st }) => st) }).toEqual(eight)
  expect(edge).toBe(edge9)
  expect(nine.pilot).toBe(pilot9)
  // Own copies (S5): tuning city-9's tables never changes city-8's objects.
  for (const k of ['weights', 'stages', 'pressure', 'pilot'] as const) expect(nine[k]).not.toBe(eight[k])
  expect(dash).toBe(dash9)
  expect(new Route(1, 'city-9').rules).toBe(9)
  expect(new Route(1, 'city-9').dash).toBe(dash9)
  // No earlier set or route carries a dash law.
  for (let n = 1; n <= 8; n++) {
    expect(sets.get('city-' + n).dash).toBeUndefined()
    expect(new Route(1, 'city-' + n).dash).toBeUndefined()
  }
})

it('version matrix: v3 on rules <= 8, v4 on rules 9, v2 standalone, v5 nowhere', () => {
  for (let n = 1; n <= 9; n++) {
    const id = 'city-' + n
    const v = n >= 9 ? 4 : 3
    expect(versionFor(id)).toBe(v)
    // create() stamps the version from the set (its own or the opponent's).
    const r = finished('runner', id)
    expect([r.setId, r.v]).toEqual([id, v])
    expect(validate(JSON.parse(JSON.stringify(encode(r))))).toMatchObject({ setId: id, v })
    // The other version on this set and the unknown v5 are rejected.
    expect(() => validate(encode({ ...r, v: v === 3 ? 4 : 3 }))).toThrow()
    expect(() => validate(encode({ ...r, v: 5 as 4 }))).toThrow()
  }
  const legacy = finished('runner', 'city-1')
  Object.assign(legacy, { v: 2, setId: undefined })
  expect(validate(legacy).v).toBe(2)
  for (const v of [2, 3, 4] as const) expect(migrate({ ...legacy, v }).v).toBe(v)
  for (const v of [1, 5, 6]) expect(() => migrate({ ...legacy, v: v as 4 })).toThrow()
  // Unknown set ids stay rejected for v3 and v4 alike.
  for (const v of [3, 4] as const) expect(() => validate({ ...finished('runner', 'city-9'), v, setId: 'city-99' })).toThrow()
  // Default creation stays v4 on the current set.
  expect(create('chaser')).toMatchObject({ v: 4, setId: 'city-9' })
})

it('the store skips v5, v4 on city-8 and v3 on city-9 without deleting them, and lists v3 and v4', async () => {
  const { store, data } = local()
  const v3 = finished('runner', 'city-8', [[5, 'L']])
  const v4 = finished('runner', 'city-9', [[5, 'S']])
  const v5 = { ...encode(v4), v: 5, future: 'field' }
  const wrong = [encode({ ...v4, setId: 'city-8' }), encode({ ...v3, setId: 'city-9' })]
  data.set('tag-chain.v3', JSON.stringify([v5, ...wrong]))
  await store.save(v3)
  await store.save(v4)
  const listed = (await store.list()).filter((r) => r.meta.depth > 0)
  expect(listed).toEqual([v3, v4])
  // Everything stays in storage, in order, unchanged.
  const raw = JSON.parse(data.get('tag-chain.v3')!)
  expect(raw).toEqual([v5, ...wrong, encode(v3), encode(v4)])
  // A further save appends behind the unreadable entries instead of replacing them.
  await store.save(v3)
  expect(JSON.parse(data.get('tag-chain.v3')!).slice(0, 3)).toEqual([v5, ...wrong])
  // Matchmaking stays on the current set (city-9): a stored city-8 chain is kept and skipped.
  expect(await store.pickOpponent('chaser', 1000)).toMatchObject({ setId: 'city-9', v: 4 })
})

it('an old cached build skips v4 entries (its migrate throws, the entry stays) while this build accepts v4', () => {
  // The build that shipped city-8 only: migrate accepts 2 and 3 and throws on anything else, and the store skips
  // what migrate throws without deleting it (recordings.ts saved()).
  const migrateOld = (r: { v: number }) => {
    if (r.v === 2 || r.v === 3) return r
    throw Error(String(r.v))
  }
  const stored = [{ v: 4, keep: 'city-9' }, { v: 3, keep: 'city-8' }, { v: 5, keep: 'future' }]
  const read: { v: number }[] = []
  const skipped: { v: number }[] = []
  for (const entry of stored) {
    try {
      read.push(migrateOld(entry))
    } catch {
      skipped.push(entry)
    }
  }
  expect(read.map((r) => r.v)).toEqual([3])
  expect(skipped).toEqual(stored.filter((r) => r.v !== 3))
  expect(migrate(finished('runner', 'city-9')).v).toBe(4)
})

it('wire round-trip v4: S is code 3, same bytes as v3 for the other actions', () => {
  expect(alphabet).toEqual(['L', 'R', 'J', 'S'])
  const inputs: [number, Action][] = [
    [0, 'S'],
    [0, 'L'],
    [1, 'S'],
    [31, 'R'],
    [32, 'J'],
    [4000, 'S'],
    [107999, 'S'],
  ]
  const r = finished('runner', 'city-9', inputs)
  r.durationTicks = 108000
  const wire = encode(r)
  expect(typeof wire.inputs).toBe('string')
  expect(unpack(wire as unknown as RunRecording)).toEqual(r)
  expect(validate(JSON.parse(JSON.stringify(wire)))).toEqual(r)
  // Delta 0 with S is the single byte 3; delta 1 with S is 4 + 3 = 7.
  const bytes = [...atob(String(wire.inputs))].map((b) => b.charCodeAt(0))
  expect(bytes.slice(0, 3)).toEqual([3, 0, 7])
  // v3 and v4 share the wire byte for byte.
  expect(encode({ ...r, v: 3, setId: 'city-8' }).inputs).toBe(wire.inputs)
})

it('a v4 pair plays back on city-9 from the wire, deterministically', () => {
  const runner = scriptedRecordings(false, 'city-9').find((r) => r.role === 'runner')!
  expect(runner).toMatchObject({ v: 4, setId: 'city-9' })
  const chaser = create('chaser', runner)
  Object.assign(chaser, {
    durationTicks: 900,
    result: 'chaser',
    inputs: [
      [60, 'S'],
      [120, 'L'],
      [121, 'S'],
      [400, 'R'],
      [700, 'S'],
    ],
  })
  expect(chaser).toMatchObject({ v: 4, setId: 'city-9', seed: runner.seed })
  const end = playback(runner, chaser)
  expect(end.result).not.toBeNull()
  const wire = (r: RunRecording) => validate(JSON.parse(JSON.stringify(encode(r))))
  expect(playback(wire(runner), wire(chaser))).toEqual(end)
  // The chaser's presses come before his meter holds a lunge (more than 60 s of fill), so they are free no-ops: without
  // them the pair ends the same way.
  const noS = (r: RunRecording) => ({ ...r, inputs: r.inputs.filter(([, a]) => a !== 'S') })
  expect(playback(runner, noS(chaser))).toEqual(end)
  // Rules 9 has behaviour now (combo cash, meters): the same pair as v3 on city-8 keeps no dash fields.
  const eight = playback({ ...noS(runner), v: 3, setId: 'city-8' }, { ...noS(chaser), v: 3, setId: 'city-8' })
  // `dash` also matches dashE, dashT and dashRec; `combo` matches comboUntil.
  expect(JSON.stringify(eight)).not.toMatch(/dash|combo|moved/)
  expect(end.runner).toMatchObject({ dashE: expect.any(Number), combo: expect.any(Number), moved: expect.any(Number) })
}, 60000)

it('fixtures city-1 to city-4 stay byte-identical (sha256 pinned; the files are ASCII, so the text is the bytes)', async () => {
  const pins: [string, string][] = [
    [city1, '28f0c4725f8b67a05fe3941b092518ec38a41fa95fff3ec0597ec623eb37f975'],
    [city2, '9242bc1ffa691dcb8a8d2c991f7ce6e6e99293bfa490a04ae352363ed838e2b2'],
    [city3, '92df13ec47eac1b97a748b51542460bc3fdb35f2ca0b50ff01204831147d47bf'],
    [city4, 'e6dacb4d9b1c97de09f24e8eaceb9697946baac4dc7c940b825c5bd4f51b4cf3'],
  ]
  for (const [text, sha] of pins) {
    expect(/^[\x00-\x7f]*$/.test(text)).toBe(true)
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
    expect([...hash].map((b) => b.toString(16).padStart(2, '0')).join('')).toBe(sha)
  }
})

// ---- S4: rules 9 dash meter, sprint, lunge, close-call combo ----

type State = ReturnType<typeof initial>
const quiet = () => {}
/**
 * The S4 design law (docs/overhaul-v4/prior/plan-gameplay.md (a)): the mechanics below are checked with these numbers.
 * S5 tuned city-9's fill, lunge cost, close-call energy and bundle energy. S12 tuned the lunge's speed and recovery
 * slow on `dash9`; this law keeps the S4 motion (4 m/s for 24 ticks, then 2 m/s slow) so those checks stay exact.
 */
const law: DashLaw = { ...dash9, fill: 6, closeEnergy: 100, cashEnergy: 250, lunge: { ...dash9.lunge, cost: 600, speed: 4, slow: 2 } }
/** A city-9 route with the design law whose only rows are `rows` (ascending z), so a test controls every encounter. */
function lab(rows: Item[] = []) {
  const route = new Route(1, 'city-9')
  Object.assign(route, { dash: law })
  route.ahead = (z, consumed) => rows.find((it) => it.z > consumed && it.z >= z - 1e-8)
  return route
}
const officer = (z: number, lane: number): Item => ({ z, lane, obstacle: content.obstacles.get('leather') })
const bundle = (z: number, lane: number): Item => ({ z, lane, obstacle: content.obstacles.get('bundle') })
/** Event names of one step (`dash:<role>` for a dash). */
function heard(events: ReturnType<typeof step>['events']) {
  const names: string[] = []
  for (const e of events) e((name, data) => names.push(name === 'dash' ? 'dash:' + String(data) : name))
  return names
}
/**
 * A city-9 start with both meters at `energy` and the chaser in `lane`, `gap` metres behind the runner as the lunge
 * on tick 1 measures it (after the runner's move of that tick).
 */
function close(gap: number, lane = 0, energy = 1000, wallet = 0): State {
  const s = initial(wallet, 0)
  s.runner.dashE = s.chaser.dashE = energy
  s.chaser.z = s.runner.z + c.speed.runner / c.hz - gap
  s.chaser.lane = lane
  return s
}

it('meter: +1 on every sixth tick up to 1000 (100 s from empty), +250 per bundle; fields appear on the first rules 9 tick', () => {
  const route = lab(),
    a = actor(0)
  advance(a, 'chaser', [], route, quiet, 1)
  expect(a).toEqual({ ...actor(0), z: a.z, dashE: 0, dashT: 0, dashRec: 0, combo: 0, comboUntil: 0, moved: -1000 })
  for (let tick = 2; tick <= 7200; tick++) {
    advance(a, 'chaser', [], route, quiet, tick)
    expect(a.dashE).toBe(Math.min(law.max, Math.floor(tick / law.fill)))
  }
  expect([a.dashE, a.combo, a.wallet]).toEqual([1000, 0, 0])
  // The runner's bundle (combo 0: $100) adds 250 to the meter; a full meter stays at 1000.
  for (const start of [0, 900]) {
    const r = actor(c.lead),
      road = lab([bundle(20, 0)])
    r.dashE = start
    let tick = 0
    while (r.z < 20) advance(r, 'runner', [], road, quiet, ++tick)
    expect(r.wallet).toBe(100)
    expect(r.dashE).toBe(Math.min(1000, start + Math.floor(tick / 6) + 250))
  }
})

it('S is ignored on rules <= 8 (same state with and without it, no dash fields) and is never stored there', () => {
  for (let n = 1; n <= 8; n++) {
    const [ra, rb] = [new Route(3, 'city-' + n), new Route(3, 'city-' + n)]
    let a = initial(0, 0),
      b = initial(0, 0)
    for (let t = 0; t < 600; t++) {
      const s: Action[] = t % 10 ? [] : ['S']
      a = step(a, ra, { runner: s, chaser: s }).state
      b = step(b, rb, { runner: [], chaser: [] }).state
    }
    expect(a).toEqual(b)
    expect(JSON.stringify(a)).not.toMatch(/dash|combo|moved/)
  }
})

it('no-op presses (F3): low energy, gap 2.8 m, another lane, a dash running: nothing spent, nothing changed, no event', () => {
  const cases: [string, State, Record<Role, Action[]>][] = [
    ['runner 999', close(5, 0, 999), { runner: ['S'], chaser: [] }],
    ['chaser 599', close(2, 0, 599), { runner: [], chaser: ['S'] }],
    ['gap 2.8 m', close(2.8), { runner: [], chaser: ['S'] }],
    ['gap 2.71 m', close(2.71), { runner: [], chaser: ['S'] }],
    ['other lane', close(2, 1), { runner: [], chaser: ['S'] }],
    ['other lane, far side', close(1.5, -1), { runner: [], chaser: ['S'] }],
  ]
  // A runner already sprinting and a chaser already lunging press again.
  const busy = step(close(2), lab(), { runner: ['S'], chaser: ['S'] }).state
  expect([busy.runner.dashT, busy.chaser.dashT, busy.runner.dashE, busy.chaser.dashE]).toEqual([71, 23, 0, 400])
  cases.push(['busy', busy, { runner: ['S'], chaser: ['S'] }])
  for (const [name, s, inputs] of cases) {
    const pressed = step(s, lab(), inputs),
      plain = step(s, lab(), { runner: [], chaser: [] })
    expect(pressed.state, name).toEqual(plain.state)
    expect(heard(pressed.events).filter((e) => e.startsWith('dash')), name).toEqual([])
  }
  // Controls: in range the same presses start a sprint and a lunge, with their events.
  for (const [s, role] of [
    [close(5), 'runner'],
    [close(2.6), 'chaser'],
  ] as const) {
    const go = step(s, lab(), { runner: role === 'runner' ? ['S'] : [], chaser: role === 'chaser' ? ['S'] : [] })
    expect(go.state[role].dashE).toBe(1000 - (role === 'runner' ? law.sprint.cost : law.lunge.cost))
    expect(heard(go.events)).toContain('dash:' + role)
  }
})

it('sprint: costs 1000, +2.5 m/s for 72 ticks (exactly 3 m over the plain run); a hit ends it', () => {
  const a = actor(c.lead),
    b = actor(c.lead)
  a.dashE = b.dashE = 1000
  const names: string[] = []
  for (let tick = 1; tick <= 100; tick++) {
    advance(a, 'runner', tick === 1 ? ['S'] : [], lab(), (n) => names.push(n), tick)
    advance(b, 'runner', [], lab(), quiet, tick)
    if (tick === 1) expect([a.dashE, a.dashT]).toEqual([0, 71])
    if (tick === 71) expect(a.dashT).toBe(1)
    if (tick === 72) expect(a.dashT).toBe(0)
  }
  expect(a.z - b.z).toBeCloseTo(3, 9)
  expect([a.dashE, b.dashE, names]).toEqual([16, 1000, ['dash']])
  // A hit ends the sprint at once: the gain is 2.5 m/s for the ticks up to the hit only.
  const road = [officer(15, 0)]
  const h = actor(c.lead),
    g = actor(c.lead)
  h.dashE = 1000
  let hitAt = 0
  for (let tick = 1; tick <= 100; tick++) {
    advance(h, 'runner', tick === 1 ? ['S'] : [], lab(road), quiet, tick)
    advance(g, 'runner', [], lab(road), quiet, tick)
    if (!hitAt && h.hit) {
      hitAt = tick
      expect([h.dashT, h.hit]).toEqual([0, c.hitTicks])
    }
  }
  expect(hitAt).toBeGreaterThan(1)
  expect(hitAt).toBeLessThan(law.sprint.ticks)
  expect(h.z - g.z).toBeCloseTo((2.5 * hitAt) / 60, 9)
})

it('lunge: costs 600, +4 m/s for 24 ticks (1.6 m), then 36 ticks at -2 m/s (-1.2 m); a touch ends it with no recovery', () => {
  const runner = actor(30)
  const a = actor(28),
    b = actor(28)
  a.dashE = b.dashE = 600
  for (let tick = 1; tick <= 80; tick++) {
    advance(a, 'chaser', tick === 1 ? ['S'] : [], lab(), quiet, tick, 0, runner)
    advance(b, 'chaser', [], lab(), quiet, tick, 0, runner)
    if (tick === 24) {
      expect(a.z - b.z).toBeCloseTo(1.6, 9)
      expect([a.dashT, a.dashRec]).toEqual([0, 36])
    }
    if (tick === 60) {
      expect(a.z - b.z).toBeCloseTo(0.4, 9)
      expect(a.dashRec).toBe(0)
    }
  }
  expect(a.z - b.z).toBeCloseTo(0.4, 9)
  expect([a.dashE, b.dashE]).toEqual([13, 613])
  // Without the runner (as scripted generation calls advance) a press is a no-op.
  const lone = actor(28)
  lone.dashE = 600
  advance(lone, 'chaser', ['S'], lab(), quiet, 1)
  expect([lone.dashE, lone.dashT]).toEqual([600, 0])
  // A touch (here a bribe) during the lunge ends it: no recovery follows.
  let s = close(1.6, 0, 1000, c.bribe)
  const route = lab()
  let touched = 0
  for (let t = 0; t < 90; t++) {
    const was = s
    s = step(s, route, { runner: [], chaser: t === 0 ? ['S'] : [] }).state
    if (!touched && s.price !== was.price) {
      touched = s.tick
      expect(was.chaser.dashT).toBeGreaterThan(0)
    }
    if (touched) expect([s.chaser.dashT, s.chaser.dashRec]).toEqual([0, 0])
  }
  expect([touched > 1, s.result, s.price]).toEqual([true, null, 2 * c.bribe])
})

it('F4: a lunge never carries the chaser past the runner\'s catch distance unless both share a lane', () => {
  // Pressed in the runner's lane 1.5 m behind him (1.25 m after the tick); the runner sidesteps on the next tick. A
  // free lunge would carry the chaser 1.6 m in 24 ticks, past the runner, which rules 7 counts as a touch in any lane
  // (`behind`). In the same lane the touch comes on the next tick.
  for (const sidestep of [true, false]) {
    let s = close(1.5)
    const route = lab()
    for (let t = 0; t < 70 && !s.result; t++) {
      s = step(s, route, { runner: sidestep && t === 1 ? ['R'] : [], chaser: t === 0 ? ['S'] : [] }).state
      if (t === 0) expect(s.chaser.dashT).toBe(23)
      // While the lanes differ, only the chaser's plain edge (0.015 m/s) can close below the catch distance.
      if (sidestep && t >= 1) expect(s.runner.z - s.chaser.z).toBeGreaterThan(c.catchDistance - 0.01)
    }
    // With his wallet empty, a touch would end the run.
    expect(s.result).toBe(sidestep ? null : 'chaser')
  }
  // The clamp limits the lunge only: a chaser already past the limit keeps his plain speed.
  const runner = { ...actor(10), lane: 1 }
  const a = { ...actor(9.5), dashE: 1000, dashT: 10 },
    b = actor(9.5)
  advance(a, 'chaser', [], lab(), quiet, 1, 0, runner)
  advance(b, 'chaser', [], lab(), quiet, 1, 0, runner)
  expect(a.z).toBe(b.z)
})

it('combo: close calls raise it and the bundle value ($100/$150/$200); a 240-tick pause or a hit ends it', () => {
  expect([0, 1, 2, 3, 7].map((n) => bundleValue(n, dash9))).toEqual([100, 150, 150, 200, 200])
  // Lane changes 3 m before officers in the runner's lane: three close calls; the fourth officer is passed with the
  // last lane change 11 m (60 ticks) back: a near miss but no close call. The last bundle comes after the timeout.
  const rows = [officer(40, 0), bundle(45, 1), officer(55, 1), bundle(58, 0), officer(70, 0), bundle(73, 1), officer(78, 0), bundle(125, 1)]
  const presses: [number, Action][] = [
    [37, 'R'],
    [52, 'L'],
    [67, 'R'],
  ]
  const route = lab(rows),
    a = actor(c.lead)
  const paid: number[] = [],
    combos: number[] = []
  let tick = 0,
    i = 0,
    first = -1
  while (a.z < 130) {
    const actions: Action[] = i < presses.length && a.z >= presses[i][0] ? [presses[i++][1]] : []
    const wallet = a.wallet
    let near = false
    advance(a, 'runner', actions, route, (n) => (near ||= n === 'nearMiss'), ++tick)
    if (a.wallet !== wallet) paid.push(a.wallet - wallet)
    if (near) combos.push(a.combo!)
    if (near && first < 0) {
      first = tick
      expect(a.dashE).toBe(Math.floor(tick / 6) + law.closeEnergy)
      expect(a.comboUntil).toBe(tick + law.combo)
    }
  }
  expect(combos).toEqual([1, 2, 3, 3])
  expect(paid).toEqual([150, 150, 200, 100])
  expect(a.combo).toBe(0)
  // A hit ends the combo (well before its timeout).
  const h = actor(c.lead),
    road = lab([officer(40, 0), officer(60, 1)])
  tick = 0
  let pressed = false
  const seen: number[] = []
  while (h.z < 70) {
    const actions: Action[] = !pressed && h.z >= 37 ? ['R'] : []
    pressed ||= actions.length > 0
    const was = h.hit
    advance(h, 'runner', actions, road, quiet, ++tick)
    if (h.hit && !was) seen.push(h.combo!)
    if (h.z > 41 && h.z < 45) expect(h.combo).toBe(1)
  }
  expect(seen).toEqual([0])
})

/**
 * A live city-9 run: an autopilot runner who sprints on a full meter and an autopilot chaser who lunges in range,
 * plus presses at fixed ticks that are mostly free no-ops. Returns the end state and the run as a v4 pair.
 */
function live(seed: number, cap = c.hz * 60 * c.maxMinutes) {
  const route = new Route(seed, 'city-9')
  let s = initial(c.bribe, 0)
  const inputs: Record<Role, [number, Action][]> = { runner: [], chaser: [] }
  const seen = { sprint: 0, lunge: 0, combo: 0 }
  while (!s.result && s.tick < cap) {
    const runner = autopilot(s, 'runner', route)
    if (((s.runner.dashE ?? 0) >= dash9.sprint.cost && s.tick % 7 === 0) || s.tick % 997 === 0) runner.push('S')
    const chaser = autopilot(s, 'chaser', route)
    const gap = s.runner.z - s.chaser.z
    if ((s.runner.lane === s.chaser.lane && gap > 0 && gap <= 2.6 && (s.chaser.dashE ?? 0) >= dash9.lunge.cost) || s.tick % 1009 === 0)
      chaser.push('S')
    for (const a of runner) inputs.runner.push([s.tick, a])
    for (const a of chaser) inputs.chaser.push([s.tick, a])
    const next = step(s, route, { runner, chaser })
    for (const n of heard(next.events)) {
      if (n === 'dash:runner') seen.sprint++
      if (n === 'dash:chaser') seen.lunge++
    }
    if ((next.state.runner.combo ?? 0) > (s.runner.combo ?? 0)) seen.combo++
    s = next.state
  }
  const [runner, chaser] = (['runner', 'chaser'] as const).map((role) => {
    const r = create(role, { ...create(role === 'runner' ? 'chaser' : 'runner'), setId: 'city-9', seed })
    Object.assign(r, { startWallet: role === 'runner' ? c.bribe : 0, durationTicks: s.tick, inputs: inputs[role], result: s.result ?? 'runner' })
    return r
  })
  return { state: s, runner, chaser, seen }
}

it('F2: playback() of a scripted city-9 runner ends exactly as generated, tick by tick', () => {
  const runners = scriptedRecordings(false, 'city-9').filter((r) => r.role === 'runner')
  expect(runners.map((r) => [r.seed, r.v, r.setId])).toEqual([
    [56, 4, 'city-9'],
    [27, 4, 'city-9'],
  ])
  for (const rec of runners) {
    // Generation as scripted() makes it: the autopilot runner alone, moved by advance() with no chaser.
    const route = new Route(rec.seed, 'city-9'),
      a = actor(c.lead),
      inputs: [number, Action][] = [],
      made: Actor[] = []
    let combo = 0
    for (let tick = 0; tick < rec.durationTicks; tick++) {
      route.focus(a.z)
      const actions = autopilot({ ...initial(), runner: a, tick }, 'runner', route)
      for (const x of actions) inputs.push([tick, x])
      advance(a, 'runner', actions, route, quiet, tick + 1)
      made.push({ ...a, wallet: 0 })
      combo = Math.max(combo, a.combo ?? 0)
    }
    expect(inputs).toEqual(rec.inputs)
    // Rules 9 acted during generation (meter, close calls).
    expect(combo).toBeGreaterThan(0)
    // Replayed against a live autopilot chaser: the same runner on every tick (the wallet aside, which bribes move).
    const chaser = create('chaser', rec)
    const items = new Route(rec.seed, 'city-9'),
      left = opponent(rec, items),
      right = opponent(chaser, items)
    let s = initial(rec.startWallet, chaser.startWallet)
    let compared = 0
    while (!s.result) {
      s = step(s, items, { runner: left(s), chaser: right(s) }).state
      if (s.tick <= rec.durationTicks && JSON.stringify({ ...s.runner, wallet: 0 }) === JSON.stringify(made[s.tick - 1])) compared++
    }
    expect(compared).toBe(Math.min(s.tick, rec.durationTicks))
    expect(playback(rec, chaser)).toEqual(s)
  }
}, 60000)

it('a recorded city-9 pair with sprints, lunges and combos replays identically (also from the wire)', () => {
  const total = { sprint: 0, lunge: 0, combo: 0 }
  for (const seed of [0, 4, 9]) {
    const run = live(seed)
    expect(run.state.result).toBe('chaser')
    for (const k of ['sprint', 'lunge', 'combo'] as const) total[k] += run.seen[k]
    expect(playback(run.runner, run.chaser)).toEqual(run.state)
    const wire = (r: RunRecording) => validate(JSON.parse(JSON.stringify(encode(r))))
    expect(playback(wire(run.runner), wire(run.chaser))).toEqual(run.state)
  }
  expect(total.sprint).toBeGreaterThan(0)
  expect(total.lunge).toBeGreaterThan(0)
  expect(total.combo).toBeGreaterThan(0)
}, 60000)

it('city-9 digest is pinned (re-pinned on purpose when city-9 balance changes: S5, S8, S12); its routes are city-8\'s', () => {
  // Rules 9 changes no route item: the first 40 sections of 10 seeds are city-8's, except that the people against the
  // chaser time their steps from city-9's higher edge (`edge9`, S5).
  const timing = (items: Item[], edge: typeof edge9) =>
    items.map((it) => {
      if (it.against !== 'chaser') return it
      expect(it.moves![0].tick).toBe(Math.max(40, chaseTick(edge, it.z) - granny.lead))
      const { moves: _m, repeat: _r, ...rest } = it
      return rest
    })
  let people = 0
  for (let seed = 0; seed < 10; seed++) {
    const [a, b] = [new Route(seed, 'city-8'), new Route(seed, 'city-9')]
    for (let i = 0; i < 40; i++) {
      a.focus(i * length)
      b.focus(i * length)
      people += b.at(i).items.filter((it) => it.against === 'chaser').length
      expect(JSON.stringify([b.at(i).van, timing(b.at(i).items.filter((it) => it.obstacle.kind !== 'power'), edge9)])).toBe(JSON.stringify([a.at(i).van, timing(a.at(i).items, a.edge!)]))
    }
  }
  expect(people).toBeGreaterThan(0)
  let h = 0x811c9dc5
  const eat = (s: string) => {
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193)
  }
  for (let seed = 0; seed < 8; seed++) {
    const run = live(seed, 4 * 60 * c.hz)
    eat(JSON.stringify([run.state, run.runner.inputs, run.chaser.inputs]))
  }
  expect((h >>> 0).toString(16)).toBe('ab5cbc13')
}, 60000)

it('city-9 fixture: the stored pair (sprints, lunges, combo cash) replays to its pinned end', () => {
  const [r, ch] = [validate(city9.runner), validate(city9.chaser)]
  expect([city9.set, r.setId, r.v, ch.v, r.seed]).toEqual(['city-9', 'city-9', 4, 4, ch.seed])
  expect(r.inputs.some(([, a]) => a === 'S') && ch.inputs.some(([, a]) => a === 'S')).toBe(true)
  expect(playback(r, ch)).toEqual(city9.state)
  expect(city9.state.result).toBe('chaser')
}, 60000)

// ---- S4 review: F2 with every possible sprint, F4 property, recovery cut short, law shape ----

it('F2: a runner made by advance() alone, pressing S on every meter that holds a sprint, replays unchanged against a lunging, bribed chaser (local role runner and chaser)', () => {
  for (const seed of [3, 11]) {
    // Generation as scripted generation makes it: no chaser, no `other`.
    const gen = new Route(seed, 'city-9'),
      a = actor(c.lead),
      ticks = 4 * 60 * c.hz,
      by = new Map<number, Action[]>(),
      made: Actor[] = []
    let sprints = 0
    for (let tick = 0; tick < ticks; tick++) {
      gen.focus(a.z)
      const actions: Action[] = autopilot({ ...initial(), runner: a, tick }, 'runner', gen).filter((x) => x !== 'S')
      if ((a.dashE ?? 0) >= dash9.sprint.cost) actions.push('S')
      by.set(tick, actions)
      advance(a, 'runner', actions, gen, (n) => n === 'dash' && sprints++, tick + 1)
      made.push({ ...a, wallet: 0 })
    }
    expect(sprints).toBeGreaterThan(0)
    for (const role of ['runner', 'chaser'] as const) {
      const route = new Route(seed, 'city-9')
      let s = initial(15 * c.bribe, 0),
        lunges = 0,
        bribes = 0,
        compared = 0
      while (!s.result && s.tick < ticks) {
        const next = step(s, route, { runner: by.get(s.tick)!, chaser: autopilot(s, 'chaser', route) }, role)
        for (const n of heard(next.events)) {
          if (n === 'dash:chaser') lunges++
          if (n === 'bribe') bribes++
        }
        s = next.state
        // A bribe moves the runner's wallet in step(); every other runner field is advance()'s alone.
        expect(JSON.stringify({ ...s.runner, wallet: 0 }), `${seed} ${role} ${s.tick}`).toBe(JSON.stringify(made[s.tick - 1]))
        compared++
      }
      expect([lunges > 0, bribes > 0, compared > 600], `${seed} ${role}`).toEqual([true, true, true])
    }
  }
}, 60000)

/**
 * F4 as a property: on every tick on which the lanes differ, the chaser ends at most at the runner's catch distance or
 * where the same chaser without a running lunge would end (`ref`: his state before the tick with no lunge, moved with
 * the same inputs minus S against the same runner). Returns the ticks checked, the ticks on which the clamp held the
 * chaser above `ref`, the ticks that broke the property without the 1e-9 tolerance and the largest overshoot in units
 * of `Number.EPSILON * |limit|` (between one and two ulps of the limit).
 */
function clamped(s: State, route: Route, plan: (t: number) => Record<Role, Action[]>, n: number, each?: (was: State, now: State) => void) {
  const out = { checked: 0, held: 0, strict: 0, ulps: 0, end: s }
  for (let t = 0; t < n && !s.result; t++) {
    const inputs = plan(t)
    const now = step(s, route, inputs).state
    each?.(s, now)
    const ref = { ...s.chaser, dashT: 0 }
    advance(ref, 'chaser', inputs.chaser.filter((x) => x !== 'S'), route, quiet, now.tick, pressureAt(route, s), now.runner)
    if (now.runner.lane !== now.chaser.lane && now.price === s.price) {
      const limit = Math.max(now.runner.z - c.catchDistance, ref.z)
      expect(now.chaser.z, `tick ${now.tick}`).toBeLessThanOrEqual(limit + 1e-9)
      if (now.chaser.z > limit) out.strict++
      out.ulps = Math.max(out.ulps, (now.chaser.z - limit) / (Number.EPSILON * Math.abs(limit)))
      if ((s.chaser.dashT ?? 0) > 0 && now.chaser.z > ref.z + 1e-12) out.held++
      out.checked++
    }
    s = now
  }
  out.end = s
  return out
}

it('F4 property: with lanes apart a lunge ends at the catch distance or at the plain move (sidestep, chaser leaves mid-lunge, runner hit)', () => {
  // The runner sidesteps on the tick after the press.
  const side = clamped(close(1.5), lab(), (t) => ({ runner: t === 1 ? ['R'] : [], chaser: t === 0 ? ['S'] : [] }), 90)
  // The chaser leaves the runner's lane on the fifth tick of his lunge; the runner stays.
  const leave = clamped(close(2.6), lab(), (t) => ({ runner: [], chaser: t === 0 ? ['S'] : t === 4 ? ['R'] : [] }), 90)
  // The chaser leaves on the third tick; an officer in the runner's lane hits him (3 m back) while the lunge runs.
  const start = close(2.6)
  const hitZ = start.runner.z + (8 * c.speed.runner) / c.hz + 0.01
  let hitAt = 0
  const hit = clamped(
    start,
    lab([officer(hitZ, 0)]),
    (t) => ({ runner: [], chaser: t === 0 ? ['S'] : t === 2 ? ['L'] : [] }),
    90,
    (was, now) => {
      if (now.runner.hit === c.hitTicks) {
        hitAt = now.tick
        expect([was.chaser.dashT! > 0, now.chaser.lane, now.runner.lane]).toEqual([true, -1, 0])
      }
    },
  )
  expect(hitAt).toBeGreaterThan(3)
  // The hit put the runner behind the chaser: a touch in any lane (rules 7), and his wallet is empty.
  expect([hit.end.result, hit.end.tick]).toEqual(['chaser', hitAt])
  for (const [name, r] of [
    ['sidestep', side],
    ['chaser leaves', leave],
    ['runner hit', hit],
  ] as const) {
    expect(r.checked, name).toBeGreaterThan(0)
    // No tolerance needed on these runs (the clamp's sum can round a few ulps over in other positions).
    expect(r.strict, name).toBe(0)
  }
  // The clamp held a lunging chaser above his plain move while the lanes were apart (it does not just stop him).
  expect([side.held, leave.held].every((h) => h > 0)).toBe(true)
  expect(leave.end.result).toBeNull()
  // Sweep: gaps 1.2 to 2.7 m at three distances, the runner or the chaser changing lane 1 to 12 ticks into the lunge.
  // Without any tolerance the clamp's sum (simulation.ts `advance`, `a.z + move` with the clamped extra) ends a few
  // of these ticks one ulp past the catch distance (measured: 0.79 here, from the runner 3 m further on); the bound is
  // that ulp, far inside the 1e-9 above. A fix that clamps the end position itself makes it 0.
  const open = lab()
  let checked = 0,
    ulps = 0
  for (const at of [3, 10.31, 37.3])
    for (let gap = 1.2; gap <= 2.7; gap += 0.013)
      for (let k = 1; k <= 12; k++)
        for (const who of ['runner', 'chaser'] as const) {
          const s0 = close(gap)
          s0.runner.z += at
          s0.chaser.z += at
          const r = clamped(s0, open, (t) => ({ runner: who === 'runner' && t === k ? ['R'] : [], chaser: t === 0 ? ['S'] : who === 'chaser' && t === k ? ['R'] : [] }), 40)
          checked += r.checked
          ulps = Math.max(ulps, r.ulps)
        }
  expect(checked).toBeGreaterThan(100000)
  expect(ulps).toBeLessThanOrEqual(1)
}, 60000)

it('a touch or a hit also cancels a running recovery (no recovery, no slow-down)', () => {
  // A lunge run to its end against a runner far enough ahead: 6 ticks into the 36-tick recovery.
  const lunged = actor(28)
  lunged.dashE = law.lunge.cost
  for (let tick = 1; tick <= law.lunge.ticks + 6; tick++) advance(lunged, 'chaser', tick === 1 ? ['S'] : [], lab(), quiet, tick, 0, actor(30))
  expect([lunged.dashT, lunged.dashRec]).toEqual([0, law.lunge.recover - 6])
  // A touch (a bribe) during the recovery ends it.
  const s = initial(c.bribe, 0)
  s.chaser = { ...lunged, z: s.runner.z - 0.5 }
  const touched = step(s, lab(), { runner: [], chaser: [] })
  expect(heard(touched.events)).toContain('bribe')
  expect([touched.state.chaser.dashT, touched.state.chaser.dashRec]).toEqual([0, 0])
  // Control: no touch, the recovery runs on.
  const far = { ...s, chaser: { ...lunged, z: s.runner.z - 5 } }
  expect(step(far, lab(), { runner: [], chaser: [] }).state.chaser.dashRec).toBe(law.lunge.recover - 7)
  // A hit (a grandmother against the chaser in his lane) during the recovery ends it as well.
  const granny9: Item = { ...officer(lunged.z + 0.1, 0), against: 'chaser' }
  const [h, g] = [{ ...lunged, lastZ: -1 }, { ...lunged, lastZ: -1 }]
  advance(h, 'chaser', [], lab([granny9]), quiet, law.lunge.ticks + 7, 0, actor(60))
  advance(g, 'chaser', [], lab(), quiet, law.lunge.ticks + 7, 0, actor(60))
  expect([h.hit, h.dashT, h.dashRec]).toEqual([c.hitTicks, 0, 0])
  expect([g.hit, g.dashRec]).toEqual([0, law.lunge.recover - 7])
})

it('dash laws: counts, costs and values are non-negative integers (values not empty); a set has one exactly from rules 9', () => {
  const shape = (d: DashLaw) => {
    const counts = [d.max, d.start, d.fill, d.close, d.combo, d.closeEnergy, d.cashEnergy, d.sprint.cost, d.sprint.ticks, d.lunge.cost, d.lunge.ticks, d.lunge.recover, ...d.values]
    for (const n of counts) expect(Number.isInteger(n) && n >= 0, String(n)).toBe(true)
    for (const x of [d.sprint.speed, d.lunge.speed, d.lunge.range, d.lunge.slow]) expect(Number.isFinite(x) && x >= 0, String(x)).toBe(true)
    expect(d.values.length).toBeGreaterThanOrEqual(1)
    // The fill divides the tick, and every move fits in the meter.
    expect(d.fill).toBeGreaterThanOrEqual(1)
    expect(Math.max(d.start, d.sprint.cost, d.lunge.cost)).toBeLessThanOrEqual(d.max)
  }
  shape(dash9)
  let nine = 0
  for (const set of sets.all()) {
    const has = (set.rules ?? 1) >= 9
    expect(set.dash !== undefined, set.id).toBe(has)
    expect(new Route(1, set.id).dash, set.id).toBe(has ? set.dash : undefined)
    if (set.dash) shape(set.dash)
    nine += has ? 1 : 0
  }
  expect(nine).toBeGreaterThanOrEqual(1)
  // city-9's law is frozen to its leaves: tuning goes through copies (balance --try, the tests' `law`).
  for (const o of [dash9, dash9.sprint, dash9.lunge, dash9.values]) expect(Object.isFrozen(o)).toBe(true)
})
