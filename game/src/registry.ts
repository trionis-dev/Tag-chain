import type { Lang } from './strings'
import type { Role, Slot } from './types'
import type { City } from './city'
import type { CharacterLook, StreetLook } from './look'
/** Stable identifiers are persisted. */
export class Registry<T extends { id: string }> {
  private entries = new Map<string, T>()
  /** Add a definition. Throws on a duplicate id. */
  register(def: T) {
    if (this.entries.has(def.id)) throw Error(def.id)
    this.entries.set(def.id, def)
  }
  /** Look up a definition. Throws on an unknown id. */
  get(id: string) {
    const def = this.entries.get(id)
    if (!def) throw Error(id)
    return def
  }
  /** Definitions in registration order. */
  all() {
    return [...this.entries.values()]
  }
}
/** An omitted tint keeps the role's colours. */
export interface Cosmetic {
  id: string
  slot: Slot
  /** The role whose goals open it (goals.ts). Without one it is everybody's usual piece. */
  role?: Role
  tint?: number
  /** Second colour, at the hem: the piece runs from it up to `tint` (medium and max). */
  fade?: number
  animation?: 'flee-react' | 'win-dance'
}
/** Street art direction only. Courses do not depend on the theme, so recordings replay in any city. */
export interface MapTheme {
  id: string
  cityId: string
  /** City name shown in the menu, per language. */
  name: Record<Lang, string>
  palette: { sky: number; road: number; leaves: number }
  buildings: number[]
  props: ('flags' | 'trees' | 'lights')[]
  /** Optional photo look, downloaded only on the medium and high tiers. Lite always uses the fields above. */
  photo?: () => Promise<StreetLook>
  /** Streets of its own (every tier), downloaded with the first view of the city; `built` once they are here. */
  city?: () => Promise<City>
  built?: City
}
/** Shared world definitions for both graphics tiers. */
export interface Obstacle {
 id:string
 kind:'officer'|'pedestrian'|'cash'|'car'|'runner'|'power'|'scooter'|'works'
 color:number
 /** Rules 9 pickups (kind `power`): the role that takes it; the other role passes it. Never blocks anyone. */
 for?:Role
}
/** Primitive character design. */
export interface Character {
  id: Role
  jacket: number
  pants: number
  hat: number
  pixel: boolean
  /** Optional photo look, downloaded only on the medium and high tiers. */
  photo?: () => Promise<CharacterLook>
}
/** Where a piece of music plays: during a run, on the title menu, on the result screen. */
export type MusicUse = 'chase' | 'menu' | 'result'
/** Background music: a Standard MIDI File played by the built-in synth (src/audio). Listed in game/ASSETS.md. */
export interface Piece {
  id: string
  uses: MusicUse[]
  /** URL of the .mid file; fetched only when the piece is first cued after a tap. */
  file: string
  /**
   * Loop points in seconds on the piece's own timeline (after its tempo map, as the parser reports note times).
   * The piece plays from 0 to `end` once, then repeats [start, end). Without it the whole file loops at its end
   * of track. Notes still sounding at `end` are cut there, so nothing hangs over the seam.
   */
  loop?: { start: number; end: number }
}
