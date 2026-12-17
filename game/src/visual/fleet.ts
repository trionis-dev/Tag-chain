import * as T from 'three'
import { Registry } from '../registry'
import { sample } from '../routes'
import { footprint, sedan, underShadow, van, vanDoor, vanDoorPanel, vehicleMaterial, type Vehicle } from './vehicles'
import type { streetTiles } from './tiles'
import { cullable } from './cull'

type Profile = {
  id: string
  class: string
  /** Bumper to bumper, roof included, in metres. */
  length: number
  /** Body width without mirrors, in metres. */
  width: number
  height: number
  profile: [number, number]
  paints: number[]
}
/**
 * Real street proportions next to 1.75 m people: the model (4.47 m long, 1.79 m body, 1.39 m tall) is scaled
 * almost uniformly, the length never under 0.84 of the height scale. The simulation's footprint is shorter
 * (2.52 by 1.42 m, a point along the path); the drawn car is centred on it. Profile extends roof and rear glass.
 * Paints: one dark scheme at most per type, the rest light or saturated so they read on a small screen.
 */
export const cars = new Registry<Profile>()
cars.register({
  id: 'hatch',
  class: 'compact',
  length: 3.95,
  width: 1.72,
  height: 1.42,
  profile: [0.54, 0.26],
  paints: [0xb6c932, 0xeeeae0, 0x2f6fb4, 0xc8452f],
})
cars.register({
  id: 'sedan',
  class: 'saloon',
  length: 4.3,
  width: 1.76,
  height: 1.4,
  profile: [0, 0],
  paints: [0xaab5c2, 0xe7e2d9, 0x31343b, 0xa8322c],
})
cars.register({
  id: 'estate',
  class: 'wagon',
  length: 4.3,
  width: 1.76,
  height: 1.46,
  profile: [0.81, 0.29],
  paints: [0x3d8a6a, 0xece9df, 0xd9a632, 0xb0402c],
})
cars.register({
  id: 'suv',
  class: 'utility',
  length: 4.35,
  width: 1.8,
  height: 1.58,
  profile: [0.69, 0.25],
  paints: [0x1c232c, 0xeeeae4, 0x8c969c, 0x3467b0],
})
/** Cars that block a lane (cross traffic, a parked car in a lane) are always the shortest type: least overhang. */
export const blocker = cars.get('hatch')
/** Model body width (without mirrors) and height, in model units. */
const model = { width: 1.79, height: 1.39 }
const types = cars.all()
/** Stable choice independent of frame time and visibility. */
export function carType(seed: number, key: number) {
  return types[Math.floor(sample(seed, key, 711) * types.length)]
}
/** Independent paint roll. */
export function scheme(seed: number, key: number, type: Profile) {
  return type.paints[Math.floor(sample(seed, key, 712) * type.paints.length)]
}
type Photo = 'medium' | 'max'
type Point = { x: number; z: number; yaw: number }
/** Measure the length of both layers once, including roof deformation, then scale to the type's real size. */
export function size(type: Profile, layers: T.BufferGeometry[]) {
  let length = 0
  for (const layer of layers) {
    const pos = layer.getAttribute('position'), parts = layer.getAttribute('cell')
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i)
      const roof = parts.getX(i) === 8 ? T.MathUtils.smoothstep(z, 0.45, 1.05) : 0
      const high = T.MathUtils.smoothstep(pos.getY(i), 0.94, 1.36)
      const rear = z + roof * T.MathUtils.lerp(type.profile[1], type.profile[0], high)
      length = Math.max(length, 2 * Math.abs(rear))
    }
  }
  return new T.Vector3(type.width / model.width, type.height / model.height, type.length / length)
}
/**
 * Wheels stay round where a type is scaled a little more in height than in length (hatch, SUV: up to 1.19):
 * stretched along the car about their axle by this much at most (tyre radius 0.32 against an arch of 0.45).
 */
export const wheelStretch = 1.35
/** Stretch of a profile's wheels along the car: towards round, never past the arch. */
export function stretch(scale: T.Vector3) {
  return Math.min(wheelStretch, Math.max(1, scale.y / scale.z))
}
/**
 * Move only the roof above its belt line, keeping panel seams in undeformed coordinates; round the wheels.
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
      'attribute vec3 carPaint;\nattribute vec4 drive;\n' +
      s.vertexShader.replace('* vmSpin;', '* drive.x;').replace(
        '#include <project_vertex>',
        `
        if(cell.x==1. || cell.x==8.) vColor.rgb *= carPaint;
        if(cell.x>2.5 && cell.x<4.5) transformed.z=vmAxle+(transformed.z-vmAxle)*drive.w;
        if(cell.x==8.) {
          float rear=smoothstep(.45,1.05,position.z);
          transformed.z+=rear*mix(drive.z,drive.y,smoothstep(.94,1.36,position.y));
        }
        #include <project_vertex>`,
      )
    s.fragmentShader = s.fragmentShader.replace(
      'metalnessFactor *= 1.0 - vgGlass;',
      'metalnessFactor *= 1.0 - vgGlass;\nmetalnessFactor *= 1.0 - 0.8 * vgPaint;',
    )
  }
}
/** Fixed batches for a vehicle family. All car profiles share the same body draw. */
export function batch(shape: Vehicle, tier: Photo, truck: boolean, texture: T.Texture) {
  const group = new T.Group()
  const capacity = truck ? 1 : 16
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
    for (const type of types) scales.set(type, size(type, layers))
  }
  const shadow = underShadow(texture, truck ? 6.2 : 5.3, truck ? 2.9 : 2.5)
  add(shadow.geometry, shadow.material).renderOrder = 1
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
    drive.setXYZW(i, travel / (look.wheel.y * part.scale.z * round), truck ? 0 : type.profile[0], truck ? 0 : type.profile[1], round)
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
  return { group, begin, put, end, room, capacity }
}
/** Build off camera. The scene owns the batches and releases them with the rest of the cast. */
export function fleet(tier: Photo, tiles: ReturnType<typeof streetTiles>, renderer: T.WebGLRenderer) {
  function family(shape: Vehicle, truck: boolean) {
    const map = truck ? footprint(shape.look!, 6.2, 2.9, 5.15, 2) : footprint(shape.look!, 5.3, 2.5, 4.4, 1.78)
    renderer.initTexture(map)
    const b = batch(shape, tier, truck, map)
    b.group.traverse((node) => {
      node.layers.set(1)
      if (node instanceof T.Mesh && node.material instanceof T.MeshStandardMaterial)
        tiles.attach(node.material, 'actor')
    })
    return b
  }
  const detail = tier === 'max' ? 2 : 1
  const auto = family(sedan(true, 0xffffff, detail), false)
  const truck = family(van(true, detail), true)
  return {
    auto,
    truck,
    begin() {
      auto.begin()
      truck.begin()
    },
    car(at: Point, y: number, yaw: number, travel: number, seed: number, key: number, blocks = false) {
      const type = blocks ? blocker : carType(seed, key)
      auto.put(at, y, yaw, travel, type, scheme(seed, key, type))
    },
    /** Cars the batch can still take this frame (scenery fills it last, after the cars that block). */
    room() {
      return auto.room()
    },
    van(at: Point, y: number, side: number, open: number, x: number) {
      truck.put(at, y, (side * Math.PI) / 2, 40 - Math.abs(x), types[0], 0xffffff, -side, open)
    },
    end() {
      auto.end()
      truck.end()
    },
  }
}
