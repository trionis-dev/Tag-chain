import type { Role } from './types'

/** Seeds of the scripted opponents: a seed alone cannot name them. */
export const reserved = new Set([3, 5, 8, 27, 56])
/** Whether a seed can be shared on its own. */
export const valid = (seed: number) => Number.isSafeInteger(seed) && seed >= 1 && seed <= 999999 && !reserved.has(seed)

/** Build a relative link or use the supplied page URL, dropping unrelated parameters and fragments.
 * An empty string keeps sharing card-only for unavailable seeds. */
export function challengeUrl(seed: number, role?: Role, origin = ''): string {
  if (!valid(seed)) return ''
  const query = new URLSearchParams({ challenge: String(seed) })
  if (role) query.set('role', role)
  return origin.split(/[?#]/, 1)[0] + '?' + query.toString()
}

/** Accept exactly one decimal seed, so duplicate or conflicting links never start a run. */
export function parseChallenge(search: string): { seed: number } | null {
  const params = new URLSearchParams(search)
  const values = [...params.getAll('challenge'), ...params.getAll('seed')]
  if (values.length !== 1 || !/^[0-9]{1,6}$/.test(values[0])) return null
  const seed = Number(values[0])
  return valid(seed) ? { seed } : null
}

/** What a challenger reached: the numbers to beat, the start wallet and the route set (`city-<set>`) of the run. */
export interface Goal {
  metres: number
  ticks: number
  wallet: number
  set: number
}
/** A challenge link read from the page address. `run` is the packed recording, still unchecked (duel.ts `open`). */
export interface Challenge {
  seed: number
  role: Role
  goal?: Goal
  run?: string
}
/** Longest whole link in characters. Chat apps and browsers keep links of this length intact. */
export const linkMax = 2000
/** No actor moves faster than this (metres per second), so a larger target is not a real run. */
const topSpeed = 16
/** Longest run: 30 minutes at 60 Hz. */
const maxTicks = 108000
/** Largest start wallet a link may carry. */
export const maxWallet = 999999999

/** Whether these numbers can come from a real run. */
export const plausible = (g: Goal) =>
  [g.metres, g.ticks, g.wallet, g.set].every(Number.isSafeInteger) &&
  g.metres >= 1 &&
  g.ticks >= 1 &&
  g.ticks <= maxTicks &&
  g.metres <= (g.ticks / 60) * topSpeed + 1 &&
  g.wallet >= 0 &&
  g.wallet <= maxWallet &&
  g.set >= 1 &&
  g.set <= 99

/**
 * Link with the numbers to beat in plain sight and, last, the packed recording: a link cut short by an app loses the
 * recording first and stays a target challenge. Unlike seed-only links it may name a scripted seed, because the
 * goal and the recording carry everything the run needs.
 */
export function goalUrl(seed: number, role: Role, goal: Goal, run = '', origin = '') {
  const url = `${origin.split(/[?#]/, 1)[0]}?challenge=${seed}&role=${role}&goal=${goal.metres}.${goal.ticks}.${goal.wallet}.${goal.set}`
  return run ? url + '&run=' + run : url
}

/**
 * Read any challenge link. Untrusted: every field is checked, a bad recording leaves the target, a bad target leaves
 * the seed. `'bad'` is a duel link with nothing usable in it, null is a page address without a challenge.
 */
export function readChallenge(search: string): Challenge | 'bad' | null {
  const params = new URLSearchParams(search)
  const seedOnly = parseChallenge(search)
  const bare: Challenge | null = seedOnly && { seed: seedOnly.seed, role: params.get('role') === 'chaser' ? 'chaser' : 'runner' }
  if (!params.has('goal') && !params.has('run')) return bare
  /** The value of a parameter given exactly once and matching. */
  const one = (key: string, pattern: RegExp) => {
    const values = params.getAll(key)
    return values.length === 1 && pattern.test(values[0]) ? values[0] : undefined
  }
  const seed = Number(params.has('seed') ? NaN : one('challenge', /^[0-9]{1,6}$/))
  const role = one('role', /^(runner|chaser)$/) as Role | undefined
  const numbers = one('goal', /^[0-9]{1,5}\.[0-9]{1,6}\.[0-9]{1,9}\.[0-9]{1,2}$/)?.split('.').map(Number)
  const goal = numbers && { metres: numbers[0], ticks: numbers[1], wallet: numbers[2], set: numbers[3] }
  if (!(seed >= 1) || !role || !goal || !plausible(goal)) return bare ?? 'bad'
  const run = one('run', /^[A-Za-z0-9_-]+$/)
  return { seed, role, goal, ...(run && run.length <= linkMax ? { run } : {}) }
}

/** How a finished duel went. `margin` is in whole metres, positive when the challenge is beaten. */
export interface Verdict {
  outcome: 'win' | 'loss' | 'draw'
  margin: number
}
/** A runner beats the challenge by getting farther, a chaser by making the catch in fewer metres. */
export function verdict(goal: Goal, role: Role, winner: Role, metres: number): Verdict {
  const mine = Math.max(0, Math.floor(metres))
  let margin = role === 'runner' ? mine - goal.metres : goal.metres - mine
  // A chaser whose runner got away has not beaten anyone.
  if (role === 'chaser' && winner === 'runner') margin = Math.min(margin, 0)
  return { outcome: margin > 0 ? 'win' : margin < 0 ? 'loss' : 'draw', margin }
}
