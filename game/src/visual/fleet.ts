import * as T from 'three'
import { Registry } from '../registry'
import { sample } from '../routes'
import { bodies } from './bodies'
import { car, farDetail, footprint, minibus, underShadow, van, vanDoor, vanDoorPanel, vehicleMaterial, type Vehicle } from './vehicles'
import type { streetTiles } from './tiles'
import { cullable } from './cull'

type Profile = {
  id: string
  /** Body it is drawn with (visual/bodies.ts), or the minibus made from the van's shell. */
  body: string
  /** Bumper to bumper, in metres. */
  length: number
  /** Body width without mirrors, in metres. */
  width: number
  height: number
  /** Its share of the cars parked or driving in a street. */
  share: number
  paints: number[]
  taxi?: boolean
}
/**
 * Real street proportions next to 1.75 m people: every body is modelled at its real size (visual/bodies.ts). The
 * simulation's footprint from city-26 on is the blocker's (`solid26` in routes.ts), centred on the drawn car.
 * Paints are those of a real street, mostly white, silver and grey with one colour; one dark scheme at most per type.
 */
export const cars = new Registry<Profile>()
function register(id: string, share: number, paints: number[], taxi?: boolean) {
  const { length, width, height } = bodies.get(id === 'taxi' ? 'sedan' : id)
  cars.register({ id, body: id === 'taxi' ? 'sedan' : id, length, width, height, share, paints, taxi })
}
register('hatch', 0.28, [0xe4e5e2, 0x9e3b30, 0x55799f, 0xa9b0b6])
register('sedan', 0.26, [0xb4bac0, 0xe6e4de, 0x2c3037, 0x7d848c])
register('estate', 0.17, [0x3f5f57, 0xa3a9ae, 0xe6e4dd, 0x4d6a92])
register('suv', 0.23, [0x272b31, 0xe7e6e1, 0x858b91, 0x9a4036])
register('taxi', 0.06, [0xf2b705, 0xf2b705, 0xf0efe9, 0xf2b705], true)
/** Minibus: only on the road beside the pavement, where a long and tall body hides nothing the player has to see. */
export const minibusType: Profile = { id: 'bus', body: 'bus', length: 5.55, width: 1.88, height: 2.45, share: 0.16, paints: [0xf0c419, 0xeceae4, 0xf0c419, 0xd9dcdd] }
/** Cars that block a lane (cross traffic, a parked car in a lane) are always the shortest type: least overhang. */
export const blocker = cars.get('hatch')
/** Width (without mirrors) and height of the van's shell, in model units. */
const shell = { width: 2, height: 2.235 }
const types = cars.all()
/** Stable choice independent of frame time and visibility; `road`: on the road beside the pavement, where minibuses run too. */
export function carType(seed: number, key: number, road = false) {
  if (road && sample(seed, key, 713) < minibusType.share) return minibusType
  let at = sample(seed, key, 711)
  for (const type of types) if ((at -= type.share) < 0) return type
  return types[0]
}
/** Independent paint roll. */
export function scheme(seed: number, key: number, type: Profile) {
  return type.paints[Math.floor(sample(seed, key, 712) * type.paints.length)]
}
type Photo = 'medium' | 'max'
type Point = { x: number; z: number; yaw: number }
/** Measure the length of both layers once, then scale to the type's real size. */
export function size(type: Profile, layers: T.BufferGeometry[]) {
  let length = 0
  for (const layer of layers) {
    const pos = layer.getAttribute('position')
    for (let i = 0; i < pos.count; i++) length = Math.max(length, 2 * Math.abs(pos.getZ(i)))
  }
  const model = type === minibusType ? shell : bodies.get(type.body)
  return new T.Vector3(type.width / model.width, type.height / model.height, type.length / length)
}
/**
 * Wheels stay round where a type is scaled a little more in height than in length:
 * stretched along the car about their axle by this much at most (it must stay inside the arch).
 */
export const wheelStretch = 1.35
/** Stretch of a profile's wheels along the car: towards round, never past the arch. */
export function stretch(scale: T.Vector3) {
  return Math.min(wheelStretch, Math.max(1, scale.y / scale.z))
}
/**
 * Paint, wheel turn and the taxi's marks per instance: its roof light (folded away on other cars) and a chequered band.
 * Paint loses most of its metalness: the game has no reflection map for the street cars (the look-dev slice
 * does), and metallic paint without one only darkens the body colour towards black.
 */
function finish(m: T.MeshStandardMaterial) {
  const prior = m.onBeforeCompile
  m.customProgramCacheKey = (() => {
    const key = m.customProgramCacheKey()
    return () => key + '-traffic'
  })()
  m.onBeforeCompile = (s, r) => {
    prior.call(m, s, r)
    s.vertexShader =
      'attribute vec3 carPaint;\nattribute vec4 drive;\nvarying float vTaxi;\n' +
      s.vertexShader.replace('* vmSpin;', '* drive.x;').replace(
        '#include <project_vertex>',
        `
        if(cell.x==1. || cell.x==8.) vColor.rgb *= carPaint;
        if(cell.x>2.5 && cell.x<4.5) transformed.z=vmAxle+(transformed.z-vmAxle)*drive.w;
        vTaxi=drive.y;
        if(cell.x==9.) transformed*=drive.y;
        #include <project_vertex>`,
      )
    s.fragmentShader = ('varying float vTaxi;\n' + s.fragmentShader).replace(
      '#include <roughnessmap_fragment>',
      `if (vTaxi>.5 && vgPaint>.5 && abs(vObjN.x)>.3 && vObjP.z>-.84 && vObjP.z<1.08) {
        // Two rows of 6 cm chequers along the doors.
        vec2 q=vec2(vObjP.z,vObjP.y-.6)/.06;
        vec2 fw=fwidth(q);
        float band=smoothstep(-fw.y,fw.y,q.y)*(1.-smoothstep(2.-fw.y,2.+fw.y,q.y));
        float dark=mix(mod(floor(q.x)+floor(q.y),2.),.5,smoothstep(.4,1.,max(fw.x,fw.y)));
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.012),band*dark);
      }
      #include <roughnessmap_fragment>`,
    ).replace(
      'metalnessFactor *= 1.0 - vgGlass;',
      'metalnessFactor *= 1.0 - vgGlass;\nmetalnessFactor *= 1.0 - 0.8 * vgPaint;',
    )
  }
}
/** Most cars drawn in a frame. */
export const limit = 32
/** Fixed batches for one body: the shape, its see-through layer and the contact shadow. */
export function batch(shape: Vehicle, tier: Photo, truck: boolean, texture: T.Texture, body = 'sedan', flat?: T.BufferGeometry) {
  const group = new T.Group()
  const capacity = truck ? 1 : limit
  const look = shape.look!
  const paint = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3)
  const drive = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
  const meshes: T.InstancedMesh[] = []
  const color = new T.Color()
  const material = vehicleMaterial(look, tier)
  function layer(g: T.BufferGeometry, m: T.MeshStandardMaterial) {
    finish(m)
    g.setAttribute('carPaint', paint)
    g.setAttribute('drive', drive)
    return add(g, m)
  }
  function add(g: T.BufferGeometry, m: T.Material) {
    const mesh = new T.InstancedMesh(g, m, capacity)
    mesh.frustumCulled = false
    mesh.count = 0
    group.add(mesh)
    meshes.push(mesh)
    return mesh
  }
  const main = layer(shape.build(), material)
  if (shape.glass) layer(shape.glass.build(), vehicleMaterial(look, tier, true))
  const scales = new Map<Profile, T.Vector3>()
  if (!truck) {
    const layers = meshes.map(mesh => mesh.geometry)
    for (const type of [...types, minibusType]) if (type.body === body) scales.set(type, size(type, layers))
  }
  const wide = truck || body === 'bus'
  const shadow = underShadow(texture, wide ? 6.2 : 5.3, wide ? 2.9 : 2.5)
  // Bodies of a size lie on one shadow quad.
  if (flat) shadow.geometry.dispose()
  const ground = flat ?? shadow.geometry
  add(ground, shadow.material).renderOrder = 1
  const door = truck ? add(vanDoorPanel(true).build(), material) : undefined
  if (door) {
    door.geometry.setAttribute('carPaint', paint)
    door.geometry.setAttribute('drive', drive)
  }
  const part = new T.Object3D()
  const move = new T.Matrix4()
  function begin() {
    for (let i = 0; i < meshes.length; i++) meshes[i].count = 0
  }
  function put(at: Point, y: number, yaw: number, travel: number, type: Profile, tint: number, side = 1, open = 0) {
    const i = main.count
    if (i >= capacity) return
    if (truck) {
      // Mirror the whole group so the sliding panel always faces the approaching player.
      group.scale.x = side
      part.scale.set(0.83, 1, 0.98)
    } else part.scale.copy(scales.get(type)!)
    part.position.set(at.x * side, y, at.z)
    part.rotation.y = (at.yaw + yaw) * side
    part.updateMatrix()
    color.setHex(tint)
    paint.setXYZ(i, color.r, color.g, color.b)
    const round = truck ? 1 : stretch(part.scale)
    drive.setXYZW(i, travel / (look.wheel.y * part.scale.z * round), !truck && type.taxi ? 1 : 0, 0, round)
    for (let j = 0; j < meshes.length; j++) {
      const mesh = meshes[j]
      if (mesh === door) move.makeTranslation(vanDoor.out * Math.min(1, open * 4), 0, vanDoor.slide * open)
      else if (mesh.material === shadow.material) move.makeTranslation(0, shadow.position.y, 0)
      else move.identity()
      mesh.setMatrixAt(i, move.premultiply(part.matrix))
      mesh.count = i + 1
    }
  }
  function end() {
    if (!main.count) return
    paint.needsUpdate = drive.needsUpdate = true
    for (let i = 0; i < meshes.length; i++) meshes[i].instanceMatrix.needsUpdate = true
  }
  /** Instances still free in this frame's batch. */
  function room() {
    return capacity - main.count
  }
  cullable(meshes)
  return { group, begin, put, end, room, capacity, shade: texture, ground }
}
/**
 * Cars farther than this from the camera (metres) use a plain model with the medium shading: about half the triangles of
 * the medium car and a tenth of the max one. A car is about 40 pixels wide there on a phone.
 */
export const plainFrom = 30
/** Build off camera. The scene owns the batches and releases them with the rest of the cast. */
export function fleet(tier: Photo, tiles: ReturnType<typeof streetTiles>, renderer: T.WebGLRenderer) {
  function family(shape: Vehicle, truck: boolean, look: Photo = tier, shade?: T.Texture, body?: string, ground?: T.BufferGeometry) {
    const map = shade ?? (truck ? footprint(shape.look!, 6.2, 2.9, 5.15, 2) : footprint(shape.look!, 5.3, 2.5, 4.4, 1.78))
    if (!shade) renderer.initTexture(map)
    const b = batch(shape, look, truck, map, body, ground)
    b.group.traverse((node) => {
      node.layers.set(1)
      if (node instanceof T.Mesh && node.material instanceof T.MeshStandardMaterial)
        tiles.attach(node.material, 'actor')
    })
    return b
  }
  const detail = tier === 'max' ? 2 : 1
  const truck = family(van(true, detail), true)
  /** One body: the full model near the camera, the plain one farther off, both on one shadow picture. */
  const under: Record<string, { shade: T.Texture; ground: T.BufferGeometry } | undefined> = { bus: truck }
  const pairs = new Map(
    [...bodies.all().map((b) => b.id), 'bus'].map((id) => {
      const make = (d: number) => (id === 'bus' ? minibus(0xffffff, d) : car(bodies.get(id), 0xffffff, d))
      const kind = id === 'bus' ? 'bus' : 'car'
      const near = family(make(detail), false, tier, under[kind]?.shade, id, under[kind]?.ground)
      under[kind] ??= near
      return [id, { near, plain: family(make(farDetail), false, 'medium', near.shade, id, near.ground) }] as const
    }),
  )
  const view = { x: 0, z: 0 }
  const batches = [truck, ...[...pairs.values()].flatMap((p) => [p.near, p.plain])]
  let used = 0
  /** Cars of every body and both models share one limit. */
  const room = () => limit - used
  return {
    batches,
    pairs,
    /** `eye`: the camera, which decides the model of each car. */
    begin(eye: { x: number; z: number }) {
      view.x = eye.x
      view.z = eye.z
      used = 0
      for (let i = 0; i < batches.length; i++) batches[i].begin()
    },
    /** `role`: a car that blocks a lane, or one on the road beside the pavement. */
    car(at: Point, y: number, yaw: number, travel: number, seed: number, key: number, role?: 'blocks' | 'road') {
      const type = role === 'blocks' ? blocker : carType(seed, key, role === 'road')
      if (room() <= 0) return
      used++
      const dx = at.x - view.x,
        dz = at.z - view.z,
        pair = pairs.get(type.body)!
      ;(dx * dx + dz * dz > plainFrom * plainFrom ? pair.plain : pair.near).put(at, y, yaw, travel, type, scheme(seed, key, type))
    },
    /** Cars the batches can still take this frame (scenery fills them last, after the cars that block). */
    room,
    van(at: Point, y: number, side: number, open: number, x: number) {
      truck.put(at, y, (side * Math.PI) / 2, 40 - Math.abs(x), types[0], 0xffffff, -side, open)
    },
    end() {
      for (let i = 0; i < batches.length; i++) batches[i].end()
    },
  }
}
