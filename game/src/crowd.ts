import {frame,width} from './path'
import {Route,length} from './routes'
import {skull,faceMaterial} from './skins/anatomy'
import * as T from 'three'
import { content } from './content'
import { config as c } from './config'
import { pose, cars, flow, type Item } from './world'
import { ambush, sample, worksLaw, type Van } from './routes'
import { liteCarGeometry, liteCarMaterial, liteSizes } from './visual/litecar'
import type { Obstacle } from './registry'

import {batch,atlasMaterial,bundleGeometry,faceOf,looks,type Cell,type SecondSheet} from './skins/cast'
import { camoRect, trouserRect } from './visual/cloth'
import { patchColors, pixelSquares } from './pixel'
import { ground, placeAt } from './places'
import { crossHalf, crossRoads, kerbCars, pavementRoad, type Kerb } from './scenery'
type Pedestrians = ReturnType<typeof import('./visual/pedestrians').pedestrians>
type Point = { x: number; z: number }
const clamp = (x: number) => Math.max(0, Math.min(1, x))
/** Pixel pattern squares per metre of a far figure's planar cloth mapping (about the near uniform's scale). */
const camoDensity = 2.2
/**
 * Test probe: when set, every person() call reports its seed and how it was drawn (near batch, far figure,
 * detailed block figure, or skipped next to the camera). Null in the game; no allocation.
 */
export const crowdProbe: { on: ((seed: number, how: 'near' | 'far' | 'detail' | 'eye', x: number, d: number) => void) | null } = { on: null }

/** Batches and the person builder shared by the run and the cast preview (tools/cast.html). */
export function people(scene: T.Scene, photo: boolean, map?: T.Texture, cast?: T.Texture,faces?:T.Texture,tier="medium") {
  const atlas = photo ? cast : undefined
  // Medium and Max: far officers wear the near officers' pixel pattern from the `cloth` sheet (no new texture).
  const sheet: SecondSheet = { value: atlas ?? null }
  const blocks = batch(scene, new T.BoxGeometry(), atlasMaterial(atlas, true, sheet), 1400)
  const curves = photo ? batch(scene, new T.SphereGeometry(0.5, 6, 4), atlasMaterial(atlas, false, sheet), 420) : blocks
  // Marks the instance just put (a full batch drops the put, and then nothing is marked).
  const camoCell = (b: typeof blocks, rect: readonly number[]) => {
    if (b.mesh.count < b.mesh.instanceMatrix.count)
      b.mesh.geometry.getAttribute('cell').setXYZW(b.mesh.count - 1, rect[0], rect[1], -(rect[2] - rect[0]), camoDensity)
  }
  const headMat=faces?faceMaterial(faces):new T.MeshLambertMaterial()
  // Lite heads are plain shaded spheres a few pixels tall on a phone: 7 x 6 segments (70 triangles, was 252)
  // keep the lite pavement peak under its triangle budget now that the opponent stays in view.
  const heads=batch(scene,photo?skull(14,10):skull(7,6),headMat,48)
  const money = batch(scene, bundleGeometry(), new T.MeshBasicMaterial({ map: map ?? null }), 8)
  // Rules 9 pickups: one unlit diamond per token, its colour and proportions per kind (no texture; 8 triangles each).
  const tokens = batch(scene, new T.OctahedronGeometry(0.5, 0), new T.MeshBasicMaterial(), 8)
  // Lite cars (and every tier's cars until the fleet has loaded): one shared low-poly body, one draw call.
  const autos = batch(scene, liteCarGeometry(), liteCarMaterial(), 32)
  const add = blocks.put,
    round = curves.put
  const skin = 0xf0b996,
    dark = 0x222536
  /**
   * One person facing +z (f = 1) or -z (f = -1). Walk is the stride phase, lean the officer's warning,
   * swing 0..1 the bag swing of a helper, fall the knock-down, reach the outstretched arms of a grandmother
   * against the chaser (rules 5).
   */
  let camera:{x:number;z:number}|undefined, transform:ReturnType<typeof frame>|undefined, origin=0
  let batch3d: Pedestrians | undefined, target: Point | undefined, floor: ((d:number)=>number) | undefined
  let seconds = 0
  let clothOn = false
  // Near batch slots go to the people closest to the camera: the previous frame's distances of every
  // candidate give the cut-off (frames are coherent), so a jogger next to the camera never loses his
  // slot to a walker further on. Preallocated, no per-frame allocation.
  const seen = new Float32Array(64)
  let seenCount = 0, cutoff = Infinity
  function person(def: Obstacle, x: number, z: number, walk: number, lean: number, swing = 0, fall = 0, f = 1, reach = 0,
    distance = NaN, turn = 0, seed = 0) {
    const location=transform?.(x,-z)
    if(camera&&location&&Math.hypot(location.x-camera.x,location.z-camera.z)<1.55){crowdProbe.on?.(seed,'eye',x,-z);return}
    const { id } = def
    // On pavement the opposite footway is 15.5 m across the traffic lanes.
    // Keep slots for the close pavement and joggers regardless of draw order.
    const near = tier === 'max' ? 25 : 14
    if (batch3d && location && Math.abs(x) <= 10 && Math.abs(-z-origin) <= near) {
      // People out of the narrow portrait view (more than about 25 degrees off the line from the camera to the
      // runner, or behind it) rank after everyone in view.
      let range = camera ? Math.hypot(location.x - camera.x, location.z - camera.z) : 0
      if (camera && target) {
        const ax = target.x - camera.x, az = target.z - camera.z
        const aim = Math.hypot(ax, az)
        if (aim > 0.1 && range > 0.1 && (ax * (location.x - camera.x) + az * (location.z - camera.z)) / (aim * range) < 0.9) range += 40
      }
      if (seenCount < seen.length) seen[seenCount++] = range
      const yaw = location.yaw + (f > 0 ? Math.PI : 0) + turn
      const dx = (target?.x ?? location.x) - location.x
      const dz = (target?.z ?? location.z) - location.z
      const angle = Math.atan2(-dx, -dz) - yaw
      const toward = Math.atan2(Math.sin(angle), Math.cos(angle))
      const interest = target ? (1 - T.MathUtils.smoothstep(Math.hypot(dx,dz),6,13)) *
        (1 - T.MathUtils.smoothstep(Math.abs(toward),1.4,2)) : 0
      const kind = def.kind === 'officer' || def.kind === 'runner' ? def.kind :
        id === 'scarf' || id === 'beret' ? 'grandmother' : 'woman'
      if (range <= cutoff && batch3d.put(kind,location.x,floor?.(-z) ?? 0,location.z,yaw,distance,
        Math.max(-1.3,Math.min(1.3,toward)),lean,swing,fall,reach,seconds,seed,interest,id,
        clamp((near - Math.abs(-z-origin)) / 3))) {
        if (lean) for (let s = -1; s <= 1; s += 2)
          add(x + lean * 0.3, 2.15 + s * 0.069, z, 0.23, 0.065, 0.09, 0xffbf22, 'plain', -s * lean * 0.71)
        crowdProbe.on?.(seed, 'near', x, -z)
        return
      }
    }
    const police = def.kind === 'officer',
      jogger = def.kind === 'runner',
      // Medium and Max: every officer wears the chaser's pixel-pattern uniform at every distance, as the near batch does.
      uniform = photo && police,
      pixel = uniform || id === 'pixel' || id === 'hoodie-pixel'
    const look = looks[uniform ? 'pixel' : id]
    const head = x + lean * 0.34 + fall * 0.55
    const top = 1.69 - Math.abs(fall) * 0.36
    const body = x + lean * 0.15 + fall * 0.3
    const angle = -lean * 0.24 - fall * 0.55
    const [coat, coatCell] = look.coat
    const at = (dz: number) => z + f * dz
    // Medium and Max: an officer the full near batch refuses keeps the matched far figure (same uniform, height
    // and build) instead of the block figure, so a van officer never changes his look on the way to his post.
    const far = Math.abs(-z-origin)>near || (!!batch3d && police)
    crowdProbe.on?.(seed, far ? 'far' : 'detail', x, -z)
    if(far){
      // Medium and Max: the height, build and skin of the near figure that takes over at the boundary
      // (grandmother 0.9, woman 0.95 of an officer's height).
      const k = photo ? (id === 'scarf' || id === 'beret' ? 0.9 : id === 'trench' || id === 'puffer' ? 0.95 : 1) : 1
      // With the cloth sheet the uniform (and a pixel-pattern hoodie) takes the near figure's pattern, untinted
      // like the near batch's cloth (shape.ts: a texture's tint defaults to white).
      const camo = clothOn && (uniform || id === 'hoodie-pixel'), tint = camo ? 0xffffff : coat
      round(body,1.14*k,z,.61*k*(photo?.8:1),.92*k,.44*k,tint,coatCell,angle)
      if (camo) camoCell(curves, camoRect)
      round(head,1.69*k,z,.235*k,.31*k,.23*k,photo?0xdca482:skin)
      round(head,1.78*k,z,.255*k,.19*k,.27*k,look.hair)
      if(uniform)add(head,1.86,z,.27,.09,.28,camo ? 0xffffff : 0x5f6b45,'ripstop')
      if (uniform && camo) camoCell(blocks, camoRect)
      for(const s of [-1,1]){round(body+s*.26*k*(photo?.85:1),1.15*k,z,.15*k*(photo?.85:1),.78*k,.18*k,tint,coatCell,s*.11,s*.26*Math.sin(walk))
        if (camo) camoCell(curves, camoRect)}
      if(lean)add(head+lean*.27,2.13,z,.25,.09,.11,0xffbf22)
      for(const s of [-1,1]){round(x+s*.115*k,.46*k,z,.21*k,k,.26*k,camo && uniform ? 0xffffff : look.legs[0],look.legs[1],0,s*.22*Math.sin(walk))
        if (camo && uniform) camoCell(curves, trouserRect)}
      if(pixel && !camo)for(const q of pixelSquares(4))add(body+q.x*.08*k,(1.14+q.y*.07)*k,at(.23*k),.12*k,.1*k,.02,q.color)
      return
    }
    // Legs and shoes.
    for (const s of [-1, 1]) {
      const stride = s * Math.sin(walk) * 0.36
      round(x + s * 0.12, 0.5, at(stride * 0.41), look.legW*1.18, 1.06, look.legW * 1.25, look.legs[0], look.legs[1], s * 0.04, f * stride)
      const toe = at(stride * 0.8 + 0.07)
      round(x + s * 0.12, 0.075, toe, look.legW * 0.92, 0.13, 0.3, look.shoes[0], look.shoes[1])
      add(x + s * 0.12, 0.012, toe, look.legW * 0.85, 0.024, 0.28, 0x232326)
    }
    // Coat or jacket from the hem to the shoulders; long coats flare below the waist.
    const long = look.hem < 0.7
    const bodyTop = 1.5 - Math.abs(fall) * 0.3
    round(body,(look.hem+bodyTop)/2,z,.57,(bodyTop-look.hem)*1.24,.39,coat,coatCell,angle)
    if (long) round(body, (look.hem + 0.92) / 2, z, 0.565, 1.12 - look.hem, 0.39, coat, coatCell, angle)
    if (look.skirt) round(body, look.hem - 0.05, z, 0.49, 0.19, 0.34, look.skirt[0], look.skirt[1])
    round(body, 1.38, z, 0.54, 0.31, 0.37, coat, coatCell, angle)
    add(head, top - 0.21, z, 0.3, look.collar, 0.3, coat, coatCell, angle)
    if (look.inner) add(body, 1.15, at(0.19), 0.2, 0.6, 0.02, look.inner[0], look.inner[1], angle)
    // Head, hair and face.
    const face=faceOf(id)
    heads.put(head,top,z,.24,.31,.25,faces?0xffffff:skin,'plain',angle,0,f>0?Math.PI:0)
    heads.mesh.geometry.getAttribute('cell').setXY(heads.mesh.count-1,face[0],face[1])
    round(head,top+.068,at(-.048),.257,.224,.198,look.hair,'hair')
    if(!faces)for(const s of [-1,1]) add(head+s*.047,top+.013,at(.114),.023,.018,.02,dark)
    // Left arm (and, for officers, the right one) swings with the stride.
    const arm = (s: number) => {
      const stride = s * Math.sin(walk) * 0.36
      round(body + s * 0.294, 1.14, at(-stride * 0.26), 0.174, 0.76, 0.2, coat, coatCell, s * 0.13, -f * stride)
      round(body+s*.34,.82,at(-stride*.5),.09,.135,.11,skin)
      for(let j=0;j<4;j++)add(body+s*.34,.758,at(-stride*.5+(j-1.5)*.021),.032,.073,.018,skin)
    }
    if (!reach) arm(-1)
    if (pixel)
      // Pixel-pattern uniform: the chaser's squares on chest, back and thighs (same palette and layout).
      for (let f2 = -1; f2 <= 1; f2 += 2) {
        // Medium and Max (every officer): five squares on the front only, within the shared triangle ceiling.
        if (uniform && f2 !== f) continue
        for (const q of pixelSquares(uniform ? 5 : 9)) add(body + q.x * 0.07, 1.16 + q.y * 0.075, z + f2 * 0.2, 0.1, 0.08, 0.02, q.color)
        if (!uniform) for (const s of [-1, 1]) for (const q of pixelSquares(3)) add(x + s * 0.12 + q.x * 0.03, 0.62 + q.y * 0.07, z + f2 * look.legW * 0.66, 0.07, 0.07, 0.02, q.color)
      }
    if (jogger) {
      // Background runner: both arms pump, hood down on the back.
      arm(1)
      round(head, top - 0.18, at(-0.2), 0.36, 0.2, 0.14, look.coat[0], look.coat[1])
      return
    }
    if (police) {
      arm(1)
      if (pixel && !photo)
        // Lite keeps its original figure; on Medium and Max the sleeve patch is the chaser's alone.
        for (const [k, tint] of patchColors.entries()) add(body - 0.39, 1.36 - k * 0.07, z, 0.02, 0.07, 0.13, tint)
      add(body, 0.92, at(0.19), 0.54, 0.08, 0.04, 0x1c1c22)
      if (!uniform) add(body + 0.14, 0.92, at(0.215), 0.09, 0.11, 0.02, 0xc9ccd2)
      add(head + 0.17, top - 0.02, at(0.02), 0.03, 0.13, 0.03, 0xf2f2ee)
      if (pixel) round(head, top + 0.16, at(0.01), 0.29, 0.12, 0.3, 0x5f6b45, 'ripstop')
      if (id === 'leather' && !uniform) {
        add(head, top + 0.2, at(0.08), 0.32, 0.05, 0.12, 0x141521)
        add(body + 0.035, 1.15, at(0.195), 0.012, 0.56, 0.01, 0x9a9ea6)
      }
      if (id === 'cap' && !uniform) {
        round(head, top + 0.17, at(0.02), 0.305, 0.126, 0.31, 0x6a645c, 'tweed')
        add(head, top + 0.13, at(0.21), 0.34, 0.03, 0.14, 0x5e5850, 'tweed', 0, 0.2 * f)
        add(body - 0.3, 1.12, z, 0.1, 0.34, 0.3, 0xffffff, 'newspaper')
      }
      if (id === 'navy' && !uniform) {
        add(x + 0.2, 0.56, z, 0.06, 0.18, 0.16, 0x3a373e, 'twill')
        add(x - 0.2, 0.56, z, 0.06, 0.18, 0.16, 0x3a373e, 'twill')
        add(body, 0.9, z, 0.6, 0.07, 0.4, 0x1c1c22)
        add(body, 1.15, at(0.2), 0.014, 0.56, 0.01, 0x10131c)
      }
      if (lean)
        for (const s of [-1, 1])
          add(head + lean * 0.3, top + 0.46 + s * 0.069, z, 0.23, 0.065, 0.09, 0xffbf22, 'plain', -s * lean * 0.71)
      return
    }
    // Pedestrian details seen from the back and in the orbit.
    if (id === 'scarf') {
      round(head, top + 0.06, at(-0.09), 0.31, 0.34, 0.32, 0xffffff, 'headscarf')
      add(head, top - 0.21, at(0.14), 0.14, 0.1, 0.08, 0xffffff, 'headscarf', 0.4)
      add(head, top - 0.27, at(-0.17), 0.34, 0.3, 0.04, 0xffffff, 'headscarf', 0, -0.25 * f)
      round(head, top + 0.06, at(0.13), 0.24, 0.07, 0.06, look.hair, 'hair')
    }
    if (id === 'beret') {
      round(head, top + 0.2, at(-0.02), 0.31, 0.13, 0.31, 0x8a4c5e, 'wool', 0.16)
      for (const s of [-1, 1]) add(head + s * 0.075, top + 0.016, at(0.185), 0.09, 0.06, 0.01, 0x3a2a2a)
      add(body - 0.38, 0.98, z, 0.14, 0.26, 0.3, 0x3c3030, 'leather')
      add(body - 0.3, 1.25, z, 0.03, 0.5, 0.03, 0x2c2222, 'plain', 0.2)
    }
    if (id === 'trench') {
      add(body, 1.06, z, 0.51, 0.06, 0.34, 0xc6af90, 'twill', angle)
      add(body, 1.36, at(-0.2), 0.56, 0.2, 0.03, coat, coatCell, angle)
      for (const s of [-1, 1]) for (let j = 0; j < 3; j++) add(body + s * 0.1, 1.28 - j * 0.16, at(0.195), 0.035, 0.035, 0.01, 0x4a3628)
      round(head, top - 0.18, at(-0.2), 0.12, 0.34, 0.1, look.hair, 'hair')
    }
    if (id === 'puffer') round(head, top + 0.03, at(-0.05), 0.27, 0.27, 0.25, look.hair, 'hair')
    if (reach) {
      // Both arms stretched out towards the chaser, hands open: she is there to stop him, not to help.
      for (const s of [-1, 1]) {
        round(body + s * 0.27, 1.3, at(0.36 * reach), 0.16, 0.18, 0.2 + 0.5 * reach, coat, coatCell)
        round(body + s * 0.27, 1.32, at(0.12 + 0.62 * reach), 0.15, 0.17, 0.12, skin)
      }
      if (lean)
        for (const s of [-1, 1])
          add(head + lean * 0.3, top + 0.46 + s * 0.069, z, 0.23, 0.065, 0.09, 0xffbf22, 'plain', -s * lean * 0.71)
      return
    }
    // The right arm carries the bag. Swing lifts it in an arc from the shoulder, out to head height.
    const theta = swing > 0 ? 2.2 * Math.pow(swing, 0.7) : 0.12 * Math.sin(walk)
    const px = body + 0.36,
      py = 1.36 - Math.abs(fall) * 0.3
    const dx = Math.sin(theta),
      dy = -Math.cos(theta)
    round(px + dx * 0.33, py + dy * 0.33, z, 0.166, 0.77, 0.19, coat, coatCell, theta)
    const hx = px + dx * 0.68,
      hy = py + dy * 0.68
    round(hx, hy, z, 0.15, 0.17, 0.17, skin)
    const lag = theta * 1.15
    const ox = Math.sin(lag),
      oy = -Math.cos(lag)
    const bag = (bx: number, color: number, cell: Cell, w: number, h: number, d: number) => {
      const cx = hx + ox * (0.12 + h / 2) + bx,
        cy = hy + oy * (0.12 + h / 2)
      add(cx, cy, z, w, h, d, color, cell, lag)
      for (const s of [-1, 1]) add(hx + ox * 0.07 + bx + s * w * 0.2 * Math.cos(lag), hy + oy * 0.07 + s * w * 0.2 * Math.sin(lag), z, 0.025, 0.16, 0.025, color === 0xffffff ? 0x2c4f9e : color, 'plain', lag)
      return [cx, cy]
    }
    if (id === 'scarf') bag(0, 0xffffff, 'tote', 0.52, 0.5, 0.26)
    if (id === 'beret') bag(0, 0xffffff, 'net', 0.4, 0.46, 0.3)
    if (id === 'trench') bag(0, 0x6e3e2e, 'leather', 0.42, 0.34, 0.2)
    if (id === 'puffer') {
      const [cx, cy] = bag(0.02, 0x3f7a72, 'twill', 0.4, 0.42, 0.18)
      add(cx + 0.08, cy - oy * 0.3, z + 0.05, 0.08, 0.34, 0.08, 0xd59a52, 'plain', lag + 0.25)
      round(cx - 0.08, cy - oy * 0.24, z, 0.18, 0.12, 0.14, 0x4f8a3a)
      bag(-0.06, 0x47526e, 'twill', 0.34, 0.4, 0.16)
    }
  }
  return {
    person,
    add,
    money,
    tokens,
    begin(path?:ReturnType<typeof frame>,eye?:{x:number;z:number},at=0,lift?:(d:number)=>number,
      near?:Pedestrians, runner?:Point, time=0) {
      batch3d = photo && tier !== 'lite' ? near : undefined
      clothOn = !!(atlas && near?.cloth)
      sheet.value = near?.cloth ?? atlas ?? null
      cutoff = Infinity
      if (batch3d && seenCount > batch3d.capacity) {
        for (let i = 1; i < seenCount; i++) {
          const v = seen[i]
          let j = i - 1
          for (; j >= 0 && seen[j] > v; j--) seen[j + 1] = seen[j]
          seen[j + 1] = v
        }
        cutoff = seen[batch3d.capacity - 1] + 0.3
      }
      seenCount = 0
      target = runner
      floor = lift
      seconds = time
      batch3d?.begin()
      camera=eye;transform=path;origin=at
      heads.mesh.count=0
      if(path)for(const b of [blocks,curves,money,heads,autos,tokens])b.turn(path,lift)
      blocks.mesh.count = curves.mesh.count = money.mesh.count = autos.mesh.count = tokens.mesh.count = 0
    },
    end() {
      batch3d?.end()
      blocks.flush()
      curves.flush()
      money.flush()
      tokens.flush()
      heads.flush()
      autos.flush()
    },
    /** A lite car: centre x, ground y and z (minus path distance), real size, paint and heading about +y. */
    auto(x: number, y: number, z: number, size: { length: number; width: number; height: number }, tint: number, yaw: number) {
      autos.put(x, y, z, size.width, size.height, size.length, tint, 'plain', 0, 0, yaw)
    },
  }
}
/** Cars of earlier sets: half-width of the exact stretch (lanes), and the acceleration outside it (m per tick²). */
const exact = 1.6 * 36,
  pull = 1.5 / 3600
/**
 * Drawn x of an earlier-set crossing car s ticks after it was in the middle of the lanes (before the direction).
 * Within 1.6 lanes of the middle exactly the simulation's position (one lane per 36 ticks); beyond, the same
 * speed at the edge growing smoothly by 1.5 m/s² (a car pulling away, or braking for the zebra), so the speed
 * has no jump anywhere. About 5 s from 40 m to the lanes, about 11 m/s there.
 */
function crossAt(s: number, lane: number) {
  const a = Math.abs(s)
  if (a <= exact) return (s / 36) * lane
  const d = a - exact
  return Math.sign(s) * (1.6 * lane + (d / 36) * lane + pull * d * d)
}
/**
 * Visual x of the current cycle's crossing car (earlier sets): inside the lanes exactly where the simulation has
 * it, outside them it drives on along the cross road with smoothly changing speed.
 */
export function crossX(item: Item, tick: number, lane: number) {
  const t = (((tick - item.traffic!) % 210) + 210) % 210
  return crossAt(t - 75, lane) * (item.dir ?? 1)
}
/**
 * Every car of an earlier-set cross road in view (within 40 m): the two previous cycles' cars leaving, the
 * current one and the next two approaching. Writes pairs (x, stable id of the car) into `out`; returns how many.
 */
export function crossCars(item: Item, tick: number, lane: number, out: Float64Array) {
  const t = tick - item.traffic!,
    cycle = Math.floor(t / 210),
    s = t - cycle * 210 - 75,
    dir = item.dir ?? 1
  let n = 0
  for (let k = -2; k <= 2; k++) {
    const x = crossAt(s - 210 * k, lane) * dir
    if (Math.abs(x) >= 40) continue
    out[2 * n] = x
    out[2 * n++ + 1] = cycle + k
  }
  return n
}
/** Rules 6: x of a carriageway car at lane position u (see `cars` in world.ts): the simulation's own position. */
export function flowX(item: Item, u: number, lane: number) {
  return u * lane * item.flow!.dir
}
/** Lane position at which a rules 6 car is 40 m along its road, out of view. */
export const flowReach = (lane: number) => 40 / lane
const flowCars = new Float64Array(24)
/** Cars this close to the path (metres along the cross road) are drawn first: every car that can collide. */
const crossNear = 12
/** Van position across the path (centre x) and door opening share, from the seeded ticks alone. */
export function vanState(v: Van, tick: number) {
  if (tick < v.roll) return
  const u = Math.min(1, (tick - v.roll) / (v.stop - v.roll))
  const ease = 1 - (1 - u) * (1 - u)
  return { x: v.side * (40 + (ambush.side - 40) * ease), door: clamp((tick - v.open) / 18) }
}
type Fleet = Pick<ReturnType<typeof import('./visual/fleet').fleet>, 'begin' | 'car' | 'van' | 'end' | 'room'>
/**
 * Kerb-parked cars drawn at most at once, per tier (each costs 1,366 triangles on medium, 6,676 on max as fleet
 * cars, 92 on lite as the shared lite body).
 */
export const kerbLimit = { medium: 10, max: 6, lite: 6 }
/** A car whose centre is this close to the camera is not drawn (the camera would be inside a 4.35 m car). */
const nearEye = 2.3
/** Kerb cars are drawn from 6 m behind the runner to this far ahead. */
export const kerbAhead = 70
/** A van and its officers are drawn while the runner is within this many metres of the van (every tier). */
export const vanReach = 95
/**
 * Background walkers and joggers step round a van's front (the end towards the path) while it rolls in and
 * stands: body half-size across and along the path (5.2 by 2 m), the gap they keep and the metres over which
 * they veer out and back. Drawing only: these people block nobody.
 */
export const vanClear = { x: 2.6, z: 1, gap: 0.45, ramp: 6 }
/** Vans drawn this frame: final centre across the path, path distance, roll-in share. No allocation. */
const vanAt = new Float64Array(9)
let vanCount = 0
/** Heading change of the last `aroundVan` (radians, the person() turn). */
let veer = 0
/** A walker's x across the path at path distance d, moved round the vans in `vanAt`; sets `veer`. */
function aroundVan(x: number, d: number) {
  veer = 0
  for (let k = 0; k < vanCount; k++) {
    const vx = vanAt[3 * k], vd = vanAt[3 * k + 1], share = vanAt[3 * k + 2]
    const s = vx < 0 ? -1 : 1
    const target = vx - s * (vanClear.x + vanClear.gap)
    // Only a line that passes the van's body (or its gap) moves, and only towards the path.
    if (s * x <= s * target || s * x >= s * vx + vanClear.x + vanClear.gap) continue
    const near = vanClear.z + vanClear.gap, off = Math.abs(d - vd)
    const t = Math.min(1, Math.max(0, (off - near) / vanClear.ramp))
    const f = share * (1 - t * t * (3 - 2 * t))
    if (f <= 0) continue
    const slope = (target - x) * share * -6 * t * (1 - t) / vanClear.ramp * (d < vd ? -1 : 1)
    x += (target - x) * f
    veer = -Math.atan(slope)
  }
  return x
}
/** Rules 9 pickup token size (width, height, depth in metres) per kind: one silhouette each, read by colour first. */
const token: Record<string, readonly [number, number, number]> = { shield: [0.7, 0.95, 0.22], magnet: [0.95, 0.6, 0.6], radio: [0.42, 1.05, 0.42] }
/** One shared animated cast for both street looks, batched by material: three draw calls for everyone. */
export function crowd(scene: T.Scene, route:Route, photo: boolean, map?: T.Texture, cast?: T.Texture,faces?:T.Texture,tier="medium") {
  const { person, add, money, tokens, begin, end, auto } = people(scene, photo, map, cast,faces,tier)
  const cream = 0xffecd4
  const lift = (d: number) => ground(route, d)
  const reach = tier === 'max' ? 67 : tier === 'medium' ? 39 : 31
  /**
   * A lite car at world z (minus path distance): across the path (cross traffic) or along it (parked, road), front
   * towards +x (across, dir 1) or along the path (dir 1). Cars that block keep the simulation's 2.52 by 1.42 m.
   */
  function car(x: number, wz: number, along: boolean, tint: number, dir = 1, dy = 0, size = liteSizes.blocker) {
    auto(x, dy, wz, size, tint, along ? (dir < 0 ? Math.PI : 0) : (-dir * Math.PI) / 2)
  }
  /** Unmarked van: plain body, dark glass, a sliding door on the side facing the runner. */
  function van(v: Van, tick: number) {
    const state = vanState(v, tick)
    if (!state) return
    const { x, door } = state,
      s = v.side,
      wz = -v.z
    add(x, 1.3, wz, 5.2, 1.76, 2, 0xdfe2e4)
    add(x, 0.36, wz, 5, 0.4, 1.9, 0x2a2d33)
    add(x - s * 2.61, 1.62, wz, 0.04, 0.78, 1.7, 0x1c2430)
    add(x - s * 1.95, 1.66, wz + 1.01, 0.9, 0.56, 0.02, 0x1c2430)
    for (const a of [-1.75, 1.75]) for (const e of [-1, 1]) add(x + a, 0.38, wz + e * 0.95, 0.74, 0.74, 0.26, 0x16181c)
    for (const e of [-1, 1]) add(x - s * 2.61, 0.86, wz + e * 0.7, 0.03, 0.18, 0.32, 0xfff3c4)
    add(x + s * 0.2, 1.22, wz + 1.0, 1.32, 1.6, 0.02, 0x101216)
    add(x + s * (0.2 + 1.36 * door), 1.22, wz + 1.03 + 0.07 * door, 1.34, 1.62, 0.03, 0xd2d5d8)
  }
  /**
   * Kerb-parked cars of the photo tiers (lite bakes them as boxes in the scenery). Placed once per section and
   * whenever the bend frame can change (every half section), never per frame; drawn nearest first, after the
   * cars that block, up to a tier cap and the room left in the fleet batch.
   */
  const kerbCap = tier === 'max' ? kerbLimit.max : kerbLimit.medium
  /**
   * Cars per frame on max beyond the cross cars within `crossNear` (always drawn: every car that can collide), shared
   * with the kerb cars (cross traffic first). Six, not eight: eight fleet cars (53,408 triangles) on top of a crossing
   * took the max scene over 100,000 triangles (104,484 to 112,028 when entering a crossing, check:budget and
   * nominal-tick frames), and far cross cars show only through the cross street's gap between corner buildings.
   */
  const crossCap = tier === 'max' ? kerbLimit.max : Infinity
  let crossDrawn = 0
  type Parked = Kerb & { at: { x: number; z: number; yaw: number }; y: number }
  const kerb: { index: number; bucket: number; cars: Parked[] }[] = [0, 1, 2].map(() => ({ index: -99, bucket: -1, cars: [] }))
  function parked(z: number, path: ReturnType<typeof frame>, eye: { x: number; z: number }, fleet?: Fleet) {
    // Lite draws its kerb cars itself (the shared lite body), a few nearest ahead; the fleet is for photo tiers.
    if (!photo) fleet = undefined
    const cap = photo ? Math.min(kerbCap, crossCap - crossDrawn) : kerbLimit.lite
    const bucket = Math.floor(Math.max(z, 0) / (length / 2))
    let n = 0
    for (let i = Math.max(0, Math.floor((z - 6) / length)); i <= Math.floor((z + kerbAhead) / length); i++) {
      const s = route.at(i)
      if (s.index !== i) continue
      const slot = kerb[(i + 3) % 3]
      if (slot.index !== i) {
        slot.index = i
        slot.bucket = -1
        slot.cars = kerbCars(s).map((k) => ({ ...k, at: { x: 0, z: 0, yaw: 0 }, y: lift(k.d) }))
      }
      const cars = slot.cars
      if (slot.bucket !== bucket) {
        slot.bucket = bucket
        for (let k = 0; k < cars.length; k++) {
          const p = path(cars[k].x, cars[k].d)
          cars[k].at.x = p.x
          cars[k].at.z = p.z
          cars[k].at.yaw = p.yaw
        }
      }
      for (let k = 0; k < cars.length; k++) {
        const c = cars[k]
        if (c.d - z < -6 || c.d - z > kerbAhead) continue
        if (n >= cap || (fleet && fleet.room() <= 0)) return
        if (Math.hypot(eye.x - c.at.x, eye.z - c.at.z) <= nearEye) continue
        n++
        if (fleet) fleet.car(c.at, c.y, c.yaw, 0, route.seed, c.key)
        else car(c.x, -c.d, true, c.tint, c.yaw ? -1 : 1, 0, liteSizes.street)
      }
    }
  }
  // sub: share of the next tick already elapsed (0..1); only moving cars use it, so they glide between ticks.
  return (z: number, next: number, tick: number,eye:{x:number;z:number}, fleet?: Fleet, near?: Pedestrians, runner?: Point, sub = 0) => {
    fleet?.begin()
    const path = frame(route, z)
    begin(path, eye, z, lift, near, runner, tick / c.hz)
    const items=route.slots.flatMap(s=>s.items)
    const time = tick / c.hz
    // Cross traffic: every car of a cross road in view, those within `crossNear` of the path first (they include
    // every car that can collide, drawn exactly where it collides); on max the far ones only up to `crossCap` cars.
    crossDrawn = 0
    for (let pass = 0; pass < 2; pass++)
      for (let j = 0; j < items.length; j++) {
        const item = items[j]
        // A scooter reuses the traffic pose but is drawn as boxes below, not as a car (no brand, no car batch).
        if ((!item.flow && item.traffic === undefined) || item.obstacle.kind === 'scooter') continue
        const dz = item.z - z
        if (dz < -7 || dz > 80) continue
        const w = width(route, item.z)
        const dir = item.flow ? item.flow.dir : item.dir ?? 1
        const n = item.flow ? cars(item, tick + sub, flowCars, flowReach(w)) : crossCars(item, tick + sub, w, flowCars)
        for (let k = 0; k < n; k++) {
          const cx = item.flow ? flowX(item, flowCars[2 * k], w) : flowCars[2 * k]
          if (Math.abs(cx) >= 40 || (Math.abs(cx) <= crossNear) !== (pass === 0) || (pass === 1 && crossDrawn >= crossCap)) continue
          const at = path(cx, item.z)
          if (Math.hypot(eye.x - at.x, eye.z - at.z) <= nearEye) continue
          crossDrawn++
          if (fleet) fleet.car(at, lift(item.z), -dir * Math.PI / 2, cx * dir, route.seed, Math.round(item.z * 100) + flowCars[2 * k + 1], true)
          else car(cx, -item.z, false, item.obstacle.color, dir)
        }
      }
    for (let j = 0; j < items.length; j++) {
      const item = items[j],
        dz = item.z - z
      // Van officers are drawn as long as their van is (vanReach), not cut by their post's distance: their posts
      // lie 8 to 43 m past the van, so the post rule (reach) hid the whole run-out on lite and medium.
      // Roadworks cones stay visible from 40 m on every tier (lite reach is 31).
      const limit = item.obstacle.kind === 'works' ? Math.max(reach, worksLaw.seen) : item.vehicle ? 80 : item.from ? vanReach : reach
      if (dz < -7 || dz > limit) continue
      const w = width(route, item.z)
      if (item.flow || (item.traffic !== undefined && item.obstacle.kind !== 'scooter')) continue // cars drawn above
      if (item.obstacle.kind === 'scooter') {
        // Deck, stem and two wheels along the crossing. The pose is the simulation's, including outside the lanes.
        const { lane, slide } = pose(item, tick + sub)
        const x = (lane + slide) * w
        const dir = item.dir ?? 1
        const paint = item.obstacle.color
        add(x, 0.22, -item.z, 1.1, 0.07, 0.28, paint)
        add(x + dir * 0.42, 0.55, -item.z, 0.06, 0.62, 0.06, 0xc8ccd0)
        add(x - dir * 0.38, 0.12, -item.z, 0.16, 0.18, 0.08, 0x1a1a1a)
        add(x + dir * 0.38, 0.12, -item.z, 0.16, 0.18, 0.08, 0x1a1a1a)
        continue
      }
      if (item.obstacle.kind === 'works') {
        const x0 = item.lane * w,
          x1 = (item.lane + (item.wide ?? 2) - 1) * w
        add((x0 + x1) / 2, 0.45, -item.z, Math.abs(x1 - x0) + 0.7, 0.16, 0.28, item.obstacle.color)
        for (const lx of [x0, x1]) {
          add(lx, 0.38, -item.z, 0.28, 0.7, 0.28, 0xffb000)
          add(lx, 0.82, -item.z, 0.12, 0.16, 0.12, 0xfff3c4)
        }
        continue
      }
      const { lane, lean, slide, age, open } = pose(item, tick)
      const x = (lane + slide) * w
      if (item.vehicle || item.obstacle.id === 'car') {
        // A parked car stands along the path.
        const cx = x
        const at = path(cx, item.z)
        if (Math.abs(cx) < 40 && Math.hypot(eye.x - at.x, eye.z - at.z) > nearEye)
          if (fleet) {
            const dir = item.dir ?? 1
            const parked = item.traffic === undefined
            fleet.car(at, lift(item.z), parked ? 0 : -dir*Math.PI/2, parked ? 0 : cx*dir,
              route.seed, Math.round(item.z*100), true)
          } else car(cx, -item.z, item.traffic === undefined, item.obstacle.color, item.dir ?? 1)
        continue
      }
      if (item.obstacle.kind === 'power') {
        // Rules 9 pickup: a spinning, bobbing diamond in its colour; shield tall and flat, magnet wide, radio slim.
        if (item.z > next) {
          const [w, h, d] = token[item.obstacle.id] ?? token.shield
          tokens.put(x, 1.05 + 0.12 * Math.sin(time * 4 + item.z), -item.z, w, h, d, item.obstacle.color, 'plain', 0, 0, time * 3)
        }
        continue
      }
      if (item.obstacle.kind === 'cash') {
        if (item.z > next) {
          const y = 0.86 + 0.13 * Math.sin(time * 4)
          money.put(x, y, -item.z, 0.97, 0.27, 0.54, map ? 0xffffff : item.obstacle.color, 'plain', 0, 0.68)
          if (!map) add(x, y, -item.z, 0.16, 0.29, 0.57, cream, 'plain', 0, 0.68)
        }
        continue
      }
      if (item.from && item.enter !== undefined && tick < item.enter) {
        // Van officer on his way from the sliding door to his post (blocks nobody yet).
        if (tick < item.from.tick) continue
        const u = (tick - item.from.tick) / (item.enter - item.from.tick)
        const x0 = item.from.side * (ambush.side - 0.4),
          d0 = item.from.z - 1.6
        // Along the van's front to its corner towards the path, then straight to the post: never through the body.
        const xc = item.from.side * (ambush.side - vanClear.x - vanClear.gap),
          x1 = lane * w,
          a = Math.abs(x0 - xc),
          b = Math.hypot(x1 - xc, item.z - d0),
          run = u * (a + b),
          v = Math.max(0, (run - a) / b),
          k = clamp((run - a + 0.8) / 1.6)
        // Arguments in person() order: walk, lean, swing, fall, f, reach (none), distance run, heading, seed.
        person(item.obstacle, run < a ? x0 + ((xc - x0) * run) / a : xc + (x1 - xc) * v, -(d0 + (item.z - d0) * v),
          time * 10, 0, 0, 0, -1, 0, run,
          Math.atan2(-((xc - x0) / a) * (1 - k) - ((x1 - xc) / b) * k, ((item.z - d0) / b) * k), route.seed + Math.round(item.z * 100))
        continue
      }
      // The centre comes from pose, including its nine-tick transition. Distance
      // along the lateral step is independent of frame rate and seek order.
      const turn = -Math.sign(slide) * Math.PI / 2
      const step = slide ? (1 - Math.abs(slide)) * w : NaN
      const seed = route.seed + Math.round(item.z * 100)
      if (item.against) {
        // Rules 5: a grandmother against the chaser waits on the kerb, warns like an officer, steps into the lane
        // and faces the chaser (who comes from behind the runner) with her arms out.
        const at = Math.max(-1.6, Math.min(1.6, lane + slide))
        person(item.obstacle, at * w, -item.z, slide * 6, lean, 0, 0, 1, Math.abs(lane) > 1 ? 0.3 : 1,
          Math.abs(at) === 1.6 ? NaN : step, Math.abs(at) === 1.6 ? 0 : turn, seed)
        continue
      }
      const side = lane < 0 ? -1 : 1
      const fall = open ? clamp(age / 22) * clamp((c.stun * c.hz - age) / 25) : 0
      person(item.obstacle, x + (side * 4.25 - x) * fall, -item.z, slide * 6, lean, 0, fall * side, 1, 0, step, turn, seed)
      if (item.helper && age >= -80 && age < 180) {
        const inRoad = clamp((age + 80) / 72) * clamp((110 - age) / 85)
        const sx = (1 - inRoad) * side * 5.25 + inRoad * (x - 1)
        // Wind up, swing through the strike, hold the bag up for 0.75 s so it reads from afar, then lower it.
        const swing = age < 0 ? clamp(1 + age / 30) : clamp(1 - (age - 45) / 30)
        const moving = inRoad > 0 && inRoad < 1
        const heading = (age < 0 ? -side : side) * Math.PI / 2
        person(item.helper, sx, -item.z + 0.32, inRoad > 0.95 ? 0 : time * 8, 0, swing, 0, 1, 0,
          moving ? Math.abs(sx - (age < 0 ? side * 5.25 : x - 1)) : NaN, moving ? heading : 0, seed + 1)
        if (age >= 0 && age < 25)
          for (let k = 0; k < 8; k++) {
            const a = (k * Math.PI) / 4,
              r = 0.51 + age * 0.038
            add(x + Math.cos(a) * r, 1.7 + Math.sin(a) * r, -item.z + 0.45, 0.32, 0.1, 0.1, 0xffdb39, 'plain', a)
          }
      }
    }
    vanCount = 0
    for (const s of route.slots) {
      if (s.index < 0) continue
      const start = s.index * length
      if (start - z > 110 || start + length - z < -10) continue
      if (s.type.id === 'crossing')
        // Pedestrian lights at the zebra: green while the cross road's car is outside the lanes.
        for (const zc of crossRoads(s)) {
          if (zc - z < -8 || zc - z > 80) continue
          const carItem = s.items.find((a) => a.vehicle && a.z === zc)
          let go = !carItem || pose(carItem, tick).open
          // Rules 6: red while a car of either carriageway is in the lanes or due in them within `flow.warn`.
          for (const a of s.items)
            if (a.flow && a.road === zc && (!pose(a, tick).open || !pose(a, tick + flow.warn).open)) go = false
          for (const e of [-1, 1]) {
            const d = zc - crossHalf - 0.9 - 0.17
            add(e * 6.0, 3.22, -d, 0.2, 0.2, 0.03, go ? 0x3a1010 : 0xff3527)
            add(e * 6.0, 2.8, -d, 0.2, 0.2, 0.03, go ? 0x3cff6a : 0x0f2a16)
          }
        }
      if (s.type.id === 'pavement')
        // Traffic on the road beside the pavement: one lane away from the camera, one towards it.
        for (let k = 0; k < 3; k++)
          for (const [r, x] of pavementRoad.entries()) {
            const speed = r ? -12 : 13
            const along = (((k * 36 + r * 18 + s.index * 17 + speed * time) % length) + length) % length
            const d = start + along
            if (d - z < -6 || d - z > 70) continue
            if (fleet) fleet.car(path(x,d),lift(d)-0.15,r ? Math.PI : 0,Math.abs(speed)*time,
              route.seed, s.index*6+k*2+r)
            else car(x, -d, true, [0x8a2f2f, 0x2f4f7a, 0xbfbfbf][(k + r) % 3], r ? -1 : 1, -0.15, liteSizes.street)
          }
      const v = s.van
      if (!v || Math.abs(v.z - z) > vanReach) continue
      const state = vanState(v, tick)
      if (state && vanCount < 3) {
        vanAt[3 * vanCount] = v.side * ambush.side
        vanAt[3 * vanCount + 1] = v.z
        vanAt[3 * vanCount++ + 2] = clamp((tick - v.roll) / (v.stop - v.roll))
      }
      if (fleet) {
        if (state) fleet.van(path(state.x,v.z),lift(v.z),v.side,state.door,state.x)
      } else van(v, tick)
      // Background runners: they jog towards the van, flee when the doors open, one is caught at a post.
      if (tick < v.roll - 60) continue
      const caught = Math.floor(sample(route.seed, s.index, 400) * 3)
      const w = width(route, v.z),
        edge = 1.5 * w + 0.9,
        post = v.officers[v.officers.length - 1]
      for (let k = 0; k < 3; k++) {
        const def = content.obstacles.get(k === 1 ? 'hoodie-pixel' : 'hoodie')
        const flee = v.open + 15 + k * 6
        const dodge = k === 0 ? -1 : k === 2 ? 1 : v.side
        let d = v.z + 40 + 8 * k - (3 * (Math.min(tick, flee) - (v.roll - 60))) / c.hz,
          x = (k - 1) * w * 0.9,
          f = 1,
          phase = time * 9 + k
        const approach = d, startX = x
        let travel = 3 * (tick - (v.roll - 60)) / c.hz
        let turn = 0
        if (tick >= flee) {
          const dt = (tick - flee) / c.hz
          f = -1
          if (k === caught && post?.enter !== undefined) {
            const u = clamp((tick - flee) / (post.enter + 10 - flee))
            x += (dodge * edge - x) * u
            d += (post.z + 1.2 - d) * u
            if (u >= 1) phase = 0
          } else {
            x += (dodge * Math.min(placeAt(route, d).walk[dodge < 0 ? 0 : 1], 6.9) - x) * clamp(dt / 1.6)
            d += 7.6 * dt
          }
        }
        if (d - z < -6 || d - z > 75) continue
        if (tick >= flee) {
          const dx = x - startX, dz = d - approach
          const seconds = (tick - flee) / c.hz
          const straight = Math.max(0, seconds - 1.6) * 7.6
          const split = k !== caught || post?.enter === undefined ? straight : 0
          travel = phase === 0 ? NaN : 3 * (flee - (v.roll - 60)) / c.hz + Math.hypot(dx, dz - split) + split
          if (!split && phase) turn = Math.atan2(-dx, dz)
        }
        person(def, x, -d, phase, 0, 0, 0, f, 0, travel, turn, route.seed + k)
      }
    }
    // Walkers on both sides: the right side walks away from the camera (backs visible), the left towards it.
    // One background runner in a hoodie jogs on each side as well.
    const section=route.typeAt(Math.floor(z/length))
    const count=Math.max(2,section.crowd+(tier==='max'?1:-1))
    for (const side of [-1, 1]) {
      for (let n = 0; n < count; n++) {
        const along = n * 46/count + side * time * 1.08 + side * 4
        const pos = along + 46 * Math.ceil((z - 6 - along) / 46)
        const def = content.obstacles.get(['scarf', 'beret', 'trench', 'puffer'][(n + side + 1) % 4])
        const wx = aroundVan(side * placeAt(route, pos).walk[side < 0 ? 0 : 1], pos)
        person(def, wx, -pos, time * 6 + n, 0, 0, 0, -side,
          0, time * 1.08 + n * 0.37, veer, route.seed + side * (n + 1))
      }
      const along = side * time * 3.3 + side * 11
      const pos = along + 60 * Math.ceil((z - 6 - along) / 60)
      const pixel = (Math.floor(pos / 60) + side) % 3 === 0
      const walk = placeAt(route, pos).walk[side < 0 ? 0 : 1],
        lane = walk > 5 ? walk - 0.7 : walk
      const jx = aroundVan(side * lane, pos)
      person(content.obstacles.get(pixel ? 'hoodie-pixel' : 'hoodie'), jx, -pos, time * 10, 0, 0, 0, -side,
        0, time * 3.3, veer, route.seed + side * 17)
    }
    parked(z, path, eye, fleet)
    fleet?.end()
    end()
  }
}
