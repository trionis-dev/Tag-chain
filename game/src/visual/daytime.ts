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
  /** Lit windows, lamp heads and city lights (visual/night.ts): 0 by day, rising through dusk, 1 at night. */
  glow: { value: 0 },
  /** After sunset the sun tiles hold the lamp pools instead of the shade (tiles.ts). */
  night: false,
  /** Direct sun on the figures: its strongest channel times the share of open sky; 0 after sunset and underground. */
  direct: 1,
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
  /** Lit windows, lamp heads and city lights, 0 off to 1 full (visual/night.ts). */
  glow: number
}
export const dayKeys: DayKey[] = [
  { at: 0, name: 'afternoon', sun: [1, 1, 1], fill: [1, 1, 1], sky: [1, 1, 1], fog: [1, 1, 1], far: 1, lamp: 0, glow: 0 },
  { at: 10, name: 'golden', sun: [1.12, 0.82, 0.52], fill: [0.92, 0.84, 0.76], sky: [1.02, 0.8, 0.62], fog: [1.02, 0.85, 0.68], far: 0.95, lamp: 0, glow: 0 },
  { at: 18, name: 'dusk', sun: [0.5, 0.27, 0.18], fill: [0.55, 0.47, 0.6], sky: [0.46, 0.3, 0.44], fog: [0.4, 0.3, 0.42], far: 0.9, lamp: 0, glow: 0.3 },
  { at: 21, name: 'sunset', sun: [0, 0, 0], fill: [0.41, 0.37, 0.52], sky: [0.38, 0.25, 0.37], fog: [0.4, 0.26, 0.3], far: 0.88, lamp: 0, glow: 0.85 },
  { at: 24, name: 'evening', sun: [0, 0, 0], fill: [0.38, 0.35, 0.5], sky: [0.32, 0.21, 0.34], fog: [0.37, 0.22, 0.24], far: 0.9, lamp: 1, glow: 1 },
  { at: 28, name: 'night', sun: [0, 0, 0], fill: [0.16, 0.2, 0.34], sky: [0.03, 0.045, 0.11], fog: [0.03, 0.045, 0.1], far: 0.86, lamp: 1, glow: 1 },
  { at: 60, name: 'night', sun: [0, 0, 0], fill: [0.16, 0.2, 0.34], sky: [0.03, 0.045, 0.11], fog: [0.03, 0.045, 0.1], far: 0.86, lamp: 1, glow: 1 },
]
/**
 * The sun is down and the lamps are still off at this clock: the street tiles switch from the sun's shade to the
 * lamp pools here, unseen (no direct light on either side of the switch).
 */
export const sunset = 21
/** Weather on top of the clock: sun strength and tint, fill, greying of sky and fog, fog distance. */
export interface Weather {
  id: string
  sun: RGB
  fill: RGB
  /** 0 keeps sky and fog colours, 1 makes them grey of the same brightness. */
  grey: number
  /** Multiplier on sky brightness. */
  sky: number
  far: number
}
export const weathers = new Registry<Weather>()
weathers.register({ id: 'clear', sun: [1, 1, 1], fill: [1, 1, 1], grey: 0, sky: 1, far: 1 })
weathers.register({ id: 'overcast', sun: [0.34, 0.35, 0.38], fill: [1.08, 1.1, 1.14], grey: 0.75, sky: 0.86, far: 0.8 })
weathers.register({ id: 'haze', sun: [0.7, 0.66, 0.6], fill: [1.08, 1.06, 1.02], grey: 0.45, sky: 1.04, far: 0.74 })

/**
 * Playtest on a phone: with `?debug`, `&minute=28` fixes the day clock and `&weather=haze` the weather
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

/** Spread of the start within a part of the day (minutes): two evenings differ too. */
export const startSpread = 0.5
/**
 * Parts of the day a run can start in: clock and weather. A run lasts about a minute, so the hour has to change from
 * run to run, not within one. In this order for a player's own runs: a bright first run, then every second one after dark.
 */
export const parts: readonly (readonly [number, string])[] = [
  [0, 'clear'],
  [24, 'clear'],
  [9, 'clear'],
  [28, 'clear'],
  [2, 'haze'],
  [24, 'haze'],
  [10, 'haze'],
  [27, 'clear'],
  [3, 'overcast'],
]
/**
 * Start of the clock and weather of a run. `turn` counts the player's own runs, whose few seeds come up again and again;
 * without it (daily run, duels) the seed alone decides, so everyone sees the same. Route hash, own salts: no gameplay draw.
 */
export function runDay(seed: number, turn = Math.floor(sample(seed, 0, 902) * parts.length)) {
  const [at, weather] = parts[turn % parts.length]
  return { start: at + sample(seed, 0, 901) * startSpread, weather: weathers.get(weather) }
}
/** Count one more run of this player; undefined where nothing can be stored. */
export function nextTurn(storage: Pick<Storage, 'getItem' | 'setItem'>) {
  try {
    const n = Number(storage.getItem('tag-chain.hour')) >>> 0
    storage.setItem('tag-chain.hour', String(n + 1))
    return n
  } catch {
    return undefined
  }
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
  glow: number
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
  glow: 0,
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
  out.glow = a.glow + (b.glow - a.glow) * t
  out.night = clock >= sunset
  return out
}
/** The night of a run ends with it: from this minute the clock goes back through sunset to a low sun, and the sky clears. */
export const dawnFrom = 27
const low = 14.5,
  rose = new T.Color(1.08, 0.74, 0.62),
  eased = { id: '', sun: [0, 0, 0], fill: [0, 0, 0], grey: 0, sky: 0, far: 0 } as Weather
/** The look of a run that began at clock `start`, `minute` minutes on. No allocation. */
export function runLook(start: number, minute: number, weather: Weather, out: Look) {
  const t = smooth(Math.min(1, Math.max(0, (minute - dawnFrom) / (config.maxMinutes - dawnFrom)))),
    clock = start + minute
  if (!t) return lookAt(clock, weather, out)
  // Past the night key nothing changes any more, so every run leaves the same night.
  const night = Math.min(28, clock),
    clear = (n: number) => n + (1 - n) * t
  eased.id = weather.id
  for (const k of [0, 1, 2]) {
    eased.sun[k] = clear(weather.sun[k])
    eased.fill[k] = clear(weather.fill[k])
  }
  eased.sky = clear(weather.sky)
  eased.far = clear(weather.far)
  eased.grey = weather.grey * (1 - t)
  lookAt(night + (low - night) * t, eased, out)
  // The sky is ahead of the street: rose over the houses while the lamps still burn.
  out.sky.lerp(rose, t)
  return out
}
/** The look of a run at a tick; `minute` and `weather` override the run's own (debug captures). */
export function dayLook(seed: number, tick: number, out: Look, minute: number | null = null, weather: string | null = null) {
  const day = runDay(seed)
  const sky = weather ? weathers.get(weather) : day.weather
  return minute === null ? runLook(day.start, tick / (config.hz * 60), sky, out) : lookAt(minute, sky, out)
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
