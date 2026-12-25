/** What a player can go for: the clothes that goals open, and the one next thing. result.ts and wardrobe.ts put it into words. */
import { readDaily } from './daily'
import { readBest } from './feedback'
import type { Role } from './types'
import { wear } from './wear'
/** Missing cash (dollars) up to which a caught runner's next goal is the bribe itself: about three bundles. */
export const nearBribe = 300
/** What a finished run can be told to go for next: cash for the bribe, metres to the best, or a round distance. */
export type NextGoal = { kind: 'cash' | 'best' | 'mark'; n: number }
/**
 * The one goal the result screen names. `short`: cash a caught runner lacked for the bribe (0: none). `best`: the best
 * after this run, `beaten`: this run made it.
 */
export function nextGoal(metres: number, best: number, beaten: boolean, short = 0): NextGoal {
  if (short > 0 && short <= nearBribe) return { kind: 'cash', n: short }
  const m = Math.max(0, Math.floor(metres))
  if (!beaten && best > m) return { kind: 'best', n: best - m }
  const step = m < 1000 ? 250 : m < 5000 ? 500 : 1000
  return { kind: 'mark', n: (Math.floor(m / step) + 1) * step }
}
/** What a finished run came to, as far as goals ask. */
export interface Facts {
  role: Role
  /** The runner was caught by this role, or this role was caught. */
  winner: Role
  metres: number
  /** Bribes paid (runner) or taken (chaser). */
  bribes: number
  /** Close calls. */
  near: number
  /** Minutes of game time the run lasted. */
  minutes: number
  /** Days in a row of the daily run. */
  streak: number
  /** This run beat a friend's challenge. */
  beat: boolean
}
/** One goal of one run and the piece of clothing it opens. */
export interface Goal {
  id: string
  role: Role
  kind: 'metres' | 'minutes' | 'bribes' | 'near' | 'streak' | 'catch' | 'beat'
  n: number
  slot: 'outfit' | 'cap'
  /** Registry id of the piece (content.ts). */
  prize: string
}
/** Minutes free that open a piece of clothing on the way to the dawn (docs/dawn/README.md); the last one is the dawn itself. */
export const steps = [2, 5, 10, 15, 20, 30]
/** All goals, the easiest of each role first. The first of a role is within reach of a first evening. */
export const goals: Goal[] = [
  { id: 'run-500', role: 'runner', kind: 'metres', n: 500, slot: 'outfit', prize: 'green' },
  { id: 'near-8', role: 'runner', kind: 'near', n: 8, slot: 'cap', prize: 'sun' },
  { id: 'pay-2', role: 'runner', kind: 'bribes', n: 2, slot: 'outfit', prize: 'red' },
  { id: 'free-2', role: 'runner', kind: 'minutes', n: 2, slot: 'cap', prize: 'orange' },
  { id: 'run-1500', role: 'runner', kind: 'metres', n: 1500, slot: 'cap', prize: 'dark' },
  { id: 'daily-3', role: 'runner', kind: 'streak', n: 3, slot: 'outfit', prize: 'violet' },
  { id: 'free-5', role: 'runner', kind: 'minutes', n: 5, slot: 'outfit', prize: 'sea' },
  { id: 'run-4000', role: 'runner', kind: 'metres', n: 4000, slot: 'outfit', prize: 'black' },
  { id: 'free-10', role: 'runner', kind: 'minutes', n: 10, slot: 'cap', prize: 'snow' },
  { id: 'free-15', role: 'runner', kind: 'minutes', n: 15, slot: 'outfit', prize: 'wine' },
  { id: 'free-20', role: 'runner', kind: 'minutes', n: 20, slot: 'outfit', prize: 'cream' },
  { id: 'free-30', role: 'runner', kind: 'minutes', n: 30, slot: 'outfit', prize: 'dawn' },
  { id: 'catch-1', role: 'chaser', kind: 'catch', n: 1, slot: 'outfit', prize: 'night' },
  { id: 'take-3', role: 'chaser', kind: 'bribes', n: 3, slot: 'outfit', prize: 'sand' },
  { id: 'beat-1', role: 'chaser', kind: 'beat', n: 1, slot: 'outfit', prize: 'winter' },
]
/** Where the reached goals are kept: a list of ids. */
export const goalsKey = 'tag-chain.goals.v1'
type Store = Pick<Storage, 'getItem' | 'setItem'>
/** Ids of the reached goals. Distances and streaks from before there were goals count too. */
export function reached(storage: Pick<Storage, 'getItem'> | undefined): Set<string> {
  let list: unknown
  try {
    list = JSON.parse(storage?.getItem(goalsKey) ?? '[]')
  } catch {}
  const done = new Set(Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string') : [])
  for (const g of goals)
    if ((g.kind === 'metres' && readBest(storage, g.role) >= g.n) || (g.kind === 'streak' && readDaily(storage).best >= g.n)) done.add(g.id)
  return done
}
/** Whether a run reaches a goal. A won duel counts in either role; everything else only in the goal's own. */
export function meets(g: Goal, f: Facts) {
  if (g.kind === 'beat') return f.beat
  if (g.kind === 'streak') return f.streak >= g.n
  if (g.role !== f.role) return false
  if (g.kind === 'catch') return f.winner === 'chaser'
  return Math.floor(f[g.kind]) >= g.n
}
/** Note the goals a run reached and put on what they opened (the last piece of a slot stays on). Returns the new ones. */
export function collect(storage: Store | undefined, f: Facts, before: Set<string>): Goal[] {
  const fresh = goals.filter((g) => !before.has(g.id) && meets(g, f))
  if (!fresh.length) return fresh
  try {
    storage?.setItem(goalsKey, JSON.stringify([...before, ...fresh.map((g) => g.id)]))
  } catch {}
  for (const g of fresh) wear(storage, g.role, g.slot, g.prize)
  return fresh
}
/** The easiest goal of a role that is still open. */
export const openGoal = (role: Role, done: Set<string>) => goals.find((g) => g.role === role && !done.has(g.id))
