import * as T from 'three'
import type { Pose, Tier } from '../look'
import { early, fetchBlob, fromBlob, take } from '../skins/kit'
import { leaning, over, pose, stumbling, type Rig } from '../skins/poses'
import { rimColour } from './rim'
import { Gait, skeleton, styles, type BoneSpec, type Traits } from './gait'

/**
 * Max-tier characters built by tools/make-humans.mjs from MakeHuman sources (CC0, see game/ASSETS.md):
 * one skinned mesh, a 21-bone skeleton in the rest pose of skins/poses.ts, a colour atlas and a normal atlas.
 * Running is driven by gait.ts (feet planted on the road); the other poses are those of skins/poses.ts.
 */
const files = import.meta.glob<string>('./humans/*.{bin,webp}', { query: '?url', import: 'default', eager: true })
const url = (name: string) => files[`./humans/${name}`]

export type HumanName = 'mh-runner' | 'mh-chaser' | 'mh-grandmother' | 'mh-woman'
/** Standing height in metres; the files are all built with the hips at 0.94 m. */
const heights: Record<HumanName, number> = { 'mh-runner': 1.78, 'mh-chaser': 1.82, 'mh-grandmother': 1.58, 'mh-woman': 1.67 }

export interface HumanHeader {
  vertices: number
  indices: number
  /** Indices before this draw opaque; the rest (hair, brows, lashes) are alpha-tested. */
  opaque: number
  min: [number, number, number]
  size: [number, number, number]
  bones: BoneSpec[]
  height: number
  /** The heroes carry a second, richer index list for the max tier over the same vertices. */
  detail?: { indices: number; opaque: number }
  /**
   * Cloth printed at load with the generated pixel pattern: atlas rectangles [u0, v0, u1, v1, sx, sy], uv times
   * (sx, sy) giving pattern tiles. Inside them the atlas holds only the shading (grey 128 = unchanged pattern).
   */
  pattern?: number[][]
}
/** Split a .bin into its header and typed arrays. Pure, so it runs in tests. */
export function decode(buffer: ArrayBuffer) {
  const view = new DataView(buffer)
  if (new TextDecoder().decode(new Uint8Array(buffer, 0, 4)) !== 'TCH1') throw new Error('not a character file')
  const length = view.getUint32(4, true)
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, length))) as HumanHeader
  let at = 8 + length
  const take = <A>(make: (offset: number, count: number) => A, count: number, bytes: number) => {
    at = (at + 3) & ~3
    const a = make(at, count)
    at += count * bytes
    return a
  }
  const v = header.vertices
  const q = take((o, n) => new Uint16Array(buffer, o, n), v * 3, 2)
  const n8 = take((o, n) => new Int8Array(buffer, o, n), v * 4, 1)
  const uv = take((o, n) => new Uint16Array(buffer, o, n), v * 2, 2)
  const joints = take((o, n) => new Uint8Array(buffer, o, n), v * 4, 1)
  const weights = take((o, n) => new Uint8Array(buffer, o, n), v * 4, 1)
  const index = take((o, n) => new Uint16Array(buffer, o, n), header.indices, 2)
  const detail = header.detail ? take((o, n) => new Uint16Array(buffer, o, n), header.detail.indices, 2) : null
  const position = new Float32Array(v * 3)
  const normal = new Float32Array(v * 3)
  for (let i = 0; i < v; i++)
    for (let a = 0; a < 3; a++) {
      position[i * 3 + a] = header.min[a] + (q[i * 3 + a] / 65535) * header.size[a]
      normal[i * 3 + a] = n8[i * 4 + a] / 127
    }
  return { header, position, normal, uv, joints, weights, index, detail }
}

/**
 * Surface shading of the baked heroes: roughness from the alpha of the normal atlas, ambient occlusion of indirect
 * light from the alpha of the colour atlas (opaque parts only), cloth sheen where the surface is rough. Files
 * without these channels (the crowd) keep a uniform roughness. `rim` (max heroes only) adds a fresnel rim times
 * `rimColour`, the hemisphere sky colour; medium leaves this shader and its program key as they are.
 */
function surface(m: T.MeshStandardMaterial, baked: boolean, occlusion: boolean, pattern?: number[][], rim = false, dye?: Dye) {
  if (!baked) return m
  m.roughness = 1
  const print = pattern && pattern.length === 2 ? camo() : null
  // Textures only the shader patch reads, listed so a loader can upload them before the first frame.
  if (print) m.userData.textures = [print]
  m.onBeforeCompile = (s) => {
    if (print) {
      const [a, b] = pattern!
      s.uniforms.camoMap = { value: print }
      s.uniforms.camoR0 = { value: new T.Vector4(a[0], a[1], a[2], a[3]) }
      s.uniforms.camoR1 = { value: new T.Vector4(b[0], b[1], b[2], b[3]) }
      s.uniforms.camoS = { value: new T.Vector4(a[4], a[5], b[4], b[5]) }
      // One extra texture read: the pattern tile, multiplied by the baked shading (grey 128 = 0.2158 linear).
      s.fragmentShader = 'uniform sampler2D camoMap;\nuniform vec4 camoR0, camoR1, camoS;\n' + s.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        {
          vec2 u = vMapUv;
          float i0 = step( camoR0.x, u.x ) * step( u.x, camoR0.z ) * step( camoR0.y, u.y ) * step( u.y, camoR0.w );
          float i1 = step( camoR1.x, u.x ) * step( u.x, camoR1.z ) * step( camoR1.y, u.y ) * step( u.y, camoR1.w );
          vec3 cloth = texture2D( camoMap, u * mix( camoS.xy, camoS.zw, i1 ) ).rgb;
          diffuseColor.rgb *= mix( vec3( 1.0 ), cloth * 4.634, max( i0, i1 ) );
        }`,
      )
    }
    if (dye) {
      s.uniforms.dyeOutfit = { value: new T.Color(dye.outfit ?? 0) }
      s.uniforms.dyeCap = { value: new T.Color(dye.cap ?? 0) }
      if (dye.fade !== undefined) s.uniforms.dyeFade = { value: new T.Color(dye.fade) }
      if (!print) s.fragmentShader = dyeStreet(dye)(s.fragmentShader)
      else if (dye.outfit !== undefined) s.fragmentShader = dyeUniform(s.fragmentShader)
      s.fragmentShader = 'uniform vec3 dyeOutfit, dyeCap, dyeFade;\n' + s.fragmentShader
      if (dye.shoes !== undefined) {
        s.uniforms.dyeShoes = { value: new T.Color(dye.shoes) }
        // Both hero atlases place footwear just above the brows in flipped UV space.
        s.fragmentShader = 'uniform vec3 dyeShoes;\n' + s.fragmentShader.replace(
          '#include <map_fragment>',
          `#include <map_fragment>
          {
            vec2 u = vMapUv;
            const vec4 shoes = vec4( 0.25, 0.125, 0.5, 0.25 );
            float light = dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
            diffuseColor.rgb = mix( diffuseColor.rgb, dyeShoes * light / ${print ? '0.04' : '0.75'}, ${inside('shoes')} );
          }`,
        )
      }
    }
    s.fragmentShader = patchSurface(s.fragmentShader, s.uniforms, rim, occlusion)
  }
  // Undyed figures keep the program they had.
  m.customProgramCacheKey = () => humanProgramKey(occlusion, !!print, rim) + (dye ? `-dye${+(dye.outfit !== undefined)}${+(dye.cap !== undefined)}${+(dye.shoes !== undefined)}${dye.fade === undefined ? '' : '-fade'}` : '')
  return m
}
/** Colours of the clothes a hero wears instead of the ones painted in the atlas (content.ts cosmetics). */
export interface Dye {
  outfit?: number
  /** Colour of the hem and the cuffs; `outfit` is then the colour of the shoulders. */
  fade?: number
  cap?: number
  shoes?: number
}
const inside = (r: string) => `step( ${r}.x, u.x ) * step( u.x, ${r}.z ) * step( ${r}.y, u.y ) * step( u.y, ${r}.w )`
/**
 * The runner's hoodie (body, two sleeves, hood) and cap: their rectangles of the atlas take the new colour and keep the
 * painted folds, as brightness against the cloth's mean. White cords are not dyed.
 */
const dyeStreet = (dye: Dye) => (fragment: string) =>
  fragment.replace(
    '#include <map_fragment>',
    `#include <map_fragment>
    {
      vec2 u = vMapUv;
      float light = dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
      ${dye.outfit === undefined ? '' : `const vec4 shirt = vec4( 0.5, 0.592, 1.0, 1.0 ), sleeve = vec4( 0.866, 0.0, 1.0, 0.385 ), hood = vec4( 0.375, 0.25, 0.5, 0.375 );
      float cloth = max( ${inside('shirt')}, max( ${inside('sleeve')}, ${inside('hood')} ) );
      cloth *= smoothstep( 0.25, 0.6, ( diffuseColor.b - diffuseColor.r ) / max( diffuseColor.b, 0.002 ) );
      diffuseColor.rgb = mix( diffuseColor.rgb, ${dye.fade === undefined ? 'dyeOutfit' : `mix( dyeFade, dyeOutfit, max( ${inside('hood')}, smoothstep( 0.1, 0.8, u.x > 0.866 && u.y < 0.385 ? u.y / 0.385 : ( u.y - 0.592 ) / 0.408 ) ) )`} * light / 0.125, cloth );`}
      ${dye.cap === undefined ? '' : `const vec4 cap = vec4( 0.25, 0.25, 0.375, 0.375 );
      diffuseColor.rgb = mix( diffuseColor.rgb, dyeCap * light / 0.222, ${inside('cap')} );`}
    }`,
  )
/** The chaser's uniform: the printed pattern (and the plain green of the vest) in tones of one colour. The patch stays. */
const dyeUniform = (fragment: string) =>
  fragment.replace(
    'diffuseColor.rgb *= mix( vec3( 1.0 ), cloth * 4.634, max( i0, i1 ) );',
    `cloth = dyeOutfit * dot( cloth, vec3( 0.2126, 0.7152, 0.0722 ) ) / 0.2;
          const vec4 vest = vec4( 0.375, 0.25, 0.5, 0.375 );
          vec3 own = diffuseColor.rgb;
          float plain = ${inside('vest')} * step( own.r, own.g ) * step( own.b * 1.2, own.g );
          diffuseColor.rgb = mix( diffuseColor.rgb, dyeOutfit * dot( own, vec3( 0.2126, 0.7152, 0.0722 ) ) / 0.16, plain );
          diffuseColor.rgb *= mix( vec3( 1.0 ), cloth * 4.634, max( i0, i1 ) );`,
  )
/**
 * Program cache key of a baked human surface. With `rim` false this is the key the material had before the rim
 * (medium, and every non-hero). The rim adds `-rim` so the max hero does not reuse that program.
 */
export function humanProgramKey(occlusion: boolean, print: boolean, rim: boolean) {
  return 'tc-human-' + occlusion + (print ? '-print' : '') + (rim ? '-rim' : '')
}
/**
 * Roughness from the normal-map alpha, cloth sheen, optional ambient occlusion, and (max heroes) a fresnel rim
 * times `rimColour`. No new texture: the rim is a few ALU on the existing shader. `rim` false leaves the string
 * the medium material compiles today.
 */
export function patchSurface(fragment: string, uniforms: { rimColour?: { value: T.Color } }, rim: boolean, occlusion: boolean) {
  let out = fragment.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * texture2D( normalMap, vNormalMapUv ).a;')
  out = out.replace(
    '#include <lights_physical_fragment>',
    '#include <lights_physical_fragment>\n#ifdef USE_SHEEN\nmaterial.sheenColor *= smoothstep( 0.74, 0.88, roughnessFactor );\n#endif',
  )
  if (occlusion)
    out = out.replace(
      '#include <aomap_fragment>',
      `float occ = texture2D( map, vMapUv ).a;
        reflectedLight.indirectDiffuse *= occ;
        reflectedLight.indirectSpecular *= occ * occ;
        #ifdef USE_SHEEN
        sheenSpecularIndirect *= occ;
        #endif`,
    )
  if (!rim) return out
  uniforms.rimColour = { value: rimColour }
  return (
    'uniform vec3 rimColour;\n' +
    out.replace(
      '#include <opaque_fragment>',
      'outgoingLight += 0.2 * pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 4.0) * rimColour;\n#include <opaque_fragment>',
    )
  )
}

/** Pixel-pattern tile: side in pattern pixels (one pixel is about 4.5 mm of cloth, two texels). */
export const CAMO = 256
let camoTile: T.DataTexture | null = null
let camoUsers = 0
/** Four tones in sRGB: sand (about 40%), tan, olive, grey-green. */
const tones = [
  [172, 160, 126],
  [138, 120, 87],
  [86, 93, 59],
  [109, 116, 95],
]
/**
 * An invented field pattern, made here (seeded, deterministic, tileable): clusters of square pixels from single
 * pixels to stepped blotches of a few dozen, over a coarser structure. Built once, shared by every material.
 * Pure function of its arguments, so it runs in tests.
 */
export function camoPixels(n = CAMO, seed = 17) {
  const hash = (x: number, y: number, z: number) => {
    let h = Math.imul(x | 0, 0x8da6b343) ^ Math.imul(y | 0, 0xd8163841) ^ Math.imul((z + seed) | 0, 0xcb1ab31f)
    h = Math.imul(h ^ (h >>> 13), 0x5bd1e995)
    return ((h ^ (h >>> 15)) >>> 0) / 4294967296
  }
  /** Value noise that wraps every n pixels; cell divides n. Its corners are drawn once, not for every pixel. */
  const noise = (cell: number, z: number) => {
    const L = n / cell
    const corners = new Float64Array(L * L)
    for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) corners[y * L + x] = hash(x, y, z)
    return (x: number, y: number) => {
      const fx = x / cell,
        fy = y / cell
      const x0 = Math.floor(fx),
        y0 = Math.floor(fy)
      const tx = fx - x0,
        ty = fy - y0
      const sx = tx * tx * (3 - 2 * tx),
        sy = ty * ty * (3 - 2 * ty)
      const x1 = (x0 + 1) % L,
        upper = y0 * L,
        under = ((y0 + 1) % L) * L
      const left = corners[upper + x0], lower = corners[under + x0]
      const top = left + (corners[upper + x1] - left) * sx
      const bottom = lower + (corners[under + x1] - lower) * sx
      return top + (bottom - top) * sy
    }
  }
  const [a, b, c, d, e, f] = [noise(32, 1), noise(8, 2), noise(4, 3), noise(16, 5), noise(8, 6), noise(4, 7)]
  const N = n * n
  const ground = new Float32Array(N),
    mark = new Float32Array(N)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const k = y * n + x
      ground[k] = 0.24 * a(x, y) + 0.3 * b(x, y) + 0.3 * c(x, y) + 0.16 * hash(x, y, 4)
      mark[k] = 0.3 * d(x, y) + 0.35 * e(x, y) + 0.2 * f(x, y) + 0.15 * hash(x, y, 8)
    }
  // Reuse the sorted ground buffer for both remaining quantiles.
  const sorted = ground.slice().sort()
  const sand = sorted[Math.floor(0.4 * (N - 1))]
  let count = 0
  for (let k = 0; k < N; k++) if (ground[k] >= sand) sorted[count++] = mark[k]
  sorted.subarray(0, count).sort()
  const tan = sorted[Math.floor(0.42 * (count - 1))],
    olive = sorted[Math.floor(0.75 * (count - 1))]
  // Two texels per pattern pixel; every fourth texel row and column a little darker: the ripstop grid (9 mm).
  const m = 2 * n
  const out = new Uint8Array(m * m * 4)
  for (let y = 0; y < m; y++)
    for (let x = 0; x < m; x++) {
      const k = (y >> 1) * n + (x >> 1)
      const t = ground[k] < sand ? 0 : mark[k] < tan ? 1 : mark[k] < olive ? 2 : 3
      const g = x % 4 === 0 || y % 4 === 0 ? 0.97 : 1
      const tone = tones[t]
      const i = (y * m + x) * 4
      out[i] = Math.round(tone[0] * g)
      out[i + 1] = Math.round(tone[1] * g)
      out[i + 2] = Math.round(tone[2] * g)
      out[i + 3] = 255
    }
  return out
}
function camo() {
  if (!camoTile) {
    camoTile = new T.DataTexture(camoPixels(), 2 * CAMO, 2 * CAMO, T.RGBAFormat)
    camoTile.colorSpace = T.SRGBColorSpace
    camoTile.wrapS = camoTile.wrapT = T.RepeatWrapping
    // Crisp pixels up close; mipmapped (no shimmer) when a pattern pixel is smaller than a screen pixel.
    camoTile.magFilter = T.NearestFilter
    camoTile.minFilter = T.LinearMipmapLinearFilter
    camoTile.generateMipmaps = true
    camoTile.anisotropy = 2
    camoTile.needsUpdate = true
  }
  camoUsers++
  return camoTile
}
function releaseCamo() {
  if (camoTile && --camoUsers === 0) {
    camoTile.dispose()
    camoTile = null
  }
}

/** Single-sided cutouts retain distant strands. Only Max heroes have a multisampled buffer. */
export function hairMaterial(map: T.Texture, tier: Tier, name: HumanName) {
  const smooth = tier === 'max' && (name === 'mh-runner' || name === 'mh-chaser')
  const m = new T.MeshStandardMaterial({
    map, roughness: 0.62, metalness: 0, side: T.FrontSide, envMapIntensity: 0.45,
    alphaToCoverage: smooth, alphaTest: smooth ? 0.4 : 0.5,
  })
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <alphatest_fragment>',
      `vec2 texel = vMapUv * vec2( textureSize( map, 0 ) );
      float mip = 0.5 * log2( max( dot( dFdx( texel ), dFdx( texel ) ), dot( dFdy( texel ), dFdy( texel ) ) ) );
      diffuseColor.a *= 1.0 + 0.3 * clamp( mip, 0.0, 4.0 );
      #include <alphatest_fragment>`,
    )
  }
  m.customProgramCacheKey = () => smooth ? 'tc-hair-msaa' : 'tc-hair'
  return m
}

/**
 * Downloaded files per figure, kept compressed for the page's life: a new run decodes its figure's atlases from them
 * (skins/kit.ts `fromBlob`) instead of fetching the files again, so the swap is quick and runs do not pile up loads.
 */
const downloads = new Map<string, Promise<[ArrayBuffer, Blob, Blob]>>()
/** Meshes per figure: the same file on every tier, so a tier change does not fetch it again. */
const meshes = new Map<HumanName, Promise<ArrayBuffer>>()

/**
 * Files of a figure on a tier. Max loads the full atlases (colour 2048, normals 1024 for the heroes); the other
 * tiers load the medium copies (colour 1024, normals 512, made by tools/make-humans.mjs) when the figure has them.
 */
export function humanFiles(name: HumanName, tier: Tier) {
  const half = tier !== 'max' && !!url(name + '-1k.webp') && !!url(name + '_n-512.webp')
  return {
    bin: url(name + '.bin'),
    colour: url(half ? name + '-1k.webp' : name + '.webp'),
    normals: url(half ? name + '_n-512.webp' : name + '_n.webp'),
  }
}

/**
 * Download a figure's files for a tier, once per page (cache key: name and tier). Only the last tier asked for is
 * kept per figure: a tier change drops the other tier's compressed atlases (the mesh, the same on every tier, stays).
 */
export function source(name: HumanName, tier: Tier) {
  const key = name + ':' + tier
  let f = downloads.get(key)
  if (!f) {
    const files = humanFiles(name, tier)
    let mesh = meshes.get(name)
    if (!mesh) {
      mesh = fetch(files.bin).then((r) => r.arrayBuffer())
      mesh.catch(() => meshes.delete(name))
      meshes.set(name, mesh)
    }
    f = Promise.all([mesh, fetchBlob(files.colour), fetchBlob(files.normals)])
    f.catch(() => downloads.get(key) === f && downloads.delete(key))
    for (const k of downloads.keys()) if (k.startsWith(name + ':') && k !== key) downloads.delete(k)
    downloads.set(key, f)
  }
  return f
}

/** Download a figure and decode its maps ahead of the `loadHuman` of this run. */
export async function readyHuman(name: HumanName, tier: Tier) {
  const [, colour, normals] = await source(name, tier)
  early(`${name}:${tier}`, colour, true)
  early(`${name}:${tier}:n`, normals, false)
}

export async function loadHuman(name: HumanName, anisotropy = 4, tier: Tier = 'medium', rim = false, dye?: Dye) {
  const [buffer, colour, normals] = await source(name, tier)
  // Decoded for this figure only (closed after upload); dispose() below frees them with the figure.
  const [map, normalMap] = await Promise.all([take(`${name}:${tier}`) ?? fromBlob(colour, true), take(`${name}:${tier}:n`) ?? fromBlob(normals, false)])
  map.anisotropy = anisotropy
  const d = decode(buffer)
  // Max tier: the richer index list when the file has one; medium: the first list.
  const rich = tier === 'max' && d.detail && d.header.detail
  const index = rich ? d.detail! : d.index
  const opaque = rich ? d.header.detail!.opaque : d.header.opaque
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.BufferAttribute(d.position, 3))
  g.setAttribute('normal', new T.BufferAttribute(d.normal, 3))
  g.setAttribute('uv', new T.BufferAttribute(d.uv, 2, true))
  g.setAttribute('skinIndex', new T.BufferAttribute(new Uint16Array(d.joints), 4))
  g.setAttribute('skinWeight', new T.BufferAttribute(d.weights, 4, true))
  g.setIndex(new T.BufferAttribute(index, 1))
  g.addGroup(0, opaque, 0)
  g.addGroup(opaque, index.length - opaque, 1)
  const baked = !!d.header.detail
  const skin = surface(
    rich ? new T.MeshPhysicalMaterial({ map, normalMap, roughness: 0.82, metalness: 0, sheen: 0.28, sheenRoughness: 0.6, sheenColor: 0xffffff }) : new T.MeshStandardMaterial({ map, normalMap, roughness: 0.82, metalness: 0 }),
    baked,
    true,
    d.header.pattern,
    rim,
    dye,
  )
  const hair = hairMaterial(map, tier, name)
  // Stock normal maps at full strength read as noise on a phone screen; the baked ones are made for it.
  skin.normalScale.setScalar(baked ? 1 : 0.7)
  const { root, bones } = skeleton(d.header.bones)
  const mesh = new T.SkinnedMesh(g, [skin, hair])
  mesh.frustumCulled = false
  mesh.castShadow = mesh.receiveShadow = true
  root.add(mesh)
  // Live heroes use the rim pass. The preview has its own baked stage.
  const unbind = tier === 'max' && rim ? (await import('./light')).followHeroes(root) : undefined
  root.updateMatrixWorld(true)
  mesh.bind(new T.Skeleton(bones))
  const scale = heights[name] / d.header.height
  root.scale.setScalar(scale)
  const by = (n: string) => bones[d.header.bones.findIndex((b) => b.name === n)]
  const rig: Rig = {
    body: by('hips'),
    torso: by('torso'),
    head: by('head'),
    arms: [0, 1].map((s) => ({ shoulder: by('arm' + s), elbow: by('fore' + s) })),
    legs: [0, 1].map((s) => ({ hip: by('thigh' + s), knee: by('shin' + s), ankle: by('foot' + s) })),
  }
  const gait = new Gait(bones, name === 'mh-chaser' ? styles.chaser : styles.runner, scale)
  gait.soles(d.position, d.joints, d.weights, d.header.bones.map((b) => b.name))
  /** Lowest points of the body, as a bone, an offset from it and a radius: nothing of these may sink into the road. */
  const probes: [T.Bone, T.Vector3, number][] = [
    ...['hand0', 'hand1'].map((n): [T.Bone, T.Vector3, number] => [by(n), new T.Vector3(0, -0.08, 0), 0.03]),
    ...['toe0', 'toe1'].map((n): [T.Bone, T.Vector3, number] => [by(n), new T.Vector3(0, 0, -0.05), 0.03]),
    ...['foot0', 'foot1'].map((n): [T.Bone, T.Vector3, number] => [by(n), new T.Vector3(0, -0.03, 0.05), 0.04]),
    ...['shin0', 'shin1', 'fore0', 'fore1'].map((n): [T.Bone, T.Vector3, number] => [by(n), new T.Vector3(), 0.06]),
    [by('chest'), new T.Vector3(0, 0.1, 0), 0.15],
    [by('hips'), new T.Vector3(), 0.14],
    [by('head'), new T.Vector3(0, 0.1, 0), 0.11],
  ]
  const point = new T.Vector3()
  /** The stride's turns while another pose takes over from it. */
  const stride = bones.map(() => new T.Quaternion())
  /** Lift the hips so that no probe is under the ground of the character's own root. */
  const ground = () => {
    root.updateMatrixWorld(true)
    let low = 0
    for (const [bone, offset, radius] of probes) low = Math.min(low, root.worldToLocal(bone.localToWorld(point.copy(offset))).y - radius / scale)
    rig.body.position.y -= low
  }
  return {
    root,
    rig,
    triangles: index.length / 3,
    /** World metres per run cycle at a speed: advance the phase by 2π · distance / stride to keep the feet planted. */
    stride: (speed: number) => gait.stride(speed),
    /** `blend`: 0 to 1 over the first moments of a final pose, out of the stride. */
    animate: (p: Pose, phase: number, t: number, speed = 11, blend = 1) => {
      gait.relax()
      if (p !== 'run' && p !== 'lean' && p !== 'stumble') {
        const k = over(p, t, blend)
        if (k >= 1) pose(rig, p, phase, t)
        else {
          gait.run(phase, speed)
          for (let i = 0; i < bones.length; i++) stride[i].copy(bones[i].quaternion)
          const y = rig.body.position.y
          gait.relax()
          pose(rig, p, phase, t)
          for (let i = 0; i < bones.length; i++) bones[i].quaternion.slerp(stride[i], 1 - k)
          rig.body.position.y += (y - rig.body.position.y) * (1 - k)
        }
        return ground()
      }
      gait.run(phase, speed)
      // A lane change and a stumble bend the trunk over legs that keep running.
      if (p === 'lean') rig.torso.rotation.z -= 0.2 * leaning(t)
      if (p === 'stumble') {
        const k = stumbling(t)
        const [a, b] = rig.arms
        // Doubled over and thrown to one side, the arms wheeling for balance.
        const wheel = Math.sin(t * 9)
        rig.torso.rotation.x -= 0.72 * k
        rig.torso.rotation.z += 0.3 * k * wheel
        rig.head.rotation.x += 0.3 * k
        a.shoulder.rotation.z += (-1.35 - a.shoulder.rotation.z) * k
        b.shoulder.rotation.z += (1.35 - b.shoulder.rotation.z) * k
        a.shoulder.rotation.x += 0.7 * k * wheel
        b.shoulder.rotation.x -= 0.7 * k * wheel
      }
    },
    /** World metres per walking cycle of a passer-by: advance the walk phase by 2π · distance / walkStride. */
    walkStride: (speed: number, walk: Traits) => gait.walkStride(speed, walk),
    /** A passer-by walking, then turning the head (`look`: yaw to the left and pitch down, radians). */
    walk: (phase: number, speed: number, walk: Traits, look?: { yaw: number; pitch: number }) => {
      gait.relax()
      gait.walk(phase, speed, walk)
      if (look) gait.look(look.yaw, look.pitch)
    },
    /** A passer-by standing about at a time in seconds. */
    stand: (t: number, walk: Traits, look?: { yaw: number; pitch: number }) => {
      gait.relax()
      gait.stand(t, walk)
      if (look) gait.look(look.yaw, look.pitch)
    },
    dispose() {
      unbind?.()
      g.dispose()
      skin.dispose()
      hair.dispose()
      if (d.header.pattern) releaseCamo()
      map.dispose()
      normalMap.dispose()
    },
  }
}
