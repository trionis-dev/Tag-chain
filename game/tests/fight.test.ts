import { expect, it } from 'vitest'
import { config as c, capTicks } from '../src/config'
import * as fight from '../src/duel'
import { Route, sets, length } from '../src/routes'
import { initial, step, type Item } from '../src/simulation'
import { steer, autopilot } from '../src/bot'
import { content } from '../src/content'
import { courseRevision } from '../src/world'
import { create, validate, opponent, LocalRecordingStore, scriptedRecordings } from '../src/recordings'
import { encode } from '../src/wire'
import { Bus, type Action, type Events, type RunRecording } from '../src/types'
import { Swipe } from '../src/input'

/** Duel inputs of a scripted answer stream: tick -> action. */
const run = (seed: number, plan: Record<number, Action>) => {
  let d = fight.start(seed)
  const log: string[] = []
  while (!d.result) {
    d = fight.step(d, fight.answerOf(plan[d.t + 1] ?? ('x' as Action)))
    log.push(`${d.t}:${d.hp}:${d.oppHp}:${d.note}`)
  }
  return { d, log }
}
/** A state that is one tick from the end of a telegraph. */
const landing = (kind: fight.Telegraph): fight.Duel => ({ ...fight.start(7), phase: 'wind', kind, left: 1, t: 100 })

it('duel: same seed and inputs give the same duel, tick by tick', () => {
  const plan: Record<number, Action> = { 30: 'L', 60: 'R', 90: 'J', 120: 'S', 150: 'R', 200: 'L', 260: 'R' }
  const a = run(12345, plan),
    b = run(12345, plan)
  expect(a.log).toEqual(b.log)
  expect(a.d).toEqual(b.d)
  expect(run(54321, plan).log).not.toEqual(a.log)
})
it('duel: every telegraph has exactly one counter; wrong or no answer takes damage', () => {
  for (const kind of ['high', 'low', 'heavy'] as const) {
    const answers = ['block', 'strike', 'dodge'] as const
    for (const answer of answers) {
      // Counter placed one tick before the landing (a heavy one is countered while winding up, so one tick earlier still).
      const before = { ...landing(kind), left: 2, guard: 0, dodge: 0 }
      const after = fight.step(fight.step(before, answer), undefined)
      const ok = answer === fight.counter[kind]
      expect(after.taken, `${kind} vs ${answer}`).toBe(ok ? 0 : c.duel.damage[kind])
    }
    expect(fight.step(landing(kind)).taken, `${kind} unanswered`).toBe(c.duel.damage[kind])
  }
  expect(Object.values(fight.counter).sort()).toEqual(['block', 'dodge', 'strike'])
})
it('duel: a strike lands only when the opponent is open or winding up a heavy attack', () => {
  expect(fight.step({ ...fight.start(1), phase: 'idle', left: 20 }, 'strike').oppHp).toBe(c.duel.oppHp)
  expect(fight.step({ ...fight.start(1), phase: 'open', left: 20 }, 'strike').oppHp).toBe(c.duel.oppHp - 1)
  expect(fight.step({ ...fight.start(1), phase: 'wind', kind: 'high', left: 20 }, 'strike').oppHp).toBe(c.duel.oppHp)
  const heavy = fight.step({ ...fight.start(1), phase: 'wind', kind: 'heavy', left: 20 }, 'strike')
  expect(heavy.oppHp).toBe(c.duel.oppHp - 1)
  expect(heavy.phase).toBe('open')
  // Cooldown: a second strike inside it does nothing.
  expect(fight.step({ ...heavy, phase: 'open' }, 'strike').oppHp).toBe(heavy.oppHp)
})
it('duel: win at opponent health 0, lose at runner health 0, timeout goes to the one who landed more (tie loses)', () => {
  expect(fight.step({ ...fight.start(1), phase: 'open', left: 9, oppHp: 1 }, 'strike').result).toBe('win')
  expect(fight.step({ ...landing('heavy'), hp: 2 }).result).toBe('lose')
  const end = { ...fight.start(1), t: c.duel.ticks - 1, phase: 'idle' as const, left: 99 }
  expect(fight.step({ ...end, landed: 2, taken: 1 }).result).toBe('win')
  expect(fight.step({ ...end, landed: 1, taken: 1 }).result).toBe('lose')
  expect(fight.step({ ...end, landed: 0, taken: 0 }).result).toBe('lose')
  // An idle duel always ends by the timer, at exactly config.duel.ticks.
  expect(run(3, {}).d.t).toBeLessThanOrEqual(c.duel.ticks)
  // A finished duel does not change.
  const done = run(3, {}).d
  expect(fight.step(done, 'strike')).toBe(done)
})
it('duel: inputs reuse L block, R strike, J and S dodge', () => {
  expect(['L', 'R', 'J', 'S'].map((a) => fight.answerOf(a as Action))).toEqual(['block', 'strike', 'dodge', 'dodge'])
})
it('duel inputs: a vertical swipe dodges only while a duel runs (ux behaviour is unchanged otherwise)', () => {
  const sent: Action[] = []
  let on = false
  const s = new Swipe((a) => sent.push(a), () => on)
  s.down(1, 100, 300, 0)
  s.move(1, 100, 260)
  expect(sent).toEqual([])
  on = true
  s.down(1, 100, 300, 0)
  s.move(1, 100, 260)
  s.down(2, 100, 300, 0)
  s.move(2, 100, 340)
  expect(sent).toEqual(['J', 'S'])
})

/** First brawler of a route within the first sections. */
function find(seed: number, set = 'city-9') {
  const route = new Route(seed, set)
  for (let i = 0; i < 40; i++) {
    route.focus(i * length + 1)
    const item = route.at(i).items.find((x) => x.obstacle.kind === 'brawler')
    if (item) return { route, item }
  }
}
it('brawler: registered as an obstacle, generated only from city-9, never beside bundles, stairs, traffic or a van', () => {
  expect(content.obstacles.get('brawler').kind).toBe('brawler')
  expect(sets.get('city-9').rules).toBe(9)
  let seen = 0
  for (let seed = 1; seed <= 60; seed++) {
    const old = new Route(seed, 'city-6')
    for (let i = 0; i < 30; i++) {
      old.focus(i * length + 1)
      expect(old.at(i).items.some((x) => x.obstacle.kind === 'brawler')).toBe(false)
    }
    const route = new Route(seed, 'city-9')
    for (let i = 0; i < 30; i++) {
      route.focus(i * length + 1)
      const s = route.at(i)
      for (const b of s.items.filter((x) => x.obstacle.kind === 'brawler')) {
        seen++
        expect(b.against).toBe('runner')
        expect(b.z).toBeGreaterThanOrEqual(10 * c.speed.runner)
        expect(s.type.stairs || s.type.traffic || s.van).toBeFalsy()
        for (const o of s.items) if (o !== b) expect(Math.abs(o.z - b.z)).toBeGreaterThanOrEqual(o.obstacle.kind === 'cash' ? 6 : 3)
      }
    }
  }
  // About one section in six holds one (60 seeds x 30 sections, after the exclusions above).
  expect(seen).toBeGreaterThan(100)
  expect(seen).toBeLessThan(900)
})
it('city-1..8 courses are unchanged (same rows as before the brawler)', () => {
  // The brawler only exists from rules 9: a city-9 course equals the city-8 one minus its brawlers.
  for (let seed = 1; seed <= 12; seed++) {
    const a = new Route(seed, 'city-8'),
      b = new Route(seed, 'city-9')
    for (let i = 0; i < 20; i++) {
      a.focus(i * length + 1)
      b.focus(i * length + 1)
      const rest = b.at(i).items.filter((x) => x.obstacle.kind !== 'brawler')
      expect(rest.map((x) => [x.z, x.lane, x.obstacle.id])).toEqual(a.at(i).items.map((x) => [x.z, x.lane, x.obstacle.id]))
    }
  }
})

/** Put the chaser far behind, so a duel is judged on its own (the real gap is config.lead, see the catch test). */
const far = <T extends ReturnType<typeof initial>>(s: T) => ((s.chaser.z = -2000), s)
/** The seed whose first brawler is nearest the start (so a short run reaches him). */
const early = (() => {
  let best = { seed: 0, z: Infinity }
  for (let seed = 1; seed <= 200; seed++) {
    const f = find(seed)
    if (f && f.item.z < best.z) best = { seed, z: f.item.z }
  }
  return best
})()
/** Play the runner on a city-9 route: dodge everything but the brawler, walk into him, answer the duel. */
function fighter(seed: number, answer: 'perfect' | 'none', ticks: number) {
  const f = find(seed)!
  const { route } = f
  let state = far(initial(0, 0))
  const bus = new Bus()
  const phases: string[] = []
  bus.on('duel', (e: Events['duel']) => phases.push(e.phase))
  const inputs: [number, Action][] = []
  const wait = opponent({ ...create('chaser'), inputs: [], durationTicks: 0 }, route)
  const chaserAt: number[] = []
  while (state.tick < ticks && !state.result) {
    const a = state.runner
    let acts: Action[] = []
    const d = state.duel
    if (d) {
      if (answer === 'perfect') {
        if (d.phase === 'wind' && d.kind !== 'heavy' && d.left === 10) acts = [d.kind === 'high' ? 'L' : 'J']
        if (d.phase === 'wind' && d.kind === 'heavy' && d.left === 40) acts = ['R']
        if (d.phase === 'open') acts = ['R']
      }
    } else {
      const next = route.ahead(a.z, a.lastZ)
      if (next === f.item || (next && next.obstacle.kind === 'brawler')) {
        if (next.z - a.z < c.botLead && next.lane !== a.lane) acts = [next.lane > a.lane ? 'R' : 'L']
      } else acts = steer(a, 'runner', route, state.tick + 1)
    }
    for (const x of acts) inputs.push([state.tick, x])
    const next = step(state, route, { runner: acts, chaser: wait(state) }, 'runner')
    state = next.state
    for (const e of next.events) e(bus.emit.bind(bus))
    chaserAt.push(state.chaser.z)
  }
  return { state, phases, inputs, route, chaserAt }
}
it('brawler: touching him starts a duel; a perfect fighter wins, is paid a bundle and keeps running', () => {
  const r = fighter(early.seed, 'perfect', 1800)
  expect(r.phases[0]).toBe('start')
  expect(r.phases).toContain('win')
  expect(r.phases).not.toContain('lose')
  expect(r.state.runner.wallet).toBeGreaterThanOrEqual(c.bundle * c.duel.win)
  expect(r.state.duel).toBeUndefined()
  expect(r.state.immuneUntil).toBeGreaterThan(0)
})
it('brawler: losing costs a bribe and a stagger, never the run; the chase clock keeps running during the duel', () => {
  const f = find(early.seed)!
  const wallet = 3 * c.bribe
  const route = f.route
  let state = far(initial(wallet, 0))
  const wait = opponent({ ...create('chaser'), inputs: [], durationTicks: 0 }, route)
  let started = -1,
    ended = -1,
    chaserBefore = 0,
    chaserAfter = 0,
    cost = 0,
    price = 0
  const bus = new Bus()
  bus.on('duel', (e) => {
    if (e.phase === 'start') started = state.tick + 1
    if (e.phase === 'lose') (ended = state.tick + 1, (cost = e.cost))
  })
  for (let t = 0; t < 2400 && !state.result; t++) {
    const a = state.runner
    const next = route.ahead(a.z, a.lastZ)
    const acts: Action[] = state.duel ? [] : next?.obstacle.kind === 'brawler' ? (next.lane !== a.lane && next.z - a.z < c.botLead ? [next.lane > a.lane ? 'R' : 'L'] : []) : steer(a, 'runner', route, state.tick + 1)
    const before = state
    price = state.price
    const out = step(state, route, { runner: acts, chaser: wait(state) }, 'runner')
    state = out.state
    for (const e of out.events) e(bus.emit.bind(bus))
    if (state.duel && started === state.tick) chaserBefore = state.chaser.z
    if (ended === state.tick) {
      chaserAfter = state.chaser.z
      expect(state.runner.z).toBe(before.runner.z)
    }
    if (ended > 0 && state.tick > ended + c.duel.stagger + 5) break
  }
  expect(started).toBeGreaterThan(0)
  expect(ended - started).toBeLessThanOrEqual(c.duel.ticks)
  expect(cost).toBe(price)
  expect(state.result === null || state.result === 'runner').toBe(true)
  // No input: the chaser covered distance during the duel (the clock did not stop).
  expect(chaserAfter - chaserBefore).toBeGreaterThan(c.speed.chaser * ((ended - started) / c.hz) * 0.5)
  // He stood still through the stagger, then ran on.
  expect(state.runner.z).toBeGreaterThan(f.item.z)
})
it('brawler: the chase clock is the price: a poor runner caught during a duel loses the run, a rich one pays the bribe and fights on', () => {
  const f = find(early.seed)!
  for (const [wallet, ends] of [[0, true], [20 * c.bribe, false]] as const) {
    let state = initial(wallet, 0)
    const wait = opponent({ ...create('chaser'), inputs: [], durationTicks: 0 }, f.route)
    let dueled = false
    for (let t = 0; t < 1500 && !state.result; t++) {
      const a = state.runner
      const next = f.route.ahead(a.z, a.lastZ)
      const acts: Action[] = state.duel ? [] : next?.obstacle.kind === 'brawler' ? (next.lane !== a.lane && next.z - a.z < c.botLead ? [next.lane > a.lane ? 'R' : 'L'] : []) : steer(a, 'runner', f.route, state.tick + 1)
      state = step(state, f.route, { runner: acts, chaser: wait(state) }).state
      dueled ||= !!state.duel
      if (ends && state.result) expect(state.duel).not.toBeUndefined()
    }
    expect(dueled).toBe(true)
    expect(state.result === 'chaser').toBe(ends)
  }
})
it('brawler: no duel while immune, and the chaser passes him without a duel', () => {
  const item: Item = { z: 20, lane: 0, obstacle: content.obstacles.get('brawler'), moves: [], against: 'runner' }
  const s = initial(0, 0)
  s.immuneUntil = 10 ** 6
  let a = s
  for (let t = 0; t < 400; t++) a = step(a, [item], { runner: [], chaser: [] }).state
  expect(a.duel).toBeUndefined()
  expect(a.runner.z).toBeGreaterThan(20)
  const chaser = initial(0, 0)
  chaser.chaser.z = 10
  chaser.runner.lane = 1
  let b = chaser
  for (let t = 0; t < 400; t++) b = step(b, [item], { runner: [], chaser: [] }, 'chaser').state
  expect(b.chaser.z).toBeGreaterThan(30)
  expect(b.chaser.hit).toBe(0)
})
it('recording: version 4 round-trips duel inputs; version 3 and course revision 2 are skipped without a crash', () => {
  const r = fighter(early.seed, 'perfect', 1500)
  const rec: RunRecording = { ...create('runner', { ...create('chaser'), setId: 'city-9' }), durationTicks: r.state.tick, inputs: r.inputs, result: 'runner' }
  expect(rec.v).toBe(4)
  expect(rec.course).toBe(courseRevision)
  expect(rec.setId).toBe('city-9')
  expect(create('runner').v).toBe(3)
  expect(() => validate({ ...encode(rec), v: 3 })).toThrow('rules')
  expect(r.inputs.some(([, x]) => x === 'R' || x === 'J' || x === 'L')).toBe(true)
  const back = validate(JSON.parse(JSON.stringify(encode(rec))))
  expect(back.inputs).toEqual(rec.inputs)
  expect(() => validate({ ...encode(rec), v: 4, setId: 'city-6' })).toThrow('rules')
  // Older recordings: a version 3 recording of the previous course revision, and a version 2 one.
  const old = { ...rec, v: 3 as const, course: 1, setId: 'city-6' }
  expect(() => validate(encode(old))).toThrow('course 1')
  const bare = { ...scriptedRecordings(true)[0] } as Partial<RunRecording>
  delete bare.course
  expect(() => validate(bare as RunRecording)).toThrow('course 1')
  expect(() => validate({ ...bare, v: 3, setId: 'city-6' } as RunRecording)).toThrow('course 1')
  const storage = new Map<string, string>()
  storage.set('tag-chain.v3', JSON.stringify([encode(old), encode(rec)]))
  storage.set('tag-chain.v2', JSON.stringify(scriptedRecordings(true)))
  const store = new LocalRecordingStore({ getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => void storage.set(k, v) })
  return store.list().then(async (all) => {
    // Only the readable one plus the scripted ones; the old one is skipped, not deleted.
    expect(all.some((x) => x.course === 1)).toBe(false)
    expect(all.length).toBe(1 + 5)
    expect(JSON.parse(storage.get('tag-chain.v3')!)).toHaveLength(2)
    expect(await store.pickOpponent('chaser', c.rating)).toBeTruthy()
  })
})
it('replay: a chaser (or anyone) replaying the recorded runner inputs reproduces the same duel and the same state', () => {
  const live = fighter(early.seed, 'perfect', 1500)
  const rec: RunRecording = { ...create('runner'), durationTicks: live.state.tick, inputs: live.inputs }
  const chaserRec: RunRecording = { ...create('chaser'), durationTicks: 0 }
  for (const role of ['runner', 'chaser'] as const) {
    const route = new Route(live.route.seed, 'city-9')
    const left = opponent(rec, route),
      right = opponent(chaserRec, route)
    let state = far(initial(0, 0))
    const seen: string[] = []
    const bus = new Bus()
    bus.on('duel', (e) => seen.push(e.phase))
    for (let t = 0; t < live.state.tick; t++) {
      const out = step(state, route, { runner: left(state), chaser: right(state) }, role)
      state = out.state
      for (const e of out.events) e(bus.emit.bind(bus))
    }
    expect(seen).toEqual(live.phases)
    expect(state).toEqual(live.state)
  }
  expect(live.phases).toContain('win')
})
