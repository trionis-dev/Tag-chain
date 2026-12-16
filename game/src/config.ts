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
  camera: { cooldown: 5, duration: 1.6, slow: 0.25 },
  /**
   * Brawler duel (docs/fight/decision.md). Ticks at 60 Hz. The chase clock keeps running while the runner fights.
   * Telegraphs: high (answer: block), low (dodge), heavy (strike during the wind-up). Winning needs the opponent's
   * health at 0 before the timer ends, or more hits landed than taken when it ends (a tie is a loss).
   */
  duel: {
    ticks: 480,
    hp: 3,
    oppHp: 3,
    /** Ticks a block, and a dodge, stay up after the input. */
    guard: 26,
    dodge: 22,
    /** Ticks before the runner can strike again. */
    cooldown: 24,
    /** Ticks before the opponent's first attack, and the seeded gap between attacks (min, spread). */
    first: 36,
    gap: [40, 41],
    /** Wind-up (telegraph) length per telegraph. */
    wind: { high: 34, low: 34, heavy: 54 },
    /** Damage to the runner when an attack lands. */
    damage: { high: 1, low: 1, heavy: 2 },
    /** Open window after an attack in which a strike lands. */
    recover: 24,
    /** Win: cash bundle (config.bundle times this) and immunity from being caught, ticks. */
    win: 1,
    immune: 60,
    /** Lose: pay one bribe at the current price (never more than the wallet) and stand staggered, ticks. */
    stagger: 60,
  },
  rating: 1000,
  swipe: 22,
  maxPixelRatio: 1.6,
} as const
/** Fixed run limit. */
export const capTicks = config.hz * 60 * config.maxMinutes
