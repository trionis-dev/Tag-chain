// What a player types or pastes in the menu's challenge screen, read as an untrusted value. Pure and view-free.
import { challengeUrl, readChallenge, reserved, valid, type Challenge } from './challenge'
import type { Role } from './types'

/** Why an entry starts nothing: a key of `strings.dare.problems`. */
export type Problem = 'empty' | 'seed' | 'reserved' | 'link'

/** The query of the first challenge link in a text: a shared message carries words around its link. */
function query(text: string) {
  const link = text.match(/\?[^\s#]+/g)?.find((q) => /[?&](challenge|seed|goal|run)=/.test(q))
  // Punctuation of the sentence around the link. Neither a number nor a packed recording ends with it.
  return link?.replace(/[)\]>.,;:!?"'»”’]+$/, '')
}

/**
 * Read a seed (played as `role`) or a whole challenge link, alone or inside a message. A link is read by the same rules
 * as the page address (`readChallenge`), and its own role wins.
 */
export function readEntry(text: string, role: Role): Challenge | Problem {
  const entry = text.trim()
  if (!entry) return 'empty'
  const search = query(entry)
  if (search) {
    const link = readChallenge(search)
    if (link && link !== 'bad') return link
    const params = new URLSearchParams(search)
    return reserved.has(Number(params.get('challenge') ?? params.get('seed'))) ? 'reserved' : 'link'
  }
  // The menu and the shared message write a number as "№ 123".
  const number = entry.replace(/^[№#]\s*/, '')
  // Anything with a letter, a slash or the like was meant as a link; the rest was meant as a number.
  if (/[^\d\s.,+-]/.test(number)) return 'link'
  const seed = /^\d{1,6}$/.test(number) ? Number(number) : 0
  return valid(seed) ? { seed, role } : reserved.has(seed) ? 'reserved' : 'seed'
}

/** A seed that a link can name. `random` gives 0 up to, not including, 1. */
export function freshSeed(random: () => number): number {
  for (;;) {
    const seed = 1 + Math.floor(random() * 999999)
    if (valid(seed)) return seed
  }
}

/** The choices of the challenge screen: the side, and the new street that is both played and sent. */
export class Desk {
  /** The new street. */
  seed: number
  /** `random` gives 0 up to, not including, 1. */
  constructor(
    public role: Role,
    private random: () => number,
  ) {
    this.seed = freshSeed(random)
  }
  /** Another street, never the same one twice in a row. */
  another() {
    const old = this.seed
    while (this.seed === old) this.seed = freshSeed(this.random)
  }
  /** The run of the Play button: always the street of `link`. */
  run(): Challenge {
    return { seed: this.seed, role: this.role }
  }
  /** Its link on the site at address `page`. */
  link(page: string) {
    return challengeUrl(this.seed, this.role, page)
  }
}
