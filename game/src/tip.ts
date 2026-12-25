/** One piece of advice after a short run, from what the runner did in it. Loads with the result screen. */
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
/** Words of the advice: `touch` for a finger, `keys` for a keyboard where they differ. {n} is the number of knocks. */
export const tipWords: Record<Lang, Record<Tip, { touch: string; keys?: string }>> = {
  uk: {
    steer: { touch: 'Порада: свайпай убік, щоб оминати людей і машини', keys: 'Порада: стрілки ← → оминають людей і машини' },
    hits: { touch: 'Порада: зіткнення гальмують, їх було {n}. Міняй смугу раніше' },
    cash: { touch: 'Порада: забігай на пачки готівки, ними відкупишся' },
    dash: { touch: 'Порада: коли кільце зелене, свайп угору дає ривок', keys: 'Порада: коли кільце зелене, пробіл дає ривок' },
  },
  en: {
    steer: { touch: 'Tip: swipe sideways to get past people and cars', keys: 'Tip: the ← → keys take you past people and cars' },
    hits: { touch: 'Tip: {n} knocks slowed you down. Change lanes sooner' },
    cash: { touch: 'Tip: run over the cash bundles, they pay the bribe' },
    dash: { touch: 'Tip: when the ring is green, swipe up to sprint', keys: 'Tip: when the ring is green, Space sprints' },
  },
}
/** The advice in words. */
export function tipText(lang: Lang, t: Tip, hits: number, finger: boolean) {
  const w = tipWords[lang][t]
  return ((!finger && w.keys) || w.touch).replace('{n}', String(hits))
}
