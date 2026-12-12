import type * as T from 'three'
import type { load } from './recordings'
import type { Actor, Item } from './simulation'
import type { MapTheme } from './registry'

/** Graphics tier. Lite is the flat look; medium and max draw photo looks when a theme provides one. */
export type Tier = 'lite' | 'medium' | 'max'
/** Resolved recording content: theme, equipment and character definition. */
export type Design = ReturnType<typeof load>
/** Animation states every character look supports. Flee-react and win-dance may fall back to run. */
export type Pose =
  | 'lean'
  | 'stumble'
  | 'fall'
  | 'rise'
  | 'stop'
  | 'caught'
  | 'run'
  | 'jump'
  | 'slide'
  | 'flee-react'
  | 'win-dance'

/** A character in the scene. Local -Z is forward. Slots are attachment points for cosmetics. */
export interface Model {
  root: T.Group
  slots: { head: T.Group; torso: T.Group; feet: T.Group[]; fx: T.Group }
  animate(pose: Pose, phase: number, t: number): void
  update(a: Actor, phase: number, blend: number, result?: string | null): void
}
/** A street built into one scene. Update receives the player distance, next item index, seconds and camera. */
export interface Street {
  update(z: number, next: number, time: number, camera: T.Camera): void
  dispose(): void
}
/** Downloaded art for a city. Build may set fog, lights, environment and tone mapping on its scene and renderer. */
export interface StreetLook {
  extras?: () => Promise<void>
  normal?: T.Texture
  tiles?: T.Texture
  asphalt?: T.Texture
  paving?: T.Texture
  facades?: T.Texture
  detail?: (name: string) => Promise<T.Texture>
  faces?: T.Texture
  cash?: T.Texture
  /** Fabric and pattern atlas of the officers and pedestrians (`cast`). */
  cast?: T.Texture
  build(scene: T.Scene, renderer: T.WebGLRenderer, theme: MapTheme, items: Item[], tier: Tier): Street
}
/** Downloaded art for a character role. */
export interface CharacterLook {
  build(parent: T.Object3D, design: Design, tier: Tier): Model
  dispose(): void
}
