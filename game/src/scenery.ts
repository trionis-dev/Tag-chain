import * as T from 'three'
import { frame, width } from './path'
import { length, Route, type Section } from './routes'
import { head, metroFloor, metroGround, places, stairs, steps, stepped, tail } from './places'
import type { Tier, StreetLook } from './look'
import { Mesher, type UV } from './skins/kit'
import { lampLens, nightWindows } from './visual/night'
import { ceilingGlow, concourseBay, concourseColumns, concourseFirst, exitLight, shopStart, shopUnit, stairWidth, stationEdge, trainPlan, undergroundFixtures, undergroundKinds, type Fixture } from './visual/underground'
import type { Look } from './visual/daytime'
import { facadeLook, facadePieces, highHaze } from './visual/facade'
import { facadeKitFor, groundDrawn, groundKitFor } from './visual/tiers'
import { groundDecals, groundMarks } from './visual/ground'
import { cullable } from './visual/cull'
type V = [number, number, number]
/** Order the lower corners as seen from the street. Increasing U then always points screen-right. */
export function shopWall(mesh: Mesher, a: V, b: V, height: number, reverse: boolean, uv: UV, tint: number) {
  const left = reverse ? b : a
  const right = reverse ? a : b
  mesh.quad(left, right, [right[0], right[1] + height, right[2]], [left[0], left[1] + height, left[2]], uv, tint)
}

/** Metres of a section behind the run camera's section that the camera still sees (it stands 5.7 m behind the player). */
export const unseen = 24
/**
 * Frame at the far mouth of a courtyard house's passage (medium and max): its half-width and the height of its lintel.
 * Wider than the outer lane with a parked car in it, higher than the run camera's eye.
 */
export const passage = { jamb: 3.75, lintel: 3.6 }
/** Half-width of the carriageway (street, turn, crossing): parked cars stand between it and the lanes. */
export const carriageway = 5.6
/** Pavement: kerb on the left (road side) and the near facades on the right. */
export const pavementKerb = -3
/** Pavement road lanes (visual traffic), left of the kerb, drawn by the crowd. */
export const pavementRoad = [-6.2, -10.8]
/** Cross roads of a crossing section (each car row and the van's stop) and a turn's van side street. */
export function crossRoads(s: Section) {
  // Rules 6: two carriageway items share one cross road (`road`); the near one stands for it.
  const roads = s.items.filter((a) => a.vehicle && (!a.flow || a.flow.dir === 1)).map((a) => a.road ?? a.z)
  if (s.van) roads.push(s.van.z)
  return roads.sort((a, b) => a - b)
}
/** Kerb lane of the parked cars (street and turn), either side of the lanes: the widest car (1.8 m) keeps its tyres 10 cm off the kerb at 5.6 m. */
export const kerbLane = 4.6
/** Whether the kerb slot j metres into section `index` on side e holds a parked car (otherwise a road sign). */
export function kerbParked(index: number, j: number, e: number) {
  return (index * 7 + j / 6 + (e + 1)) % 5 < 3
}
/** Paint of a lite parked car. */
function kerbTint(index: number, j: number, e: number) {
  return [0x8a2f2f, 0x2f4f7a, 0xbfbfbf, 0x2f2f33, 0x5a6a3a][(index + Math.floor(j / 18) + e + 2) % 5]
}
/** A parked car at the kerb: path x and distance, heading with the traffic of its side, seeded key and box tint. */
export type Kerb = { x: number; d: number; yaw: number; key: number; tint: number }
/**
 * Cars parked along the kerb of a street or turn section, nearest first (by distance along the path). Right-hand
 * traffic: on the right (x > 0) they face away from the camera (yaw 0, front towards -z), on the left towards it.
 * Lite draws them with its shared low-poly body, medium and max as fleet cars (both in the crowd). Keys are negative, so
 * they never share a roll with the cars that block.
 */
export function kerbCars(s: Section): Kerb[] {
  const cars: Kerb[] = []
  if (s.index < 0 || (s.type.id !== 'street' && s.type.id !== 'turn')) return cars
  const start = s.index * length
  for (let j = 6; j < length - 6; j += 18)
    for (const e of [-1, 1]) {
      const d = start + j
      if ((s.van && Math.abs(d - s.van.z) < 9) || !kerbParked(s.index, j, e)) continue
      cars.push({
        x: e * kerbLane,
        d,
        yaw: e > 0 ? 0 : Math.PI,
        key: -1 - (s.index * 64 + (j / 6) * 2 + (e > 0 ? 1 : 0)),
        tint: kerbTint(s.index, j, e),
      })
    }
  return cars
}
/** Half-width of a cross road along the path. */
export const crossHalf = 4
/** Length of a zebra along the street, and the gap between it and the cross road. */
export const zebraLength = 3.5
const zebraGap = 0.8
/**
 * Zebra bars of a crossing at cross road zc as [x0, x1, z0, z1]: two sets on the runner's own street (before and
 * after the cross road). Each bar is long along the street and narrow across it, like a real zebra.
 */
export function zebraBars(zc: number) {
  const bars: [number, number, number, number][] = []
  for (const e of [-1, 1]) {
    const near = zc + e * (crossHalf + zebraGap),
      far = zc + e * (crossHalf + zebraGap + zebraLength)
    for (let x = 0.6 - carriageway; x + 0.5 <= carriageway - 0.5; x += 1) bars.push([x, x + 0.5, Math.min(near, far), Math.max(near, far)])
  }
  return bars
}
/**
 * Route sections as places: each type has its own cross-section, ground height, walls, ceiling and landmark,
 * built in a local path frame and rebuilt only when the section window changes. Lite draws the same shapes
 * with flat colours and fewer props.
 */
export function scenery(scene: T.Scene, route: Route, tier: Tier, photo?: StreetLook) {
  scene.add(new T.HemisphereLight(0xfffaff, 0xe5dbc6, photo ? 1.45 : 0.35))
  const max = tier === 'max',
    lite = !photo,
    kit = facadeKitFor(tier, !!photo)
  const group = new T.Group()
  scene.add(group)
  const material = (map?: T.Texture) =>
    new T.MeshBasicMaterial({ map: map ?? null, vertexColors: true, side: T.DoubleSide, toneMapped: false })
  const surface = (map?: T.Texture, normal?: T.Texture) =>
    max && normal
      ? new T.MeshPhongMaterial({
          map,
          normalMap: normal,
          normalScale: new T.Vector2(0.27, 0.27),
          vertexColors: true,
          side: T.DoubleSide,
        })
      : material(map)
  const road = surface(photo?.asphalt, photo?.normal),
    wall = material(photo?.facades),
    paint = material()
  // Photo facades keep their texture into the distance: the haze takes at most half of a wall, so far walls stay
  // buildings in front of the sharp skyline painting instead of fading into blank pale slabs.
  // After sunset their windows light up (visual/night.ts): the facades sheet on the street, the panel cell in the yard.
  const haze = (m: T.Material, windows: 'street' | 'court') => {
    m.customProgramCacheKey = () => 'facade-haze-' + windows
    m.onBeforeCompile = (s) => {
      nightWindows(s, windows)
      s.fragmentShader = s.fragmentShader.replace(
        '#include <fog_fragment>',
        '#ifdef USE_FOG\n gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,.5*smoothstep(fogNear,fogFar,vFogDepth));\n#endif',
      )
    }
  }
  if (photo) haze(wall, 'street')
  const pavement = surface(photo?.paving, photo?.tiles)
  // Lit flat colours for walls and props that should darken with the place's light (tunnel, courtyard).
  const shade = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  const specials = new Map<string, T.MeshBasicMaterial>()
  const props = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshLambertMaterial(), 900)
  // Tunnel tubes stay bright when the tiles light the underpass (medium and max); lite draws them in paint.
  const glow = lite ? paint : material()
  // Medium and max: the lamps keep half their light through the fog, so the far end of a hall is a rhythm of lamps
  // receding into the dark instead of a grey wall (glow is only used underground).
  if (!lite) {
    glow.customProgramCacheKey = () => 'lamp-fog'
    glow.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <fog_fragment>',
        '#ifdef USE_FOG\n gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,.5*smoothstep(fogNear,fogFar,vFogDepth));\n#endif',
      )
    }
  }
  /**
   * Medium and max: daylight through the way out of an underground place, a card just past the top of the stairs (or
   * the metro escalator up), coloured by the time of day and faded out before the runner's eye reaches the street
   * (`exits`, `exitLight`). Unlit, no fog: the bright opening, not a grey slab.
   */
  const daylight = lite
    ? undefined
    : new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, forceSinglePass: true, toneMapped: false, fog: false, transparent: true, depthWrite: false })
  props.frustumCulled = false
  scene.add(props)
  // Medium and max: round poles and bollards, and tree crowns, in place of boxes (lite keeps its boxes).
  const rods = lite ? undefined : new T.InstancedMesh(rodGeometry(), new T.MeshLambertMaterial(), 1100)
  const crowns = lite ? undefined : new T.InstancedMesh(crownGeometry(), new T.MeshLambertMaterial({ vertexColors: true }), 900)
  for (const m of [rods, crowns])
    if (m) {
      m.frustumCulled = false
      m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(m.count * 3), 3)
      m.count = 0
      scene.add(m)
    }
  for (const m of [props, rods, crowns]) if (m) cullable([m])
  // Medium and max: marks on the open-air ground (visual/ground.ts), one instanced mesh; lite makes none.
  const groundKit = groundKitFor(tier, !!photo),
    marks = groundDrawn(groundKit) ? groundDecals() : undefined
  if (marks) scene.add(marks.mesh)
  const dummy = new T.Object3D(),
    color = new T.Color()
  let tiles: ReturnType<typeof import('./visual/tiles').streetTiles> | undefined
  function illuminate(cache: NonNullable<typeof tiles>) {
    tiles = cache
    // Medium and max: lamp lenses among the props glow after sunset (set on rods too; measured: no program added).
    for (const m of [props.material, rods?.material]) if (m) lampLens(m)
    // Facade pieces keep up with their half-hazed photo wall (tiers with a facade kit only; lite is untouched).
    if (kit.roofline) highHaze(props.material)
    tiles.attach(road, 'road')
    tiles.attach(pavement, 'paving')
    tiles.attach(wall, 'wall')
    // Places other than the street (courtyard, park, underpass), kerbs and markings, lit boxes and walls.
    tiles.attach(paint, 'place')
    tiles.attach(shade, 'actor')
    tiles.attach(props.material, 'actor')
    for (const [detail, mat] of specials) tiles.attach(mat, detail === 'shops' ? 'wall' : 'place')
    key = ''
  }
  /** A route sheet (tunnel-lit like the place that uses it), created and downloaded the first time it is needed. */
  function sheetOf(detail: string) {
    if (!photo?.detail) return undefined
    if (!specials.has(detail)) {
      const mat = material()
      // The courtyard sheet is mostly house walls: they keep their photo into the distance like the street's facades,
      // so the far end of the yard is houses and not a white wall of fog.
      if (detail === 'courtyard') haze(mat, 'court')
      tiles?.attach(mat, detail === 'shops' ? 'wall' : 'place')
      specials.set(detail, mat)
      photo
        .detail(detail)
        .then((tex) => {
          // Park and courtyard floors are seen at a grazing angle: filter them like the street's asphalt (light.ts).
          // So are the floors and ceilings underground (underpass sheet): at anisotropy 1 they smeared into streaks.
          if (detail === 'park' || detail === 'courtyard' || detail === 'underpass') tex.anisotropy = 4
          mat.map = tex
          mat.needsUpdate = true
        })
        .catch(() => {})
    }
    return specials.get(detail)
  }
  /** Shop fronts that glow by themselves in the arcade: the shops sheet on an unlit material outside the tiles. */
  let litShops: T.MeshBasicMaterial | undefined
  function shopsLit() {
    if (!photo?.detail) return undefined
    if (!litShops) {
      const mat = (litShops = material())
      photo
        .detail('shops')
        .then((tex) => {
          mat.map = tex
          mat.needsUpdate = true
        })
        .catch(() => {})
    }
    return litShops
  }
  /**
   * Loading screen (render.ts prepare): every route sheet with its map in place before the run, so no sheet is
   * downloaded, decoded or uploaded, and no sheet material recompiled, when its place first comes into view.
   */
  async function prepare() {
    if (!photo?.detail) return []
    const names = ['shops', 'courtyard', 'park', 'underpass']
    const mats = [...names.map((n) => sheetOf(n)!), shopsLit()!]
    await Promise.all(names.map((n) => photo.detail!(n)))
    // The sheets' own `then` (registered first) has set each map by now. The underground lamps and the daylight of
    // the ways out have programs of their own: compiled here too, never when a hall first comes into view.
    return [...mats.filter((m) => m.map), ...(daylight ? [glow, daylight] : [])]
  }
  const sky = new T.Color()
  /** Medium and max, every frame: opacity and colour of the daylight cards for the runner at z (look null: none). */
  function exits(z: number, look: Look | null) {
    if (!daylight) return
    const i = Math.max(0, Math.floor(z / length)),
      o = look ? exitLight(route.typeAt(i).id, z - i * length) : 0
    daylight.visible = o > 0.004
    daylight.opacity = o
    if (!look || !daylight.visible) return
    // Bright warm by day, the dusk sky at dusk, dark blue after sunset with a little warm lamp light in it.
    const g = 1 + 1.1 * look.glow
    sky.copy(look.sky)
    daylight.color.setRGB(
      Math.min(1, sky.r * g + 0.05 * look.lamp),
      Math.min(1, 0.95 * sky.g * g + 0.035 * look.lamp),
      Math.min(1, 0.84 * sky.b * g + 0.02 * look.lamp),
    )
  }
  let key = ''
  function rebuild(z: number) {
    const center = Math.floor(Math.max(0, z) / length),
      path = frame(route, z)
    // Use the active bend index, not continuous camera motion, as the geometry cache key.
    const signature =
      center +
      ':' +
      route.slots
        .filter((s) => s.turn && Math.abs(z - (s.index + 0.5) * length) < length)
        .map((s) => s.index)
        .join()
    if (key === signature) return
    key = signature
    for (const node of group.children) if (node instanceof T.Mesh) node.geometry.dispose()
    group.clear()
    props.count = 0
    if (rods) rods.count = 0
    if (crowns) crowns.count = 0
    marks?.clear()
    const point = (x: number, y: number, d: number): V => {
      const p = path(x, d)
      return [p.x, y, p.z]
    }
    /** One instance of `into` (default the box props), centred at (x, y, d), rolled by `tilt` about the path. */
    function box(x: number, y: number, d: number, w: number, h: number, l: number, tint: number, tilt = 0, into: T.InstancedMesh = props) {
      if (into.count >= into.instanceMatrix.count) return
      const p = path(x, d)
      dummy.position.set(p.x, y, p.z)
      dummy.rotation.set(0, p.yaw, tilt)
      dummy.scale.set(w, h, l)
      dummy.updateMatrix()
      into.setMatrixAt(into.count, dummy.matrix)
      into.setColorAt(into.count++, color.setHex(tint))
    }
    /**
     * Medium and max tree (see `treeParts`): a tapering trunk leaning a little, two limbs, and a crown of leafy
     * clumps, darker underneath; size, lean, tint and clump layout come from the seed, so no two trees in a row match.
     */
    function tree(x: number, d: number, seed: number, scale = 1) {
      for (const p of treeParts(seed, scale)) {
        if (p.crown) box(x + p.x, p.y, d + p.d, p.w, p.h, p.l, p.tint, p.tilt, crowns)
        else box(x + p.x, p.y, d + p.d, p.w, p.h, p.w, p.tint, p.tilt, rods)
      }
    }
    /** Upright round piece (pole, bollard, trunk): a box on lite. */
    const rod = (x: number, y: number, d: number, w: number, h: number, tint: number) => box(x, y, d, w, h, w, tint, 0, rods)
    /** Street lamp at x on a pavement at height y: round pole, a dark head reaching towards the road, warm lens. */
    function lamp(x: number, y: number, d: number, toward: number) {
      tiles?.streetLamp(x + toward * 0.82, d)
      rod(x, y + 2.4, d, 0.13, 4.8, 0x3d4247)
      box(x + toward * 0.6, y + 4.76, d, 1.1, 0.1, 0.26, 0x2c3035)
      box(x + toward * 0.82, y + 4.7, d, 0.56, 0.02, 0.2, 0xffedb5)
    }
    const surfaces = new Map<T.Material, Mesher>()
    function mesh(mat: T.Material) {
      if (!surfaces.has(mat)) surfaces.set(mat, new Mesher())
      return surfaces.get(mat)!
    }
    /** Horizontal piece between two path distances, from x = l to x = r at height y (y1 at the far end). */
    const flat = (mat: T.Material, l: number, r: number, d0: number, d1: number, y: number, tint: number, uv: UV = [0, 0, 1, 1], y1 = y) =>
      mesh(mat).quad(point(l, y, d0), point(r, y, d0), point(r, y1, d1), point(l, y1, d1), uv, tint)
    /** Vertical piece along the path at x, from d0 to d1 and y0 to y1. */
    const side = (mat: T.Material, x: number, d0: number, d1: number, y0: number, y1: number, tint: number, uv: UV = [0, 0, 1, 1]) =>
      mesh(mat).quad(point(x, y0, d0), point(x, y0, d1), point(x, y1, d1), point(x, y1, d0), uv, tint)
    /** Vertical piece across the path at distance d, from x = l to x = r. */
    const across = (mat: T.Material, l: number, r: number, d: number, y0: number, y1: number, tint: number, uv: UV = [0, 0, 1, 1]) =>
      mesh(mat).quad(point(l, y0, d), point(r, y0, d), point(r, y1, d), point(l, y1, d), uv, tint)
    const cell = (n: number, rx = 1, ry = 1): UV => {
      const u = (n % 4) / 4 + 0.004,
        v = 1 - (Math.floor(n / 4) + 1) / 4 + 0.004
      return [u, v, u + 0.242 * rx, v + 0.242 * ry]
    }
    /**
     * Ground of one sheet cell from x = l to r and d0 to d1 at height y, in squares of about `size` metres so the
     * cell keeps its proportions (one stretched quad smears it). Every other square is mirrored, so the edges between
     * squares continue the picture instead of showing a seam. The piece may slope: y1 is its height at d1 (an
     * escalator) and yr its height at r (a vault's side); both default to y (a level floor or ceiling); l = r with
     * yr above y makes a wall. n is a cell or any rectangle of the sheet. `turn` lays the picture with its width along
     * the path (a wall stands upright; escalator grooves run with the travel). `scatter` mirrors each square by a hash
     * of where it lies instead of every other one, so one mark in the picture does not repeat as a stamp (the seams
     * then fall on the slab joints of the stone cell).
     */
    function tiled(mat: T.Material, l: number, r: number, d0: number, d1: number, y: number, size: number, n: number | UV, tint = 0xffffff, y1 = y, yr = y,
      { turn = false, scatter = false, lit = undefined as ((x: number, d: number) => number) | undefined } = {}) {
      const nx = Math.max(1, Math.round(Math.hypot(r - l, yr - y) / size)),
        nd = Math.max(1, Math.round(Math.hypot(d1 - d0, y1 - y) / size)),
        [u0, v0, u1, v1] = typeof n === 'number' ? cell(n) : n
      const at = (i: number, k: number): V =>
        point(l + ((r - l) * i) / nx, y + ((yr - y) * i) / nx + ((y1 - y) * k) / nd, d0 + ((d1 - d0) * k) / nd)
      // Brightness at a corner from the fixtures over it (`lit`, local x and path distance), else 1.
      const shine = (i: number, k: number) => (lit ? lit(l + ((r - l) * i) / nx, d0 + ((d1 - d0) * k) / nd) : 1)
      for (let i = 0; i < nx; i++)
        for (let k = 0; k < nd; k++) {
          // Mirror across (a) and along (b) the square's picture: alternating, or (scatter) alternating from a phase
          // hashed per row and per column, so the pattern does not repeat as a stamp and two neighbours always meet
          // mirrored: the picture runs on over every edge, never a light edge against a dark one (a square seam).
          const row = Math.floor((d0 + ((d1 - d0) * (k + 0.5)) / nd) / size),
            hr = scatter ? Math.imul(row * 68917 + 12345, 0x2c1b3c6d) >>> 0 : 0,
            hc = scatter ? Math.imul(Math.round((l + ((r - l) * (i + 0.5)) / nx) * 2) * 92821 + 777, 0x2c1b3c6d) >>> 0 : 0,
            a = scatter ? (i + ((hr >>> 9) & 1)) % 2 : turn ? k % 2 : i % 2,
            b = scatter ? (row + ((hc >>> 9) & 1)) % 2 : turn ? i % 2 : k % 2,
            uv: UV = [a ? u1 : u0, b ? v1 : v0, a ? u0 : u1, b ? v0 : v1]
          if (turn) mesh(mat).quad(at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k), uv, tint, lit && [shine(i, k), shine(i, k + 1), shine(i + 1, k + 1), shine(i + 1, k)])
          else mesh(mat).quad(at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1), uv, tint, lit && [shine(i, k), shine(i + 1, k), shine(i + 1, k + 1), shine(i, k + 1)])
        }
    }
    /**
     * Underground floors and ceilings (underpass sheet, medium and max) in mirrored squares of this size: stone slabs
     * (cell 1) underfoot, tiled panels (cell 0) overhead. One cell per 3 m piece across the whole bore smeared.
     */
    const slab = 1.5,
      stone = 1,
      panel = 0,
      /** Stair and escalator treads: squares of one tread's depth (0.8 m), stone on stairs, grooved metal (a patch of
       * the shutter cell, its slats along the travel) on escalators. One stairs photo per tread smeared. */
      tread = stairs / steps,
      groove: UV = [0.5375, 0.5375, 0.7125, 0.675],
      /** Stone floors: slabs mirrored by place, not every other one (see `tiled`). */
      scattered = { scatter: true }
    /** Medium and max: the daylight card across the way out at d, `half` wide, from y0 to y1 (see `exits`). */
    function exitCard(d: number, half: number, y0: number, y1: number) {
      if (!daylight) return
      const m = mesh(daylight),
        mid = 1.6
      m.quad(point(-half, y0, d), point(half, y0, d), point(half, mid, d), point(-half, mid, d), [0, 0, 1, 1])
      m.quad(point(-half, mid, d), point(half, mid, d), point(half, y1, d), point(-half, y1, d), [0, 0, 1, 1], 0xffffff, [1, 1, 0.8, 0.8])
    }
    /**
     * Medium and max dressing of the two flights of an underground place (stairwell half-width sw, hall floor at
     * `floor`): stairwell walls in the hall's own tiles (sheet cell n) instead of plain grey, a handrail along each
     * wall 0.9 m over the nosings, a lamp at each side of the top of the way out (lens glows after sunset) and the
     * daylight card past it. Lite keeps its plain stairwell. Outside the lanes: everything stands at the walls.
     */
    function stairwell(start: number, sw: number, floor: number, sheet: T.Material, n: number, tint: number) {
      for (const e of [-1, 1]) {
        for (const a of [0, length - stairs]) {
          tiled(sheet, e * sw, e * sw, start + a, start + a + stairs, floor, 2, n, tint, floor, 0.9, { turn: true })
          const down = a === 0,
            x = e * (sw - 0.08),
            y0 = (down ? 0 : floor) + 0.9,
            y1 = (down ? floor : 0) + 0.9,
            d0 = start + a,
            d1 = start + a + stairs
          mesh(paint).quad(point(x - 0.03, y0, d0), point(x + 0.03, y0, d0), point(x + 0.03, y1, d1), point(x - 0.03, y1, d1), [0, 0, 1, 1], 0x2a2d33)
          mesh(paint).quad(point(x - e * 0.03, y0 - 0.06, d0), point(x - e * 0.03, y1 - 0.06, d1), point(x - e * 0.03, y1, d1), point(x - e * 0.03, y0, d0), [0, 0, 1, 1], 0x3a3e46)
        }
        const top = start + length - 0.5
        rod(e * (sw + 0.35), 1.65, top, 0.09, 3.0, 0x3d4247)
        box(e * (sw + 0.17), 3.12, top, 0.46, 0.08, 0.22, 0x2c3035)
        box(e * (sw + 0.05), 3.07, top, 0.3, 0.02, 0.18, 0xffedb5)
      }
      exitCard(start + length + 0.4, sw + 4.5, -0.4, 7)
    }
    /** A 12 m block of facades at x, floors of 4 m up to height h; ground floor from the shops sheet if asked. */
    function facade(x: number, d: number, span: number, h: number, j: number, shops = false) {
      tiles?.roof(x, d, span, h)
      const s = Math.sign(x)
      // Photo looks: a seeded atlas style and colour cast per building (12 m block), so neighbours differ.
      const look = photo ? facadeLook(route.seed, Math.floor(d / 12), x) : undefined
      const u = look ? look.u0 : (j % 24) / 48,
        v = look ? look.v : j % 36 === 0 ? 0.125 : 0.5625,
        w = (0.5 * span) / 12
      const tint = look ? look.cast : [0xf8c389, 0xa6c8c0, 0xcc9b83][Math.floor(j / 12) % 3]
      // Depth pieces (tier kit) on the wall plane, out of the lanes; none on blocks the run camera has already passed.
      // They follow the wall quad itself (a straight chord, also through a bend), not the curved path.
      if (look && d + span > center * length - unseen) {
        const a = path(x, s > 0 ? d + span : d),
          b = path(x, s > 0 ? d : d + span),
          ux = (b.x - a.x) / span,
          uz = (b.z - a.z) / span,
          yaw = Math.atan2(s * ux, s * uz)
        for (const p of facadePieces(kit, look, span, h, !shops)) {
          // From the u0 end along the wall, then out towards the street (the wall's own normal).
          dummy.position.set(a.x + ux * p.o - uz * p.out, p.y, a.z + uz * p.o + ux * p.out)
          dummy.rotation.set(0, yaw, s * p.tilt)
          dummy.scale.set(p.depth, p.h, p.l)
          dummy.updateMatrix()
          if (props.count >= props.instanceMatrix.count) break
          props.setMatrixAt(props.count, dummy.matrix)
          props.setColorAt(props.count++, color.setHex(p.tint))
        }
      }
      for (let y = 4; y < h; y += 4)
        shopWall(mesh(wall), point(x, y, d), point(x, y, d + span), 4, s > 0, [u, v + 0.19, u + w, v + 0.34], tint)
      const shop = shops && specials.get('shops')
      shopWall(mesh(shop || wall), point(x, 0, d), point(x, 0, d + span), 4, s > 0,
        shop && photo ? [0.002, 0.503, 0.248, 0.747] : [u, v, u + w, v + 0.187], tint)
      if (lite) for (let y = 6; y < h; y += 8) side(paint, x - s * 0.02, d + 2, d + span - 2, y, y + 1.4, 0x496782)
    }
    /** Facades of a side street, perpendicular to the path, from x0 outwards on one side. */
    function sideStreet(s: number, zc: number, x0: number) {
      const far = 34
      flat(road, s * x0, s * far, zc - crossHalf, zc + crossHalf, 0.004, photo ? 0xd8d8d8 : 0x48515e, [0, 0, 4, 1])
      for (const e of [-1, 1]) {
        const d = zc + e * (crossHalf + 0.6)
        flat(pavement, s * x0, s * far, d - 0.6 * e, d + 2.6 * e, 0.15, photo ? 0xe0ded8 : 0xcac6b9)
        for (let x = x0 + 2.9; x < far; x += 12) {
          const h = 12 + ((x | 0) % 3) * 4
          const tint = photo ? 0xffffff : [0xf2b27e, 0x9cc0b8, 0xd8a28a][Math.floor(x / 12) % 3]
          for (let y = 0; y < h; y += 4)
            shopWall(mesh(wall), point(s * x, y, d + 2.6 * e), point(s * (x + 12), y, d + 2.6 * e), 4, s !== e,
              [0, 0.5625 + (y ? 0.19 : 0), 0.5, 0.5625 + (y ? 0.34 : 0.187)], tint)
        }
      }
      // Centre line of the side road.
      for (let x = x0 + 1; x < far; x += 4) flat(paint, s * x, s * (x + 2), zc - 0.07, zc + 0.07, 0.03, 0xf4eee2)
    }
    /**
     * Medium and max park beside the alley on side e (park sheet): lawn in squares (fine near the alley, rough grass
     * further out), flower beds with a kerbstone rim, a clipped hedge line, three rows of seeded trees and the tall
     * hedge at the back.
     */
    function parkSide(e: number, start: number, sheet: T.Material) {
      // A park behind the run camera (it never turns) is built only where the camera still sees it, its last metres.
      const from = start < center * length ? length - unseen : 0
      tiled(sheet, e * 5.72, e * 12.6, start + from, start + length, 0.01, 2.3, 2)
      tiled(sheet, e * 12.6, e * 32, start + from, start + length, 0.01, 4.9, 3)
      for (let j = from; j < length; j += 24) {
        // Flower bed between the lamps and benches, a little above the lawn, rimmed with kerbstones.
        const d0 = start + j + 16,
          d1 = d0 + 6
        tiled(sheet, e * 6.4, e * 7.8, d0, d1, 0.14, 1.4, 4)
        for (const x of [6.4, 7.8]) side(sheet, e * x, d0, d1, 0, 0.14, 0xd8d2c8, cell(12, 1, 0.3))
        for (const d of [d0, d1]) across(sheet, e * 6.4, e * 7.8, d, 0, 0.14, 0xd8d2c8, cell(12, 1, 0.3))
      }
      for (let j = from; j < length; j += 12) {
        // Clipped hedge, 12 m pieces with a 2 m gap: top and the face towards the alley (the back is never seen).
        const d0 = start + j + 1,
          d1 = d0 + 10
        flat(sheet, e * 13.3, e * 14.1, d0, d1, 1.0, 0xe4eedc, cell(9, 1, 0.25))
        for (let k = 0; k < 4; k++) side(sheet, e * 13.3, d0 + k * 2.5, d0 + k * 2.5 + 2.5, 0, 1.0, 0xffffff, cell(9, 1, 0.4))
        for (const d of [d0, d1]) across(sheet, e * 13.3, e * 14.1, d, 0, 1.0, 0xd8e4d0, cell(9, 0.3, 0.4))
        tiles?.across(e * 13.3, e * 14.1, d0, 1)
      }
      for (let j = from; j < length; j += 12) {
        const n = (start / length) * 61 + j * 5 + (e + 1) * 3
        for (const [r, x] of [8, 17, 24].entries()) {
          // The outer row is half as dense: further away, mostly in the haze.
          if (r === 2 && j % 24) continue
          const d = start + j + (r % 2) * 6 + 3 + (r === 2 ? (n % 3) - 1 : 0)
          const k = n + r * 17
          tiles?.canopy(e * x, d, 4.4, 1.8)
          tree(e * (x + (r ? (k % 5) * 0.4 - 0.8 : 0)), d, k, r === 0 ? 1.05 : 0.85 + (k % 4) * 0.1)
        }
      }
      // Tall hedge along the back, in 3 m pieces of the hedge cell.
      for (let j = from; j < length; j += 3) side(sheet, e * 32, start + j, start + j + 3, 0, 3, 0xffffff, cell(9))
    }
    /** Traffic light pole with a dark head and a blue crossing sign (lights themselves are drawn live by the crowd). */
    function signal(x: number, d: number) {
      if (lite) {
        box(x, 1.6, d, 0.13, 3.2, 0.13, 0x30343c)
        box(x, 3.0, d, 0.32, 0.9, 0.3, 0x1b1d22)
        box(x, 2.15, d - 0.08, 0.6, 0.6, 0.05, 0x1f5fbf)
        box(x, 2.15, d - 0.11, 0.3, 0.3, 0.02, 0xf4f4f4)
        return
      }
      // Round pole, a slim lamp head with a sun visor, and a plain blue crossing sign with
      // a white rim and a white field (no symbol, no text).
      rod(x, 1.75, d, 0.11, 3.5, 0x3a3f45)
      box(x, 3.05, d - 0.045, 0.26, 0.8, 0.22, 0x1b1d22)
      box(x, 3.49, d - 0.16, 0.28, 0.03, 0.14, 0x1b1d22)
      box(x, 2.2, d - 0.08, 0.52, 0.52, 0.03, 0xf4f4f4)
      box(x, 2.2, d - 0.1, 0.46, 0.46, 0.02, 0x1f5fbf)
      box(x, 2.18, d - 0.115, 0.22, 0.24, 0.01, 0xf4f4f4)
    }
    /** A standing fixture of an underground hall (see `undergroundFixtures`), at the section start. */
    function fixture(f: Fixture, start: number, floor: number) {
      const d = start + f.d,
        e = Math.sign(f.x)
      if (f.kind === 'column') {
        const concourse = f.w > 0.5
        box(f.x, floor + f.h / 2, d, f.w, f.h, f.l, concourse ? 0xe9e1d1 : 0xe2ded6)
        box(f.x, floor + 0.15, d, f.w + 0.16, 0.3, f.l + 0.16, concourse ? 0x4a4640 : 0x3a3c42)
        if (concourse) box(f.x, floor + f.h - 0.62, d, f.w + 0.26, 0.24, f.l + 0.26, 0xbcb3a2)
        else box(f.x, floor + 1.25, d, f.w + 0.02, 0.06, f.l + 0.02, 0xc8962e)
        return
      }
      if (f.kind === 'stall' || f.kind === 'news') {
        // A wooden counter against the shop fronts with flowers or a rack of magazines (no lettering).
        box(f.x, floor + 0.45, d, f.w, 0.9, f.l, 0x5a4030)
        if (f.kind === 'stall') {
          box(f.x, floor + 0.93, d, f.w - 0.1, 0.06, f.l - 0.1, 0x3f7a34)
          for (let k = 0; k < (lite ? 3 : 6); k++)
            box(f.x - e * 0.04 * (k % 2), floor + 1.06, d - f.l / 2 + 0.2 + (k * (f.l - 0.4)) / (lite ? 2 : 5), 0.4, 0.2, 0.24,
              [0xd8304a, 0xf0c830, 0xf080b0, 0xf4f0ea][k % 4])
        } else {
          box(f.x + e * 0.22, floor + 1.4, d, 0.08, 1.0, f.l, 0x2c3036)
          for (let r = 0; r < (lite ? 2 : 3); r++)
            for (let c = 0; c < (lite ? 3 : 5); c++)
              box(f.x + e * 0.16, floor + 1.08 + r * 0.3, d - f.l / 2 + 0.25 + (c * (f.l - 0.5)) / (lite ? 2 : 4), 0.03, 0.24, 0.2,
                [0xc8d8e8, 0xe8c040, 0xd85a4a, 0x6ab0d8, 0xf0ece4][(r * 2 + c) % 5])
        }
        tiles?.pool(f.x * 0.9, d, 1.3, 0.62)
        return
      }
      if (f.kind === 'booth') {
        // A closed kiosk in the side aisle: a dark body and a warm lit window facing the lanes.
        box(f.x, floor + f.h / 2, d, f.w, f.h, f.l, 0x5c636c)
        box(f.x, floor + f.h + 0.06, d, f.w + 0.12, 0.12, f.l + 0.12, 0x3a3f46)
        box(f.x - e * (f.w / 2 + 0.005), floor + 1.45, d, 0.02, 0.7, f.l - 0.5, 0xf3dfaa)
        tiles?.pool(f.x - e * 1.2, d, 1.5, 0.6)
        return
      }
      // Bench: seat and back.
      box(f.x, floor + 0.45, d, f.w, 0.08, f.l, 0x7a5a3c)
      box(f.x + e * 0.22, floor + 0.7, d, 0.06, 0.45, f.l, 0x7a5a3c)
      box(f.x, floor + 0.2, d, f.w - 0.1, 0.4, 0.1, 0x3a3c42)
    }
    /**
     * Underground variants (arcade, bent underpass, concourse): stairs down and up as in the underpass, a hall of the
     * place's width and height between them in 3 m pieces (so walls, floor and ceiling follow a bend without gaps),
     * and each type's own fittings and entry landmark. Street level continues above, around the stairwells.
     */
    function deep(s: Section, start: number) {
      const kind = s.type.id,
        place = places.get(kind),
        w = place.walls[0],
        floor = place.floor,
        top = floor + place.ceiling,
        sw = stairWidth(kind),
        under = sheetOf('underpass'),
        from = start + stairs,
        to = start + length - stairs
      const tile = (n: number) => (under ? cell(n) : undefined)
      // Stairs: treads, risers with a yellow nosing, from street level down to the hall floor and up again.
      for (let k = 0; k < steps; k++)
        for (const [a, b, up] of [
          [(k * stairs) / steps, ((k + 1) * stairs) / steps, false],
          [length - ((k + 1) * stairs) / steps, length - (k * stairs) / steps, true],
        ] as const) {
          const y = floor * stepped(up ? b - 0.01 : a + 0.01)
          if (under) tiled(under, -sw, sw, start + a, start + b, y, tread, stone, 0xd8d4cc)
          else flat(paint, -sw, sw, start + a, start + b, y, 0x9a9690)
          const edge = up ? start + b : start + a,
            prev = floor * (k / steps)
          // Medium and max: a darker riser under the pale stone tread, so every step reads.
          across(paint, -sw, sw, edge, y, prev, under ? 0x5c5750 : 0xd6d0c4)
          flat(paint, -sw, sw, edge - 0.05, edge + 0.05, Math.max(y, prev) + 0.003, 0xf2d35a)
          // The nosing's front on each step up, a yellow line on the dark riser seen from the hall.
          if (under && up) across(paint, -sw, sw, edge - 0.004, Math.max(y, prev) - 0.07, Math.max(y, prev), 0xf2d35a)
        }
      for (const e of [-1, 1]) {
        // Stairwell walls and railings, the street level beside them, facades above.
        for (const [a, b] of [
          [0, stairs],
          [length - stairs, length],
        ]) {
          if (!under) side(shade, e * sw, start + a, start + b, floor, 0.9, 0xb8b2a8)
          box(e * (sw + 0.05), 1.0, start + (a + b) / 2, 0.08, 0.08, stairs, 0x3a4048)
          flat(pavement, e * sw, e * 8.6, start + a, start + b, 0.15, photo ? 0xe0ded8 : 0xcac6b9)
        }
        for (let j = 0; j < length; j += 12) facade(e * 8.5, start + j, 12, 14 + ((j / 12 + e + 2) % 3) * 3, j)
      }
      // Portal headers at the foot of both stairs; a hall wider than its stairs is closed beside them.
      for (const d of [from, to]) {
        across(shade, -sw, sw, d, top, 0.15, 0x5e6068)
        if (w > sw) for (const e of [-1, 1]) across(shade, e * sw, e * w, d, floor, 0.15, kind === 'concourse' ? 0x8c8478 : 0x6a6e76)
      }
      for (let j = stairs; j < length - stairs; j += 3) {
        const d = start + j,
          e = Math.min(to, d + 3)
        // Street level over the hall, then the hall's lane edges.
        flat(pavement, -8.6, 8.6, d, e, 0.15, photo ? 0xe0ded8 : 0xcac6b9)
        if (j % 6 === 2)
          for (const e2 of [-1, 1]) {
            const x = (e2 * width(route, d)) / 2
            flat(paint, x - 0.045, x + 0.045, d, e, floor + 0.02, 0xf2d35a)
          }
      }
      if (under)
        stairwell(start, sw, floor, under, kind === 'concourse' ? stone : 0,
          kind === 'concourse' ? 0xe2d8c4 : kind === 'underpass-turn' ? 0xb4d6c6 : 0xe6e2da)
      for (const f of undergroundFixtures(kind, s.index)) fixture(f, start, floor)
      if (kind === 'arcade') arcade(s, start, w, floor, top, sw, under)
      else if (kind === 'underpass-turn') bentUnderpass(s, start, w, floor, top, sw, under)
      else concourse(s, start, w, floor, top, sw, under)
    }
    /**
     * Arcade: a polished floor, shop fronts that glow by themselves (photo sheet) under coloured fascia bands, tiled
     * pilasters, square columns, two lines of cool strip lights and warm light spilling from the shops; a canopy
     * frame and a shop sign over the stairs down.
     */
    function arcade(s: Section, start: number, w: number, floor: number, top: number, sw: number, under?: T.Material) {
      const tile = (n: number) => (under ? cell(n) : undefined),
        lit = shopsLit(),
        from = start + stairs,
        to = start + length - stairs
      for (let j = stairs; j < length - stairs; j += 3) {
        const d = start + j,
          e = Math.min(to, d + 3)
        // Polished floor and a tiled ceiling, in slabs about as wide as they are long.
        if (under) tiled(under, -w, w, d, e, floor, slab, stone, 0xf2f3f6, undefined, undefined, scattered)
        else for (let x = -w; x < w - 0.01; x += w / 2) flat(paint, x, x + w / 2, d, e, floor, 0xa9adb3)
        for (const [l, r] of [[-w, -1.9], [-1.9, 1.9], [1.9, w]])
          if (under) tiled(under, l, r, d, e, top, slab, panel, 0xd8dde4, undefined, undefined, { lit: strips })
          else flat(shade, l, r, d, e, top, 0xc6cad0)
        // Medium and max: two rows of short fittings in dark housings (lite: the long strips).
        for (const x of [-1.7, 1.7])
          if (under) {
            flat(paint, x - 0.16, x + 0.16, d + 0.62, e - 0.62, top - 0.012, 0x3a3c42)
            flat(glow, x - 0.09, x + 0.09, d + 0.7, e - 0.7, top - 0.02, 0xeef5ff)
          } else flat(glow, x - 0.09, x + 0.09, d + 0.25, e - 0.25, top - 0.02, 0xeef5ff)
        tiles?.patch(-2.9, d, 2.9, e, 0.66)
        if (j % 6 === 2) tiles?.pool(0, d + 1.5, 2.6, 0.78)
      }
      function strips(x: number, d: number) {
        return ceilingGlow(x, d - start, [-1.7, 1.7], stairs + 1.5, 3, 1.6, 0.62)
      }
      const fronts = [0, 3, 4, 6, 5, 0],
        fascia = [0xb24a3a, 0x2f6a5a, 0x3a5488, 0xc8a040, 0x6a3a7a],
        glass = [0xf0d9a8, 0xc9e2e6, 0xf2c8a0, 0xd8e8c8]
      for (const e of [-1, 1]) {
        const x = e * w
        let u = start + shopStart
        side(under ?? shade, x, from, u, floor, top, under ? 0xe6e2da : 0xd8d4cc, tile(0))
        for (let k = 0; u + shopUnit <= to - 0.2; u += shopUnit, k++) {
          const n = (s.index * 5 + k * 3 + (e + 1) * 2) % 7,
            closed = n === 6
          if (lit && under) {
            if (closed) shopWall(mesh(under), point(x, floor, u), point(x, floor, u + 3.4), 2.6, e > 0, cell(6), 0xd0d0d4)
            else shopWall(mesh(lit), point(x, floor, u), point(x, floor, u + 3.4), 2.6, e > 0, cell(fronts[n]), 0xe8dcc6)
          } else {
            // Lite: a lit window over a dark kick panel with two mullions, or a grey shutter.
            side(paint, x, u, u + 3.4, floor, floor + 0.5, 0x3a3d44)
            side(closed ? shade : glow, x, u, u + 3.4, floor + 0.5, floor + 2.6, closed ? 0x8c9096 : glass[n % 4])
            if (!closed) for (const m of [1.1, 2.3]) side(paint, x - e * 0.01, u + m, u + m + 0.07, floor + 0.5, floor + 2.6, 0x3a3d44)
          }
          side(paint, x, u, u + 3.4, floor + 2.6, top, fascia[(k + s.index) % 5])
          if (!closed) side(glow, x - e * 0.012, u + 0.1, u + 3.3, floor + 2.5, floor + 2.58, 0xffe6b0)
          side(under ?? shade, x, u + 3.4, u + shopUnit, floor, top, under ? 0xe6e2da : 0xd8d4cc, tile(0))
          tiles?.patch(e * (w - 1.9), u, x, u + 3.4, closed ? 0.3 : 0.56)
        }
        side(under ?? shade, x, u, to, floor, top, under ? 0xe6e2da : 0xd8d4cc, tile(0))
      }
      // Canopy frame over the stairs down: four posts, eaves, rafters, and the shop sign across the front.
      for (const e of [-1, 1]) {
        for (const d of [start + 0.5, start + stairs - 0.4]) rod(e * (sw + 0.18), 1.65, d, 0.1, 3.3, 0x3b4047)
        box(e * (sw + 0.18), 3.32, start + stairs / 2 + 0.05, 0.12, 0.12, stairs - 0.9, 0x3b4047)
      }
      for (let k = 0; k <= 4; k++) box(0, 3.36, start + 0.5 + (k * (stairs - 0.9)) / 4, 2 * sw + 0.48, 0.07, 0.07, 0x3b4047)
      box(0, 3.25, start + 0.58, 3.9, 0.82, 0.1, 0x2c2f36)
      if (photo) across(wall, -1.8, 1.8, start + 0.52, 2.9, 3.6, 0xffffff, [0.5176, 0.708, 0.6504, 0.7334])
      else box(0, 3.25, start + 0.52, 3.5, 0.6, 0.02, 0xe0a040)
    }
    /**
     * Bent underpass: the underpass tunnel along a turn's arc. Sea-green tiles under an ochre stripe, lamps across
     * the path and wall lamps on the outer wall lead round the corner, chevrons through the bend; a blue board with
     * an arrow over the stairs down.
     */
    function bentUnderpass(s: Section, start: number, w: number, floor: number, top: number, sw: number, under?: T.Material) {
      const tile = (n: number) => (under ? cell(n) : undefined),
        to = start + length - stairs,
        outer = -s.turn || 1,
        lamps = (x: number, d: number) => ceilingGlow(x, d - start, [-0.5, 0.5], stairs + 1.35, 6, 0.3)
      for (let j = stairs; j < length - stairs; j += 3) {
        const d = start + j,
          e = Math.min(to, d + 3)
        if (under) tiled(under, -w, w, d, e, floor, slab, stone, 0xffffff, undefined, undefined, scattered)
        else flat(paint, -w, w, d, e, floor, 0x7c7a78)
        for (const x of [-w, w]) {
          side(under ?? shade, x, d, e, floor, floor + 1.4, under ? 0xb4d6c6 : 0x3f8a72, tile(0))
          side(paint, x - Math.sign(x) * 0.01, d, e, floor + 1.4, floor + 1.55, 0xc8962e)
          side(under ?? shade, x, d, e, floor + 1.55, top, under ? 0xeeeae0 : 0xd2cfc6, tile(0))
        }
        if (under) tiled(under, -w, w, d, e, top, slab, panel, 0xb4b6bc, undefined, undefined, { lit: lamps })
        else flat(shade, -w, w, d, e, top, 0x6a6c72)
        if (j % 6 === 2) {
          if (under) flat(paint, -0.83, 0.83, d + 1.12, d + 1.58, top - 0.012, 0x3a3c42)
          flat(glow, -0.75, 0.75, d + 1.2, d + 1.5, top - 0.02, 0xfff2d0)
          tiles?.pool(0, d + 1.35, 3)
        } else {
          // Wall lamp on the outer wall: a dark housing with a glowing face, and its pool of light.
          box(outer * (w - 0.06), floor + 2.25, d + 1.5, 0.12, 0.26, 0.5, 0x2c3036)
          side(glow, outer * (w - 0.125), d + 1.3, d + 1.7, floor + 2.16, floor + 2.34, 0xfff0c8)
          tiles?.pool(outer * (w - 0.9), d + 1.5, 1.5, 0.52)
          if (j >= 14 && j <= 88) {
            // Chevron board through the bend: two yellow strokes pointing the way on a dark board.
            const x = outer * (w - 0.07),
              c = d + 1.2
            box(outer * (w - 0.04), floor + 1.05, d + 1.5, 0.05, 0.7, 1.1, 0x1b1d22)
            for (const [y0, y1, a0, a1] of [[0.78, 1.05, 0, 0.32], [1.05, 1.32, 0.32, 0]])
              mesh(paint).quad(point(x, floor + y0, c + a0), point(x, floor + y0, c + a0 + 0.26), point(x, floor + y1, c + a1 + 0.26), point(x, floor + y1, c + a1), [0, 0, 1, 1], 0xf2c200)
          }
        }
      }
      box(0, 3.4, start + 0.6, 2 * sw + 0.6, 0.9, 0.14, 0x1f4fa0)
      for (let k = 0; k < 3; k++) box(s.turn * (k * 0.5 - 0.5), 3.4, start + 0.52, 0.3, 0.3 + k * 0.12, 0.04, 0xf4f4f4)
      for (const e of [-1, 1]) box(e * (sw + 0.2), 1.7, start + 0.6, 0.16, 3.4, 0.16, 0x3a4048)
    }
    /**
     * Concourse: a wide hall with a darker stone band under the lanes, marble-like walls, rows of columns with
     * capitals and beams, strip lights over lanes and aisles, booths and benches in the aisles, hanging boards, and
     * daylight growing towards the stairs up; a stone portal with two lamps over the stairs down.
     */
    function concourse(s: Section, start: number, w: number, floor: number, top: number, sw: number, under?: T.Material) {
      const strips = (x: number, d: number) => ceilingGlow(x, d - start, [-5.9, -2.1, 2.1, 5.9], stairs + 1.5, 3, 1.6, 0.6)
      const tile = (n: number) => (under ? cell(n) : undefined),
        to = start + length - stairs,
        band = 3.4
      for (let j = stairs; j < length - stairs; j += 3) {
        const d = start + j,
          e = Math.min(to, d + 3)
        if (under) tiled(under, -band, band, d, e, floor, slab, stone, 0xb4b0a8, undefined, undefined, scattered)
        else flat(paint, -band, band, d, e, floor, 0x8a8680)
        for (const k of [-1, 1])
          if (under) tiled(under, k * band, k * w, d, e, floor, slab, stone, 0xebe7df, undefined, undefined, scattered)
          else flat(paint, k * band, k * w, d, e, floor, 0xb8b4aa)
        for (const x of [-w, w]) {
          // Stone facing in upright squares: a dark plinth, pale slabs above (lite: flat colours).
          if (under) {
            tiled(under, x, x, d, e, floor, 1.1, stone, 0x8c8478, floor, floor + 1.1, { turn: true })
            tiled(under, x, x, d, e, floor + 1.1, slab, stone, 0xf2e8d4, floor + 1.1, top, { turn: true })
          } else {
            side(shade, x, d, e, floor, floor + 1.1, 0x6c645a)
            side(shade, x, d, e, floor + 1.1, top, 0xd8ccb4)
          }
        }
        if (under) tiled(under, -w, w, d, e, top, slab, panel, 0xc4c6cc, undefined, undefined, { lit: strips })
        else for (let x = -w; x < w - 0.01; x += (2 * w) / 5) flat(shade, x, x + (2 * w) / 5, d, e, top, 0x7a7e86)
        // Medium and max: short fittings, one per 3 m, the ceiling darker between them.
        for (const x of lite ? [-2.1, 2.1] : [-2.1, 2.1, -5.9, 5.9]) flat(glow, x - 0.07, x + 0.07, d + (under ? 0.7 : 0.3), e - (under ? 0.7 : 0.3), top - 0.03, 0xf2f6ff)
      }
      for (let d = concourseFirst; d < length - stairs - 3; d += concourseBay) {
        // Beams across the hall on every column line, and pools of light in the bays between them.
        box(0, top - 0.22, start + d, 2 * w, 0.44, 0.5, 0xcfc8ba)
        tiles?.pool(0, start + d + 4.5, 3.6, 0.74)
        if ((d - concourseFirst) % (2 * concourseBay) === 0) for (const e of [-1, 1]) tiles?.pool(e * 5.9, start + d + 4.5, 2, 0.75)
      }
      for (const e of [-1, 1]) box(e * concourseColumns, top - 0.2, start + length / 2, 0.5, 0.4, length - 2 * stairs, 0xcfc8ba)
      // Hanging boards over the lanes in two bays (plain faces, no lettering).
      for (const d of [44.5, 80.5]) {
        box(0, top - 0.72, start + d, 3.4, 0.46, 0.08, 0x1e2c48)
        box(0, top - 0.72, start + d - 0.05, 3.0, 0.09, 0.02, 0xeef2f6)
        for (const e of [-1, 1]) box(e * 1.4, top - 0.35, start + d, 0.03, 0.3, 0.03, 0x2c3036)
      }
      // Brighter towards the stairs up (their daylight starts at the foot); lamp light, never sun, inside the hall.
      tiles?.patch(-w, to - 30, w, to - 8, 0.2, 0.62)
      for (const e of [-1, 1]) {
        box(e * (sw + 0.35), 1.95, start + 0.6, 0.7, 3.9, 0.7, 0x4a4640)
        box(e * (sw + 0.35), 4.1, start + 0.6, 0.42, 0.42, 0.42, 0xfff0c8)
      }
      box(0, 3.65, start + 0.6, 2 * sw + 1.4, 0.55, 0.7, 0x4a4640)
      box(0, 3.15, start + 0.22, 2 * sw - 0.4, 0.3, 0.04, 0xe8e2d4)
    }

    /**
     * Metro run (rules 8): built from the underpass sheet (lite: flat colours), the existing materials and box props
     * only; no new texture, material or shader. Escalator tubes down and up, the station's island platform between two
     * tracks under a vault, and the transfer tunnel. Where two metro sections meet, the wider or taller one closes
     * itself around the other's opening; the station opens dark tunnel mouths over its tracks.
     */
    const lines = [0xe08a2c, 0x2a9a9a, 0x7a5ab0]
    function metro(s: Section, start: number) {
      const kind = s.type.id,
        place = places.get(kind),
        under = sheetOf('underpass'),
        tile = (n: number) => (under ? cell(n) : undefined),
        M = metroFloor,
        w = place.walls[0],
        at = (l: number) => metroGround(place, l),
        P = (x: number, y: number, l: number) => point(x, y, start + l)
      /** Piece across the path that follows the ground from l0 to l1, dy above it. */
      const slope = (mat: T.Material, x0: number, x1: number, l0: number, l1: number, dy: number, tint: number, uv: UV = [0, 0, 1, 1]) =>
        mesh(mat).quad(P(x0, at(l0) + dy, l0), P(x1, at(l0) + dy, l0), P(x1, at(l1) + dy, l1), P(x0, at(l1) + dy, l1), uv, tint)
      /** Wall at x that follows the ground from l0 to l1, from dy0 to dy1 above it. */
      const wallAlong = (mat: T.Material, x: number, l0: number, l1: number, dy0: number, dy1: number, tint: number, uv: UV = [0, 0, 1, 1]) =>
        mesh(mat).quad(P(x, at(l0) + dy0, l0), P(x, at(l1) + dy0, l1), P(x, at(l1) + dy1, l1), P(x, at(l0) + dy1, l0), uv, tint)
      /** A plain board: dark face, white band, and three small squares in invented line colours (no lettering). */
      const board = (x: number, y: number, d: number, span: number, face = -1) => {
        box(x, y, d, span, 0.5, 0.08, 0x1e2c48)
        box(x + 0.35, y, d + face * 0.05, span - 1.3, 0.12, 0.02, 0xeef2f6)
        for (let k = 0; k < 3; k++) box(x - span / 2 + 0.3 + k * 0.28, y, d + face * 0.05, 0.2, 0.2, 0.02, lines[k])
      }
      // A closed metro neighbour outside the built window: a dark cap over the opening, so the far end of a station
      // or tunnel reads as more tunnel instead of the empty sky behind the scene.
      for (const k of [-1, 1]) {
        const n = places.get(route.typeAt(s.index + k).id)
        if (!n.ends || head(n) !== tail(n) || route.slots.some((o) => o.index === s.index + k)) continue
        across(paint, -n.walls[0], n.walls[0], start + (k > 0 ? length + 0.5 : -0.5), M - 1.2, M + n.ceiling + 0.8, 0x0c0d10)
      }
      // Closing walls where this section meets another metro section at the lower level.
      if (kind !== 'station')
        for (const [k, d] of [
          [-1, start],
          [1, start + length],
        ] as const) {
          const n = places.get(route.typeAt(s.index + k).id)
          if (!n.ends || (k < 0 ? tail(n) : head(n)) !== M || (k < 0 ? head(place) : tail(place)) !== M) continue
          const nw = n.walls[0],
            top = M + place.ceiling,
            ntop = M + n.ceiling
          if (w > nw) for (const e of [-1, 1]) across(shade, e * nw, e * w, d, M, top, 0x6a6e76)
          if (top > ntop) across(shade, -Math.min(w, nw), Math.min(w, nw), d, ntop, top, 0x5e6068)
        }
      if (kind === 'metro-down' || kind === 'metro-up') {
        const h = place.ceiling,
          up = kind === 'metro-up',
          street = up ? length : 0
        for (let l = 0; l < length; l += 3) {
          const l1 = Math.min(length, l + 3)
          // Three escalators (stepped treads), metal decks between them, balustrades with a black handrail.
          for (const [x0, x1] of [[-3.3, -1.15], [-1.05, 1.05], [1.15, 3.3]])
            if (under) tiled(under, x0, x1, start + l, start + l1, at(l), tread, groove, 0xc4c6ca, at(l1), at(l), { turn: true })
            else slope(paint, x0, x1, l, l1, 0, 0x55585e)
          for (const e of [-1, 1]) {
            slope(paint, e * 1.05, e * 1.15, l, l1, 0.03, 0xb8b4aa)
            wallAlong(shade, e * 3.3, l, l1, 0, 1.0, 0xc9c2b4)
            slope(paint, e * 3.24, e * 3.42, l, l1, 1.0, 0x1b1d22)
            slope(paint, e * 3.42, e * w, l, l1, 0.95, 0xa8a092)
            wallAlong(under ?? shade, e * w, l, l1, 0.95, h, under ? 0xe8e4da : 0xd2cdc2, tile(0))
          }
          if (under) tiled(under, -w, w, start + l, start + l1, at(l) + h, slab, panel, 0xc4c6cc, at(l1) + h)
          else slope(shade, -w, w, l, l1, h, 0x6a6c72)
          if (l % 6 === 3) {
            // Ring light across the tube, lamp posts on the outer decks, and their pools.
            slope(glow, -w + 0.3, w - 0.3, l + 1.4, l + 1.65, h - 0.02, 0xfff2d8)
            tiles?.pool(0, start + l + 1.5, 3.2, 0.55)
            for (const e of [-1, 1]) {
              rod(e * 3.66, at(l) + 1.5, start + l, 0.07, 1.1, 0x2c3036)
              box(e * 3.66, at(l) + 2.12, start + l, 0.2, 0.26, 0.2, 0xfff0c8)
            }
          }
        }
        // Step edges every 0.8 m: the yellow nosing lines that read as a moving escalator.
        for (let l = 0.4; l < length - 0.1; l += lite ? 1.6 : 0.8) slope(paint, -3.3, 3.3, l, l + 0.06, 0.006, 0xd8b840)
        // Street level beside the pavilion, facades, and the street over the tube where its roof is below ground.
        for (const e of [-1, 1]) {
          flat(pavement, e * w, e * 8.6, start, start + length, 0.15, photo ? 0xe0ded8 : 0xcac6b9)
          for (let j = 0; j < length; j += 12) facade(e * 8.5, start + j, 12, 14 + ((j / 12 + e + 2) % 3) * 3, j)
        }
        for (let l = 0; l < length; l += 3) if (Math.min(at(l), at(l + 3)) + h < 0.15) flat(pavement, -w, w, start + l, start + l + 3, 0.15, photo ? 0xe0ded8 : 0xcac6b9)
        // Pavilion portal at the street end: pillars, a header and the board over the opening.
        const d0 = start + street
        across(shade, -w - 0.3, w + 0.3, d0, h, h + 1.2, 0x4a4640)
        for (const e of [-1, 1]) box(e * (w + 0.15), (h + 1.2) / 2, d0, 0.3, h + 1.2, 0.45, 0x4a4640)
        board(0, h + 0.6, d0 + (up ? 0.3 : -0.3), 3.8, up ? 1 : -1)
        // The way out at the top of the escalator up: daylight past the pavilion portal (medium and max).
        if (up) exitCard(d0 + 0.4, w + 0.6, -0.4, h + 1.2)
        // Inside, near the lower level: a hanging board over the lanes (the way on, or the way out).
        const lb = up ? length - 14 : 20
        board(0, at(lb) + h - 0.55, start + lb, 3.0)
        return
      }
      if (kind === 'station') {
        const edge = stationEdge,
          pit = M - 1.1,
          P2 = 7.4,
          apex = M + 5.6,
          shoulder = M + 5.3,
          eave = M + 4.4
        for (let l = 0; l < length; l += 3) {
          const d = start + l,
            e = d + 3
          // Island platform: polished floor, white line, yellow edge strip, the edge face down to the track bed.
          if (under) tiled(under, -edge, edge, d, e, M, slab, stone, 0xeae6dc, undefined, undefined, scattered)
          else for (const [x0, x1] of [[-edge, 0], [0, edge]]) flat(paint, x0, x1, d, e, M, 0xb8b4aa)
          for (const k of [-1, 1]) {
            flat(paint, k * 3.5, k * 3.6, d, e, M + 0.01, 0xf0ece4)
            flat(paint, k * 3.75, k * 4.08, d, e, M + 0.012, 0xf2c200)
            side(shade, k * edge, d, e, pit, M, 0x34363c)
            flat(paint, k * edge, k * P2, d, e, pit, 0x4a4640)
            // Track wall: tiles, a band in the line colour, the vault springing above.
            side(under ?? shade, k * P2, d, e, pit, eave, under ? 0xd8d2c4 : 0xbcb4a4, tile(0))
            side(paint, k * (P2 - 0.01), d, e, M + 3.1, M + 3.45, lines[0])
            // The vault: tiled panels from the springing to the crown (ribs below).
            if (under) {
              tiled(under, k * P2, k * 3.7, d, e, eave, slab, panel, 0xd6d4ce, eave, shoulder)
              tiled(under, k * 3.7, 0, d, e, shoulder, slab, panel, 0xdedcd6, shoulder, apex)
            } else {
              mesh(shade).quad(point(k * P2, eave, d), point(k * 3.7, shoulder, d), point(k * 3.7, shoulder, e), point(k * P2, eave, e), [0, 0, 1, 1], 0x7a7e86)
              mesh(shade).quad(point(k * 3.7, shoulder, d), point(0, apex, d), point(0, apex, e), point(k * 3.7, shoulder, e), [0, 0, 1, 1], 0x82868e)
            }
            flat(glow, k * 2.0 - 0.07, k * 2.0 + 0.07, d + 0.3, e - 0.3, M + 5.4, 0xf2f6ff)
          }
          // Sleepers under both tracks.
          for (let m = 0.3; m < 3; m += lite ? 2.4 : 1.2) for (const k of [-1, 1]) flat(paint, k * 4.4, k * 6.7, d + m, d + m + 0.25, pit + 0.02, 0x3a3028)
          if (l % 6 === 0) tiles?.pool(0, d + 1.5, 3.2, 0.55)
        }
        // Rails: two per track, in 12 m lengths.
        for (let l = 6; l < length; l += 12) for (const x of [-6.3, -4.8, 4.8, 6.3]) box(x, pit + 0.1, start + l, 0.07, 0.16, 12, 0x8a8c90)
        // Ribs of the vault every 4.5 m (lite 9 m), and name boards (plain, no lettering) on both track walls.
        for (let l = 4.5; l < length; l += lite ? 9 : 4.5) {
          box(0, apex - 0.12, start + l, 7.4, 0.22, 0.35, 0xcfc8ba)
          for (const k of [-1, 1]) box(k * 5.55, (shoulder + eave) / 2 - 0.1, start + l, 3.81, 0.22, 0.35, 0xcfc8ba, -k * Math.atan2(shoulder - eave, P2 - 3.7))
        }
        for (let l = 13.5; l < length; l += 27) for (const k of [-1, 1]) board(k * (P2 - 0.1), M + 2.2, start + l, 4.2)
        board(0, M + 4.3, start + 54, 3.4)
        // A train standing at the platform over one track (a side per section), view only.
        const side0 = s.index % 2 ? 1 : -1
        for (const p of trainPlan(lite)) {
          const mat = p.mat === 'glow' ? glow : p.mat === 'dark' ? paint : shade,
            x0 = side0 * p.x0,
            x1 = side0 * p.x1
          if (p.kind === 'box') box((x0 + x1) / 2, M + (p.y0 + p.y1) / 2, start + (p.d0 + p.d1) / 2, p.x1 - p.x0, p.y1 - p.y0, p.d1 - p.d0, p.tint)
          else if (p.kind === 'face') side(mat, x0, start + p.d0, start + p.d1, M + p.y0, M + p.y1, p.tint)
          else if (p.kind === 'end') across(mat, x0, x1, start + p.d0, M + p.y0, M + p.y1, p.tint)
          else mesh(mat).quad(point(x0, M + p.y0, start + p.d0), point(x1, M + p.y1, start + p.d0), point(x1, M + p.y1, start + p.d1), point(x0, M + p.y0, start + p.d1), [0, 0, 1, 1], p.tint)
        }
        // Ends: walls round the neighbour's opening, and a dark tunnel mouth over each track.
        for (const [k, d] of [
          [-1, start],
          [1, start + length],
        ] as const) {
          const n = places.get(route.typeAt(s.index + k).id),
            nw = n.ends ? n.walls[0] : edge,
            ntop = n.ends ? M + n.ceiling : M
          for (const e of [-1, 1]) {
            across(shade, e * nw, e * edge, d, M, apex, 0x8c8478)
            across(shade, e * edge, e * P2, d, pit, apex, 0x8c8478)
            across(paint, e * 4.35, e * 7.15, d - k * 0.03, pit, M + 3.0, 0x060709)
            across(paint, e * 4.25, e * 7.25, d - k * 0.02, M + 3.0, M + 3.3, 0x5e6068)
          }
          across(shade, -nw, nw, d, ntop, apex, 0x8c8478)
        }
        return
      }
      // Transfer tunnel: terracotta tiles under a teal stripe, a pale upper wall, ring frames and hanging boards.
      const top = M + place.ceiling
      for (let l = 0; l < length; l += 3) {
        const d = start + l,
          e = d + 3
        if (under) tiled(under, -w, w, d, e, M, slab, stone, 0xffffff, undefined, undefined, scattered)
        else flat(paint, -w, w, d, e, M, 0x7c7a78)
        for (const x of [-w, w]) {
          side(under ?? shade, x, d, e, M, M + 1.3, under ? 0xe2b49c : 0xb8664a, tile(0))
          side(paint, x - Math.sign(x) * 0.01, d, e, M + 1.3, M + 1.42, lines[1])
          side(under ?? shade, x, d, e, M + 1.42, top, under ? 0xf0ece0 : 0xd8d2c4, tile(0))
        }
        if (under) tiled(under, -w, w, d, e, top, slab, panel, 0xc4c6cc, undefined, undefined, { lit: (x, dd) => ceilingGlow(x, dd - start, [0], 0.9, 6, 1.8) })
        else flat(shade, -w, w, d, e, top, 0x6a6c72)
        if (l % 6 === 0) {
          if (under) flat(paint, -0.2, 0.2, d - 0.08, d + 1.88, top - 0.012, 0x3a3c42)
          flat(glow, -0.12, 0.12, d, d + 1.8, top - 0.02, 0xfff6dc)
          tiles?.pool(0, d + 0.9, 3, 0.55)
          for (const e2 of [-1, 1]) {
            const x = (e2 * width(route, d)) / 2
            flat(paint, x - 0.045, x + 0.045, d, e, M + 0.02, 0xf2d35a)
          }
        } else if (under) {
          // Ring frame clad in the tunnel's pale tiles (lit like its walls), the teal stripe round its posts and a
          // lamp strip under its beam: a portal of the tunnel, not a dark hole.
          const b = top - 0.24,
            f = 0xd8cfc0,
            // A patch inside one pale tile of the wall cell: the frame's plain glazed facing, never a stretched picture.
            plain = cell(0, 0.05, 0.05)
          for (const a of [d - 0.15, d + 0.15]) {
            across(under, -w, w, a, b, top, f, plain)
            for (const e2 of [-1, 1]) {
              across(under, e2 * (w - 0.2), e2 * w, a, M, b, f, plain)
              across(paint, e2 * (w - 0.2), e2 * w, a + (a < d ? -0.005 : 0.005), M + 1.3, M + 1.42, lines[1])
            }
          }
          flat(under, -w, w, d - 0.15, d + 0.15, b, f, plain)
          for (const e2 of [-1, 1]) side(under, e2 * (w - 0.2), d - 0.15, d + 0.15, M, b, f, plain)
          flat(glow, -w + 0.3, w - 0.3, d - 0.04, d + 0.04, b - 0.005, 0xfff2d8)
        } else {
          box(0, top - 0.12, d, 2 * w, 0.24, 0.3, 0x9a8e7e)
          for (const e2 of [-1, 1]) box(e2 * (w - 0.1), M + 1.6, d, 0.2, 3.2, 0.3, 0x9a8e7e)
        }
      }
      for (const l of [18, 72]) board(0, top - 0.55, start + l, 2.8)
    }
    for (const s of route.slots) {
      if (s.index < 0) continue
      const start = s.index * length,
        kind = s.type.id,
        place = places.get(kind),
        before = places.get(route.typeAt(s.index - 1).id)
      if (tiles) {
        // A turn whose bend is in the current frame: the tile follows the arc.
        const origin = path(0, start),
          bent = s.turn && Math.abs(path(0, start + length).yaw - origin.yaw) > 0.1 ? s.turn : 0
        tiles.section(s.index, kind, origin.x, origin.z, origin.yaw, bent)
      }
      const own = ['courtyard', 'park', 'underpass'].includes(kind)
      const detail = kind === 'pavement' ? 'shops' : own ? kind : ''
      if (detail) sheetOf(detail)
      const sheet = own ? specials.get(kind) : undefined
      const roads = kind === 'crossing' ? crossRoads(s) : []
      const gap = (d: number, e = 0.6) => roads.some((zc) => Math.abs(d - zc) < crossHalf + e)
      /** A turn's van side street opens one side only. */
      const opening = (side: number, d: number, e = 0.6) =>
        kind === 'turn' && !!s.van && side === s.van.side && Math.abs(d - s.van.z) < crossHalf + e
      if (s.type.metro) {
        metro(s, start)
        continue
      }
      const level = place.level
      // Kerb step at the entry: a visible riser where the walking surface changes height.
      if (tail(before) !== head(place)) {
        const lo = Math.min(tail(before), head(place)),
          hi = Math.max(tail(before), head(place))
        across(paint, -8.6, 8.6, start, lo, hi, 0xd8d2c4)
        flat(paint, -8.6, 8.6, start - 0.12, start + 0.12, hi + 0.004, 0xbdb6a8)
      }
      if (undergroundKinds.includes(kind)) {
        deep(s, start)
        continue
      }
      // ---------------------------------------------------------------- floor and edges, 3 m pieces
      for (let j = 0; j < length; j += 3) {
        const d = start + j
        if (kind === 'underpass') continue
        if (kind === 'pavement') {
          // Pavement at kerb height between the kerb and the near facades; the carriageway below on the left.
          flat(pavement, pavementKerb, 5.6, d, d + 3, level, photo ? 0xffffff : 0xcfc7ba, [0, 0, 2, 1])
          side(paint, pavementKerb, d, d + 3, 0, level, 0xe6e0d2)
          flat(road, -14, pavementKerb, d, d + 3, 0, photo ? 0xe2e2e2 : 0x48515e, [0, 0, 2, 1])
          if (j % 6 === 0) flat(paint, -8.6, -8.4, d, d + 2, 0.02, 0xf4eee2)
          side(paint, -14, d, d + 3, 0, 0.15, 0xe6e0d2)
          flat(pavement, -17, -14, d, d + 3, 0.15, photo ? 0xe0ded8 : 0xcac6b9)
          if (lite) {
            if (j % 6 === 0) box(pavementKerb + 0.35, level + 0.45, d, 0.16, 0.9, 0.16, 0x2f3540)
            if (j % 24 === 0) {
              box(pavementKerb + 0.4, level + 2.4, d + 1.5, 0.12, 4.8, 0.12, 0x354455)
              box(pavementKerb + 0.75, level + 4.8, d + 1.5, 0.95, 0.15, 0.4, 0xffedb5)
            }
          } else {
            // Round bollards; lamps stand at the kerb edge and lean over the road, so a pole passing the camera
            // stays slim at the screen edge.
            if (j % 6 === 0) rod(pavementKerb + 0.3, level + 0.42, d, 0.15, 0.84, 0x2b3036)
            if (j % 24 === 0) lamp(pavementKerb + 0.22, level, d + 1.5, -1)
          }
          continue
        }
        if (sheet && kind === 'park') {
          // Park alley: the street's paving photo in a warm tint, a gravel shoulder and a kerbstone edge each side.
          flat(pavement, -4.7, 4.7, d, d + 3, 0, 0xf0ebe2, [0, 0, 4.5, 1.5])
          for (const e of [-1, 1]) {
            tiled(sheet, e * 4.7, e * 5.4, d, d + 3, 0.005, 0.75, 0)
            flat(sheet, e * 5.4, e * 5.72, d, d + 3, 0.09, 0xffffff, cell(12, 0.5, 0.5))
            side(sheet, e * 5.72, d, d + 3, 0, 0.09, 0xd8d2c8, cell(12, 1, 0.3))
          }
        } else if (sheet) {
          // Courtyard: worn asphalt (the street's photo, a little darker), a paved strip along each house.
          flat(road, -carriageway, carriageway, d, d + 3, 0, 0xf2f0ec, [0, 0, 2, 1])
        } else if (kind === 'park') flat(paint, -5.2, 5.2, d, d + 3, 0, 0xc9b28a)
        else if (kind === 'courtyard') flat(paint, -carriageway, carriageway, d, d + 3, 0, 0x6f6a66)
        else flat(road, -carriageway, carriageway, d, d + 3, 0, photo ? 0xffffff : s.type.surface, [0, 0, 2, 1])
        if (j % 6 === 0 && !gap(d, 0)) {
          // Lane edges stay readable on every surface.
          for (const e of [-1, 1]) {
            const x = (e * width(route, d)) / 2
            flat(paint, x - 0.045, x + 0.045, d, d + 3, 0.03, 0xf4eee2)
          }
        }
      }
      marks?.lay(groundMarks(route.seed, { index: s.index, kind, roads, van: s.van && { side: s.van.side, z: s.van.z } }, groundKit), path)
      // ---------------------------------------------------------------- per type
      if (kind === 'underpass') {
        // Stairs down (ground and camera descend), a tiled tunnel with walls and ceiling close in, tube lights,
        // a flat floor, stairs up and daylight again. Street level continues above, around the stairwells.
        const w = place.walls[0],
          floor = place.floor,
          top = floor + place.ceiling
        for (let k = 0; k < steps; k++) {
          for (const [a, b, up] of [
            [(k * stairs) / steps, ((k + 1) * stairs) / steps, false],
            [length - ((k + 1) * stairs) / steps, length - (k * stairs) / steps, true],
          ] as const) {
            const y = floor * stepped(up ? b - 0.01 : a + 0.01)
            if (sheet) tiled(sheet, -w, w, start + a, start + b, y, tread, stone, 0xd8d4cc)
            else flat(paint, -w, w, start + a, start + b, y, 0x9a9690)
            const edge = up ? start + b : start + a,
              prev = floor * (k / steps)
            across(paint, -w, w, edge, y, prev, sheet ? 0x5c5750 : 0xd6d0c4)
            flat(paint, -w, w, edge - 0.05, edge + 0.05, Math.max(y, prev) + 0.003, 0xf2d35a)
            if (sheet && up) across(paint, -w, w, edge - 0.004, Math.max(y, prev) - 0.07, Math.max(y, prev), 0xf2d35a)
          }
        }
        for (const e of [-1, 1]) {
          // Stairwell walls and railings, then the street level around them.
          for (const [a, b] of [
            [0, stairs],
            [length - stairs, length],
          ])
            if (!sheet) side(shade, e * w, start + a, start + b, floor, 0.9, 0xb8b2a8)
          for (const a of [0, length - stairs]) box(e * (w + 0.05), 1.0, start + a + stairs / 2, 0.08, 0.08, stairs, 0x3a4048)
          flat(pavement, e * w, e * 8.6, start, start + length, 0.15, photo ? 0xe0ded8 : 0xcac6b9)
          for (let j = 0; j < length; j += 12) facade(e * 8.5, start + j, 12, 14 + ((j / 12 + e + 2) % 3) * 3, j)
        }
        flat(pavement, -w, w, start + stairs, start + length - stairs, 0.15, photo ? 0xe0ded8 : 0xcac6b9)
        if (sheet) stairwell(start, w, floor, sheet, 0, 0xd8d8e0)
        // Medium and max: the ceiling darkens between its tube lights (vertex colours), each tube in a dark housing.
        const tubes = (x: number, d: number) => ceilingGlow(x, d - start, [0], stairs + 0.9, 6, 1.8)
        for (let j = stairs; j < length - stairs; j += 3) {
          const d = start + j,
            e = Math.min(start + length - stairs, d + 3)
          if (sheet) tiled(sheet, -w, w, d, e, floor, slab, stone, 0xffffff, undefined, undefined, scattered)
          else flat(paint, -w, w, d, e, floor, 0x7c7a78)
          for (const x of [-w, w]) {
            side(sheet ?? shade, x, d, e, floor, floor + 1.4, sheet ? 0xd8d8e0 : 0x3f6f9a, sheet ? cell(0) : undefined)
            side(sheet ?? shade, x, d, e, floor + 1.4, top, sheet ? 0xe8e8ee : 0xc9cdd2, sheet ? cell(0) : undefined)
          }
          if (sheet) tiled(sheet, -w, w, d, e, top, slab, panel, 0xb4b6bc, undefined, undefined, { lit: tubes })
          else flat(shade, -w, w, d, e, top, 0x6a6c72)
          // Tube lights: unlit bright strips under the ceiling.
          if (j % 6 === 2) {
            if (sheet) flat(paint, -0.2, 0.2, d - 0.08, d + 1.88, top - 0.012, 0x3a3c42)
            flat(glow, -0.12, 0.12, d, d + 1.8, top - 0.02, 0xfff6dc)
            tiles?.pool(0, d + 0.9, 3)
          }
          // Lane edges on the tunnel floor.
          if (j % 6 === 2)
            for (const e2 of [-1, 1]) {
              const x = (e2 * width(route, d)) / 2
              flat(paint, x - 0.045, x + 0.045, d, d + 3, floor + 0.02, 0xf2d35a)
            }
        }
        // Portal headers at the bottom of both stairs, and the blue underpass board as the landmark ahead.
        for (const d of [start + stairs, start + length - stairs]) across(shade, -w, w, d, top, 0.15, 0x5e6068)
        box(0, 3.4, start + 0.6, 2 * w + 0.6, 0.9, 0.14, 0x1f4fa0)
        box(0, 3.4, start + 0.52, 1.6, 0.22, 0.04, 0xf4f4f4)
        for (const e of [-1, 1]) box(e * (w + 0.2), 1.7, start + 0.6, 0.16, 3.4, 0.16, 0x3a4048)
        continue
      }
      if (kind === 'park') {
        // Open sky: lawn to the hedges, rows of trees, benches, lamps and a gate at both ends.
        for (const e of [-1, 1]) {
          if (sheet) parkSide(e, start, sheet)
          else {
            flat(paint, e * 5.2, e * 32, start, start + length, 0.01, 0x6f9a4c)
            side(paint, e * 5.25, start, start + length, 0, 0.12, 0xb8ad98)
            side(paint, e * 32, start, start + length, 0, 3, 0x3e6a34)
          }
          if (lite)
            for (let j = 0; j < length; j += 12)
              for (const [r, x] of [7, 12].entries()) {
                const d = start + j + (r % 2) * 6 + 3
                box(e * x, 1.4, d, 0.3, 2.8, 0.3, 0x4a3a2c)
                box(e * x, 3.9, d, 2.6, 2.4, 2.6, [0x3f6a34, 0x4f7a3a][r % 2])
              }
          const bench = sheet ? 6.5 : 5.9
          for (let j = 12; j < length; j += 24) {
            box(e * bench, 0.45, start + j, 0.6, 0.12, 1.8, 0x7a5a3c)
            box(e * (bench + 0.3), 0.75, start + j, 0.1, 0.5, 1.8, 0x7a5a3c)
            if (sheet) for (const k of [-1, 1]) box(e * bench, 0.2, start + j + k * 0.75, 0.55, 0.4, 0.08, 0x2f3a30)
          }
          if (!lite)
            for (let j = 6; j < length; j += 24) {
              // Park lamp: slim round pole with a lantern on top, and its pool of light after sunset.
              const x = sheet ? 6.0 : 5.6
              tiles?.streetLamp(e * x, start + j)
              rod(e * x, 2.0, start + j, 0.1, 4.0, 0x2f3a30)
              box(e * x, 4.12, start + j, 0.26, 0.3, 0.26, 0x2f3a30)
              // The lens stands 1 cm proud of the lantern's sides, so its glass shows (and glows after sunset).
              box(e * x, 4.1, start + j, 0.28, 0.2, 0.28, 0xffedb5)
              box(e * x, 4.31, start + j, 0.34, 0.06, 0.34, 0x2f3a30)
            }
          for (const d of [start + 1, start + length - 1]) {
            box(e * 5.6, 1.4, d, 0.8, 2.8, 0.8, 0x9a958a)
            box(e * 5.6, 2.95, d, 1, 0.3, 1, 0x7a766c)
            box(e * 10, 0.7, d, 8, 1.4, 0.12, 0x2a3a2a)
          }
        }
        // Gate arch over the entry: the landmark ahead.
        if (lite) {
          box(0, 4.3, start + 1, 12, 0.35, 0.35, 0x2a3a2a)
          box(0, 4.75, start + 1, 3.6, 0.6, 0.12, 0x3f6a34)
        } else {
          // A slim wrought-iron arch from pillar to pillar (eight straight pieces on a curve) and a
          // plain dark green board with a light rim under the crown of the arch (no lettering).
          const n = 8,
            span = 11.2,
            rise = 1.1
          const at = (t: number) => [span * (t - 0.5), 3.05 + rise * Math.sin(Math.PI * t)]
          for (let k = 0; k < n; k++) {
            const [x0, y0] = at(k / n),
              [x1, y1] = at((k + 1) / n)
            box((x0 + x1) / 2, (y0 + y1) / 2, start + 1, Math.hypot(x1 - x0, y1 - y0) + 0.04, 0.12, 0.12, 0x23282a, Math.atan2(y1 - y0, x1 - x0))
          }
          box(0, 3.62, start + 1, 2.6, 0.62, 0.06, 0xd9d2bf)
          box(0, 3.62, start + 0.96, 2.44, 0.48, 0.05, 0x2f5a34)
        }
        continue
      }
      if (kind === 'courtyard') {
        // Houses on all sides: an arch in, panel walls left and right, a gate out; laundry, benches, trees.
        for (const e of [-1, 1]) {
          if (sheet) {
            // Paved strip along the houses in squares of the tiles cell, a kerbstone line at the asphalt.
            tiled(sheet, e * carriageway, e * 8.5, start, start + length, 0.01, 2.9, 8)
            flat(paint, e * (carriageway - 0.06), e * (carriageway + 0.2), start, start + length, 0.015, 0xa9a49c)
            // Cornice along the roof line.
            box(e * 8.3, 16.15, start + length / 2, 0.5, 0.3, length, 0x8a8078)
          } else flat(paint, e * carriageway, e * 8.5, start, start + length, 0.01, 0x7d9a5a)
          for (let j = 0; j < length; j += 12) {
            const d = start + j
            // Medium and max: one low block on the left opens the yard to the sun (a patch on the floor behind it).
            const low = !lite && e < 0 && j === 48
            tiles?.roof(e * 8.5, d, 12, low ? 4 : 16)
            if (low) tiles?.opening(e * 8.5, d, 12, 4, 16)
            if (sheet) {
              // 4 m squares so the photo keeps its proportions: entrances, plaster, ivy and garages below, balconies
              // and panels above, each block a little different in tint.
              const tint = [0xffffff, 0xf2e8dc, 0xe6ecee][(j / 12 + (e + 1)) % 3]
              for (let k = 0; k < 3; k++) {
                const a = d + k * 4,
                  g = (j / 4 + k + (e + 1) * 2 + s.index) % 7
                side(sheet, e * 8.5, a, a + 4, 0, 4, tint, cell(k === 1 ? 2 : [0, 4, 7, 5, 0, 3, 4][g]))
                if (!low) for (let y = 4; y < 16; y += 4) side(sheet, e * 8.5, a, a + 4, y, y + 4, tint, cell((k + y / 4 + j / 12) % 5 === 0 ? 0 : 1))
                // A lamp over each entrance: its pool on the yard after sunset.
                if (k === 1 && !lite) {
                  box(e * 8.38, 3.3, a + 2, 0.24, 0.16, 0.36, 0x3a3d42)
                  box(e * 8.36, 3.2, a + 2, 0.2, 0.06, 0.3, 0xffedb5)
                  tiles?.streetLamp(e * 7.6, a + 2)
                }
              }
            } else if (low) side(shade, e * 8.5, d, d + 12, 0, 4, 0xc8bba6)
            else {
              side(shade, e * 8.5, d, d + 12, 0, 16, [0xd8cdb8, 0xc8bba6][(j / 12) % 2])
              for (let y = 1.4; y < 16; y += 4) side(paint, e * 8.48, d + 1.5, d + 10.5, y, y + 1.5, 0x5a6a7a)
            }
            box(e * 6.4, 0.45, d + 6, 0.6, 0.12, 2, 0x6a4a32)
            if (j % 24 === 0) {
              box(e * 6.8, 2.3, d + 3, 0.06, 0.06, 6, 0xdddddd)
              for (let k = 0; k < (lite ? 2 : 4); k++)
                box(e * 6.8, 1.9, d + 1 + k * 1.3, 0.04, 0.8, 0.9, [0xd8607a, 0x6a9ad8, 0xf0e0a0, 0xffffff][(k + j / 24) % 4])
            }
          }
        }
        for (const [d, gate] of [
          [start + 0.5, false],
          [start + length - 0.5, true],
        ] as const) {
          // Building across the courtyard with an opening over the path: arch in, gate out.
          if (sheet) {
            // A house with windows and balconies over the opening, 20 m tall so the street's roofs behind it stay
            // hidden; a cornice on top and a lintel over the opening.
            const top = 20
            tiles?.across(-8.5, 8.5, gate ? start + length : start, top)
            for (const e of [-1, 1]) {
              across(sheet, e * 4.6, e * 8.5, d, 0, 4, 0xf2e8dc, cell(gate ? 5 : 4))
              for (let y = 4; y < top; y += 4) across(sheet, e * 4.6, e * 8.5, d, y, y + 4, 0xf2e8dc, cell(1))
            }
            for (let y = 4.4; y < top; y = Math.floor(y / 4) * 4 + 4)
              for (let k = 0; k < 2; k++) across(sheet, -4.6 + k * 4.6, k * 4.6, d, y, Math.floor(y / 4) * 4 + 4, 0xf2e8dc, cell(1, 1, y % 4 ? 0.9 : 1))
            box(0, top + 0.15, d, 17.4, 0.3, 1.4, 0x8a8078)
            // The passage through the house: sides darker the deeper they go, a dark soffit and a shaded floor, and a
            // narrower, lower frame at its far mouth, so from the yard it reads as a shaded passage with a small
            // opening beyond (not one flat rectangle of fog). On the courtyard sheet (a patch of one cell as a plain
            // colour) so the haze keeps it dark into the distance; the frame stays outside the lanes, cars and camera.
            const far = gate ? 1 : -1,
              mouth = d + far * 0.45,
              dim = cell(1, 0.05, 0.05)
            for (const e of [-1, 1]) {
              side(sheet, e * 4.6, d - 0.8, d, 0, 4.4, gate ? 0x4a4540 : 0x2e2b28, dim)
              side(sheet, e * 4.6, d, d + 0.8, 0, 4.4, gate ? 0x2e2b28 : 0x4a4540, dim)
              across(sheet, e * passage.jamb, e * 4.6, mouth, 0, passage.lintel, 0x26231f, dim)
            }
            flat(sheet, -4.6, 4.6, d - 0.8, d + 0.8, 4.4, 0x221f1c, dim)
            across(sheet, -4.6, 4.6, mouth, passage.lintel, 4.4, 0x26231f, dim)
            flat(paint, -4.6, 4.6, d - 0.8, d + 0.8, 0.012, 0x4a4642)
          } else {
            tiles?.across(-8.5, 8.5, gate ? start + length : start, 16)
            for (const e of [-1, 1]) across(shade, e * 4.6, e * 8.5, d, 0, 16, 0xc8bba6)
            across(shade, -4.6, 4.6, d, 4.4, 16, 0xbfb29c)
          }
          box(0, 4.2, d, 9.4, 0.5, 1, 0x8c7a66)
          // The gate out stands open: two iron leaves folded back against the walls.
          if (gate) for (const e of [-1, 1]) box(e * 4.3, 1.1, d - 1.1, 0.06, 2.2, 2.2, 0x2a2c30)
          else for (const e of [-1, 1]) box(e * 4.45, 2.1, d, 0.5, 4.2, 1, 0x8c7a66)
        }
        tiles?.canopy(-7.2, start + 54, 3.8, 1.2)
        if (lite) {
          box(-7.2, 1.6, start + 54, 0.3, 3.2, 0.3, 0x4a3a2c)
          box(-7.2, 3.8, start + 54, 2.4, 2.2, 2.4, 0x4f7a3a)
        } else if (s.index >= center) {
          // Behind the run camera (it never turns) the yard's trees and sandbox are not built.
          tree(-7.2, start + 54, 7 + s.index, 0.95)
          tiles?.canopy(7.1, start + 28, 3.6, 1.1)
          tree(7.1, start + 28, 11 + s.index, 0.85)
          // Sandbox with a wooden rim on the right, in front of the second tree.
          if (sheet) {
            tiled(sheet, 6.1, 8.1, start + 70, start + 73, 0.2, 1.5, 11)
            for (const x of [6.1, 8.1]) box(x, 0.12, start + 71.5, 0.12, 0.24, 3.1, 0x7a5a3c)
            for (const dd of [70, 73]) box(7.1, 0.12, start + dd, 2.1, 0.24, 0.12, 0x7a5a3c)
          }
        }
        continue
      }
      // ---------------------------------------------------------------- street, turn, crossing, pavement
      const walk = kind === 'pavement'
      if (!walk)
        for (const e of [-1, 1]) {
          for (let j = 0; j < length; j += 3) {
            const d = start + j
            if (gap(d) || opening(e, d)) continue
            // Kerb, pavement and facades.
            side(paint, e * carriageway, d, d + 3, 0, 0.15, 0xe6e0d2)
            flat(pavement, e * carriageway, e * 8.6, d, d + 3, 0.15, photo ? 0xe0ded8 : 0xcac6b9)
          }
          // Side streets: the cross road (both sides) and a turn's van street (one side) open the facades.
          const cuts = [...roads, ...(kind === 'turn' && s.van && e === s.van.side ? [s.van.z] : [])]
          for (let j = 0; j < length; j += 12) {
            const d = start + j,
              h = 14 + ((j / 12 + e + 2) % 3) * 3
            // Photo looks close each corner: the facade runs exactly to the side street's own wall, so no
            // sliver, gap or wall end is left at the corner. Lite keeps its whole 12 m blocks.
            if (photo) {
              let a = d
              for (const c of cuts.filter((c) => c + 7.2 > d && c - 7.2 < d + 12).sort((p, q) => p - q)) {
                if (c - 7.2 - a > 0.3) facade(e * 8.5, a, c - 7.2 - a, h, j)
                a = Math.max(a, c + 7.2)
              }
              if (d + 12 - a > 0.3) facade(e * 8.5, a, d + 12 - a, h, j)
            }
            if (gap(d + 3) || gap(d + 9) || opening(e, d + 3) || opening(e, d + 9)) continue
            if (!photo) facade(e * 8.5, d, 12, h, j)
            if (j % 24 === 0 || max) {
              if (!lite) lamp(e * 6.1, 0, d, -e)
              else {
                box(e * 6.1, 2.4, d, 0.12, 4.8, 0.12, 0x354455)
                box(e * 5.75, 4.8, d, 0.95, 0.15, 0.4, 0xffedb5)
              }
            }
          }
          // Parked cars along the kerb and round traffic signs (street and turn).
          if (kind !== 'crossing')
            for (let j = 6; j < length - 6; j += 18) {
              const d = start + j
              if (gap(d, 3) || (s.van && Math.abs(d - s.van.z) < 9)) continue
              // Parked cars are drawn by the crowd (kerbCars): fleet cars on medium and max, the lite body on lite.
              if (kerbParked(s.index, j, e)) continue
              if (!lite || j % 36 === 6) {
                if (lite) box(e * 6.0, 1.2, d, 0.08, 2.4, 0.08, 0x5a5e66)
                else rod(e * 6.0, 1.2, d, 0.07, 2.4, 0x5a5e66)
                box(e * 6.0, 2.5, d, 0.62, 0.62, 0.06, 0xd8262a)
                box(e * 6.0, 2.5, d - 0.04, 0.46, 0.46, 0.04, 0xf4f4f4)
              }
            }
        }
      else
        for (let j = 0; j < length; j += 12) {
          // The runner is on the pavement: shop fronts close on the right, the road and far facades on the left.
          facade(5.6, start + j, 12, 14 + ((j / 12 + 3) % 3) * 3, j, true)
          if (lite) {
            if (j % 24 === 0) box(5.0, 3.3, start + j + 6, 1.2, 0.12, 8, [0xc0503c, 0x2f6f5f, 0x3c5a9a][(j / 12) % 3])
          } else {
            // Shop awning fixed to the wall above the shop window: a canvas sloping down towards the street, a
            // valance hanging from its front edge.
            const tint = [0xb24a3a, 0x2f6a5a, 0x3a5488][(j / 12) % 3],
              a = 0.4,
              reach = 1.4
            box(5.6 - (reach / 2) * Math.cos(a), 3.85 - (reach / 2) * Math.sin(a), start + j + 6, reach, 0.05, 8, tint, a)
            box(5.6 - reach * Math.cos(a), 3.85 - reach * Math.sin(a) - 0.12, start + j + 6, 0.03, 0.26, 8, tint)
          }
          facade(-17, start + j, 12, 12 + ((j / 12) % 2) * 4, j + 12)
        }
      if (kind === 'crossing')
        for (const zc of roads) {
          // The road runs across the path: side streets left and right, the zebra before it, traffic
          // lights and signs at the corners. Cars on it move sideways (crowd), never along the zebra.
          flat(road, -carriageway, carriageway, zc - crossHalf, zc + crossHalf, 0.006, photo ? 0xd0d0d0 : 0x3a4450, [0, 0, 2, 1])
          for (const e of [-1, 1]) sideStreet(e, zc, carriageway)
          // Zebras on the runner's own street, before and after the junction, never on the cross road where cars
          // cross. Bars run along the street (long in z), as on a real crossing; a stop line sits before each.
          for (const [x0, x1, z0, z1] of zebraBars(zc)) flat(paint, x0, x1, z0, z1, 0.02, 0xf6f4ee)
          for (const e of [-1, 1]) {
            const z = zc + e * (crossHalf + zebraLength + 1.3)
            flat(paint, 0.4 - carriageway, carriageway - 0.4, z - 0.1, z + 0.1, 0.02, 0xf6f4ee)
          }
          for (const e of [-1, 1]) signal(e * 6.0, zc - crossHalf - 0.9)
          if (!lite) for (const e of [-1, 1]) signal(e * 6.0, zc + crossHalf + 0.9)
        }
      if (kind === 'turn') {
        // The corner is announced before it comes: an overhead arrow board at the entry, then yellow chevrons
        // along the outer side of the bend.
        const outer = -s.turn
        box(0, 5.2, start + 2, 7, 1.1, 0.14, 0x1f4fa0)
        for (let k = 0; k < 3; k++) box(s.turn * (k * 0.5 - 0.5), 5.2, start + 1.92, 0.32, 0.32 + k * 0.12, 0.04, 0xf4f4f4)
        for (const e of [-1, 1]) box(e * 3.6, 2.6, start + 2, 0.16, 5.2, 0.16, 0x3a4048)
        for (let j = 18; j <= 90; j += lite ? 12 : 8) {
          box(outer * 6.3, 1.0, start + j, 0.06, 0.7, 0.9, 0xf2c200)
          box(outer * 6.26, 1.0, start + j, 0.04, 0.3, 0.5, 0x1b1d22)
        }
        if (s.van) sideStreet(s.van.side, s.van.z, carriageway)
      }
      if (walk) {
        // Landmark of the pavement: a blue pedestrian sign at the kerb at the entry.
        if (lite) box(pavementKerb + 0.4, level + 1.3, start + 1, 0.1, 2.6, 0.1, 0x5a5e66)
        else rod(pavementKerb + 0.4, level + 1.3, start + 1, 0.08, 2.6, 0x5a5e66)
        box(pavementKerb + 0.4, level + 2.6, start + 1, 0.06, 0.66, 0.66, 0x1f5fbf)
        box(pavementKerb + 0.36, level + 2.6, start + 1, 0.04, 0.34, 0.2, 0xf4f4f4)
      }
    }
    for (const [mat, m] of surfaces) {
      const node = new T.Mesh(m.build(), mat)
      // The daylight cards draw after the other see-through pieces (skyline paintings), never under them.
      if (mat === daylight) node.renderOrder = 5
      group.add(node)
    }
    props.instanceMatrix.needsUpdate = true
    if (props.instanceColor) props.instanceColor.needsUpdate = true
    for (const m of [rods, crowns])
      if (m) {
        m.instanceMatrix.needsUpdate = true
        m.instanceColor!.needsUpdate = true
      }
  }
  return {
    rebuild,
    illuminate,
    prepare,
    exits,
    /** Lite: time-of-day tint of the unlit flat surfaces (a material colour, no new program). */
    tint(c: T.Color) {
      if (!lite) return
      road.color.copy(c)
      wall.color.copy(c)
      paint.color.copy(c)
      pavement.color.copy(c)
    },
    dispose() {
      for (const mat of [road, wall, paint, glow, pavement, shade, ...specials.values(), ...(litShops ? [litShops] : [])]) {
        mat.dispose()
        mat.map?.dispose()
      }
      marks?.dispose()
      for (const m of [rods, crowns])
        if (m) {
          m.geometry.dispose()
          ;(m.material as T.Material).dispose()
          m.dispose()
        }
    },
  }
}

/** One piece of a tree: a round trunk or limb (rods) or a leafy clump (crowns), relative to the tree's foot. */
export type TreePart = { crown: boolean; x: number; y: number; d: number; w: number; h: number; l: number; tint: number; tilt: number }
const leaves = [0x4a7236, 0x3f6630, 0x587c3e, 0x4d6b34, 0x5f7a32, 0x3b5e34]
/**
 * Pieces of the medium and max tree for a seed (deterministic, no random numbers): a trunk in two tapering pieces
 * with a slight lean, two limbs, and four clumps (five on some trees of scale 1 or more): a big one on top, smaller ones
 * round it, the lower ones darker. At most 252 triangles (36 per clump, 18 per rod).
 */
export function treeParts(seed: number, scale = 1): TreePart[] {
  const rnd = (n: number) => ((Math.imul(seed * 97 + n * 131 + 7, 2654435761) >>> 0) % 1000) / 1000
  const h = (2.6 + rnd(1) * 1.4) * scale,
    r = (2.4 + rnd(2) * 1.0) * scale,
    lean = (rnd(3) - 0.5) * 0.16,
    base = leaves[Math.floor(rnd(4) * leaves.length)]
  const at = (y: number) => -Math.sin(lean) * y
  const shade = (k: number) => {
    const c = new T.Color(base).multiplyScalar(k)
    return c.getHex()
  }
  const parts: TreePart[] = [
    { crown: false, x: at(h * 0.3), y: h * 0.3, d: 0, w: 0.34 * scale, h: h * 0.62, l: 0, tint: 0x4a3a2c, tilt: lean },
    { crown: false, x: at(h * 0.8), y: h * 0.8, d: 0, w: 0.22 * scale, h: h * 0.5, l: 0, tint: 0x4f3f30, tilt: lean },
  ]
  for (const side of [-1, 1]) {
    const a = side * (0.6 + rnd(5 + side) * 0.3)
    parts.push({ crown: false, x: at(h) + side * 0.45 * scale, y: h + 0.35 * scale, d: (rnd(7 + side) - 0.5) * 0.6, w: 0.12 * scale, h: 1.3 * scale, l: 0, tint: 0x4f3f30, tilt: -a })
  }
  const top = h + r * 0.45,
    cx = at(top)
  parts.push({ crown: true, x: cx, y: top + r * 0.12, d: 0, w: r * 1.05, h: r * 0.95, l: r, tint: shade(1.04), tilt: (rnd(9) - 0.5) * 0.6 })
  const clumps = 3 + (scale >= 1 && rnd(10) > 0.4 ? 1 : 0)
  for (let k = 0; k < clumps; k++) {
    const a = (k / clumps) * Math.PI * 2 + rnd(11 + k) * 1.2,
      s = r * (0.55 + rnd(15 + k) * 0.2),
      y = top - r * (0.1 + rnd(19 + k) * 0.25)
    parts.push({ crown: true, x: cx + Math.cos(a) * r * 0.48, y, d: Math.sin(a) * r * 0.42, w: s * 1.1, h: s * 0.9, l: s, tint: shade(0.8 + rnd(23 + k) * 0.22), tilt: (rnd(27 + k) - 0.5) * 0.8 })
  }
  return parts
}
/** Unit round piece (diameter 1, height 1, centred): six sides and a top cap, no bottom (18 triangles). */
function rodGeometry() {
  const g = new T.CylinderGeometry(0.5, 0.5, 1, 6, 1)
  const [side, top] = g.groups
  g.setIndex(Array.from(g.getIndex()!.array).slice(side.start, top.start + top.count))
  g.clearGroups()
  return g
}
/**
 * Unit tree crown clump (about 1 m across): a dodecahedron (36 triangles) pushed in and out by a fixed
 * pattern so the silhouette reads as clumps of leaves, flattened underneath, with vertex colours darker below and
 * on the inner clumps. Deterministic, no random numbers.
 */
function crownGeometry() {
  return shapeCrown(new T.DodecahedronGeometry(0.5, 0))
}
function shapeCrown(source: T.BufferGeometry) {
  const p = source.getAttribute('position')
  // Merge the unindexed corners so neighbouring faces move together (no cracks).
  const key = (i: number) => [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 1e4)).join()
  const ids = new Map<string, number>(),
    index: number[] = [],
    corners: number[][] = []
  for (let i = 0; i < p.count; i++) {
    const k = key(i)
    if (!ids.has(k)) {
      ids.set(k, corners.length)
      corners.push([p.getX(i), p.getY(i), p.getZ(i)])
    }
    index.push(ids.get(k)!)
  }
  const position: number[] = [],
    colour: number[] = []
  for (const [x, y, z] of corners) {
    const n = Math.sin(x * 11.3 + y * 7.1) * Math.cos(z * 9.7 - y * 5.3)
    const s = 1 + 0.22 * n
    const yy = y < 0 ? y * 0.55 : y
    position.push(x * s, yy * s, z * s)
    const light = 0.62 + 0.38 * (y + 0.5) + 0.12 * n
    colour.push(light * 0.95, light, light * 0.9)
  }
  source.dispose()
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colour, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
