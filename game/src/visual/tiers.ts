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

/**
 * Detail on the open-air ground (visual/ground.ts), flat quads in one instanced mesh: no texture, one draw call. Counts
 * are per 108 m section, shares per candidate place. Lite draws none and keeps its plain floors.
 */
export interface GroundKit {
  id: Tier
  /** Manhole covers per section (street, turn, crossing; one in a courtyard if any). */
  manholes: number
  /** Share of kerb slots (every 18 m each side) with a drain grate. */
  grates: number
  /** Asphalt repair patches per section. */
  patches: number
  /** Long repair seams and cracks per section. */
  seams: number
  /** Oil stains per section (and the dark lane band before a stop line). */
  stains: number
  /** Worn, darker band along each kerb. */
  kerb: boolean
  /** Share of zebra bars with worn paint; tyre marks through a crossing's junction. */
  wear: number
  tyres: boolean
  /** Shallow puddles per section, dark by day, catching the lamp light after sunset. */
  puddles: number
}
const groundKits = new Registry<GroundKit>()
groundKits.register({ id: 'lite', manholes: 0, grates: 0, patches: 0, seams: 0, stains: 0, kerb: false, wear: 0, tyres: false, puddles: 0 })
groundKits.register({ id: 'medium', manholes: 3, grates: 0.5, patches: 4, seams: 0, stains: 0, kerb: true, wear: 0, tyres: false, puddles: 0 })
groundKits.register({ id: 'max', manholes: 4, grates: 0.75, patches: 8, seams: 8, stains: 6, kerb: true, wear: 0.6, tyres: true, puddles: 6 })
/** Ground detail of a tier; none without the photo street. */
export function groundKitFor(tier: Tier, photo: boolean) {
  return groundKits.get(photo ? tier : 'lite')
}
/** Whether a kit draws anything at all (lite: no mesh is made). */
export function groundDrawn(kit: GroundKit) {
  return kit.manholes + kit.grates + kit.patches + kit.seams + kit.stains + kit.wear + kit.puddles > 0 || kit.kerb || kit.tyres
}
