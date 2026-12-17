/** Simulation values are part of the v2 recording contract. Distances in metres. */
export const config = {
  hz: 60,
  maxMinutes: 30,
  route: { chaseSpeed: 11.04, length: 108, arc: 72, weights: { street: 3, pavement: 2, crossing: 2, turn: 2 },
    /** city-3: all seven types. */
    weights3: { street: 3, pavement: 2, crossing: 2, turn: 2, courtyard: 2, park: 2, underpass: 2 },
  },
  lead: 6.5,
  lane: 2.4,
  speed: { runner: 11, chaser: 11.15 },
  catchDistance: 1.15,
  penalty: 3,
  row: 17,
  firstRow: 32,
  hitTicks: 18,
  bundle: 100,
  /**
   * Bundles per course: count min..max with these weights (mean 3, about $300 per 40 s run, so on average
   * $1,000 takes at least 2 minutes of running), placed between first and last seconds, jitter is the share
   * of each slot used for random placement (the rest keeps bundles at least 3.5 s apart).
   */
  cash: { min: 2, max: 4, weights: [0.2, 0.6, 0.2], first: 3, last: 38, jitter: 0.6 },
  bribe: 1000,
  grace: 2,
  setback: 1.5,
  stun: 3,
  warning: 0.45,
  botLead: 4,
  botSkip: 4,
  /** Rules 5: share of blocking rows a runner on autopilot runs into on purpose (seeded per row). */
  autopilotMiss: 0.35,
  frameLimit: 0.1,
  rating: 1000,
  swipe: 22,
  maxPixelRatio: 1.6,
} as const
/** Fixed run limit. */
export const capTicks = config.hz * 60 * config.maxMinutes
/**
 * Danger bar from the gap in metres. Full when the chaser is on the runner, empty once the gap reaches 1.5 leads.
 * The HUD reads this; a catch must not report an empty bar.
 */
export function dangerLevel(gap: number) {
  return 1 - Math.min(1, gap / (config.lead * 1.5))
}
/**
 * Other actor on screen. `behind` is how far they are behind the player (negative when they are ahead).
 * The chase camera sits about 5.7 m back, so a same-lane actor more than 5.2 m behind it is hidden.
 * A same-lane catch (about a metre) stays visible. Past 55 m they are hidden in every lane.
 */
export function inView(behind: number, sameLane: boolean, angle = 0) {
  return Math.abs(behind) < 55 && (angle !== 0 || behind < 5.2 || !sameLane)
}
/**
 * Rules 9 dash law: one meter per actor (integer energy 0..`max`) and the role's move on input `S` (runner sprint,
 * chaser lunge), close-call combos and the bundle value by combo. Every rule reads only the actor's own state, its
 * own inputs and the route, except the lunge's legality and its no-overtake clamp, which read the runner (rules 9,
 * docs/overhaul-v4/plan.md S4, F2-F4). Design values (docs/overhaul-v4/prior/plan-gameplay.md (a)); a set carries
 * them as `RouteSet.dash`, so balance `--try '{"dash":{...}}'` can tune them per set before the set is released.
 */
export interface DashLaw {
  /** Meter capacity. */
  readonly max: number
  /** Meter at the run's start. */
  readonly start: number
  /** Fill law: +1 energy on every tick that is a multiple of `fill` (60 Hz: 10 per second, full from empty in 100 s). */
  readonly fill: number
  /** Runner sprint: energy cost, extra metres per second, active ticks. A hit ends it. */
  readonly sprint: { readonly cost: number; readonly speed: number; readonly ticks: number }
  /**
   * Chaser lunge: energy cost, extra metres per second, active ticks, the largest gap in the same lane that allows it
   * (else the press is a free no-op), then `recover` ticks at `slow` metres per second less unless a touch (bribe)
   * or a hit ended the lunge. A touch or a hit also cancels a running recovery.
   */
  readonly lunge: {
    readonly cost: number
    readonly speed: number
    readonly ticks: number
    readonly range: number
    readonly recover: number
    readonly slow: number
  }
  /** Close call: own lane change at most this many ticks before passing a blocking row in an adjacent lane. */
  readonly close: number
  /** A combo ends this many ticks after its last close call. */
  readonly combo: number
  /** Energy per close call (both roles) and per bundle taken (runner). */
  readonly closeEnergy: number
  readonly cashEnergy: number
  /** Bundle value by combo (index = combo, the last entry for every higher combo). */
  readonly values: readonly number[]
}
/**
 * Rules 9 dash law of city-9 (see `DashLaw`). Unreleased until S12. S5 tuning moved fill, lunge cost, close-call
 * energy and bundle energy. S12 tuning (`balance.mjs --curve city-9`, 200 seeds, docs/overhaul-v4/plan.md S5) lowered
 * the lunge's extra speed from 4 to 2.45 m/s and its recovery slow from 2 to 0.45 m/s, so a lunge from the bot's
 * 2.6 m gap usually does not finish the touch (lunge share of touches 15-40 %) while the chaser's edge still ends
 * the run. Frozen to its leaves: tuning makes copies (balance `--try`, tests).
 */
export const dash9: DashLaw = Object.freeze({
  max: 1000,
  start: 0,
  fill: 9,
  sprint: Object.freeze({ cost: 1000, speed: 2.5, ticks: 72 }),
  lunge: Object.freeze({ cost: 1000, speed: 2.45, ticks: 24, range: 2.7, recover: 36, slow: 0.45 }),
  close: 30,
  combo: 240,
  closeEnergy: 0,
  cashEnergy: 40,
  values: Object.freeze([100, 150, 150, 200]),
})
/**
 * Rules 9 chaser edge of city-9 by run minute, `[from minute, metres per second]` (see `RouteSet.edge`). S12 balance
 * (`balance.mjs --curve city-9`, 200 seeds, $0 wallet): a slightly hot open so the casual median stays inside
 * 2.0-3.5 min, then the middle that holds skilled inside 10-16 and expert reach-30 inside 10-30 %. S5's table was
 * 0.015 / 0.06 / 0.09 / 0.1.
 */
export const edge9: readonly (readonly [number, number])[] = [
  [0, 0.012],
  [2, 0.072],
  [8, 0.091],
  [20, 0.092],
]
/**
 * Rules 9 pickups (docs/overhaul-v4/plan.md S8): seeded route items of kind `power`, each for one role, taken by passing
 * it in its lane. Runner: a shield absorbs his next obstacle hit within `shield` ticks (the hit still counts as a
 * mistake for the chaser's pressure, F3), a magnet takes bundles in the lanes next to his for `magnet` ticks. Chaser:
 * a radio tip adds `radio` energy to his meter (capped at the meter's max). A set carries them as `RouteSet.pickups`.
 */
export interface PickupLaw {
  readonly shield: number
  readonly magnet: number
  readonly radio: number
}
/** Rules 9 pickups of city-9 (see `PickupLaw`). Unreleased: S12 freezes them with the set. */
export const pickup9: PickupLaw = { shield: 900, magnet: 600, radio: 500 }
