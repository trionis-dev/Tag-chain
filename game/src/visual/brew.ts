// Coffee and whistle as the view reads them (docs/coffee-whistle), the same on every quality level.
import { config as c } from '../config'

/** Ticks of steam after a coffee; of the wave after a whistle and its last radius in metres; and when the runner is lit. */
export const steam = 50
export const wave = { ticks: 54, reach: 15 }
export const mark = { from: 14, to: 14 + 1.6 * c.hz }
/** How strongly the whistle lights the runner `since` ticks after it, 0 to 1. */
export const marked = (since: number) => Math.max(0, Math.min(1, (since - mark.from) / 6, (mark.to - since) / 24))
/** The wave's radius `since` ticks after the whistle: fast at first. */
export const spread = (since: number) => wave.reach * (1 - (1 - Math.min(1, since / wave.ticks)) ** 2)

/** Whether the runner's sprint burns the coffee: from the cup to the end of the first sprint after it. Call once per frame. */
export function warmth() {
  let cup = 0,
    warm = false,
    before = 0
  return (a: { perk?: number; dashT?: number }, tick: number) => {
    const left = a.dashT ?? 0
    if ((a.perk ?? 0) !== cup) warm = (cup = a.perk ?? 0) > 0 && cup <= tick
    else if (before && !left) warm = false
    before = left
    return warm && left > 0
  }
}
