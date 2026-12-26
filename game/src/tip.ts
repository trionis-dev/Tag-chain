/** One piece of advice after a short run, from what the runner did in it. Loads with the result screen. */
import { duelWords } from './duel-strings'
import type { Lang } from './strings'

/** What a run is asked about. */
export interface Doings {
  /** Lane changes and dashes made. */
  moves: number
  /** Sprints among them. */
  dashes: number
  /** Knocks by people and cars. */
  hits: number
  /** Times cash came in. */
  cash: number
}
/** What the advice can be about, the plainest first. */
export type Tip = 'steer' | 'hits' | 'cash' | 'dash'
/** A run up to this many seconds gets advice; a longer one shows how far into the night it got. */
export const shortRun = 60
/** The one thing that would have helped most, or undefined after a run that did it all. */
export function tip(d: Doings): Tip | undefined {
  if (d.moves <= d.dashes) return 'steer'
  if (d.hits >= 2) return 'hits'
  if (!d.cash) return 'cash'
  if (!d.dashes) return 'dash'
}
/** Words of the advice, from the table of the result screen: `keys` for a keyboard where they differ from `touch`. */
export const tipWords: Record<Lang, Record<Tip, { touch: string; keys?: string }>> = { uk: duelWords('uk').tips, en: duelWords('en').tips }
/** The advice in words. */
export function tipText(lang: Lang, t: Tip, hits: number, finger: boolean) {
  const w = tipWords[lang][t]
  return ((!finger && w.keys) || w.touch).replace('{n}', String(hits))
}
