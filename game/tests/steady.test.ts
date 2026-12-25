// City-16 and its daily run city-17 (docs/steady-stairs/README.md): the usual start again, and no slowdown on stairs.
import { expect, it } from 'vitest'
import { autopilot } from '../src/bot'
import { config as c, dash12, dash16 } from '../src/config'
import { playback } from '../src/playback'
import { create } from '../src/recordings'
import { edge16, length, Route, sets, stages16 } from '../src/routes'
import { actor, advance, initial, step } from '../src/simulation'
import type { Action, Role } from '../src/types'

it('city-16 is city-14 without the opening, with steady stairs and its own tune; its daily run city-17 has the same data', () => {
  const { id: _a, dash, steady, stages, edge, ...now } = sets.get('city-16')
  const { id: _b, dash: before, opening, stages: _c, edge: _d, ...old } = sets.get('city-14')
  expect(now).toEqual(old)
  expect([steady, !!opening, before]).toEqual([true, true, dash12])
  expect([dash, stages, edge]).toEqual([dash16, stages16, edge16])
  expect({ ...dash16, lunge: { ...dash16.lunge, speed: dash12.lunge.speed } }).toEqual(dash12)
  expect({ ...sets.get('city-17'), id: 'city-16' }).toEqual(sets.get('city-16'))
  for (const s of sets.all()) expect(!!s.steady, s.id).toBe(['city-16', 'city-17', 'city-18', 'city-19', 'city-20', 'city-21', 'city-22', 'city-23', 'city-24', 'city-25', 'city-26', 'city-27'].includes(s.id))
})

it('both roles keep their speed through every stairs and escalator; on city-14 they drop to 55 %', () => {
  const kinds = new Set<string>()
  for (const [set, share] of [['city-14', 0.55], ['city-16', 1]] as const) {
    const route = new Route(7, set)
    for (let i = 1; i < 170; i++) {
      const type = route.typeAt(i)
      if (!type.stairs) continue
      kinds.add(type.id)
      for (const role of ['runner', 'chaser'] as const)
        for (const local of [1, 7, length - 7, length - 1]) {
          const go = (z: number) => {
            const a = Object.assign(actor(z), { lastZ: z + 0.5 })
            advance(a, role, [], route, () => {}, 5000)
            return a.z - z
          }
          expect(go(i * length + local) / go(i * length + 50)).toBeCloseTo(share, 6)
        }
    }
  }
  expect([...kinds].sort()).toEqual(['arcade', 'concourse', 'metro-down', 'metro-up', 'underpass', 'underpass-turn'])
})

it('the start is the usual one: the full setback from the first tick and the rows of the first stage', () => {
  const now = new Route(1, 'city-16'),
    before = new Route(1, 'city-14')
  expect(now.opening).toBeUndefined()
  const rows = (route: Route) => route.at(0).items.filter((a) => a.obstacle.kind === 'officer').length
  expect(rows(now)).toBeGreaterThan(rows(before))
  const row = now.at(0).items.find((a) => a.obstacle.kind === 'officer')!
  const [hit, free] = [0, 1].map((k) => {
    const a = actor(row.z - 0.05)
    a.lane = k ? (row.lane === 1 ? -1 : row.lane + 1) : row.lane
    advance(a, 'runner', [], now, () => {}, 1)
    return a
  })
  expect(hit.hit).toBe(c.hitTicks)
  expect(free.z - hit.z).toBeCloseTo(c.penalty, 8)
})

it('runs on city-16 replay to the tick', () => {
  let h = 0x811c9dc5
  for (let seed = 1; seed <= 6; seed++) {
    const route = new Route(seed, 'city-16')
    const inputs: Record<Role, [number, Action][]> = { runner: [], chaser: [] }
    let s = initial(c.bribe, 0)
    while (!s.result) {
      const pressed = { runner: autopilot(s, 'runner', route), chaser: autopilot(s, 'chaser', route) }
      for (const role of ['runner', 'chaser'] as const) for (const a of pressed[role]) inputs[role].push([s.tick, a])
      s = step(s, route, pressed).state
    }
    const [runner, chaser] = (['runner', 'chaser'] as const).map((role) =>
      Object.assign(create(role, undefined, seed), { setId: 'city-16', startWallet: role === 'runner' ? c.bribe : 0, durationTicks: s.tick, inputs: inputs[role], result: s.result }),
    )
    expect(playback(runner, chaser)).toEqual(s)
    const text = JSON.stringify([s, inputs])
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  }
  // Frozen once released: a change here means saved runs and duel links no longer replay.
  expect((h >>> 0).toString(16)).toBe('220aa051')
}, 60000)
