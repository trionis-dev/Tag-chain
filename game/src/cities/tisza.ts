import { strings } from '../strings'
import type { City, CityStreet, Dresser } from '../city'
import { alley, parted } from '../fork'
import { width } from '../path'
import { length, segments, type Route, type Section } from '../routes'
import { restyle } from './restyle'
import { riverActor } from './tisza-actors'
import { riverThreats } from './tisza-threats'

const river: CityStreet = { id: 'tisza', name: { uk: strings.uk.tisza, en: strings.en.tisza }, sections: 1 }

// Preserve lane spacing, traffic and fork decisions. Even the underground turns become open bends.
// Build once per type rather than making an object on each camera or actor lookup.
const surface = new Map(segments.all().map(t => [t, t.stairs || t.metro || t.id === 'pavement'
  ? { ...t, id: t.bend ? 'turn' : 'street', stairs: false, metro: false }
  : t]))

/** Offset of a branch centre. Widening follows the same curve as the actors. */
function channel(s: Section, l: number) {
  return s.type.id === 'fork' ? alley * parted(l) : 0
}

// Stationary silver glints, an olive reed fringe and a broken reflection at each waterline.
// Sample by absolute river distance to give shared endpoints identical profiles in adjoining sections.
function shore(e: number, d: number) {
  return 7.7 + 0.85 * Math.sin(d * 0.11 + e) + 0.52 * Math.cos(d * 0.27 - e)
}

function willow(k: Dresser, x: number, d: number, size: number) {
  const e = Math.sign(x)
  k.box(x, 2.1, d, 0.46, 3.8, 0.47, 0x574431, e * 0.11)
  const cx = x - e * 0.6
  // Crown of overlapping hanging sprays. Cross the planes so a turn also sees the drooping leaves.
  const greens = [0x386749, 0x548449, 0x71a444, 0x99b943, 0xbbcd5d]
  for (let j = 0; j < 11; j++) {
    const a = j * 2.4, dx = Math.cos(a), dz = Math.sin(a)
    const r = (1.7 + 0.15 * (j % 4)) * size
    const px = cx + dx * r, z = d + dz * r
    const h = 3.3 + size * (1.2 + 0.32 * (j % 5))
    const y = 0.73 + 0.37 * ((3 * j) % 6)
    const tone = 2 + Math.round(1.45 * dx - 0.55 * dz)
    k.quad(k.paint, [cx, 3, d], [px - dz, h - 1, z + dx], [cx, h + 0.5, d], [px + dz, h - 1, z - dx], greens[tone])
    k.quad(k.paint, [px - dz * 0.12, y, z + dx * 0.12], [px + dz * 0.42, y + 0.74, z - dx * 0.42],
      [px + dz, h - 1, z - dx], [px - dz, h - 1, z + dx], greens[tone])
  }
}

function reeds(k: Dresser, x: number, d: number, seed: number) {
  for (let j = -2; j <= 2; j++) {
    const p = x + j * 0.19
    const h = 0.72 + 0.46 * Math.cos(seed + j * 2.3)
    const top = p + j * 0.22
    k.quad(k.paint, [p - 0.13, -0.06, d], [p + 0.13, -0.06, d], [top + 0.025, h, d + j * 0.11],
      [top, h, d + j * 0.11], j % 2 ? 0x98b83b : 0x587d38)
  }
  k.quad(k.paint, [x, 0, d], [x + 0.04, 0, d], [x + 0.14, 1.33, d], [x + 0.09, 1.33, d], 0xafa44a)
  k.quad(k.paint, [x + 0.04, 1.1, d], [x + 0.16, 1.1, d], [x + 0.18, 1.4, d], [x + 0.07, 1.4, d], 0x764421)
}

function dress(k: Dresser, route: Route, s: Section, start: number) {
  // At the start the camera is behind the first section.
  for (let l = start === 0 ? -15 : 0; l < length; l += 3) {
    const d = start + l, end = d + 3
    const left = channel(s, l), right = channel(s, l + 3)
    for (const e of [-1, 1]) {
      const a = (shore(e, d) + left) * e, b = (shore(e, end) + right) * e
      const u = a - e * (1.3 + 0.32 * Math.sin(d)), v = b - e * (1.3 + 0.32 * Math.sin(end))
      k.quad(k.paint, [0, 0, d], [u, 0, d], [v, 0, end], [0, 0, end], 0x278e9e)
      k.quad(k.paint, [u, 0, d], [a, 0, d], [b, 0, end], [v, 0, end], 0x367b70)
      k.quad(k.paint, [a, 0, d], [a + e, 0.49, d], [b + e, 0.49, end], [b, 0, end], 0xc3aa76)
      k.quad(k.paint, [a + e, 0.49, d], [e * 22, 1.5, d], [e * 22, 1.5, end], [b + e, 0.49, end], 0x8eae4c)
      const hill = (z: number) => 7 + 3 * Math.sin(z * 0.071 + e) + 1.7 * Math.cos(z * 0.18)
      k.quad(k.paint, [e * 22, 1.5, d], [e * 32, hill(d), d], [e * 32, hill(end), end], [e * 22, 1.5, end], 0x497e62)
      if (l % 6 === 0) reeds(k, a - e * 0.38, d, d * e)
      if (l % 18 === (e > 0 ? 9 : 0)) willow(k, a + e * 1.7, d, 1 + 0.23 * Math.sin(d))
      // Short ripples along each lane boundary, with a second channel on either side of the island.
      const w = width(route, d) / 2
      for (const delta of left > 0 ? [-w, w] : [w]) {
        const x = e * (left + delta)
        k.flat(k.paint, x - 0.036, x + 0.036, d, d + 0.9, 0.012, 0x91d9d4)
      }
      for (let j = 0; j < 3; j++) {
        const z = d + j + 0.23 * Math.cos(d + j)
        const x = e * (left + 2.45 + 2.1 * Math.sin(11 * z + e))
        const size = 0.41 + 0.27 * Math.cos(z * 7)
        k.quad(k.paint, [x - size, 0.01, z], [x, 0.01, z - 0.09], [x + size, 0.01, z], [x, 0.01, z + 0.04],
          j === 0 ? 0x56b9b8 : j === 1 ? 0x237f93 : 0x379da8)
      }
      if (left || right) {
        const p = e * Math.max(0, left - 4.3), q = e * Math.max(0, right - 4.3)
        if (p || q) k.quad(k.paint, [0, 0.3, d], [p, 0.01, d], [q, 0.01, end], [0, 0.3, end], 0x96a849)
        if (l % 9 === 0 && Math.abs(p) > 2) reeds(k, p, d, d)
      }
    }
  }
}

/** Tisza river scenery and actors, loaded only when the chosen run calls for this location. */
export const tisza: City = {
  river: true,
  actor: riverActor,
  threats: riverThreats,
  view: route => restyle(route, (r, i) => surface.get(r.typeAt(i)) ?? r.typeAt(i)),
  street: () => river,
  line: (_route, _i, _e, line) => line,
  lot: () => false,
  house: (look, _i, _block, h) => ({ look, h }),
  dress,
  live: () => ({ update() {}, dispose() {} }),
}
