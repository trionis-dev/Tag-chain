import { it, expect } from 'vitest'
import { Route, length, sets, granny } from '../src/routes'
import { config as c, capTicks } from '../src/config'
import { pose, type Item } from '../src/world'
import { actor, advance, caught, initial, step } from '../src/simulation'
import { steer, autopilot, mistake } from '../src/bot'
import { Bus } from '../src/types'
import { create, opponent, scriptedRecordings, validate } from '../src/recordings'
import { encode } from '../src/wire'
import { playback } from '../src/playback'
import { lookBack } from '../src/skins/poses'
import { strings, outcome, funds, paid } from '../src/strings'
import type { Role } from '../src/types'

/** Every non-cash item of sections 0..n of a route, with the section index. */
function rows(route: Route, n = 60) {
  const out: { i: number; item: Item }[] = []
  for (let i = 0; i < n; i++) {
    route.focus(i * length)
    for (const item of route.at(i).items) if (item.obstacle.kind !== 'cash') out.push({ i, item })
  }
  return out
}
/** Put an actor of a role just before an item, in the lane it blocks at that tick, and pass it. */
function pass(item: Item, route: Route, role: Role, tick: number) {
  const a = actor(item.z - 0.05)
  a.lane = pose(item, tick).lane
  const near: Role[] = []
  advance(a, role, [], route, (_, who) => near.push(who as Role), tick)
  return { hit: a.hit, near }
}

it('city-5 keeps city-4 law plus rules 5, the old sets keep their rules; city-8 scripted recordings stay on city-8', () => {
  // S12: current moved to city-9. This assertion stays on city-8.
  expect(sets.get('city-5')).toMatchObject({ rules: 5, ambush: 0.3, weights: sets.get('city-4').weights })
  expect([1, 2, 3, 4].map((n) => sets.get('city-' + n).rules ?? 1)).toEqual([1, 1, 3, 4])
  expect(scriptedRecordings(false, 'city-8').every((r) => r.setId === 'city-8')).toBe(true)
})

it('an officer slows only the runner on rules 5, both roles on rules 4; vehicles still hit both', () => {
  for (const [set, chaserHit] of [['city-5', false], ['city-4', true]] as const) {
    let officers = 0,
      cars = 0
    for (let seed = 0; seed < 30; seed++) {
      const route = new Route(seed, set)
      for (const { item } of rows(route, 30)) {
        if (item.against) continue
        // A tick when the row blocks a lane: before any patrol, no stun.
        const tick = item.traffic !== undefined ? item.traffic + 75 : item.moves?.[0]?.tick ?? 100
        const p = pose(item, tick)
        if (p.open || Math.abs(p.lane) > 1) continue
        const runner = pass(item, route, 'runner', tick),
          chaser = pass(item, route, 'chaser', tick)
        expect(runner.hit).toBe(c.hitTicks)
        if (item.obstacle.kind === 'officer') {
          officers++
          expect(chaser.hit).toBe(chaserHit ? c.hitTicks : 0)
        } else {
          cars++
          expect(chaser.hit).toBe(c.hitTicks)
        }
        // Near miss for the chaser one lane off an officer: only where the officer can block him.
        if (item.obstacle.kind === 'officer' && p.lane !== 1) {
          const a = actor(item.z - 0.05)
          a.lane = p.lane + 1
          const near: unknown[] = []
          advance(a, 'chaser', [], route, (_, who) => near.push(who), tick)
          expect(near.length).toBe(chaserHit ? 1 : 0)
        }
      }
    }
    expect(officers).toBeGreaterThan(200)
    expect(cars).toBeGreaterThan(10)
  }
})

it('grandmothers against the chaser: about one per 3 sections, never in an officer row, never in the first 10 s, warned', () => {
  let sections = 0,
    count = 0
  for (let seed = 0; seed < 100; seed++) {
    const route = new Route(seed, 'city-5')
    const all = rows(route, 60)
    sections += 60
    for (const { item } of all) {
      if (!item.against) continue
      count++
      expect(item.against).toBe('chaser')
      expect(['scarf', 'beret']).toContain(item.obstacle.id)
      expect(item.z).toBeGreaterThanOrEqual(granny.first)
      expect(item.z / c.route.chaseSpeed).toBeGreaterThanOrEqual(10)
      for (const { item: other } of all) if (other !== item) expect(Math.abs(other.z - item.z)).toBeGreaterThanOrEqual(3)
      // On the kerb (outside the lanes) until her first step, with the officers' lean warning before it.
      const first = item.moves![0]
      expect(Math.abs(pose(item, first.tick - 1).lane)).toBe(2)
      const warning = Math.ceil(c.warning * c.hz)
      expect(pose(item, first.tick - warning).lean).not.toBe(0)
      expect(pose(item, first.tick - warning - 1).lean).toBe(0)
      expect(pose(item, first.tick).lane).toBe(first.lane)
      expect(first.tick).toBeLessThan(Math.round((item.z * c.hz) / c.route.chaseSpeed))
    }
    // No grandmother against the chaser on the old sets.
    expect(rows(new Route(seed, 'city-4'), 60).some(({ item }) => item.against)).toBe(false)
  }
  console.log('grandmothers per section', (count / sections).toFixed(3))
  expect(count / sections).toBeGreaterThan(0.2)
  expect(count / sections).toBeLessThan(0.4)
}, 30000)

it('a grandmother costs the chaser the officer penalty and knock; the runner passes her untouched', () => {
  let checked = 0
  for (let seed = 0; seed < 40; seed++) {
    const route = new Route(seed, 'city-5')
    for (const { item } of rows(route, 40)) {
      if (!item.against) continue
      const tick = item.moves![0].tick + 5
      const a = actor(item.z - 0.05)
      a.lane = pose(item, tick).lane
      const z = a.z
      advance(a, 'chaser', [], route, () => {}, tick)
      expect(a.hit).toBe(c.hitTicks)
      expect(a.knock).toBe(19)
      expect(a.z).toBeCloseTo(z + c.route.chaseSpeed / c.hz - c.penalty)
      expect(pass(item, route, 'runner', tick)).toEqual({ hit: 0, near: [] })
      // Before she steps in, she blocks nobody.
      const early = actor(item.z - 0.05)
      early.lane = item.moves![0].lane
      advance(early, 'chaser', [], route, () => {}, item.moves![0].tick - 1)
      expect(early.hit).toBe(0)
      checked++
    }
  }
  expect(checked).toBeGreaterThan(50)
})

it('autopilot: the runner runs into 30 % or more of the blocking rows he meets, seeded per row; the chaser dodges all', () => {
  let met = 0,
    hit = 0,
    chaserHits = 0
  for (let seed = 0; seed < 40; seed++) {
    const route = new Route(seed, 'city-5')
    let s = initial(0, 0)
    // The chaser is kept far behind so that the run is not ended by a catch; both on autopilot for 3 minutes.
    s.chaser.z = -400
    for (let t = 0; t < 180 * c.hz && !s.result; t++) {
      const row = route.ahead(s.runner.z, s.runner.lastZ)
      const inputs = { runner: autopilot(s, 'runner', route), chaser: autopilot(s, 'chaser', route) }
      const next = step(s, route, inputs).state
      if (row && next.runner.lastZ === row.z && row.obstacle.kind !== 'cash' && !row.against) {
        met++
        if (next.runner.hit === c.hitTicks) hit++
        // Every deliberate mistake on a row that blocks a lane on arrival is a collision.
        else if (mistake(route, row)) expect(pose(row, next.tick).open || Math.abs(pose(row, next.tick).lane) > 1 || row.vehicle).toBeTruthy()
      }
      if (next.chaser.hit === c.hitTicks) chaserHits++
      s = next
    }
    expect(s.result).toBeNull()
    // Pure function of the state: the same state gives the same actions.
    expect(autopilot(s, 'runner', new Route(seed, 'city-5'))).toEqual(autopilot(s, 'runner', route))
  }
  console.log('autopilot runner rows met', met, 'collided', hit, (hit / met).toFixed(3))
  expect(met).toBeGreaterThan(2000)
  expect(hit / met).toBeGreaterThanOrEqual(0.3)
  expect(hit / met).toBeLessThan(0.45)
  // The chaser has no forced mistakes; his rare hits come from moving towards the runner's lane next to traffic.
  expect(chaserHits / met).toBeLessThan(0.01)
})

it('a run against a short recording goes on past its last input and ends only by a real catch', () => {
  // The owner's case: a runner recording that ended in a catch at tick 93. A new chaser does not win at 93.
  // S12: build the recording on city-5 (v3). `create` follows current, which is city-9 (v4).
  const runner = create('runner', undefined, 11)
  Object.assign(runner, { setId: 'city-5', v: 3, durationTicks: 93, result: 'chaser', inputs: [[10, 'L']] })
  const chaserRec = create('chaser', runner)
  const route = new Route(runner.seed, runner.setId!)
  const follow = opponent(runner, route)
  let s = initial()
  while (!s.result) {
    const chaser = steer(s.chaser, 'chaser', route, s.tick + 1)
    for (const a of chaser) chaserRec.inputs.push([s.tick, a])
    const prev = s
    s = step(s, route, { runner: follow(s), chaser }).state
    if (s.result) {
      // A catch: same lane and within reach, or the chaser ran through the runner in his lane.
      const crossed = (prev.runner.z - prev.chaser.z) * (s.runner.z - s.chaser.z) < 0
      expect(caught(s.runner, s.chaser) || (crossed && s.runner.lane === s.chaser.lane)).toBe(true)
    }
  }
  expect(s.tick).toBeGreaterThan(93 + c.hz)
  expect(s.result).toBe('chaser')
  // The rules 4 run of the same recordings still ends at tick 93 with the chaser declared the winner.
  const old = { ...runner, setId: 'city-4' },
    oldChaser = { ...create('chaser', old), setId: 'city-4' }
  expect(playback(old, oldChaser)).toMatchObject({ tick: 93, result: 'chaser' })
})

it('a rules 5 pair replays from inputs alone to the same result, autopilot part included', () => {
  for (const seed of [3, 56, 8]) {
    // A local chaser (steering bot) against a scripted runner whose inputs end before the catch.
    // S12: the scripted runner is city-8's (v3); current is city-9.
    const runner = scriptedRecordings(false, 'city-8').find((r) => r.role === 'runner')!
    const them = { ...runner, seed, setId: 'city-5', v: 3 as const, inputs: runner.inputs.filter(([t]) => t < 600), durationTicks: 600 }
    const route = new Route(seed, 'city-5')
    const local = create('chaser', them)
    const follow = opponent(them, route)
    let s = initial(them.startWallet, 0)
    while (!s.result) {
      const chaser = s.tick % 7 ? steer(s.chaser, 'chaser', route, s.tick + 1) : []
      for (const a of chaser) local.inputs.push([s.tick, a])
      s = step(s, route, { runner: follow(s), chaser }, 'chaser').state
    }
    local.durationTicks = s.tick
    local.result = s.result
    expect(s.tick).toBeGreaterThan(600)
    const wire = (r: typeof local) => validate(JSON.parse(JSON.stringify(encode(r))))
    expect(playback(wire(them), wire(local))).toEqual(s)
    expect(playback(them, local)).toEqual(playback(them, local))
  }
})

it('the 30 minute cap gives the runner the win; he turns to look back and the caption says he got away', () => {
  const route = new Route(3, 'city-5')
  const s = initial()
  s.tick = capTicks - 1
  s.chaser.z = -1000
  const end = step(s, route, { runner: [], chaser: [] })
  expect(end.state.result).toBe('runner')
  const ended: Role[] = []
  for (const e of end.events) e((name, data) => name === 'runEnded' && ended.push(data as Role))
  expect(ended).toEqual(['runner'])
  expect(c.maxMinutes).toBe(30)
  expect([lookBack(0), lookBack(0.25), lookBack(0.5), lookBack(2)]).toEqual([0, 0.5, 1, 1])
  expect(outcome('uk', 'runner', 'runner', 0)).toEqual({ title: strings.uk.win, line: 'Вітаю, нарешті відірвався' })
  expect(outcome('en', 'runner', 'runner', 0).line).toBe('Congrats, you finally shook them off')
  expect(outcome('uk', 'chaser', 'runner', 0)).toEqual({ title: strings.uk.loss, line: 'Утікач утік' })
})

it('city-5 generation, grandmothers included, comes from the seed alone in any traversal order', () => {
  for (let seed = 0; seed < 100; seed++) {
    const a = new Route(seed, 'city-5'),
      b = new Route(seed, 'city-5')
    const forward: string[] = []
    for (let i = 0; i < 30; i++) {
      a.focus(i * length)
      forward.push(JSON.stringify([a.at(i).van, a.at(i).items]))
    }
    for (const i of [17, 2, 29, 9, 0, 23]) {
      b.focus(i * length)
      expect(JSON.stringify([b.at(i).van, b.at(i).items])).toBe(forward[i])
    }
  }
})

it('a chaser who took a bribe in a run the runner survived sees a successful run and the sum, not a loss', () => {
  expect(outcome('uk', 'chaser', 'runner', 3000)).toEqual({ title: 'Вдалий забіг!', line: 'Зароблено $3000' })
  expect(outcome('en', 'chaser', 'runner', 1000)).toEqual({ title: 'Nice run!', line: 'Earned $1000' })
  expect(outcome('uk', 'chaser', 'chaser', 1000).title).toBe(strings.uk.win)
  expect(outcome('uk', 'runner', 'chaser', 0)).toEqual({ title: strings.uk.loss, line: strings.uk.tagged })
  // A bribe in the simulation: the chaser takes it and the chase goes on.
  const route = new Route(3, 'city-5')
  const s = initial(1000, 0)
  s.chaser.z = s.runner.z - 0.5
  const next = step(s, route, { runner: [], chaser: [] }).state
  expect(next.result).toBeNull()
  expect(next.chaser.taken).toBe(1000)
})

it('a wallet above the first price does not cover the doubled one, and the end screen says which bribe was short', () => {
  const route = new Route(3, 'city-5')
  // First touch with $2,100: the $1,000 bribe is paid, the next one costs $2,000.
  const s = initial(2100, 0)
  s.chaser.z = s.runner.z - 0.5
  const first = step(s, route, { runner: [], chaser: [] }).state
  expect([first.result, first.runner.wallet, first.price]).toEqual([null, 1100, 2000])
  // Second touch after the grace time with $1,100 in the wallet: not covered, the run ends.
  first.tick = first.immuneUntil
  first.chaser.z = first.runner.z - 0.5
  first.chaser.lane = first.runner.lane
  const second = step(first, route, { runner: [], chaser: [] }).state
  expect([second.result, second.runner.wallet, second.price]).toEqual(['chaser', 1100, 2000])
  expect(outcome('uk', 'runner', 'chaser', 1000, { wallet: second.runner.wallet, price: second.price }).line).toBe(
    'Спіймано — бракує грошей: хабар $2000, у гаманці $1100',
  )
  expect(outcome('en', 'runner', 'chaser', 1000, { wallet: 1100, price: 2000 }).line).toBe(
    'Caught — not enough cash: bribe $2000, in wallet $1100',
  )
  // The chaser's end screen keeps the short line; the paid notice names the next price.
  expect(outcome('uk', 'chaser', 'chaser', 1000, { wallet: 1100, price: 2000 }).line).toBe(strings.uk.tagged)
  expect(paid('uk', 1000, 2000)).toBe('Хабар сплачено $1000　•　наступний $2000')
  expect(paid('en', 1000, 2000)).toBe('Bribe paid $1000　•　next $2000')
})

it('cash is the runner\'s: a chaser passing a bundle in its lane takes nothing, and his HUD shows only bribes', () => {
  let checked = 0
  for (let seed = 0; seed < 20; seed++) {
    const route = new Route(seed, 'city-5')
    for (let i = 0; i < 10; i++) {
      route.focus(i * length)
      for (const b of route.at(i).items.filter((a) => a.obstacle.kind === 'cash')) {
        for (const role of ['runner', 'chaser'] as const) {
          const a = actor(b.z - 0.05, 500)
          a.lane = b.lane
          advance(a, role, [], route, () => {}, 100)
          expect(a.lastZ).toBe(b.z)
          expect(a.wallet).toBe(role === 'runner' ? 500 + c.bundle : 500)
        }
        checked++
      }
    }
  }
  expect(checked).toBeGreaterThan(50)
  expect(funds('en', 'chaser', { wallet: 700, price: 2000, taken: 1000 })).toBe('Bribe $2000' + strings.en.sep + 'Taken $1000')
  expect(funds('en', 'runner', { wallet: 700, price: 2000, taken: 1000 })).toBe('Wallet $700' + strings.en.sep + 'Bribe $2000')
})
