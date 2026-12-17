/**
 * Daily run (GP7): one seed per LOCAL calendar day, the same for every player that day, and a local streak. The date
 * is read here and in main only, never in the simulation; the run itself is a normal city-9 run on that seed.
 */
type Store = Pick<Storage, 'getItem' | 'setItem'>
/** Rollback switch: false hides the menu's daily button (nothing else reads it). */
export const dailyOn = true
/** localStorage key of the streak `{last, streak, best}` (local only, never sent). */
export const dailyKey = 'tag-chain.daily.v1'
const pad = (n: number) => String(n).padStart(2, '0')
/** Local calendar day `YYYY-MM-DD` of a moment, in the device's time zone. */
export const dayOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
/** Today's local day (the only clock read of the daily run). */
export const today = () => dayOf(new Date())
/** Pure: day -> seed in 100000..999999 (FNV-1a of the day text), never one of the scripted seeds 3, 5, 8, 27, 56. */
export function seedOf(day: string) {
  let h = 0x811c9dc5
  for (let i = 0; i < day.length; i++) h = Math.imul(h ^ day.charCodeAt(i), 0x01000193) >>> 0
  return 100000 + (h % 900000)
}
/** Calendar days from `a` to `b` (both `YYYY-MM-DD`), free of time zones and daylight saving; NaN on a bad day. */
function days(a: string, b: string) {
  const ms = (d: string) => (/^\d{4}-\d\d-\d\d$/.test(d) ? Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8)) : NaN)
  return Math.round((ms(b) - ms(a)) / 864e5)
}
/** Last local day a daily run finished, the current run up to it (one missed day forgiven), and the longest run. */
export interface Streak {
  last: string
  streak: number
  best: number
}
const none: Streak = { last: '', streak: 0, best: 0 }
const count = (n: unknown) => (Number.isSafeInteger(n) && (n as number) > 0 ? (n as number) : 0)
/** The stored streak; missing, corrupt or unreadable storage (private mode) reads as no streak. */
export function readDaily(storage: Pick<Storage, 'getItem'> | undefined): Streak {
  try {
    const s = JSON.parse(storage?.getItem(dailyKey) ?? 'null') as Partial<Streak> | null
    if (!s || typeof s !== 'object' || typeof s.last !== 'string') return none
    const streak = count(s.streak)
    return { last: s.last, streak, best: Math.max(count(s.best), streak) }
  } catch {
    return none
  }
}
/**
 * Pure: the streak after a daily run finished on `day`. The next day adds one, and so does a finish exactly two
 * calendar days later (one missed day is forgiven). The same day counts once, two or more missed days start again at
 * 1; a day before `last` (clock or time zone moved back) changes nothing. Best is kept.
 */
export function nextStreak(s: Streak, day: string): Streak {
  const d = days(s.last, day)
  if (d === 0 || d < 0) return s
  const streak = d === 1 || d === 2 ? s.streak + 1 : 1
  return { last: day, streak, best: Math.max(s.best, streak) }
}
/** The streak as shown on `day`: still alive today, yesterday or two days ago, else 0 (best stays). */
export function shownStreak(s: Streak, day: string) {
  const d = days(s.last, day)
  return { streak: d <= 2 ? s.streak : 0, best: s.best }
}
/** Record a finished daily run; storage failures are ignored (the run and the menu go on). */
export function markDaily(storage: Store | undefined, day: string): Streak {
  const s = nextStreak(readDaily(storage), day)
  try {
    storage?.setItem(dailyKey, JSON.stringify(s))
  } catch {}
  return s
}
