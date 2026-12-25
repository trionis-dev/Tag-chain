import { Registry } from './registry'
import { length, type Route } from './routes'

/**
 * How a route type looks and feels: cross-section, ground height, light and fog. Visual only: the simulation
 * never reads it, so recordings and frozen sets are unaffected.
 */
export interface Place {
  id: string
  /** Walking surface height at the section's ends, metres above the carriageway (pavement: kerb height). */
  level: number
  /** Floor height between the stairs (underpass), otherwise equal to level. */
  floor: number
  /** Distance from the path centre to the nearest wall or facade, left and right (metres). */
  walls: [number, number]
  /** Ceiling height above the floor; 0 is open sky. */
  ceiling: number
  /** Share of open sky above the runner, 0..1. */
  sky: number
  /** Light multiplier on the tier's hemisphere and sun. */
  light: number
  /** Fog near and far distances as multipliers of the tier's base fog. */
  fog: [number, number]
  /** Fog colour and how much of it replaces the tier's base fog colour. */
  tint: number
  mix: number
  /** Camera height above the ground under the player. */
  eye: number
  /** Distance of the side walkers from the path centre, left and right. */
  walk: [number, number]
  /**
   * Metro (rules 8): walking surface height at the section's start and end. Different heights: a long escalator over
   * the whole section (flat landings of `landing` metres at both ends); equal heights: a level floor at that height
   * under the ceiling from end to end. Absent: `level` at both ends (every earlier type).
   */
  ends?: [number, number]
}
/** Per-type look. Every segment type of every set has an entry. */
export const places = new Registry<Place>()
const open = { ceiling: 0, tint: 0xffffff, mix: 0 }
places.register({ id: 'street', level: 0, floor: 0, walls: [8.5, 8.5], sky: 0.6, light: 1, fog: [1, 1], eye: 3.05, walk: [6.9, 6.9], ...open })
places.register({
  id: 'pavement',
  level: 0.15,
  floor: 0.15,
  walls: [17, 5.6],
  sky: 0.5,
  light: 0.96,
  fog: [0.95, 0.95],
  // Left-hand walkers keep to the kerb side of the runner's own pavement, between the lanes and the bollards.
  eye: 2.8, walk: [2.62, 4.1],
  ...open,
})
places.register({ id: 'crossing', level: 0, floor: 0, walls: [8.5, 8.5], sky: 0.75, light: 1.05, fog: [1.15, 1.1], eye: 3.05, walk: [6.9, 6.9], ...open })
places.register({ id: 'turn', level: 0, floor: 0, walls: [8.5, 8.5], sky: 0.6, light: 1, fog: [1, 1], eye: 3.05, walk: [6.9, 6.9], ...open })
places.register({
  id: 'courtyard',
  level: 0,
  floor: 0,
  walls: [8.5, 8.5],
  ceiling: 0,
  sky: 0.35,
  light: 0.84,
  // Lighter than the street's at the near end (the yard reads clear to the gate), closed at the far end by the gate house.
  fog: [1.1, 1.05],
  tint: 0xd9c6ae,
  mix: 0.12,
  // Between the asphalt's edge and the benches.
  eye: 2.9, walk: [5.8, 5.8],
})
places.register({
  id: 'park',
  level: 0,
  floor: 0,
  walls: [32, 32],
  ceiling: 0,
  sky: 1,
  light: 1.12,
  fog: [1.4, 1.3],
  tint: 0xd6ecf2,
  mix: 0.25,
  // On the alley, inside its lamps, benches and gate pillars.
  eye: 3.15, walk: [5, 5],
})
places.register({ ...places.get('park'), id: 'fork', walk: [13.2, 13.2] })
/** A bridge over the river, and a narrow old-town street between house walls. */
places.register({ ...places.get('street'), id: 'bridge', walls: [44, 44], sky: 1, light: 1.1, fog: [1.4, 1.35], eye: 3.15, walk: [7, 7] })
places.register({ ...places.get('street'), id: 'lane', walls: [5.2, 5.2], sky: 0.4, light: 0.95, fog: [0.95, 0.95], eye: 2.85, walk: [3.95, 3.95] })
places.register({
  id: 'underpass',
  level: 0,
  floor: -3,
  walls: [3.4, 3.4],
  ceiling: 2.9,
  sky: 0,
  light: 0.42,
  fog: [0.2, 0.42],
  tint: 0x23252d,
  mix: 0.85,
  eye: 2.2, walk: [2.95, 2.95],
})
/** Underground shopping passage: brighter and cooler than the underpass, a little wider, shoppers by the shops. */
places.register({
  id: 'arcade',
  level: 0,
  floor: -3,
  walls: [4.8, 4.8],
  ceiling: 3.1,
  sky: 0,
  light: 0.62,
  fog: [0.3, 0.62],
  tint: 0x2c3340,
  mix: 0.8,
  eye: 2.3, walk: [3.2, 3.2],
})
/** An underpass that bends: the underpass cross-section along a turn's arc. */
places.register({
  id: 'underpass-turn',
  level: 0,
  floor: -3,
  walls: [3.4, 3.4],
  ceiling: 2.9,
  sky: 0,
  light: 0.4,
  fog: [0.22, 0.5],
  tint: 0x24262c,
  mix: 0.85,
  eye: 2.2, walk: [2.95, 2.95],
})
/** A wide underground hall: high ceiling, rows of columns beside the lanes, a long view to daylight at the end. */
places.register({
  id: 'concourse',
  level: 0,
  floor: -4.4,
  walls: [7.4, 7.4],
  ceiling: 4.2,
  sky: 0,
  light: 0.55,
  fog: [0.45, 0.95],
  tint: 0x2a2c33,
  mix: 0.75,
  eye: 2.6, walk: [5.6, 5.6],
})
/** Floor of the metro's lower level (station and transfer tunnels), metres below the street. */
export const metroFloor = -16
/** Flat landing at the top and the foot of a metro escalator. */
export const landing = 2
/** Long escalator down: from the street to the lower level over the whole section, in a lit tube under a ceiling. */
places.register({
  id: 'metro-down',
  level: 0,
  floor: metroFloor,
  ends: [0, metroFloor],
  walls: [3.9, 3.9],
  ceiling: 4.4,
  sky: 0,
  light: 0.5,
  fog: [0.4, 0.85],
  tint: 0x2a2c33,
  mix: 0.8,
  eye: 2.5,
  walk: [3.55, 3.55],
})
/** Station hall: an island platform between two tracks under a vault, all at the lower level. */
places.register({
  id: 'station',
  level: metroFloor,
  floor: metroFloor,
  ends: [metroFloor, metroFloor],
  walls: [7.4, 7.4],
  ceiling: 5.6,
  sky: 0,
  light: 0.6,
  fog: [0.5, 1.0],
  tint: 0x2a2c33,
  mix: 0.75,
  eye: 2.7,
  walk: [3.6, 3.6],
})
/** Transfer tunnel between two lines: a narrow tiled passage with ring frames, at the lower level. */
places.register({
  id: 'metro-tunnel',
  level: metroFloor,
  floor: metroFloor,
  ends: [metroFloor, metroFloor],
  walls: [3.4, 3.4],
  ceiling: 3.2,
  sky: 0,
  light: 0.45,
  fog: [0.25, 0.6],
  tint: 0x26272d,
  mix: 0.85,
  eye: 2.25,
  walk: [2.95, 2.95],
})
/** Long escalator up: from the lower level back to the street, daylight at the top. */
places.register({
  id: 'metro-up',
  level: 0,
  floor: metroFloor,
  ends: [metroFloor, 0],
  walls: [3.9, 3.9],
  ceiling: 4.4,
  sky: 0,
  light: 0.5,
  fog: [0.4, 0.85],
  tint: 0x2a2c33,
  mix: 0.8,
  eye: 2.5,
  walk: [3.55, 3.55],
})
/**
 * Colour grade and haze per place, one entry per place: a multiplier on the tier's tone-mapping exposure, and a
 * haze colour with its share of the open-sky fog colour. The neutral entry `{ exposure: 1, haze: 0xffffff, mix: 0 }`
 * is the look without it. Revert: set `tuned` to false (every place neutral again).
 */
export interface Grade {
  exposure: number
  haze: number
  mix: number
}
const tuned = true
const same: Grade = { exposure: 1, haze: 0xffffff, mix: 0 }
/** The grade table: every place id has an entry (tests/lamps-grade.test.ts). */
export const grades: Record<string, Grade> = {
  street: same,
  pavement: same,
  crossing: same,
  turn: same,
  // The yard sits in the shade of its houses: a touch darker and warmer air.
  courtyard: { exposure: 0.97, haze: 0xe8d6bc, mix: 0.06 },
  // Open green: a touch brighter and greener air.
  park: { exposure: 1.03, haze: 0xd4ead2, mix: 0.08 },
  fork: { exposure: 1.03, haze: 0xd4ead2, mix: 0.08 },
  bridge: { exposure: 1.02, haze: 0xd6e8f2, mix: 0.06 },
  lane: same,
  underpass: same,
  arcade: same,
  'underpass-turn': same,
  concourse: same,
  'metro-down': same,
  station: same,
  'metro-tunnel': same,
  'metro-up': same,
}
/** Grade of a place id (neutral for an id without an entry, or with `tuned` off). */
export const gradeOf = (id: string): Grade => (tuned && grades[id]) || same
/** Walking surface height at the start of a place's section. */
export const head = (p: Place) => p.ends?.[0] ?? p.level
/** Walking surface height at the end of a place's section. */
export const tail = (p: Place) => p.ends?.[1] ?? p.level
/** Metro ground at local distance l: the escalator's slope between its landings, or the level floor. */
export function metroGround(p: Place, l: number) {
  const [a, b] = p.ends!
  if (a === b) return a
  return a + (b - a) * Math.min(1, Math.max(0, (l - landing) / (length - 2 * landing)))
}
/** Underpass stairs length at each end (up to city-15 the simulation slows both roles over the same 8 m). */
export const stairs = 8
/** Steps per flight of underpass stairs. */
export const steps = 10
/** Kerb ramp for characters and camera; the geometry shows a sharp kerb step. */
const kerb = 0.35
/** Entry and exit blend of light, fog and camera at each section boundary (metres on either side). */
export const blendLength = 10
const smooth = (t: number) => {
  const x = Math.max(0, Math.min(1, t))
  return x * x * (3 - 2 * x)
}
/** Share of the stairs already descended at local distance l in an underpass section, 0..1 (smooth). */
export function descent(l: number) {
  return Math.min(1, Math.max(0, l / stairs), Math.max(0, (length - l) / stairs))
}
/** Stepped version of `descent` for the stair geometry. */
export function stepped(l: number) {
  const k = (x: number) => Math.min(steps, Math.floor((x / stairs) * steps) + 1) / steps
  if (l < stairs) return k(l)
  if (l > length - stairs) return k(length - l)
  return 1
}
const section = (d: number) => {
  const i = Math.max(0, Math.floor(d / length))
  return { i, l: d - i * length }
}
/** Ground height under the path at distance d (smooth): kerb ramps, underpass stairs. */
export function ground(route: Route, d: number) {
  const { i, l } = section(d)
  const here = places.get(route.typeAt(i).id),
    before = places.get(route.typeAt(i - 1).id)
  let y = here.ends ? metroGround(here, l) : here.level + (here.floor - here.level) * descent(l)
  if (l < kerb) y += (tail(before) - head(here)) * (1 - l / kerb)
  return y
}
/** Whether a place lies below street level under a ceiling (underpass and its variants, the metro). */
export const underground = (p: Place) => p.ceiling > 0 && p.floor < Math.max(p.level, 0)
/** Values of a place at local distance l: an underpass is open air on its stairs and a tunnel in between. */
function inner(route: Route, i: number, l: number) {
  const p = places.get(route.typeAt(i).id)
  if (!underground(p)) return p
  const street = places.get('street')
  // Open to the street only at an end that rises above the floor (both ends of the underpass; one end of a metro
  // escalator; neither end of a station or a transfer tunnel).
  const open = Math.min(head(p) > p.floor ? l : Infinity, tail(p) > p.floor ? length - l : Infinity)
  if (open === Infinity) return p
  return lerp(street, p, smooth((open - 3) / 8))
}
/** Linear mix of two places (numbers only). */
export function lerp(a: Place, b: Place, t: number): Place {
  const m = (x: number, y: number) => x + (y - x) * t
  const ca = [(a.tint >> 16) & 255, (a.tint >> 8) & 255, a.tint & 255],
    cb = [(b.tint >> 16) & 255, (b.tint >> 8) & 255, b.tint & 255]
  const mixA = a.mix * (1 - t),
    mixB = b.mix * t,
    share = mixA + mixB || 1
  const tint = ca.map((v, k) => Math.round((v * mixA + cb[k] * mixB) / share))
  return {
    id: t < 0.5 ? a.id : b.id,
    level: m(a.level, b.level),
    floor: m(a.floor, b.floor),
    walls: [m(a.walls[0], b.walls[0]), m(a.walls[1], b.walls[1])],
    ceiling: m(a.ceiling, b.ceiling),
    sky: m(a.sky, b.sky),
    light: m(a.light, b.light),
    fog: [m(a.fog[0], b.fog[0]), m(a.fog[1], b.fog[1])],
    tint: (tint[0] << 16) | (tint[1] << 8) | tint[2],
    mix: m(a.mix, b.mix),
    eye: m(a.eye, b.eye),
    walk: [m(a.walk[0], b.walk[0]), m(a.walk[1], b.walk[1])],
  }
}
/**
 * Blended look at distance d: half-way at every boundary, the full type `blendLength` metres inside it, so
 * light, fog, sky and camera height change over a short entry and exit piece instead of jumping.
 */
export function placeAt(route: Route, d: number): Place {
  const { i, l } = section(d)
  const here = inner(route, i, l)
  if (l < blendLength) return lerp(inner(route, i - 1, length), here, 0.5 + 0.5 * smooth(l / blendLength))
  if (l > length - blendLength) return lerp(here, inner(route, i + 1, 0), 0.5 * smooth((l - length + blendLength) / blendLength))
  return here
}
/** Height of a ceiling over distance d (the underpass tunnel between its stairs), or Infinity under open sky. */
export function ceilingAt(route: Route, d: number) {
  const { i, l } = section(d)
  const p = places.get(route.typeAt(i).id)
  if (p.ends) return metroGround(p, l) + p.ceiling
  return p.ceiling && l >= stairs && l <= length - stairs ? p.floor + p.ceiling : Infinity
}
