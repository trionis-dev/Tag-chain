import { expect, it } from 'vitest'
import { content } from '../src/content'
import { config as c } from '../src/config'
import { actor, advance } from '../src/simulation'
import { steer } from '../src/bot'
import { cars, flow, paceOf, type Item } from '../src/world'
import { Route } from '../src/routes'
import { width } from '../src/path'

/** Solid length of a crossing car across the path. The drawn overhang past this is not solid. */
const carLength = 2.52
const half = carLength / 2

function keyFor(pace: number) {
  for (let key = 1; key < 50000; key++) if (paceOf(key) === pace) return key
  throw new Error('no key for pace ' + pace)
}

function centre(item: Item, tick: number) {
  if (item.flow) {
    const out = new Float64Array(8)
    const n = cars(item, tick, out, 1.5)
    let u = NaN
    for (let i = 0; i < n; i++) u = out[2 * i]
    return u === u ? u * item.flow.dir : NaN
  }
  const t = (((tick - item.traffic!) % 210) + 210) % 210
  return ((item.dir ?? 1) * (t - 75)) / 36
}

function covers(item: Item, tick: number, lane: number, laneWidth: number) {
  const u = centre(item, tick)
  return u === u && Math.abs(u - lane) * laneWidth <= half + 1e-9
}

function moveSpeed(role: 'runner' | 'chaser', road?: Route) {
  if (role === 'runner') return c.speed.runner
  return road ? c.route.chaseSpeed : c.speed.chaser
}

/**
 * A runner who stays in a lane the car body covers is set back (the obstacle). One who is clear is not.
 * `laneWidth` is the width the collision uses for this item (config lane for a bare list, the route's for a road).
 */
function staysPut(item: Item, tick: number, lane: number, role: 'runner' | 'chaser', laneWidth: number, road?: Route) {
  const speed = moveSpeed(role, road)
  const start = item.z - 0.02
  const a = actor(start)
  a.lane = lane
  a.lastZ = item.z - 1
  advance(a, role, [], road ?? [item], () => {}, tick)
  const inside = covers(item, tick, lane, laneWidth)
  if (inside) {
    expect(a.hit, `${role} lane ${lane} tick ${tick}`).toBe(c.hitTicks)
    expect(a.knock).toBe(57)
    expect(a.z).toBeCloseTo(start + speed / c.hz - c.penalty, 8)
  } else {
    expect(a.hit, `${role} lane ${lane} tick ${tick} clear`).toBe(0)
    expect(a.z).toBeCloseTo(start + speed / c.hz, 8)
  }
}

/**
 * A bot in that lane either steps out of the body or takes the same setback. It must not cross still inside
 * the car at full speed. The car is within the look-ahead, so a bot that can leave does.
 */
function botCrosses(item: Item, tick: number, lane: number, role: 'runner' | 'chaser', laneWidth: number, road?: Route) {
  const speed = moveSpeed(role, road)
  const start = item.z - 0.02
  const a = actor(start)
  a.lane = lane
  a.lastZ = item.z - 1
  const actions = steer(a, role, road ?? [item], tick)
  advance(a, role, actions, road ?? [item], () => {}, tick)
  const inside = covers(item, tick, a.lane, laneWidth)
  if (inside) {
    expect(a.hit, `bot ${role} lane ${lane} tick ${tick}`).toBe(c.hitTicks)
    expect(a.z).toBeLessThan(start + speed / c.hz - 1)
  } else expect(a.hit, `bot ${role} lane ${lane} tick ${tick} stepped out`).toBe(0)
}

it('crossing cars block every lane their body covers, at every pace and phase, for the player and a bot', () => {
  const lanes = [-1, 0, 1]
  const seen = new Map<string, number>()
  for (const pace of flow.pace) {
    for (const dir of [1, -1]) {
      const item: Item = {
        z: 30,
        lane: 0,
        vehicle: true,
        obstacle: content.obstacles.get('car'),
        moves: [],
        flow: { key: keyFor(pace), dir },
      }
      // Several slots: every pace hits lane boundaries on different ticks, and empty slots are skipped.
      for (let tick = 0; tick < flow.slot * 6; tick++) {
        const u = centre(item, tick)
        if (u !== u) continue
        const phase = Math.round((u - Math.floor(u)) * pace)
        for (const lane of lanes) {
          if (!covers(item, tick, lane, c.lane)) continue
          seen.set(`${pace}:${dir}:${lane}:${phase}`, (seen.get(`${pace}:${dir}:${lane}:${phase}`) ?? 0) + 1)
          staysPut(item, tick, lane, 'runner', c.lane)
          staysPut(item, tick, lane, 'chaser', c.lane)
          botCrosses(item, tick, lane, 'runner', c.lane)
          botCrosses(item, tick, lane, 'chaser', c.lane)
        }
        // A lane the body does not reach stays open, including while the car blocks another lane.
        for (const lane of lanes) if (!covers(item, tick, lane, c.lane) && Math.abs(u) <= 1.5) staysPut(item, tick, lane, 'runner', c.lane)
      }
    }
  }
  for (const pace of flow.pace)
    for (const dir of [1, -1])
      for (const lane of lanes) {
        const hits = [...seen.keys()].filter((k) => k.startsWith(`${pace}:${dir}:${lane}:`))
        expect(hits.length, `pace ${pace} dir ${dir} lane ${lane}`).toBeGreaterThan(2)
      }
})

it('a real crossing (route lane width) blocks a runner the rounded lane misses', () => {
  const route = new Route(4, 'city-6')
  let checked = 0
  for (let i = 0; i < 12 && checked < 30; i++) {
    route.focus(i * c.route.length)
    for (const item of route.at(i).items) {
      if (!item.flow || checked >= 30) continue
      const w = width(route, item.z)
      const t0 = Math.round(((item.z - c.lead) * c.hz) / c.speed.runner)
      for (let tick = t0; tick < t0 + flow.slot * 3 && checked < 30; tick++) {
        for (const lane of [-1, 0, 1]) {
          if (!covers(item, tick, lane, w)) continue
          staysPut(item, tick, lane, 'runner', w, route)
          botCrosses(item, tick, lane, 'runner', w, route)
          checked++
        }
      }
    }
  }
  expect(checked).toBe(30)
})
