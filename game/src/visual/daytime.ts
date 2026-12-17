import * as T from 'three'
import { Registry } from '../registry'
import { sample } from '../routes'
import { config } from '../config'
import { debug } from '../debug'

/**
 * Time of day and weather, by light only. A view-layer function of the route seed and the run tick: the simulation
 * never reads it, so a recording replays with the same look. Every value is a multiplier on today's light, so the
 * afternoon key in clear weather is exactly the look the game had before.
 */
type RGB = [number, number, number]
/**
 * The time of day on the lit street (medium and max tiles): multipliers on the fill and the direct sun of floors and
 * walls, the lamp pool light, and the fill on reflections of actors. Plain uniforms: changing them compiles nothing.
 */
export const day = {
  fill: { value: new T.Color(1, 1, 1) },
  sun: { value: new T.Color(1, 1, 1) },
  lamp: { value: new T.Color(0, 0, 0) },
  env: { value: new T.Color(1, 1, 1) },
  /** Road film, 0 dry to 1 wet. Released sets stay at 0 (`wetFor`). */
  wet: { value: 0 },
  /** After sunset the sun tiles hold the lamp pools instead of the shade (tiles.ts). */
  night: false,
}
/** A key of the day clock (minutes). Keys are blended with a smooth step, so the look never jumps. */
export interface DayKey {
  at: number
  name: string
  /** Direct sun (colour times strength) on the street floors and the sun light. */
  sun: RGB
  /** Shade, sky fill and reflections. */
  fill: RGB
  /** Sky dome and skyline paintings (lite: the page sky behind the canvas). */
  sky: RGB
  /** Fog colour. */
  fog: RGB
  /** Fog distance. */
  far: number
  /** Street lamp pools, 0 off to 1 full. */
  lamp: number
}
export const dayKeys: DayKey[] = [
  { at: 0, name: 'afternoon', sun: [1, 1, 1], fill: [1, 1, 1], sky: [1, 1, 1], fog: [1, 1, 1], far: 1, lamp: 0 },
  { at: 10, name: 'golden', sun: [1.12, 0.82, 0.52], fill: [0.92, 0.84, 0.76], sky: [1.02, 0.8, 0.62], fog: [1.02, 0.85, 0.68], far: 0.95, lamp: 0 },
  { at: 18, name: 'dusk', sun: [0.5, 0.27, 0.18], fill: [0.55, 0.47, 0.6], sky: [0.46, 0.3, 0.44], fog: [0.4, 0.3, 0.42], far: 0.9, lamp: 0 },
  { at: 21, name: 'sunset', sun: [0, 0, 0], fill: [0.32, 0.31, 0.46], sky: [0.13, 0.11, 0.24], fog: [0.12, 0.11, 0.22], far: 0.88, lamp: 0 },
  { at: 25, name: 'night', sun: [0, 0, 0], fill: [0.16, 0.2, 0.34], sky: [0.03, 0.045, 0.11], fog: [0.03, 0.045, 0.1], far: 0.86, lamp: 1 },
  { at: 60, name: 'night', sun: [0, 0, 0], fill: [0.16, 0.2, 0.34], sky: [0.03, 0.045, 0.11], fog: [0.03, 0.045, 0.1], far: 0.86, lamp: 1 },
]
/**
 * The sun is down and the lamps are still off at this clock: the street tiles switch from the sun's shade to the
 * lamp pools here, unseen (no direct light on either side of the switch).
 */
export const sunset = 21
/** Weather on top of the clock: sun strength and tint, fill, greying of sky and fog, fog distance. */
export interface Weather {
  id: string
  /** Share of runs (relative weight). */
  weight: number
  sun: RGB
  fill: RGB
  /** 0 keeps sky and fog colours, 1 makes them grey of the same brightness. */
  grey: number
  /** Multiplier on sky brightness. */
  sky: number
  far: number
}
export const weathers = new Registry<Weather>()
weathers.register({ id: 'clear', weight: 2, sun: [1, 1, 1], fill: [1, 1, 1], grey: 0, sky: 1, far: 1 })
weathers.register({ id: 'overcast', weight: 1, sun: [0.34, 0.35, 0.38], fill: [1.08, 1.1, 1.14], grey: 0.75, sky: 0.86, far: 0.8 })
weathers.register({ id: 'haze', weight: 1, sun: [0.7, 0.66, 0.6], fill: [1.08, 1.06, 1.02], grey: 0.45, sky: 1.04, far: 0.74 })

/**
 * Owner playtest on a phone: with `?debug`, `&minute=28` fixes the day clock and `&weather=haze` the weather
 * (0 to 30 minutes; an unknown weather id is ignored). Returns what the query asks for.
 */
export function dayQuery(search: string): { minute: number | null; weather: string | null } {
  const q = new URLSearchParams(search)
  const m = q.has('minute') ? Number(q.get('minute')) : NaN
  const w = q.get('weather')
  return {
    minute: Number.isFinite(m) ? Math.min(30, Math.max(0, m)) : null,
    weather: w !== null && weathers.all().some((x) => x.id === w) ? w : null,
  }
}
if (debug.on) {
  const asked = dayQuery(location.search)
  debug.minute = asked.minute
  debug.weather = asked.weather
}

/** Latest clock start of a run (minutes): short runs differ too. */
export const startSpread = 6
/** Seeded start of the clock and weather of a run. Uses the route hash with its own salts (no gameplay draw). */
export function runDay(seed: number) {
  const start = sample(seed, 0, 901) * startSpread
  const all = weathers.all()
  let n = sample(seed, 0, 902) * all.reduce((s, w) => s + w.weight, 0)
  let weather = all[0]
  for (const w of all) if ((n -= w.weight) < 0) {
    weather = w
    break
  }
  return { start, weather }
}
export interface Look {
  clock: number
  weather: string
  sun: T.Color
  fill: T.Color
  sky: T.Color
  fog: T.Color
  far: number
  lamp: number
  /** Past sunset: the tiles hold lamp pools. */
  night: boolean
}
export const newLook = (): Look => ({
  clock: 0,
  weather: 'clear',
  sun: new T.Color(1, 1, 1),
  fill: new T.Color(1, 1, 1),
  sky: new T.Color(1, 1, 1),
  fog: new T.Color(1, 1, 1),
  far: 1,
  lamp: 0,
  night: false,
})
const smooth = (x: number) => x * x * (3 - 2 * x)
const grey = (c: T.Color, k: number) => {
  const l = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722
  c.r += (l - c.r) * k
  c.g += (l - c.g) * k
  c.b += (l - c.b) * k
}
/** a to b by t, times w (a number or per channel), into c. No closure or array: runs every frame. */
function mixInto(c: T.Color, a: RGB, b: RGB, t: number, w: RGB | number = 1) {
  const n = typeof w === 'number'
  return c.setRGB(
    (a[0] + (b[0] - a[0]) * t) * (n ? w : w[0]),
    (a[1] + (b[1] - a[1]) * t) * (n ? w : w[1]),
    (a[2] + (b[2] - a[2]) * t) * (n ? w : w[2]),
  )
}
/** The look at a clock time (minutes) in a weather, written into `out` (no allocation). */
export function lookAt(clock: number, weather: Weather, out: Look) {
  let i = 0
  while (i < dayKeys.length - 2 && clock >= dayKeys[i + 1].at) i++
  const a = dayKeys[i],
    b = dayKeys[i + 1]
  const t = smooth(Math.min(1, Math.max(0, (clock - a.at) / (b.at - a.at))))
  out.clock = clock
  out.weather = weather.id
  mixInto(out.sun, a.sun, b.sun, t, weather.sun)
  mixInto(out.fill, a.fill, b.fill, t, weather.fill)
  mixInto(out.sky, a.sky, b.sky, t, weather.sky)
  mixInto(out.fog, a.fog, b.fog, t)
  grey(out.sky, weather.grey)
  grey(out.fog, weather.grey)
  out.far = (a.far + (b.far - a.far) * t) * weather.far
  out.lamp = a.lamp + (b.lamp - a.lamp) * t
  out.night = clock >= sunset
  return out
}
/**
 * Wetness of an open road, 0 dry to 1 filmed. Clear weather before the lamps is exactly 0 (today's road). Overcast
 * reads as rain; haze is a light film; the night film follows the lamp fade, so it does not pop when `night` flips.
 * No sky (underground, or a closed hall) stays dry. The simulation never reads this.
 */
export function roadWet(look: Look, sky: number) {
  if (sky <= 0) return 0
  const rain = look.weather === 'overcast' ? 0.7 : look.weather === 'haze' ? 0.15 : 0
  return Math.min(1, Math.max(rain, look.lamp * 0.5) * Math.min(1, sky))
}
/**
 * Value written to `day.wet`. Rules below 9 are the sets that ship, city-1 through city-8 (current included): they
 * stay at 0 so a released road matches today. City-9 is unreleased, so rain and night may film its road.
 */
export function wetFor(rules: number, look: Look, sky: number) {
  return rules >= 9 ? roadWet(look, sky) : 0
}
/** The look of a run at a tick; `minute` and `weather` override the run's own (debug captures). */
export function dayLook(seed: number, tick: number, out: Look, minute: number | null = null, weather: string | null = null) {
  const day = runDay(seed)
  const clock = minute ?? day.start + tick / (config.hz * 60)
  return lookAt(clock, weather ? weathers.get(weather) : day.weather, out)
}
const luminance = (c: T.Color) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722
/**
 * Readability floor, measured on the look alone: the fill (shade, sky light) keeps at least `ambient` of the
 * afternoon's brightness as seen on screen (luminance ratio with the display gamma 2.2), the lamps are full from the
 * night key on, and an obstacle two seconds ahead at full speed keeps at least `contrast` of its contrast against
 * the road through the fog of the tightest tier (lite: linear fog from 13 m to 62 m).
 */
export const floor = { ambient: 0.45, contrast: 0.6, lamp: 0.95, ahead: 2 * config.speed.chaser, fog: { near: 13, far: 62 } }
export function readability(look: Look) {
  const far = floor.fog.far * look.far,
    near = Math.min(floor.fog.near, far * 0.5)
  const fogged = Math.min(1, Math.max(0, (floor.ahead - near) / (far - near)))
  return { ambient: Math.pow(luminance(look.fill), 1 / 2.2), contrast: 1 - fogged, lamp: look.lamp }
}
