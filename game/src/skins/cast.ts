import * as T from 'three'
import {frame} from '../path'
import { cullable } from '../visual/cull'
/**
 * Cells of the `cast` atlas (4x4, see tools/make-cast.mjs) and their texture density in tiles per metre
 * (0 = the whole cell once per face). Neutral fabric cells are tinted per instance.
 */
const cells = {
  plain: 0, jersey: 3, leather: 2.5, twill: 3,
  ripstop: 3, quilted: 2.2, puffer: 2.4, headscarf: 2.5,
  tote: 3, net: 0, wool: 3, denim: 4,
  hair: 4, tweed: 5, newspaper: 0, check: 3.5,
}
/** Fabric cell name. */
export type Cell = keyof typeof cells
const names = Object.keys(cells) as Cell[]
/** Position of a cell in the atlas, row by row from the top left. */
export const cellIndex = (cell: Cell) => names.indexOf(cell)
/** Portrait on the 3x3 faces sheet (column, row from the bottom) worn by an obstacle id at every distance. */
export function faceOf(id: string): readonly [number, number] {
  let face = faces.get(id)
  if (!face) {
    const key = ({ pixel: 'leather', hoodie: 'navy', 'hoodie-pixel': 'cap' } as Record<string, string>)[id] ?? id
    const n = 2 + ['leather', 'cap', 'navy', 'scarf', 'beret', 'trench', 'puffer'].indexOf(key)
    faces.set(id, (face = [n % 3, 2 - Math.floor(n / 3)]))
  }
  return face
}
const faces = new Map<string, [number, number]>()

/**
 * Second sheet of the atlas material (the chaser's `cloth` sheet, already on the GPU): an instance whose cell size
 * (cell.z) is negative samples the square at cell.xy of this sheet, -cell.z across, at cell.w tiles per metre,
 * lifted like the near crowd's pixel pattern (pedestrians.ts CAMO_GAIN). Falls back to the atlas itself.
 */
export type SecondSheet = { value: T.Texture | null }
/** Atlas lookup per instance: cell corner, cell size and density, with tiling and mip selection in the shader. */
export function atlasMaterial(map: T.Texture | undefined, box: boolean, second?: SecondSheet) {
  const material = new T.MeshLambertMaterial({ map: map ?? null })
  if (!map) return material
  material.onBeforeCompile = (shader) => {
    if (second) shader.uniforms.map2 = second
    shader.vertexShader =
      'attribute vec4 cell;\nvarying vec4 vCell;\nvarying vec2 vPlanar;\n' +
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
        vCell = cell;
        vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        ${
          box
            ? `vec3 lp = (position + 0.5) * sc;
        vec3 an = abs(normal);
        vPlanar = an.x > 0.5 ? lp.zy : an.y > 0.5 ? lp.xz : lp.xy;`
            : 'vPlanar = uv * vec2(3.1416 * sc.x, 1.5708 * sc.y);'
        }`,
      )
    shader.fragmentShader =
      'varying vec4 vCell;\nvarying vec2 vPlanar;\n' + (second ? 'uniform sampler2D map2;\n' : '') +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `float inset = 1.5 / 512.0;
        float span = vCell.z - 2.0 * inset;
        vec2 q = vCell.w > 0.0 ? vPlanar * vCell.w : vMapUv;
        vec2 f = vCell.w > 0.0 ? fract(q) : clamp(q, 0.0, 1.0);
        vec4 sampledDiffuseColor;
        ${second ? `if (vCell.z < 0.0) {
          float side = -vCell.z;
          sampledDiffuseColor = 2.0 * textureGrad(map2, vCell.xy + fract(q) * side, dFdx(q) * side, dFdy(q) * side);
        } else` : ''}
        sampledDiffuseColor = textureGrad(map, vCell.xy + inset + f * span, dFdx(q) * span, dFdy(q) * span);
        diffuseColor *= sampledDiffuseColor;`,
      )
  }
  return material
}
/** Allocate one reusable instance buffer. */
export function batch(scene: T.Scene, geometry: T.BufferGeometry, material: T.Material, capacity: number) {
  const mesh = new T.InstancedMesh(geometry, material, capacity)
  mesh.frustumCulled = false
  mesh.visible=false
  mesh.count = 0
  // Colour buffer up front: made lazily by the first setColorAt it would change the shader mid-run (a recompile).
  mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3)
  scene.add(mesh)
  const cellAttr = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
  geometry.setAttribute('cell', cellAttr)
  cullable([mesh])
  let path:ReturnType<typeof frame>|undefined
  let lift:((d:number)=>number)|undefined
  const part = new T.Object3D(),
    tint = new T.Color()
  return {
    mesh,
    /** Path frame and ground height (by path distance) for the next puts. */
    turn(p:ReturnType<typeof frame>,ground?:(d:number)=>number){path=p;lift=ground},
    put(x: number, y: number, z: number, w: number, h: number, d: number, color: number, cell: Cell = 'plain', roll = 0, pitch = 0,yaw=0) {
      if (mesh.count >= capacity) return
      const p=path?.(x,-z)
      part.position.set(p?.x??x, y+(lift?.(-z)??0), p?.z??z)
      part.scale.set(w, h, d)
      part.rotation.set(pitch, (p?.yaw??0)+yaw, roll,"YXZ")
      part.updateMatrix()
      const i = names.indexOf(cell)
      cellAttr.setXYZW(mesh.count, (i % 4) * 0.25, 0.75 - Math.floor(i / 4) * 0.25, 0.25, cells[cell])
      mesh.setMatrixAt(mesh.count, part.matrix)
      mesh.setColorAt(mesh.count++, tint.setHex(color))
    },
    flush() {
      mesh.visible=mesh.count>0
      mesh.instanceMatrix.needsUpdate = true
      cellAttr.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    },
  }
}
/** Crop the fictional bundle sheet. */
export function bundleGeometry() {
  const box = new T.BoxGeometry()
  const uv = box.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) {
    const face = Math.floor(i / 4)
    uv.setXY(i, (face < 2 || face > 3 ? 0.51 : 0.01) + uv.getX(i) * 0.48, 0.51 + uv.getY(i) * 0.48)
  }
  return box
}


/** Clothing taken from the owner's reference sheets (colours measured on the back views, lifted for the grey fabric cells). */
interface Look {
  legs: [number, Cell]
  legW: number
  shoes: [number, Cell]
  coat: [number, Cell]
  /** Coat hem height; long coats get a flared lower part. */
  hem: number
  /** Garment seen in the open front of the coat. */
  inner?: [number, Cell]
  skirt?: [number, Cell]
  hair: number
  collar: number
}
/** Wardrobe by obstacle id. */
export const looks: Record<string, Look> = {
  // ref-police-a: black leather jacket open over a grey zip hoodie, grey tracksuit trousers, white trainers.
  leather: { legs: [0xa1a5ae, 'jersey'], legW: 0.2, shoes: [0xf0f0f2, 'leather'], coat: [0x3a3e46, 'leather'], hem: 0.86, inner: [0x9da2ab, 'jersey'], hair: 0x4a3a30, collar: 0.1 },
  // ref-police-b: beige knee-length coat over a navy jumper, dark trousers, brown boots, tweed flat cap, newspaper.
  cap: { legs: [0x3c3d4a, 'denim'], legW: 0.2, shoes: [0x5e4034, 'leather'], coat: [0xccb7a0, 'twill'], hem: 0.5, inner: [0x2e3342, 'jersey'], hair: 0x3d2e28, collar: 0.1 },
  // ref-police-navy: navy soft-shell jacket with a high collar, black belt, charcoal cargo trousers, black boots.
  navy: { legs: [0x46424a, 'twill'], legW: 0.2, shoes: [0x323135, 'leather'], coat: [0x2a3548, 'ripstop'], hem: 0.84, hair: 0x4a3a30, collar: 0.17 },
  // ref-granny-a: long dark green quilted coat, floral skirt edge, black tights, floral headscarf, checked tote.
  scarf: { legs: [0x2a2426, 'jersey'], legW: 0.15, shoes: [0x2e2e30, 'leather'], coat: [0x445a5a, 'quilted'], hem: 0.44, skirt: [0x8a7078, 'headscarf'], hair: 0xd8d4d0, collar: 0.1 },
  // ref-granny-b: brown wool coat over a grey cardigan, dark check skirt, maroon beret, glasses, string bag.
  beret: { legs: [0x302220, 'jersey'], legW: 0.15, shoes: [0x2a2626, 'leather'], coat: [0x84604e, 'wool'], hem: 0.46, inner: [0xa8a8ac, 'jersey'], skirt: [0xffffff, 'check'], hair: 0xc8c4c0, collar: 0.1 },
  // ref-woman-a: beige belted trench, blue jeans, brown Chelsea boots, brown ponytail, brown leather handbag.
  trench: { legs: [0x4a6e96, 'denim'], legW: 0.17, shoes: [0x5e3a2e, 'leather'], coat: [0xdcc6a8, 'twill'], hem: 0.56, inner: [0xcfc2b4, 'jersey'], hair: 0x5a3a28, collar: 0.1 },
  // ref-woman-b: red puffer jacket, dark trousers, white trainers, short brown hair, two shopping bags.
  puffer: { legs: [0x3a3a48, 'denim'], legW: 0.17, shoes: [0xececf0, 'leather'], coat: [0xd23a4a, 'puffer'], hem: 0.84, hair: 0x4e3626, collar: 0.13 },
  // Van officers: the chaser's pixel-pattern uniform (olive base, pixel squares drawn on top), black boots.
  pixel: { legs: [0x465138, 'ripstop'], legW: 0.2, shoes: [0x232326, 'leather'], coat: [0x778451, 'ripstop'], hem: 0.84, hair: 0x3a2e26, collar: 0.12 },
  // Background runners: grey or dark hoodies, joggers and trainers; some wear the pixel pattern too.
  hoodie: { legs: [0x2c2f38, 'jersey'], legW: 0.18, shoes: [0xe8e8ec, 'leather'], coat: [0x5a6272, 'jersey'], hem: 0.84, hair: 0x2e241e, collar: 0.1 },
  'hoodie-pixel': { legs: [0x465138, 'jersey'], legW: 0.18, shoes: [0xe8e8ec, 'leather'], coat: [0x778451, 'jersey'], hem: 0.84, hair: 0x4a3a30, collar: 0.1 },
}
