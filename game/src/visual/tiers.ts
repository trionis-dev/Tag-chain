import type { Tier } from '../look'
import { Registry } from '../registry'

/**
 * Medium and max draw the MakeHuman runner and chaser in the game (when the photo street loaded); lite keeps its
 * own figures. Kept apart from hero.ts so the game decides this without loading the hero code.
 */
export function heroesFor(tier: Tier, photo: boolean) {
  return tier !== 'lite' && photo
}

/** Lighting needs both surface maps. A partial photo theme keeps its own street. */
export function streetFor(tier: Tier, photo?: import('../look').StreetLook) {
  return tier !== 'lite' && !!photo?.paving && !!photo.asphalt && !!photo.facades
}

/**
 * Depth pieces on the photo facades (visual/facade.ts), boxes in the scenery's prop pool: no draw call, no texture.
 * Shares are of buildings (one 12 m facade block). Lite draws none and keeps its own walls.
 */
export interface FacadeKit {
  id: Tier
  /** Cornice band at the top of the wall and a parapet of seeded height above it (the broken roofline). */
  roofline: boolean
  /** Share of buildings with a chimney or a roof box set back behind the parapet. */
  roof: number
  /** Share of buildings with a raised attic over the middle window column. */
  attic: number
  /** Share of buildings with a string course between the ground floor and the upper floors. */
  band: number
  /** Share of buildings with window sills on the first two upper floors (higher ones are mostly above the frame). */
  sills: number
  /** Share of buildings with one balcony (slab and railing) above head height. */
  balconies: number
  /** Share of buildings with an awning over one shop window of the ground floor. */
  awnings: number
}
const facadeKits = new Registry<FacadeKit>()
facadeKits.register({ id: 'lite', roofline: false, roof: 0, attic: 0, band: 0, sills: 0, balconies: 0, awnings: 0 })
facadeKits.register({ id: 'medium', roofline: true, roof: 0.5, attic: 0, band: 0, sills: 0, balconies: 0, awnings: 0 })
facadeKits.register({ id: 'max', roofline: true, roof: 0.35, attic: 0.12, band: 1, sills: 0.25, balconies: 0.55, awnings: 0.5 })
/** Facade depth pieces of a tier; none without the photo facades. */
export function facadeKitFor(tier: Tier, photo: boolean) {
  return facadeKits.get(photo ? tier : 'lite')
}
