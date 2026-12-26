import type * as T from 'three'
import type { Tier } from './look'
import type { Lang } from './strings'
import type { Route, Section } from './routes'
import type { UV } from './skins/kit'
import type { facadeLook } from './visual/facade'
/** A real street of a city: a few sections of the route in a row are drawn as it. Visual only, like the whole city. */
export interface CityStreet {
  id: string
  name: Record<Lang, string>
  /** How many sections in a row are drawn as this street. */
  sections: number
  /** Stone setts underfoot (else asphalt). */
  setts?: boolean
  /** Tram rails and overhead wires. */
  tram?: boolean
  /** Small trees along the kerb. */
  green?: boolean
  /** Barely wider than the lanes: straight sections are drawn as a lane between house walls. */
  narrow?: boolean
  /** Panel houses instead of the old town's facades. */
  panel?: boolean
  /** Distance of the houses from the path centre on a straight street, left and right; absent: the usual line. */
  back?: readonly [number, number]
}
/** What a city may draw with: scenery.ts's own pieces, in the path frame (x across, y up, d along the route). */
export interface Dresser {
  lite: boolean
  max: boolean
  photo: boolean
  wall: T.Material
  paint: T.Material
  glow: T.Material
  pavement: T.Material
  /** The street's own road: asphalt, or setts. */
  ground: T.Material
  box(x: number, y: number, d: number, w: number, h: number, l: number, tint: number, tilt?: number): void
  rod(x: number, y: number, d: number, w: number, h: number, tint: number): void
  flat(mat: T.Material, l: number, r: number, d0: number, d1: number, y: number, tint: number, uv?: UV): void
  /** Four corners from bottom-left, anticlockwise as seen from the front: [x, y, d]. */
  quad(mat: T.Material, a: P3, b: P3, c: P3, d: P3, tint: number, uv?: UV): void
  tree(x: number, d: number, seed: number, scale: number): void
  /** House front at x (its side's sign), from d on; `shops`: with shop windows. */
  facade(x: number, d: number, span: number, h: number, j: number, shops?: boolean): void
  /** Lawn from |x| = a to b on side e. */
  lawn(e: number, a: number, b: number, d0: number, d1: number): void
  /** Shade of a house front of this height on the left. */
  shade(x: number, d: number, span: number, h: number): void
  /** From now on build along the tangent at d instead of round the bend; undefined: along the path again. */
  straight(d: number | undefined): void
}
/** A corner in the path frame: x across, y up, d along the route. */
export type P3 = readonly [number, number, number]
/**
 * A city that brings its own streets (loaded with the first run or menu drawn in it). Courses never depend on it: it
 * reads the route and changes the picture alone, so every recording replays in every city.
 */
export interface City {
  /** River locations dress the full section instead of adding details to a street. */
  river?: boolean
  /** Optional location-specific appearances, built by the lazy city module. */
  actor?: (role: import('./types').Role) => import('./look').Model
  threats?: typeof import('./crowd').crowd
  /** The same route with the look the city gives its sections (Lviv has no metro). */
  view(route: Route): Route
  /** Street of section i. */
  street(i: number): CityStreet
  /** Building line of section i on side e (-1 left): `line` or the street's own. */
  line(route: Route, i: number, e: number, line: number): number
  /** Whether the front j metres into section i on side e is left open for a landmark. */
  lot(route: Route, i: number, e: number, j: number): boolean
  /** A house of this city: style, cast and height of the block. */
  house(look: ReturnType<typeof facadeLook> | undefined, i: number, block: number, h: number): { look: ReturnType<typeof facadeLook> | undefined; h: number }
  /** Everything of a section that only this city has: rails, wires, landmarks, name plates. */
  dress(kit: Dresser, route: Route, s: Section, start: number): void
  /** What moves (trams) or needs a mesh of its own; made once per view. */
  live(scene: T.Scene, route: Route, tier: Tier): { update(z: number, time: number): void; dispose(): void; attach?(tiles: ReturnType<typeof import('./visual/tiles').streetTiles>): void }
}
