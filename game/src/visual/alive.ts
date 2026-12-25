// The street notices the run (docs/run-feedback): pigeons fly up from under the runner's feet, passers-by look round and
// jump aside, and on lite plates circle a shielded runner. View only and a function of the run's own state, so a recording
// shows the same. Loads with a run (sections.ts); everything is drawn from the crowd's own batches, with no draw call more.
import { places } from '../places'
import { length, sample, type Route } from '../routes'
import type { Tier } from '../look'
import type { Actor } from '../simulation'
import { marked, spread, steam, warmth, wave } from './brew'

const clamp = (x: number) => Math.max(0, Math.min(1, x))
const smooth = (x: number) => {
  const t = clamp(x)
  return t * t * (3 - 2 * t)
}
/** One box or round piece of a batch: place, size, colour, fabric, roll, pitch, turn (skins/cast.ts). */
type Put = (x: number, y: number, z: number, w: number, h: number, d: number, color: number, cell?: 'plain', roll?: number, pitch?: number, yaw?: number) => void

/** Where pigeons gather: open places without cross traffic. */
const roosts = ['street', 'pavement', 'turn', 'courtyard', 'park', 'bridge', 'lane']
/** Share of those sections with a flock, birds in one, and the road free of anyone in the way it needs before and behind it (metres). */
const flock = { share: 0.6, birds: 6, lite: 4, clear: 5 }
/** Metres ahead of the runner at which a bird takes off, and the seconds it stays in sight. */
export const flush = { from: 7.5, spread: 2.5, seconds: 2.4 }
const plumage = [0x8b95a6, 0x79828f, 0xa3abb8, 0xe9e8e4, 0x8a7464]
/** Runner's metres per second: the flight runs with the metres covered. */
const pace = 11

/** Path distance of the flock of a section, or undefined. From the seed and the section's own items alone. */
export function roost(route: Route, index: number) {
  const s = route.at(index)
  if (index < 1 || !roosts.includes(s.type.id) || sample(route.seed, index, 450) > flock.share) return
  const free = (d: number) => s.items.every((a) => a.obstacle.kind === 'cash' || a.obstacle.kind === 'power' || Math.abs(a.z - d) > flock.clear) && (!s.van || Math.abs(s.van.z - d) > 14)
  for (let k = 0; k < 8; k++) {
    const d = index * length + 18 + sample(route.seed, index * 8 + k, 451) * (length - 36)
    if (free(d)) return d
  }
}

/**
 * How far ahead of the runner someone `x` metres off the path's middle leaves an upright phone's picture: the wider the street,
 * the earlier. What they do has to be over by then.
 */
const edge = (x: number) => Math.min(17, Math.max(3, Math.abs(x) / 0.32 - 5.7))

/** What someone does as the runner comes past; one object, refilled by `react`. */
export const startle = { step: 0, hop: 0, look: 0 }
/**
 * Fill `startle` for the passer-by `who` at `x` (on `side`), `gap` metres ahead of the runner: metres of the step away from the path,
 * height of the jump, and how far they turn their head to see. Two in three jump, everyone looks.
 */
export function react(route: Route, who: number, side: number, x: number, d: number, gap: number, jumps: boolean) {
  const near = edge(x) + 7
  startle.look = smooth((near + 4 - gap) / 3) * smooth((gap + 5) / 3)
  startle.step = startle.hop = 0
  if (!jumps || gap > near || gap < -5 || sample(route.seed, who, 436 + side) > 0.67) return
  const id = route.typeAt(Math.max(0, Math.floor(d / length))).id,
    place = places.get(id),
    k = side < 0 ? 0 : 1
  // Bollards, benches and house walls stand behind them.
  const room = id === 'pavement' && !k ? 0 : id === 'pavement' || id === 'courtyard' ? 0.25 : Math.min(0.6, place.walls[k] - place.walk[k] - 0.6)
  startle.step = Math.max(0, room) * smooth((near - gap) / 3) * smooth((gap + 5) / 3)
  startle.hop = 0.22 * Math.sin(Math.PI * clamp((near - gap) / 3.6))
}

/** Width to length of the boxes that make an octagon when four lie across each other. */
const slab = Math.tan(Math.PI / 8)
/** A coffee to go or a whistle at (x, d), floating before a plate in its colour (`plate`: an unlit piece); false for any other pickup. */
function token(id: string, x: number, d: number, time: number, add: Put, plate: Put, lite: boolean) {
  const cup = id === 'coffee'
  if (!cup && id !== 'whistle') return false
  const y = 1.05 + 0.1 * Math.sin(time * 4 + d),
    turn = 0.45 * Math.sin(time * 2.2 + d)
  plate(x, y, -d - 0.35, 1.32, 1.5, 0.05, cup ? 0xff8a2b : 0x2f62ff)
  if (cup) {
    // Boxes across each other read as a round cup. From the bottom: paper, sleeve, paper, lid, rim.
    for (const [up, w, h, color] of [
      [-0.31, 0.3, 0.16, 0xfff6e6],
      [-0.09, 0.4, 0.3, 0x7a4526],
      [0.14, 0.42, 0.18, 0xfff6e6],
      [0.27, 0.5, 0.09, 0x3a2418],
      [0.34, 0.38, 0.06, 0x3a2418],
    ])
      for (let k = 0; k < (lite ? 2 : 4); k++) add(x, y + up, -d, w, h, lite ? w : w * slab, color, 'plain', 0, 0, turn + (k * Math.PI) / 4)
    return true
  }
  const cos = Math.cos(turn),
    sin = Math.sin(turn),
    piece = (dx: number, dy: number, w: number, h: number, l: number, color: number, roll = 0) => add(x + dx * cos, y + dy, -d - dx * sin, w, h, l, color, 'plain', roll, 0, turn)
  // A round chamber with a pale side, a short mouthpiece level with its top, a cord ring, and the sound coming off it.
  for (let k = 0; k < 4; k++) {
    piece(-0.1, -0.12, 0.56, 0.56 * slab, 0.26, 0xffc928, (k * Math.PI) / 4)
    piece(-0.1, -0.12, 0.3, 0.3 * slab, 0.3, 0xfff0b8, (k * Math.PI) / 4)
  }
  piece(0.24, 0.06, 0.46, 0.18, 0.24, 0xffc928)
  piece(-0.4, 0.13, 0.15, 0.15, 0.06, 0xf4f7ff, Math.PI / 4)
  const loud = 0.75 + 0.25 * Math.sin(time * 9)
  for (const [k, dx, dy] of [
    [-1, -0.1, 0.36],
    [0, 0.1, 0.4],
    [1, 0.3, 0.32],
  ])
    piece(dx, dy, 0.05, 0.17 * loud, 0.05, 0xffffff, -k * 0.5)
  return true
}

export function alive(route: Route, tier: Tier) {
  const burns = warmth()
  const birds = tier === 'lite' ? flock.lite : flock.birds
  /** Flocks of the live sections, worked out once each, and the farthest the runner has come (a setback does not bring birds back). */
  const nests = [0, 1, 2].map(() => ({ index: -1, d: NaN }))
  let far = 0
  function bird(d: number, k: number, seed: number, front: number, time: number, add: Put, round: Put) {
    const r = (n: number) => sample(seed, k, 460 + n)
    const color = plumage[Math.floor(r(0) * plumage.length)],
      x = (r(1) - 0.5) * 3.4,
      at = d + (r(2) - 0.5) * 2.6,
      t = (far - (at - flush.from - flush.spread * r(3))) / pace
    if (t > flush.seconds) return
    if (t <= 0) {
      // Walking about and pecking.
      const beat = time * (1.6 + r(4)) + r(5) * 9,
        peck = smooth(Math.sin(beat * 2.1) * 3 - 1.6),
        yaw = r(6) * 6.3 + 0.5 * Math.sin(beat * 0.6),
        fx = -Math.sin(yaw),
        fz = -Math.cos(yaw)
      round(x, 0.17, -at, 0.17, 0.16, 0.34, color, 'plain', 0, 0.15 - 0.35 * peck, yaw)
      round(x + fx * (0.17 + 0.05 * peck), 0.31 - 0.2 * peck, -at + fz * (0.17 + 0.05 * peck), 0.1, 0.13, 0.12, 0x4d6a68, 'plain', 0, 0, yaw)
      add(x - fx * 0.22, 0.15, -at - fz * 0.22, 0.1, 0.03, 0.16, 0x4a505c, 'plain', 0, 0, yaw)
      return
    }
    // Up and away to the side it stands on, ahead of the runner, faster and faster.
    const side = x < 0 ? -1 : 1,
      out = side * (1.1 + 1.6 * r(4)),
      y = 0.2 + (2.6 + 1.2 * r(5)) * t + 1.5 * t * t,
      px = x + out * (t + 0.5 * t * t),
      pd = at + (4.5 + 2.5 * r(6)) * t,
      yaw = -side * 0.55,
      climb = 0.5,
      flap = Math.sin(t * 46 + k * 2) * 0.95 + 0.15
    round(px, y, -pd, 0.17, 0.15, 0.38, color, 'plain', 0, climb, yaw)
    round(px - Math.sin(yaw) * 0.2, y + 0.13, -pd - Math.cos(yaw) * 0.2, 0.1, 0.11, 0.12, 0x4d6a68, 'plain', 0, 0, yaw)
    for (let s = -1; s <= 1; s += 2) add(px + s * 0.23 * Math.cos(flap) * Math.cos(yaw), y + 0.04 + 0.23 * Math.sin(flap), -pd - s * 0.23 * Math.cos(flap) * Math.sin(yaw), 0.42, 0.02, 0.2, k % 2 ? color : 0xc9ced8, 'plain', s * flap, 0, yaw)
  }
  return {
    token: (id: string, x: number, d: number, time: number, add: Put, plate: Put) => token(id, x, d, time, add, plate, tier === 'lite'),
    /** Lite's coffee and whistle: steam and a warm trail at the runner, a wave from the chaser and a pointer over the runner. */
    brew(runner: Actor, x: number, chaser: Actor, cx: number, tick: number, add: Put) {
      const d = runner.z,
        warm = burns(runner, tick),
        puffs = runner.perk ? tick - runner.perk : steam,
        since = chaser.perk ? tick - chaser.perk : 999
      if (puffs >= 0 && puffs < steam)
        for (let k = 0; k < 4; k++) {
          const t = (puffs / 22 + k / 4) % 1,
            w = 0.1 + 0.16 * t
          add(x + 0.16 * Math.sin(k * 2.4 + t * 3), 1.75 + 0.8 * t, -d + 0.8 * t, w, w, w, 0xffffff, 'plain', t * 2, 0, k)
        }
      if (warm)
        for (let k = 0; k < 6; k++) {
          const t = (tick / 14 + k / 6) % 1
          add(x + (k % 2 ? 0.22 : -0.22) + 0.08 * Math.sin(k * 5), 0.25 + 0.17 * k, -d + 0.4 + 1.9 * t, 0.07 * (1.2 - t), 0.07 * (1.2 - t), 0.75, k % 3 ? 0xff9a3d : 0xffd257)
        }
      if (since >= 0 && since < wave.ticks)
        for (let k = 0; k < 18; k++) {
          const a = (k * Math.PI) / 9,
            r = spread(since)
          add(cx + Math.cos(a) * r, 0.05, -chaser.z + Math.sin(a) * r, 0.16 + 0.17 * r, 0.03, 0.26 * (1.2 - since / wave.ticks), 0xffd52e, 'plain', 0, 0, Math.PI / 2 - a)
        }
      const lit = marked(since)
      if (lit > 0) for (const e of [-1, 1]) add(x + e * 0.13, 2.4 + 0.12 * Math.sin(tick * 0.25), -d, 0.4 * lit, 0.13, 0.13, 0xffd52e, 'plain', e * 0.8)
    },
    /** Draw the flocks in sight. `front`: the runner's path distance, `z` the player's, `reach` how far birds are drawn. */
    birds(front: number, z: number, reach: number, time: number, add: Put, round: Put) {
      far = front < far - 12 ? front : Math.max(far, front)
      for (const s of route.slots) {
        if (s.index < 0) continue
        const nest = nests[s.index % 3]
        if (nest.index !== s.index) {
          nest.index = s.index
          nest.d = roost(route, s.index) ?? NaN
        }
        if (!(nest.d - z < reach && nest.d - z > -9)) continue
        for (let k = 0; k < birds; k++) bird(nest.d, k, route.seed + s.index * 31, front, time, add, round)
      }
    },
    /** Lite's shield: six plates circle the runner at (x, d); they fly apart when it takes a hit `since` ticks ago. */
    guard(x: number, d: number, left: number, since: number, tick: number, add: Put) {
      const broken = since >= 0 && since < 36
      // The last two seconds blink.
      if (!broken && (left <= 0 || (left < 120 && left % 20 < 7))) return
      const t = broken ? since / 60 : 0
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3 + tick * 0.05,
          r = 0.72 + 5 * t
        add(x + Math.cos(a) * r, 0.95 + 2.4 * t - 6 * t * t, -d + Math.sin(a) * r, 0.3, 0.52, 0.04, 0x5fc4ff, 'plain', 0, broken ? since * 0.3 : 0, Math.PI / 2 - a)
      }
    },
  }
}
