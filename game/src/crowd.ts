import { swing } from './fork'
import {bendAt,frame,width} from './path'
import {Route,length} from './routes'
import {skull,faceMaterial} from './skins/anatomy'
import * as T from 'three'
import { content } from './content'
import { config as c } from './config'
import { pose, cars, flow, type Item } from './world'
import { rideAt, seen } from './hazards'
import { liteCarGeometry, liteCarMaterial, liteSizes } from './visual/litecar'
import type { Obstacle } from './registry'
import type { Tier } from './look'
import type { Actor } from './simulation'

import {batch,atlasMaterial,bundleGeometry,faceOf,looks,type Cell,type SecondSheet} from './skins/cast'
import { camoRect, trouserRect } from './visual/cloth'
import { seeThrough } from './visual/clear'
import { threat } from './visual/threat'
import { patchColors, pixelSquares } from './pixel'
import { ground } from './places'
import { ambush, sample, type Van } from './routes'
import { crossHalf, crossRoads, kerbCars, life, type Kerb } from './scenery'
import { jogOffset, pavementRoad, roadCar, roadCars, roadSeen, walkAt } from './visual/joints'
import { clearance, held, longest, memory, type SideRoad } from './visual/kerbwait'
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

/**
 * Colours of the modelled officers and soldiers (visual/people.ts): coat, legs, cap. Their distant figures are the same
 * models; these are for the simple shape that stands in when more of one kind are in sight than have a place.
 */
const plain: Record<string, { coat: number; legs: number; cap: number }> = {
  navy: { coat: 0x2c3a5e, legs: 0x26314e, cap: 0x26314e },
  leather: { coat: 0x4f5463, legs: 0x26282e, cap: 0x2a2f3a },
  // The mean colours of the field pattern on the atlas, lifted for the grey fabric cells.
  cap: { coat: 0x858462, legs: 0x979468, cap: 0x7f7a5b },
  pixel: { coat: 0x898765, legs: 0x8f8c62, cap: 0x7f7a5b },
}

/** Who rides the scooters. */
const rider = content.obstacles.get('hoodie')

/** Batches and the person builder shared by the run and the cast preview (tools/cast.html). */
export function people(scene: T.Scene, photo: boolean, map?: T.Texture, cast?: T.Texture,faces?:T.Texture,tier="medium") {
  const atlas = photo ? cast : undefined
  // Medium and Max: far officers wear the near officers' pixel pattern from the `cloth` sheet (no new texture).
  const sheet: SecondSheet = { value: atlas ?? null }
  const blocks = batch(scene, new T.BoxGeometry(), seeThrough(atlasMaterial(atlas, true, sheet)), 1400)
  const curves = photo ? batch(scene, new T.SphereGeometry(0.5, 6, 4), seeThrough(atlasMaterial(atlas, false, sheet)), 420) : blocks
  // Marks the instance just put (a full batch drops the put, and then nothing is marked).
  const camoCell = (b: typeof blocks, rect: readonly number[]) => {
    if (b.mesh.count < b.mesh.instanceMatrix.count)
      b.mesh.geometry.getAttribute('cell').setXYZW(b.mesh.count - 1, rect[0], rect[1], -(rect[2] - rect[0]), camoDensity)
  }
  const headMat=seeThrough(faces?faceMaterial(faces):new T.MeshLambertMaterial())
  // Lite heads are plain shaded spheres a few pixels tall on a phone: 7 x 6 segments (70 triangles, was 252)
  // keep the lite pavement peak under its triangle budget now that the opponent stays in view.
  const heads=batch(scene,photo?skull(14,10):skull(7,6),headMat,48)
  const money = batch(scene, bundleGeometry(), new T.MeshBasicMaterial({ map: map ?? null }), 32)
  money.mesh.name = 'cash'
  // Printed paper reads grey on a pale pavement: a greener ink, bright enough to find in the crowd.
  if (map) (money.mesh.material as T.MeshBasicMaterial).color.setRGB(0.62, 1.12, 0.6)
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
  /** The next person is startled by the run (visual/alive.ts): height of the jump and share of the head's turn. */
  let hop = 0, stare = 0
  // Near batch slots go to the people closest to the camera: the previous frame's distances of every
  // candidate give the cut-off (frames are coherent), so a jogger next to the camera never loses his
  // slot to a walker further on. Preallocated, no per-frame allocation.
  const seen = new Float32Array(64)
  const spot = { x: 0, z: 0, yaw: 0 }
  let seenCount = 0, cutoff = Infinity
  function person(def: Obstacle, x: number, z: number, walk: number, lean: number, swing = 0, fall = 0, f = 1, reach = 0,
    distance = NaN, turn = 0, seed = 0) {
    // Those who block the run are lit a little brighter than the passers-by (visual/threat.ts).
    const gain = def.kind === 'officer' ? threat.far : 1
    blocks.gain(gain)
    curves.gain(gain)
    figure(def, x, z, walk, lean, swing, fall, f, reach, distance, turn, seed)
    blocks.gain(1)
    curves.gain(1)
  }
  function figure(def: Obstacle, x: number, z: number, walk: number, lean: number, swing: number, fall: number, f: number, reach: number,
    distance: number, turn: number, seed: number) {
    const location=transform?.(x,-z,spot)
    if(camera&&location&&Math.hypot(location.x-camera.x,location.z-camera.z)<1.55){crowdProbe.on?.(seed,'eye',x,-z);return}
    const { id } = def
    const off = Math.abs(-z - origin)
    // Keep slots for the close pavement and joggers regardless of draw order.
    const near = tier === 'max' ? 25 : 14
    const close = Math.abs(x) <= 10 && off <= near
    // Officers and soldiers beyond that range, or refused a place in it, are the same models with fewer triangles.
    if (batch3d && location && (close || (batch3d.modelled && def.kind === 'officer'))) {
      // People out of the narrow portrait view (more than about 25 degrees off the line from the camera to the
      // runner, or behind it) rank after everyone in view.
      let range = camera ? Math.hypot(location.x - camera.x, location.z - camera.z) : 0
      if (camera && target) {
        const ax = target.x - camera.x, az = target.z - camera.z
        const aim = Math.hypot(ax, az)
        if (aim > 0.1 && range > 0.1 && (ax * (location.x - camera.x) + az * (location.z - camera.z)) / (aim * range) < 0.9) range += 40
      }
      if (close && seenCount < seen.length) seen[seenCount++] = range
      const yaw = location.yaw + (f > 0 ? Math.PI : 0) + turn
      const dx = (target?.x ?? location.x) - location.x
      const dz = (target?.z ?? location.z) - location.z
      const angle = Math.atan2(-dx, -dz) - yaw
      const toward = Math.atan2(Math.sin(angle), Math.cos(angle))
      // Startled, they look over the shoulder too.
      const interest = target ? (1 - T.MathUtils.smoothstep(Math.hypot(dx,dz),6 + 20 * stare,13 + 20 * stare)) *
        (1 - T.MathUtils.smoothstep(Math.abs(toward),1.4 + 1.2 * stare,2 + 1.2 * stare)) : 0
      const kind = def.kind === 'officer' || def.kind === 'runner' ? def.kind :
        id === 'scarf' || id === 'beret' ? 'grandmother' : 'woman'
      const put = (away: boolean) => batch3d!.put(kind,location.x,(floor?.(-z) ?? 0) + hop,location.z,yaw,distance,
        Math.max(-1.3,Math.min(1.3,toward)),lean,swing,fall * f,reach + hop * 5,seconds,seed,interest,id,
        clamp((near - off) / 3),away)
      const full = close && range <= cutoff && put(false)
      if (full || (batch3d.modelled && def.kind === 'officer' && put(true))) {
        if (lean) for (let s = -1; s <= 1; s += 2)
          add(x + lean * 0.3, 2.15 + s * 0.069, z, 0.23, 0.065, 0.09, 0xffbf22, 'plain', -s * lean * 0.71)
        crowdProbe.on?.(seed, full ? 'near' : 'far', x, -z)
        return
      }
    }
    const police = def.kind === 'officer',
      jogger = def.kind === 'runner',
      // Medium and Max: until the models are in, every officer wears the chaser's pixel-pattern uniform at every distance, as
      // the near batch does; after that nobody does.
      plainly = batch3d?.modelled && police ? plain[id] : undefined,
      uniform = photo && police && !plainly,
      pixel = uniform || (id === 'pixel' && !plainly) || id === 'hoodie-pixel'
    const look = looks[uniform ? 'pixel' : id]
    const head = x + lean * 0.34 + fall * 0.55
    const top = 1.69 - Math.abs(fall) * 0.36
    const body = x + lean * 0.15 + fall * 0.3
    const angle = -lean * 0.24 - fall * 0.55
    const coat = look.coat[0],
      coatCell = look.coat[1]
    // Medium and Max: an officer the full near batch refuses keeps the matched far figure (same uniform, height
    // and build) instead of the block figure, so a van officer never changes his look on the way to his post.
    const far = off > near || (!!batch3d && police)
    const plainest = off > plainPeople
    crowdProbe.on?.(seed, far ? 'far' : 'detail', x, -z)
    if(far){
      // Medium and Max: the height, build and skin of the near figure that takes over at the boundary
      // (grandmother 0.9, woman 0.95 of an officer's height).
      const k = photo ? (id === 'scarf' || id === 'beret' ? 0.9 : id === 'trench' || id === 'puffer' ? 0.95 : 1) : 1
      // With the cloth sheet the uniform (and a pixel-pattern hoodie) takes the near figure's pattern, untinted
      // like the near batch's cloth (shape.ts: a texture's tint defaults to white).
      const camo = clothOn && (uniform || id === 'hoodie-pixel'), tint = camo ? 0xffffff : plainly?.coat ?? coat
      round(body,1.14*k,z,.61*k*(photo?.8:1),.92*k,.44*k,tint,coatCell,angle)
      if (camo) camoCell(curves, camoRect)
      round(head,1.69*k,z,.235*k,.31*k,.23*k,photo?0xdca482:skin)
      if (!plainest) round(head,1.78*k,z,.255*k,.19*k,.27*k,look.hair)
      if(uniform && !plainest)add(head,1.86,z,.27,.09,.28,camo ? 0xffffff : 0x5f6b45,'ripstop')
      if (uniform && camo && !plainest) camoCell(blocks, camoRect)
      if (plainly) add(head, 1.86, z, .27, .09, .28, plainly.cap, 'ripstop')
      if (!plainest) for(let s=-1;s<=1;s+=2){round(body+s*.26*k*(photo?.85:1),1.15*k,z,.15*k*(photo?.85:1),.78*k,.18*k,tint,coatCell,s*.11,s*.26*Math.sin(walk))
        if (camo) camoCell(curves, camoRect)}
      if(lean)add(head+lean*.27,2.13,z,.25,.09,.11,0xffbf22)
      if (plainest) {
        for (let s = -1; s <= 1; s += 2) add(x + s * 0.115 * k, 0.42 * k, z, 0.17 * k, 0.84 * k, 0.2 * k, camo && uniform ? 0x465138 : plainly?.legs ?? look.legs[0], look.legs[1], 0, s * 0.22 * Math.sin(walk))
        return
      }
      for(let s=-1;s<=1;s+=2){round(x+s*.115*k,.46*k,z,.21*k,k,.26*k,camo && uniform ? 0xffffff : plainly?.legs ?? look.legs[0],look.legs[1],0,s*.22*Math.sin(walk))
        if (camo && uniform) camoCell(curves, trouserRect)}
      if(pixel && !camo)for(const q of pixelSquares(4))add(body+q.x*.08*k,(1.14+q.y*.07)*k,z+f*.23*k,.12*k,.1*k,.02,q.color)
      return
    }
    const at = (dz: number) => z + f * dz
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
    startle(jump: number, look: number) {
      hop = jump
      stare = look
    },
    add,
    round,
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
/** The same for the passers-by who look for a gap (visual/kerbwait.ts). */
const waitCars = new Float64Array(24)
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
 * Kerb-parked cars in view at most (`carsAhead` with three cars of every five slots, both sides): room for all of
 * them, so none goes when another car comes. Beyond `plainFrom` a car costs about 700 triangles on medium and max.
 */
export const kerbLimit = 12
/** Half-width and half-length of the room a car leaves the camera: the largest car (1.8 by 4.4 m) and 0.4 m around it. */
const eyeRoom = { x: 1.3, z: 2.6 }
/**
 * Whether the camera is inside a car standing at `at`, turned by `yaw` on top of the path's own turn. Only such a car is
 * left out: one the camera passes on the next lane is still in the picture, and going there looks like a glitch.
 */
export function inCar(eye: { x: number; z: number }, at: { x: number; z: number; yaw: number }, yaw = 0) {
  const c = Math.cos(at.yaw + yaw), s = Math.sin(at.yaw + yaw), x = eye.x - at.x, z = eye.z - at.z
  return Math.abs(x * c - z * s) < eyeRoom.x && Math.abs(x * s + z * c) < eyeRoom.z
}
/**
 * Cars of every kind are drawn from `carsBehind` the runner (past the camera) to this far ahead: a section, the least
 * that is always built. Where the haze closes earlier it hides them, and they start there (`crowd`).
 */
export const carsAhead = length
const carsBehind = 9
/** From this far (metres) a person is a few pixels wide: body, head and legs alone, a third of the far figure's triangles. */
const plainPeople = 40
/**
 * Passers-by: places for them stand `gap` metres apart on each side and move at `walk` (joggers `jogGap`, `jog`), so everyone
 * comes into sight at the end of the view and leaves it behind the camera. `gap` gives the fullest place, the pavement on max,
 * its six people in 46 m; elsewhere some places stay empty.
 */
const passers = { gap: 46 / 6, full: 6, walk: 1.08, jogGap: 60, jog: 3.3 }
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
export function crowd(scene: T.Scene, route:Route, photo: boolean, map?: T.Texture, cast?: T.Texture,faces?:T.Texture,tier="medium", rail?: (section: number) => boolean) {
  const { person, startle, add, round, money, tokens, begin, end, auto } = people(scene, photo, map, cast,faces,tier)
  const cream = 0xffecd4
  const lift = (d: number) => ground(route, d)
  const ahead = scene.fog instanceof T.Fog ? Math.min(carsAhead, scene.fog.far * 1.2) : carsAhead
  const reach = tier === 'max' ? 67 : tier === 'medium' ? 39 : 31
  /**
   * A lite car at world z (minus path distance): across the path (cross traffic) or along it (parked, road), front
   * towards +x (across, dir 1) or along the path (dir 1). Cars that block have the simulation's footprint.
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
   * whenever another bend shapes the path (`bendAt`), never per frame: the street moves on that very frame, and cars
   * placed on the path of before stand beside it, out of sight. Drawn nearest first, after the
   * cars that block. Traffic never takes their place: a parked car that goes and comes back is a glitch.
   */
  type Parked = Kerb & { at: { x: number; z: number; yaw: number }; y: number }
  const kerb: { index: number; bend: number; cars: Parked[] }[] = [0, 1, 2].map(() => ({ index: -99, bend: NaN, cars: [] }))
  function parked(z: number, path: ReturnType<typeof frame>, eye: { x: number; z: number }, fleet?: Fleet) {
    // Lite draws its kerb cars itself (the shared lite body), a few nearest ahead; the fleet is for photo tiers.
    if (!photo) fleet = undefined
    const bend = bendAt(route, z)
    let n = 0
    for (let i = Math.max(0, Math.floor((z - carsBehind) / length)); i <= Math.floor((z + ahead) / length); i++) {
      const s = route.at(i)
      if (s.index !== i) continue
      const slot = kerb[(i + 3) % 3]
      if (slot.index !== i) {
        slot.index = i
        slot.bend = NaN
        slot.cars = kerbCars(s).map((k) => ({ ...k, at: { x: 0, z: 0, yaw: 0 }, y: lift(k.d) }))
      }
      const cars = slot.cars
      if (slot.bend !== bend) {
        slot.bend = bend
        for (let k = 0; k < cars.length; k++) {
          const p = path(cars[k].x, cars[k].d)
          cars[k].at.x = p.x
          cars[k].at.z = p.z
          cars[k].at.yaw = p.yaw
        }
      }
      for (let k = 0; k < cars.length; k++) {
        const c = cars[k]
        if (c.d - z < -carsBehind || c.d - z > ahead) continue
        if (n >= kerbLimit || (fleet && fleet.room() <= 0)) return
        if (inCar(eye, c.at)) continue
        n++
        if (fleet) fleet.car(c.at, c.y, c.yaw, 0, route.seed, c.key)
        else car(c.x, -c.d, true, c.tint, c.yaw ? -1 : 1, 0, liteSizes.street)
      }
    }
  }
  /** A rider on an unbranded kick scooter, crossing at x (metres) towards dir. */
  function scooter(item: Item, tick: number, w: number) {
    const { u, dir, rest } = rideAt(item.ride!, tick)
    const x = u * w, z = -item.z, front = x + dir * 0.5
    add(x, 0.1, z, 1.05, 0.06, 0.2, item.obstacle.color)
    add(x - dir * 0.12, 0.14, z, 0.6, 0.02, 0.17, 0x1d2026)
    for (const e of [-0.52, 0.56]) add(x + dir * e, 0.1, z, 0.2, 0.2, 0.06, 0x14161a, 'plain', Math.PI / 4)
    add(front, 0.6, z, 0.06, 1, 0.06, item.obstacle.color, 'plain', dir * 0.1)
    add(front - dir * 0.05, 1.08, z, 0.06, 0.05, 0.56, 0x1d2026)
    add(front + dir * 0.06, 0.92, z, 0.06, 0.1, 0.1, 0xfff3c4)
    // Standing on the deck, facing the way it goes, hands on the bar.
    person(rider, x - dir * 0.08, z, 0, 0, 0, 0, 1, rest ? 0 : 0.35, NaN, (dir * Math.PI) / 2, route.seed + Math.round(item.z * 100))
  }
  /** Road works across `wide` lanes from `lane`: striped boards on legs, a cone at each end, a lamp, and the dug-up patch. */
  function works(item: Item, w: number) {
    const a = (item.lane - 0.42) * w, b = (item.lane + item.wide! - 0.58) * w, z = -item.z
    const mid = (a + b) / 2, span = b - a, n = 4 * item.wide!
    add(mid, 0.03, z - 1.5, span * 0.86, 0.03, 1.9, 0x2b2622)
    add(mid + span * 0.2, 0.16, z - 1.7, span * 0.34, 0.3, 0.8, 0x6b5a48, 'plain', 0.12)
    for (const y of [0.55, 0.95])
      for (let k = 0; k < n; k++) add(a + ((k + 0.5) * span) / n, y, z, span / n, 0.22, 0.05, k % 2 ? 0xf4f4f0 : item.obstacle.color)
    for (const x of [a + 0.25, mid, b - 0.25]) {
      add(x, 0.53, z - 0.05, 0.07, 1.06, 0.07, 0x5c6066)
      add(x, 0.04, z, 0.12, 0.08, 0.6, 0x5c6066)
    }
    for (const x of [a, b]) {
      add(x, 0.03, z + 0.7, 0.4, 0.05, 0.4, 0xd8551c)
      add(x, 0.22, z + 0.7, 0.26, 0.34, 0.26, 0xf26a21)
      add(x, 0.42, z + 0.7, 0.18, 0.12, 0.18, 0xf4f4f0)
      add(x, 0.55, z + 0.7, 0.1, 0.16, 0.1, 0xf26a21)
    }
    add(mid, 1.15, z, 0.16, 0.18, 0.12, 0xffb52e)
  }
  const spot = { x: 0, z: 0, yaw: 0 }
  const onRoad = { x: 0, d: 0, yaw: 0, travel: 0 }
  /** Heading change of the last `line` (radians, the person() turn). */
  let drift = 0
  /** x of a background walker (or jogger) on `side` at path distance d; sets `drift` where the line bends. */
  function line(d: number, side: number, jog = false) {
    const at = (p: number) => {
      const w = walkAt(route, p, side)
      return side * (jog ? w + jogOffset(w) : w)
    }
    drift = -Math.atan((at(d + 0.2) - at(d - 0.2)) / 0.4)
    return at(d)
  }
  /** Cross roads of the live sections with cars on them, made once per section (visual/kerbwait.ts). */
  const roads: { index: number; list: SideRoad[] }[] = [0, 1, 2].map(() => ({ index: -99, list: [] }))
  function sideRoads(s: Route['slots'][number]) {
    const slot = roads[(s.index + 3) % 3]
    if (slot.index === s.index) return slot.list
    slot.index = s.index
    slot.list = []
    for (const near of s.items) {
      if (!(near.flow ? near.flow.dir === 1 : near.traffic !== undefined)) continue
      const lanes = near.flow ? s.items.filter((a) => a.flow && a.road === near.road) : [near]
      const w = width(route, near.z)
      slot.list.push({
        d: near.road ?? near.z,
        half: crossHalf + 0.4,
        lanes: lanes.map((a) => a.z),
        busy(k, x, time) {
          const item = lanes[k], now = time * c.hz
          const n = item.flow ? cars(item, now, waitCars, flowReach(w)) : crossCars(item, now, w, waitCars)
          for (let i = 0; i < n; i++) if (Math.abs((item.flow ? flowX(item, waitCars[2 * i], w) : waitCars[2 * i]) - x) < clearance.x) return true
          return false
        },
      })
    }
    return slot.list
  }
  /** Whether the walker of the last `atKerb` stands at a kerb. */
  let stands = false
  /** One per place in sight (up to 17 on a side, see `passers`): two people on one would work out their crossings anew in every frame. */
  const waits = Array.from({ length: 128 }, memory)
  /**
   * Whether place k of the walkers on `side` has someone, from the seed and the place alone, so that nobody comes or goes on the
   * way: as many people as the section is meant to have where the runner, at the nominal pace, meets them.
   */
  function taken(k: number, side: number) {
    const from = k * passers.gap + side * 4,
      meet = (from * c.speed.runner) / (c.speed.runner - side * passers.walk),
      type = route.typeAt(Math.max(0, Math.floor(meet / length))),
      // The pavement's kerb side is narrow and close: two people there, and the near batch keeps its slots for the rest.
      want = side < 0 && type.id === 'pavement' ? 2 : Math.max(2, type.crowd + (tier === 'max' ? 1 : -1))
    return sample(route.seed, k, 430 + side) < want / passers.full
  }
  /** Path distance of the walker or jogger `who` on `side` who would be at d by now, held back by cars on the side roads. */
  function atKerb(who: number, d: number, side: number, time: number, speed: number, jog = false) {
    let to = d
    stands = false
    for (const s of route.slots) {
      if (s.index < 0) continue
      const list = sideRoads(s)
      for (let i = 0; i < list.length; i++) {
        const road = list[i]
        if (Math.abs(road.d - d) > 30) continue
        const at = held(road, waits[who], line(road.d, side, jog), d, side, time, speed, speed + 1.4)
        if ((to - at) * side <= 0) continue
        to = at
        stands = at === road.d - side * road.half
      }
    }
    return to
  }
  const run = life(),
    alive = run?.alive(route, tier as Tier)
  /** Items of the live window, refilled each frame. */
  const items: Route['slots'][number]['items'] = []
  // sub: share of the next tick already elapsed (0..1); only moving cars use it, so they glide between ticks.
  // lead, x: the runner and where he is across the path (visual/alive.ts); front: his path distance; rival, rx: the chaser.
  return (z: number, next: number, tick: number,eye:{x:number;z:number}, fleet?: Fleet, near?: Pedestrians, runner?: Point, sub = 0, lead?: Actor, front = z, x = 0, rival?: Actor, rx = 0) => {
    fleet?.begin(eye)
    const road = frame(route, z)
    // What stands on an alley of a fork is placed from that alley's middle.
    let way = 0
    const path: typeof road = (x, d, out) => road(x + way, d, out)
    begin(path, eye, z, lift, near, runner, tick / c.hz)
    items.length = 0
    for (const s of route.slots) for (const item of s.items) items.push(item)
    const time = tick / c.hz
    // Cross traffic: every car of a cross road in view, those within `crossNear` of the path first (they include
    // every car that can collide, drawn exactly where it collides).
    for (let pass = 0; pass < 2; pass++)
      for (let j = 0; j < items.length; j++) {
        const item = items[j]
        if (!item.flow && item.traffic === undefined) continue
        const dz = item.z - z
        if (dz < -carsBehind || dz > ahead) continue
        const w = width(route, item.z)
        const dir = item.flow ? item.flow.dir : item.dir ?? 1
        const n = item.flow ? cars(item, tick + sub, flowCars, flowReach(w)) : crossCars(item, tick + sub, w, flowCars)
        for (let k = 0; k < n; k++) {
          const cx = item.flow ? flowX(item, flowCars[2 * k], w) : flowCars[2 * k]
          if (Math.abs(cx) >= 40 || (Math.abs(cx) <= crossNear) !== (pass === 0)) continue
          const at = path(cx, item.z, spot)
          if (inCar(eye, at, Math.PI / 2)) continue
          if (fleet) fleet.car(at, lift(item.z), -dir * Math.PI / 2, cx * dir, route.seed, Math.round(item.z * 100) + flowCars[2 * k + 1], 'blocks')
          else car(cx, -item.z, false, item.obstacle.color, dir)
        }
      }
    for (let j = 0; j < items.length; j++) {
      const item = items[j],
        dz = item.z - z
      // Van officers are drawn as long as their van is (vanReach), not cut by their post's distance: their posts
      // lie 8 to 43 m past the van, so the post rule (reach) hid the whole run-out on lite and medium.
      // Cars parked in a yard are seen as far as every other car: cut at the people's distance, the one at the yard's
      // end came out of nowhere halfway along it.
      const isCar = item.vehicle || item.obstacle.id === 'car'
      if (dz < (isCar ? -carsBehind : -7) || dz > (isCar ? ahead : item.from ? vanReach : item.obstacle.kind === 'cash' ? Math.max(reach, seen) : item.obstacle.kind === 'power' ? reach : ahead)) continue
      const w = width(route, item.z)
      if (item.flow || item.traffic !== undefined) continue // drawn above
      way = item.fork ? swing(route, item.z, item.fork) : 0
      const kerb = item.fork || route.typeAt(Math.floor(item.z / length)).id === 'lane' ? 3.5 : 5.25
      if (item.wide) {
        works(item, w)
        continue
      }
      if (item.ride !== undefined) {
        scooter(item, tick + sub, w)
        continue
      }
      const { lane, lean, slide, age, open } = pose(item, tick)
      const x = (lane + slide) * w
      if (isCar) {
        // A parked car stands along the path.
        const cx = x
        const at = path(cx, item.z, spot)
        if (Math.abs(cx) < 40 && !inCar(eye, at, item.traffic === undefined ? 0 : Math.PI / 2))
          if (fleet) {
            const dir = item.dir ?? 1
            const parked = item.traffic === undefined
            fleet.car(at, lift(item.z), parked ? 0 : -dir*Math.PI/2, parked ? 0 : cx*dir,
              route.seed, Math.round(item.z*100), 'blocks')
          } else car(cx, -item.z, item.traffic === undefined, item.obstacle.color, item.dir ?? 1)
        continue
      }
      if (item.obstacle.kind === 'power') {
        // Rules 9 pickup: a spinning, bobbing diamond in its colour; shield tall and flat, magnet wide, radio slim.
        if (item.z > (rival && item.obstacle.for === 'chaser' ? rival.lastZ : next) && !alive?.token(item.obstacle.id, x, item.z, time, add, tokens.put)) {
          const [w, h, d] = token[item.obstacle.id] ?? token.shield
          tokens.put(x, 1.05 + 0.12 * Math.sin(time * 4 + item.z), -item.z, w, h, d, item.obstacle.color, 'plain', 0, 0, time * 3)
        }
        continue
      }
      if (item.obstacle.kind === 'cash') {
        // The trail's way in: three chevrons painted on the road before its first bundle.
        if (item.trail === 0)
          for (let k = 1; k < 4; k++) {
            const d = item.z - k * 3.5
            if (d - z > -6) for (const e of [-1, 1]) add(x + e * 0.3, 0.03, -d, 0.2, 0.02, 0.95, 0xffd52e, 'plain', 0, 0, e * 0.7)
          }
        if (item.z > next) {
          const y = 0.86 + 0.13 * Math.sin(time * 4)
          const k = item.share ? 0.95 : 1.25
          const sway = 0.45 * Math.sin(time * 2.6 + item.z)
          const ink = map ? 0xffffff : item.obstacle.color
          money.put(x, y, -item.z, 0.97 * k, 0.27 * k, 0.54 * k, ink, 'plain', 0, 0.68, sway)
          // A regular bundle is two, one across the other.
          if (!item.share) money.put(x, y - 0.24, -item.z - 0.1, 0.97 * k, 0.24 * k, 0.54 * k, ink, 'plain', 0, 0.68, sway + 0.5)
          if (!map) add(x, y, -item.z, 0.16 * k, 0.29 * k, 0.57 * k, cream, 'plain', 0, 0.68, sway)
        }
        continue
      }
      if (item.helper) {
        // She waits at the kerb on the side she comes from, and is back there afterwards: the lane of the strike decides, the
        // officer's own lane changes before and after it.
        const to = pose(item, item.strike!).lane,
          side = to < 0 ? -1 : 1,
          x = to * w
        const inRoad = clamp((age + 80) / 72) * clamp((110 - age) / 85)
        const sx = (1 - inRoad) * side * kerb + inRoad * (x - 1)
        // Wind up, swing through the strike, hold the bag up for 0.75 s so it reads from afar, then lower it.
        const swing = age < 0 ? clamp(1 + age / 30) : clamp(1 - (age - 45) / 30)
        const moving = inRoad > 0 && inRoad < 1
        const heading = (age < 0 ? -side : side) * Math.PI / 2
        person(item.helper, sx, -item.z + 0.32, moving && inRoad <= 0.95 ? time * 8 : 0, 0, swing, 0, 1, 0,
          moving ? Math.abs(sx - (age < 0 ? side * kerb : x - 1)) : NaN, moving ? heading : 0, route.seed + Math.round(item.z * 100) + 1)
        if (age >= 0 && age < 25)
          for (let k = 0; k < 8; k++) {
            const a = (k * Math.PI) / 4,
              r = 0.51 + age * 0.038
            add(x + Math.cos(a) * r, 1.7 + Math.sin(a) * r, -item.z + 0.45, 0.32, 0.1, 0.1, 0xffdb39, 'plain', a)
          }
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
      person(item.obstacle, x + (side * (kerb - 1) - x) * fall, -item.z, slide * 6, lean, 0, fall * side, 1, 0, step, turn, seed)
    }
    way = 0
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
        // Traffic on the road beside the pavement: one lane away from the camera, one towards it, out of the side
        // street at one end and into the one at the other (visual/joints.ts).
        // A street with a tram gives it the first car's place in each lane, and the one behind it for its length (cities/lviv.ts).
        for (let k = rail?.(s.index) ? 1 : 0; k < roadCars - (rail?.(s.index) ? 1 : 0); k++)
          for (let r = 0; r < pavementRoad.length; r++) {
            const { x, d: along, yaw, travel } = roadCar(s.index, r, k, (tick + sub) / c.hz, onRoad)
            const d = start + along
            if (d - z < -carsBehind || d - z > ahead || !roadSeen(x, along, z - 5.7 - start)) continue
            if (fleet) fleet.car(path(x, d, spot), lift(d) - 0.15, yaw, travel, route.seed, s.index * 6 + k * 2 + r, 'road')
            else auto(x, -0.15, -d, liteSizes.street, [0x8a2f2f, 0x2f4f7a, 0xbfbfbf][(k + r) % 3], yaw)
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
            x += (dodge * Math.min(walkAt(route, d, dodge), 6.9) - x) * clamp(dt / 1.6)
            d += 7.6 * dt
          }
        }
        if (d - z < -6 || d - z > ahead) continue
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
    for (const side of [1, -1])
      for (const jog of [false, true]) {
        const gap = jog ? passers.jogGap : passers.gap,
          speed = jog ? passers.jog : passers.walk,
          start = side * (time * speed + (jog ? 11 : 4)),
          // Who comes towards the camera is ahead of their place after a wait: they leave the view that much later.
          behind = carsBehind + (side < 0 ? longest * passers.walk : 0)
        for (let k = Math.ceil((z - behind - start) / gap); k * gap + start <= z + ahead; k++) {
          if (!jog && !taken(k, side)) continue
          const n = k & 31,
            due = k * gap + start,
            pos = atKerb(n + (side < 0 ? 32 : 0) + (jog ? 64 : 0), due, side, time, speed, jog),
            look = jog ? (k % 3 ? 'hoodie' : 'hoodie-pixel') : ['scarf', 'beret', 'trench', 'puffer'][Math.floor(sample(route.seed, k, 432 + side) * 4)]
          const step = line(pos, side, jog)
          let away = 0
          if (run && lead) {
            run.react(route, k, side, step, pos, pos - front, !jog && !stands)
            away = run.startle.step
            startle(run.startle.hop, run.startle.look)
          }
          person(content.obstacles.get(look), aroundVan(step + side * away, pos), -pos, stands ? 0 : time * (jog ? 10 : 6) + n, 0, 0, side * away * 0.5, -side,
            0, stands ? NaN : time * speed + n * 0.37 - (due - pos) * side, veer + drift, route.seed + side * (jog ? 17 : (n & 15) + 1))
        }
      }
    startle(0, 0)
    if (alive && lead) {
      alive.birds(front, z, reach, time, add, round)
      if (tier === 'lite') {
        alive.guard(x, front, (lead.shieldUntil ?? 0) - tick, tick - (lead.absorbed ?? -99), tick, add)
        if (rival) alive.brew(lead, x, rival, rx, tick, add)
      }
    }
    parked(z, path, eye, fleet)
    fleet?.end()
    end()
  }
}
