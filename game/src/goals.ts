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
/** One goal, of one run or (`sum`) of all runs together, and the piece of clothing it opens. */
export interface Goal {
  id: string
  role: Role
  kind: 'metres' | 'minutes' | 'bribes' | 'near' | 'streak' | 'catch' | 'beat'
  n: number
  /** Counted over all runs of the role: metres, bribes, close calls or catches (`Totals`). */
  sum?: boolean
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
  { id: 'near-15', role: 'runner', kind: 'near', n: 15, slot: 'cap', prize: 'cobalt' },
  { id: 'free-5', role: 'runner', kind: 'minutes', n: 5, slot: 'outfit', prize: 'sea' },
  { id: 'run-4000', role: 'runner', kind: 'metres', n: 4000, slot: 'outfit', prize: 'black' },
  { id: 'near-100', role: 'runner', kind: 'near', n: 100, sum: true, slot: 'cap', prize: 'mint' },
  { id: 'pay-20', role: 'runner', kind: 'bribes', n: 20, sum: true, slot: 'outfit', prize: 'denim' },
  { id: 'run-25k', role: 'runner', kind: 'metres', n: 25000, sum: true, slot: 'outfit', prize: 'rose' },
  { id: 'free-10', role: 'runner', kind: 'minutes', n: 10, slot: 'cap', prize: 'snow' },
  { id: 'free-15', role: 'runner', kind: 'minutes', n: 15, slot: 'outfit', prize: 'wine' },
  { id: 'free-20', role: 'runner', kind: 'minutes', n: 20, slot: 'outfit', prize: 'cream' },
  { id: 'free-30', role: 'runner', kind: 'minutes', n: 30, slot: 'outfit', prize: 'dawn' },
  { id: 'catch-1', role: 'chaser', kind: 'catch', n: 1, slot: 'outfit', prize: 'night' },
  { id: 'catch-5', role: 'chaser', kind: 'catch', n: 5, sum: true, slot: 'outfit', prize: 'forest' },
  { id: 'take-3', role: 'chaser', kind: 'bribes', n: 3, slot: 'outfit', prize: 'sand' },
  { id: 'chase-10k', role: 'chaser', kind: 'metres', n: 10000, sum: true, slot: 'outfit', prize: 'brick' },
  { id: 'catch-25', role: 'chaser', kind: 'catch', n: 25, sum: true, slot: 'outfit', prize: 'coal' },
  { id: 'take-30', role: 'chaser', kind: 'bribes', n: 30, sum: true, slot: 'outfit', prize: 'plum' },
  { id: 'beat-1', role: 'chaser', kind: 'beat', n: 1, slot: 'outfit', prize: 'winter' },
]
/** Where the reached goals are kept: a list of ids. */
export const goalsKey = 'tag-chain.goals.v1'
type Store = Pick<Storage, 'getItem' | 'setItem'>
/** What all runs of a role came to. Counted from the release that brought long goals; older runs left no such numbers. */
export type Totals = Record<'metres' | 'bribes' | 'near' | 'catch', number>
/** Where the totals are kept: `{runner: Totals, chaser: Totals}`. */
export const totalsKey = 'tag-chain.totals.v1'
/** The totals of both roles; anything missing or broken counts as zero. */
export function totals(storage: Pick<Storage, 'getItem'> | undefined): Record<Role, Totals> {
  let all: Partial<Record<Role, Partial<Totals>>> | null = null
  try {
    all = JSON.parse(storage?.getItem(totalsKey) ?? 'null')
  } catch {}
  const of = (role: Role) => {
    const n = (key: keyof Totals) => {
      const v = all?.[role]?.[key]
      return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0
    }
    return { metres: n('metres'), bribes: n('bribes'), near: n('near'), catch: n('catch') }
  }
  return { runner: of('runner'), chaser: of('chaser') }
}
/** How far a long goal is, up to its number. Undefined for a goal of one run. */
export const progress = (g: Goal, all: Record<Role, Totals>) => (g.sum ? Math.min(g.n, all[g.role][g.kind as keyof Totals]) : undefined)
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
/** Whether a run reaches a goal, `all` being the totals with it. A won duel counts in either role; everything else only in the goal's own. */
export function meets(g: Goal, f: Facts, all = totals(undefined)) {
  if (g.kind === 'beat') return f.beat
  if (g.kind === 'streak') return f.streak >= g.n
  if (g.role !== f.role) return false
  if (g.sum) return progress(g, all)! >= g.n
  if (g.kind === 'catch') return f.winner === 'chaser'
  return Math.floor(f[g.kind]) >= g.n
}
/** Add a run to the totals, note the goals it reached and put on what they opened (the last piece of a slot stays on). Returns the new ones. */
export function collect(storage: Store | undefined, f: Facts, before: Set<string>): Goal[] {
  const all = totals(storage),
    mine = all[f.role]
  mine.metres += Math.max(0, Math.floor(f.metres))
  mine.bribes += f.bribes
  mine.near += f.near
  if (f.role === 'chaser' && f.winner === 'chaser') mine.catch++
  try {
    storage?.setItem(totalsKey, JSON.stringify(all))
  } catch {}
  const fresh = goals.filter((g) => !before.has(g.id) && meets(g, f, all))
  if (!fresh.length) return fresh
  try {
    storage?.setItem(goalsKey, JSON.stringify([...before, ...fresh.map((g) => g.id)]))
  } catch {}
  for (const g of fresh) wear(storage, g.role, g.slot, g.prize)
  return fresh
}
/** The open goal of a role to name: a long one that is four fifths done, or else the easiest. */
export function openGoal(role: Role, done: Set<string>, all = totals(undefined)) {
  const open = goals.filter((g) => g.role === role && !done.has(g.id))
  return open.find((g) => (progress(g, all) ?? 0) >= 0.8 * g.n) ?? open[0]
}
