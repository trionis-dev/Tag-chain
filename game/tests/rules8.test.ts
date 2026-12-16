import { it, expect } from 'vitest'
import { Route, sets, edgeAt, pilot8, current } from '../src/routes'
import { config as c } from '../src/config'
import { initial, step } from '../src/simulation'
import { autopilot, mistake, steer } from '../src/bot'
import { opponent, scriptedRecordings, scriptedWallet } from '../src/recordings'
import { scriptedRecordings as legacyRecordings } from './classic'

/** FNV-1a digest of autopilot runner against autopilot chaser runs (the replay of two recordings without inputs). */
function pilotDigest(set: string, seeds = 8, ticks = 4 * 60 * c.hz) {
  let h = 0x811c9dc5
  const eat = (s: string) => {
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193)
  }
  for (let seed = 0; seed < seeds; seed++) {
    const route = new Route(seed, set)
    let s = initial()
    while (!s.result && s.tick < ticks) {
      s = step(s, route, { runner: autopilot(s, 'runner', route), chaser: autopilot(s, 'chaser', route) }).state
      if (s.tick % 600 === 0) eat(JSON.stringify(s))
    }
    eat(JSON.stringify(s))
  }
  return (h >>> 0).toString(16)
}

it('city-8 carries the rules 8 autopilot table; earlier sets and routes have none', () => {
  expect(current).toBe('city-8')
  expect(sets.get('city-8').pilot).toBe(pilot8)
  expect(new Route(1, 'city-8').pilot).toBe(pilot8)
  for (const n of [1, 2, 3, 4, 5, 6, 7]) {
    expect(sets.get('city-' + n).pilot).toBeUndefined()
    expect(new Route(1, 'city-' + n).pilot).toBeUndefined()
  }
  // Ascending minutes, a share that never falls, ending at the flat rules 5 share.
  for (let k = 1; k < pilot8.length; k++) {
    expect(pilot8[k][0]).toBeGreaterThan(pilot8[k - 1][0])
    expect(pilot8[k][1]).toBeGreaterThanOrEqual(pilot8[k - 1][1])
  }
  expect(pilot8[0]).toEqual([0, 0.05])
  expect(pilot8[pilot8.length - 1][1]).toBe(c.autopilotMiss)
})

it('city-1 to city-7: the autopilot is unchanged (replay digests of autopilot runs as before rules 8)', () => {
  // Values from the base commit of this step (53ad5f6), before rules 8 touched the autopilot.
  expect(['city-5', 'city-6', 'city-7'].map((s) => pilotDigest(s))).toEqual(['45a03031', 'dbf3b875', '95285ba8'])
  // city-8 had the same digest as city-7 before this step (95285ba8); rules 8 changes it on purpose.
  expect(pilotDigest('city-8')).toBe('d556b688')
  // The tick does not matter before rules 8: the flat share applies.
  const route = new Route(4, 'city-7')
  let differs = 0
  for (let i = 0; i < 40; i++) {
    route.focus(i * 108)
    for (const row of route.at(i).items) if (mistake(route, row, 0) !== mistake(route, row, 20 * 60 * c.hz)) differs++
  }
  expect(differs).toBe(0)
})

it('rules 8 autopilot runner: few mistakes at the start, the flat share from minute 5; deterministic and pure', () => {
  const met = [0, 0],
    hit = [0, 0]
  for (let seed = 0; seed < 8; seed++) {
    const route = new Route(seed, 'city-8')
    let s = initial()
    // The chaser is kept far behind so that the run is not ended by a catch.
    s.chaser.z = -2000
    for (let t = 0; t < 6 * 60 * c.hz && !s.result; t++) {
      const row = route.ahead(s.runner.z, s.runner.lastZ)
      const next = step(s, route, { runner: autopilot(s, 'runner', route), chaser: [] }).state
      if (row && next.runner.lastZ === row.z && row.obstacle.kind !== 'cash' && !row.against) {
        const band = s.tick < 60 * c.hz ? 0 : s.tick >= 5 * 60 * c.hz ? 1 : -1
        if (band >= 0) {
          met[band]++
          if (next.runner.hit === c.hitTicks) hit[band]++
        }
      }
      s = next
    }
    expect(s.result).toBeNull()
    // Pure function of the state and the route: a fresh route and a copied state give the same actions.
    const copy = JSON.parse(JSON.stringify(s)) as typeof s
    expect(autopilot(copy, 'runner', new Route(seed, 'city-8'))).toEqual(autopilot(s, 'runner', route))
  }
  const share = hit.map((h, k) => h / met[k])
  console.log('rules 8 autopilot runner: minute 1 met', met[0], 'share', share[0].toFixed(3), '; minute 6 met', met[1], 'share', share[1].toFixed(3))
  expect(met[0]).toBeGreaterThan(80)
  expect(met[1]).toBeGreaterThan(150)
  expect(share[0]).toBeLessThan(0.12)
  expect(share[1]).toBeGreaterThanOrEqual(0.28)
  expect(share[1]).toBeLessThan(0.45)
  // The share comes from the table at the tick.
  expect(edgeAt(pilot8, 0)).toBe(0.05)
  expect(edgeAt(pilot8, 5 * 60 * c.hz)).toBe(0.35)
  // Same seed, same run: two runs from scratch end in the same state.
  const run = () => {
    const route = new Route(9, 'city-8')
    let s = initial(scriptedWallet)
    while (!s.result && s.tick < 3 * 60 * c.hz) s = step(s, route, { runner: autopilot(s, 'runner', route), chaser: autopilot(s, 'chaser', route) }).state
    return s
  }
  expect(run()).toEqual(run())
})

it('scripted runners on city-8 start with the wallet and are the autopilot runner from the first tick; legacy ones unchanged', () => {
  const runners = scriptedRecordings().filter((r) => r.role === 'runner')
  expect(runners.map((r) => [r.seed, r.setId, r.startWallet])).toEqual([
    [56, 'city-8', scriptedWallet],
    [27, 'city-8', scriptedWallet],
  ])
  expect(scriptedWallet).toBe(c.bribe)
  // Chasers keep their wallet; the released legacy recordings keep theirs.
  expect(scriptedRecordings().filter((r) => r.role === 'chaser').every((r) => r.startWallet === 0)).toBe(true)
  expect(legacyRecordings().map((r) => r.startWallet)).toEqual([0, 0, 0, c.bribe, 0])
  for (const r of runners) {
    expect(r.durationTicks).toBeGreaterThan(2400)
    expect(r.inputs.length).toBeGreaterThan(0)
    // The recording's inputs replay exactly as the autopilot would drive him: same runner state at every tick.
    const a = new Route(r.seed, r.setId!),
      b = new Route(r.seed, r.setId!)
    const follow = opponent(r, a)
    let s = initial(r.startWallet),
      t = initial(r.startWallet)
    s.chaser.z = t.chaser.z = -2000
    for (let tick = 0; tick < r.durationTicks + 600; tick++) {
      s = step(s, a, { runner: follow(s), chaser: [] }).state
      t = step(t, b, { runner: autopilot(t, 'runner', b), chaser: [] }).state
      expect(s.runner).toEqual(t.runner)
    }
  }
})

it('rules 8: a touch on a runner with the wallet is a bribe; the chase goes on at the doubled price', () => {
  const route = new Route(5, 'city-8')
  const s = initial(scriptedWallet)
  s.tick = 600
  s.runner.z = 300
  s.chaser.z = 299.5
  route.focus(300)
  const touched = step(s, route, { runner: [], chaser: [] })
  const paid: number[] = []
  for (const e of touched.events) e((name, data) => name === 'bribe' && paid.push(data as number))
  expect(paid).toEqual([c.bribe])
  expect(touched.state.result).toBeNull()
  expect(touched.state).toMatchObject({ price: 2 * c.bribe, immuneUntil: 601 + c.grace * c.hz, free: 601 })
  expect(touched.state.runner.wallet).toBe(0)
  expect(touched.state.chaser).toMatchObject({ wallet: c.bribe, taken: c.bribe })
  expect(touched.state.runner.z - touched.state.chaser.z).toBeGreaterThan(c.setback * c.speed.chaser - 1)
  // Both on the autopilot afterwards: the run goes on past the grace and is not over at once.
  let next = touched.state
  for (let t = 0; t < 10 * c.hz && !next.result; t++)
    next = step(next, route, { runner: autopilot(next, 'runner', route), chaser: autopilot(next, 'chaser', route) }).state
  expect(next.result).toBeNull()
  expect(next.tick).toBe(601 + 10 * c.hz)
  // Without the wallet the same touch ends the run.
  const broke = { ...s, runner: { ...s.runner, wallet: 0 } }
  expect(step(broke, new Route(5, 'city-8'), { runner: [], chaser: [] }).state.result).toBe('chaser')
})

it('current set: a chaser who passes the runner without a touch is never left ahead (owner rule: under 3 s, the run resolves)', () => {
  expect(new Route(0, current).rules).toBeGreaterThanOrEqual(7)
  const limit = 3 * c.hz
  // Forced: the chaser 3 m ahead in another lane. No cash: caught on the next tick. Cash: a bribe, and the chaser is behind again.
  for (const wallet of [0, 1000, 7000]) {
    const a = { ...initial(wallet), tick: 600 }
    a.runner = { ...a.runner, z: 60, lane: 1 }
    a.chaser = { ...a.chaser, z: 63, lane: -1 }
    const after = step(a, new Route(3, current), { runner: [], chaser: [] }).state
    if (wallet < a.price) expect(after.result).toBe('chaser')
    else {
      expect(after.price).toBeGreaterThan(a.price)
      expect(after.chaser.z).toBeLessThan(after.runner.z)
    }
  }
  // Played out: a runner who never steers (he hits every row) with cash for many bribes, against a chaser who steers.
  // The chaser may pass him only inside the 2 s grace after a bribe; the longest time ahead stays under the limit.
  const bad: string[] = []
  for (let seed = 0; seed < 40; seed++) {
    const route = new Route(seed, current)
    let s = initial(seed % 2 ? 1e9 : 3000)
    let streak = 0
    let longest = 0
    while (!s.result && s.tick < 180 * c.hz) {
      s = step(s, route, { runner: [], chaser: steer(s.chaser, 'chaser', route, s.tick + 1) }).state
      streak = s.chaser.z > s.runner.z ? streak + 1 : 0
      longest = Math.max(longest, streak)
    }
    if (longest >= limit) bad.push(`seed ${seed}: ahead for ${longest} ticks`)
    if (seed % 2 === 0 && s.result !== 'chaser') bad.push(`seed ${seed}: not caught in 180 s (${s.result})`)
  }
  expect(bad).toEqual([])
  expect(c.grace * c.hz).toBeLessThan(limit)
})
