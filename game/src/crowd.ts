import {frame,width} from './path'
import {Route,length} from './routes'
import {skull,faceMaterial} from './skins/anatomy'
import * as T from 'three'
import { content } from './content'
import { config as c } from './config'
import { pose, type Item } from './world'
import type { Obstacle } from './registry'

import {batch,atlasMaterial,bundleGeometry,looks,type Cell} from './skins/cast'
import { patchColors, pixelSquares } from './pixel'
import { ground, placeAt } from './places'
import { ambush, sample, type Van } from './routes'
import { crossHalf, crossRoads, pavementRoad } from './scenery'
const clamp = (x: number) => Math.max(0, Math.min(1, x))

/** Batches and the person builder shared by the run and the cast preview (tools/cast.html). */
export function people(scene: T.Scene, photo: boolean, map?: T.Texture, cast?: T.Texture,faces?:T.Texture,tier="medium") {
  const atlas = photo ? cast : undefined
  const blocks = batch(scene, new T.BoxGeometry(), atlasMaterial(atlas, true), 1400)
  const curves = photo ? batch(scene, new T.SphereGeometry(0.5, 6, 4), atlasMaterial(atlas, false), 420) : blocks
  const headMat=faces?faceMaterial(faces):new T.MeshLambertMaterial()
  // Lite heads are plain shaded spheres a few pixels tall on a phone: 7 x 6 segments (70 triangles, was 252)
  // keep the lite pavement peak under its triangle budget now that the opponent stays in view.
  const heads=batch(scene,photo?skull(14,10):skull(7,6),headMat,48)
  const money = batch(scene, bundleGeometry(), new T.MeshBasicMaterial({ map: map ?? null }), 8)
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
  function person(def: Obstacle, x: number, z: number, walk: number, lean: number, swing = 0, fall = 0, f = 1, reach = 0) {
    const location=transform?.(x,-z)
    if(camera&&location&&Math.hypot(location.x-camera.x,location.z-camera.z)<1.55)return
    const { id } = def
    const look = looks[id]
    const police = def.kind === 'officer',
      jogger = def.kind === 'runner',
      pixel = id === 'pixel' || id === 'hoodie-pixel'
    const head = x + lean * 0.34 + fall * 0.55
    const top = 1.69 - Math.abs(fall) * 0.36
    const body = x + lean * 0.15 + fall * 0.3
    const angle = -lean * 0.24 - fall * 0.55
    const [coat, coatCell] = look.coat
    const at = (dz: number) => z + f * dz
    if(Math.abs(-z-origin)>(tier==='max'?25:14)){
      round(body,1.14,z,.61,.92,.44,coat,coatCell,angle)
      round(head,1.69,z,.235,.31,.23,skin)
      round(head,1.78,z,.255,.19,.27,look.hair)
      for(const s of [-1,1])round(body+s*.26,1.15,z,.15,.78,.18,coat,coatCell,s*.11,s*.26*Math.sin(walk))
      if(lean)add(head+lean*.27,2.13,z,.25,.09,.11,0xffbf22)
      for(const s of [-1,1])round(x+s*.115,.46,z,.21,1,.26,look.legs[0],look.legs[1],0,s*.22*Math.sin(walk))
      if(pixel)for(const q of pixelSquares(4))add(body+q.x*.08,1.14+q.y*.07,at(.23),.12,.1,.02,q.color)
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
    const faceId=2+['leather','cap','navy','scarf','beret','trench','puffer'].indexOf(({pixel:'leather',hoodie:'navy','hoodie-pixel':'cap'} as Record<string,string>)[id]??id)
    heads.put(head,top,z,.24,.31,.25,faces?0xffffff:skin,'plain',angle,0,f>0?Math.PI:0)
    heads.mesh.geometry.getAttribute('cell').setXY(heads.mesh.count-1,faceId%3,2-Math.floor(faceId/3))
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
      for (const f2 of [-1, 1]) {
        for (const q of pixelSquares(9)) add(body + q.x * 0.07, 1.16 + q.y * 0.075, z + f2 * 0.2, 0.1, 0.08, 0.02, q.color)
        for (const s of [-1, 1]) for (const q of pixelSquares(3)) add(x + s * 0.12 + q.x * 0.03, 0.62 + q.y * 0.07, z + f2 * look.legW * 0.66, 0.07, 0.07, 0.02, q.color)
      }
    if (jogger) {
      // Background runner: both arms pump, hood down on the back.
      arm(1)
      round(head, top - 0.18, at(-0.2), 0.36, 0.2, 0.14, look.coat[0], look.coat[1])
      return
    }
    if (police) {
      arm(1)
      if (pixel)
        // The small blue-yellow sleeve patch, the only insignia.
        for (const [k, tint] of patchColors.entries()) add(body - 0.39, 1.36 - k * 0.07, z, 0.02, 0.07, 0.13, tint)
      add(body, 0.92, at(0.19), 0.54, 0.08, 0.04, 0x1c1c22)
      add(body + 0.14, 0.92, at(0.215), 0.09, 0.11, 0.02, 0xc9ccd2)
      add(head + 0.17, top - 0.02, at(0.02), 0.03, 0.13, 0.03, 0xf2f2ee)
      if (pixel) round(head, top + 0.16, at(0.01), 0.29, 0.12, 0.3, 0x5f6b45, 'ripstop')
      if (id === 'leather') {
        add(head, top + 0.2, at(0.08), 0.32, 0.05, 0.12, 0x141521)
        add(body + 0.035, 1.15, at(0.195), 0.012, 0.56, 0.01, 0x9a9ea6)
      }
      if (id === 'cap') {
        round(head, top + 0.17, at(0.02), 0.305, 0.126, 0.31, 0x6a645c, 'tweed')
        add(head, top + 0.13, at(0.21), 0.34, 0.03, 0.14, 0x5e5850, 'tweed', 0, 0.2 * f)
        add(body - 0.3, 1.12, z, 0.1, 0.34, 0.3, 0xffffff, 'newspaper')
      }
      if (id === 'navy') {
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
    begin(path?:ReturnType<typeof frame>,eye?:{x:number;z:number},at=0,lift?:(d:number)=>number) {
      camera=eye;transform=path;origin=at
      heads.mesh.count=0
      if(path)for(const b of [blocks,curves,money,heads])b.turn(path,lift)
      blocks.mesh.count = curves.mesh.count = money.mesh.count = 0
    },
    end() {
      blocks.flush()
      curves.flush()
      money.flush()
      heads.flush()
    },
  }
}
/**
 * Visual x of a crossing car: inside the lanes exactly where the simulation has it, outside them it drives on
 * along the cross road to 40 m either side, so it comes out of a side street and disappears into the other.
 */
export function crossX(item: Item, tick: number, lane: number) {
  const t = (((tick - item.traffic!) % 210) + 210) % 210
  const xs = (t - 75) / 36,
    k = 1.6,
    far = 40
  let x = xs * lane
  if (xs < -k) x = -(k * lane + ((xs + k) / (-75 / 36 + k)) * (far - k * lane))
  if (xs > k) x = k * lane + ((xs - k) / (134 / 36 - k)) * (far - k * lane)
  return x * (item.dir ?? 1)
}
/** Van position across the path (centre x) and door opening share, from the seeded ticks alone. */
export function vanState(v: Van, tick: number) {
  if (tick < v.roll) return
  const u = Math.min(1, (tick - v.roll) / (v.stop - v.roll))
  const ease = 1 - (1 - u) * (1 - u)
  return { x: v.side * (40 + (ambush.side - 40) * ease), door: clamp((tick - v.open) / 18) }
}
/** One shared animated cast for both street looks, batched by material: three draw calls for everyone. */
export function crowd(scene: T.Scene, route:Route, photo: boolean, map?: T.Texture, cast?: T.Texture,faces?:T.Texture,tier="medium") {
  const { person, add, money, begin, end } = people(scene, photo, map, cast,faces,tier)
  const cream = 0xffecd4
  const lift = (d: number) => ground(route, d)
  const reach = tier === 'max' ? 67 : tier === 'medium' ? 39 : 31
  /** A car at world z (minus path distance): across the path (cross traffic) or along it (parked, road). */
  function car(x: number, wz: number, along: boolean, tint: number, dir = 1, dy = 0) {
    const [w, l] = along ? [1.42, 2.52] : [2.52, 1.42]
    add(x, 0.58 + dy, wz, w, 0.62, l, tint)
    add(along ? x : x - 0.1 * dir, 1.12 + dy, along ? wz + 0.1 * dir : wz, along ? 1.32 : 1.48, 0.57, along ? 1.48 : 1.32, 0x213341)
    add(along ? x : x - 0.1 * dir, 1.43 + dy, along ? wz + 0.1 * dir : wz, along ? 1.33 : 1.5, 0.1, along ? 1.5 : 1.33, tint)
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        if (along) add(x + a * 0.66, 0.31 + dy, wz + b * 0.85, 0.23, 0.63, 0.63, 0x151825)
        else add(x + b * 0.85, 0.31 + dy, wz + a * 0.66, 0.63, 0.63, 0.23, 0x151825)
    for (const a of [-1, 1])
      if (along) add(x + a * 0.5, 0.66 + dy, wz - dir * 1.27, 0.24, 0.16, 0.03, 0xffef99)
      else add(x + dir * 1.27, 0.66 + dy, wz + a * 0.5, 0.03, 0.16, 0.24, 0xffef99)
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
  return (z: number, next: number, tick: number,eye:{x:number;z:number}) => {
    const path = frame(route, z)
    begin(path, eye, z, lift)
    const items=route.slots.flatMap(s=>s.items)
    const time = tick / c.hz
    for (let j = 0; j < items.length; j++) {
      const item = items[j],
        dz = item.z - z
      if (dz < -7 || dz > (item.traffic !== undefined ? 80 : reach)) continue
      const { lane, lean, slide, age, open } = pose(item, tick)
      const w = width(route, item.z)
      const x = (lane + slide) * w
      if (item.vehicle || item.obstacle.id === 'car') {
        // Cross traffic drives along its road, sideways to the path; a parked car stands along the path.
        const cx = item.traffic !== undefined ? crossX(item, tick, w) : x
        const at = path(cx, item.z)
        if (Math.abs(cx) < 40 && Math.hypot(eye.x - at.x, eye.z - at.z) > 1.7)
          car(cx, -item.z, item.traffic === undefined, item.obstacle.color, item.dir ?? 1)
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
        person(item.obstacle, x0 + (lane * w - x0) * u, -(d0 + (item.z - d0) * u), time * 10, 0, 0, 0, -1)
        continue
      }
      if (item.against) {
        // Rules 5: a grandmother against the chaser waits on the kerb, warns like an officer, steps into the lane
        // and faces the chaser (who comes from behind the runner) with her arms out.
        const at = Math.max(-1.6, Math.min(1.6, lane + slide))
        person(item.obstacle, at * w, -item.z, slide * 6, lean, 0, 0, 1, Math.abs(lane) > 1 ? 0.3 : 1)
        continue
      }
      const side = lane < 0 ? -1 : 1
      const fall = open ? clamp(age / 22) * clamp((c.stun * c.hz - age) / 25) : 0
      person(item.obstacle, x + (side * 4.25 - x) * fall, -item.z, slide * 6, lean, 0, fall * side)
      if (item.helper && age >= -80 && age < 180) {
        const inRoad = clamp((age + 80) / 72) * clamp((110 - age) / 85)
        const sx = (1 - inRoad) * side * 5.25 + inRoad * (x - 1)
        // Wind up, swing through the strike, hold the bag up for 0.75 s so it reads from afar, then lower it.
        const swing = age < 0 ? clamp(1 + age / 30) : clamp(1 - (age - 45) / 30)
        person(item.helper, sx, -item.z + 0.32, inRoad > 0.95 ? 0 : time * 8, 0, swing)
        if (age >= 0 && age < 25)
          for (let k = 0; k < 8; k++) {
            const a = (k * Math.PI) / 4,
              r = 0.51 + age * 0.038
            add(x + Math.cos(a) * r, 1.7 + Math.sin(a) * r, -item.z + 0.45, 0.32, 0.1, 0.1, 0xffdb39, 'plain', a)
          }
      }
    }
    for (const s of route.slots) {
      if (s.index < 0) continue
      const start = s.index * length
      if (start - z > 110 || start + length - z < -10) continue
      if (s.type.id === 'crossing')
        // Pedestrian lights at the zebra: green while the cross road's car is outside the lanes.
        for (const zc of crossRoads(s)) {
          if (zc - z < -8 || zc - z > 80) continue
          const carItem = s.items.find((a) => a.vehicle && a.z === zc)
          const go = !carItem || pose(carItem, tick).open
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
            car(x, -d, true, [0x8a2f2f, 0x2f4f7a, 0xbfbfbf][(k + r) % 3], r ? -1 : 1, -0.15)
          }
      const v = s.van
      if (!v || Math.abs(v.z - z) > 95) continue
      van(v, tick)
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
        person(def, x, -d, phase, 0, 0, 0, f)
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
        person(def, side * placeAt(route, pos).walk[side < 0 ? 0 : 1], -pos, time * 6 + n, 0, 0, 0, -side)
      }
      const along = side * time * 3.3 + side * 11
      const pos = along + 60 * Math.ceil((z - 6 - along) / 60)
      const pixel = (Math.floor(pos / 60) + side) % 3 === 0
      const walk = placeAt(route, pos).walk[side < 0 ? 0 : 1],
        lane = walk > 5 ? walk - 0.7 : walk
      person(content.obstacles.get(pixel ? 'hoodie-pixel' : 'hoodie'), side * lane, -pos, time * 10, 0, 0, 0, -side)
    }
    end()
  }
}
