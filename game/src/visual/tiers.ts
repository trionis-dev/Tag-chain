import type { Tier } from '../look'

/**
 * Medium and max draw the MakeHuman runner and chaser in the game (when the photo street loaded); lite keeps its
 * own figures. Kept apart from hero.ts so the game decides this without loading the hero code.
 */
export function heroesFor(tier: Tier, photo: boolean) {
  return tier !== 'lite' && photo
}
