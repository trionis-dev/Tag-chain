import * as T from 'three'
import { content } from '../content'
import { seeThrough } from './clear'
import { threat, threatPars, threatShade } from './threat'
import { cellIndex, faceOf, looks, type Cell } from '../skins/cast'
import type { Rig } from '../skins/poses'
import { gaze, runStride } from './gait'
import { chaserOutfit, grandmotherOutfit, human, runnerOutfit, womanOutfit, type Outfit } from './human'
import type { Rect, Surf } from './shape'
import { camoRect, trouserRect } from './cloth'
import type { streetTiles } from './tiles'
import { cullable } from './cull'
import { peopleRig, type Figure, type People, type Range } from './people'

type Kind = 'walker' | 'officer' | 'grandmother' | 'woman' | 'runner'
/** Textures the street already downloaded and keeps: `cast` fabric atlas, `cloth` panels (pixel pattern), `faces`. */
export interface CrowdMaps {
  cast?: T.Texture
  cloth?: T.Texture
  faces?: T.Texture
  /** Modelled officers, soldiers, grandmothers and women; without them the figures of human.ts stand in. */
  people?: People
}
/** Cell of the 4x4 `cast` atlas as a uv rectangle. */
const cell = (name: Cell): Rect => {
  const i = cellIndex(name), c = i % 4, r = Math.floor(i / 4)
  return [c / 4, 1 - (r + 1) / 4, (c + 1) / 4, 1 - r / 4]
}
/** Tinted fabric of the `cast` atlas; `slot` lets an instance recolour it (1 coat, 2 legs, 3 headwear). */
const fabric = (color: number, name: Cell, tile: [number, number], slot = 0, rough = 0.9): Surf =>
  ({ color, rough, slot, tex: { map: 1, rect: cell(name), tile, tint: color } })
const slot = (s: Surf, n: number): Surf => ({ ...s, slot: n })
/** A background jogger is never the hero runner: grey hoodie with the hood up, dark joggers, no cap. */
export const joggerOutfit: Outfit = {
  ...runnerOutfit,
  coat: fabric(0x5a6272, 'jersey', [3, 3], 1),
  coatBack: fabric(0x5a6272, 'jersey', [3, 3], 1),
  sleeve: fabric(0x5a6272, 'jersey', [1, 2], 1),
  hood: fabric(0x525a6a, 'jersey', [2, 1], 1),
  legs: fabric(0x2c2f38, 'jersey', [1, 3], 2),
  shoes: fabric(0xe8e8ec, 'leather', [1, 1], 0, 0.6),
  sole: 0xd8d8da,
  hair: 0x1f1a17,
  face: [1, 1],
  cap: undefined,
}
/**
 * Street officer: the chaser's pixel-pattern uniform (front and back panels and plain cloth of the `cloth` sheet)
 * with a cap of the same cloth, dark boots and belt. No patch and no badge: the sleeve patch is the chaser's alone.
 * Without the sheet the uniform falls back to olive ripstop.
 */
function officerOutfit(cloth: boolean): Outfit {
  const camo = (rect: Rect, tile?: [number, number]): Surf => (cloth ? { color: 0x778451, tex: { map: 2, rect, tile } } : fabric(0x778451, 'ripstop', tile ?? [2, 3]))
  const boots = fabric(0x2e2a26, 'leather', [1, 1], 0, 0.7)
  return {
    ...chaserOutfit,
    role: undefined,
    coat: camo(chaserOutfit.coat.tex!.rect),
    coatBack: camo(chaserOutfit.coatBack!.tex!.rect),
    sleeve: camo(trouserRect, [1, 2]),
    legs: cloth ? { color: 0x465138, tex: { map: 2, rect: trouserRect, tile: [1, 2] } } : fabric(0x465138, 'ripstop', [1, 3]),
    shoes: boots,
    boots,
    belt: { color: 0x3a3a2e, rough: 0.8 },
    cap: { crown: camo(camoRect, [2, 1]), brim: camo(camoRect), flat: 0.62 },
    patch: undefined,
  }
}
const woman: Outfit = { ...womanOutfit, coat: slot(womanOutfit.coat, 1), sleeve: slot(womanOutfit.sleeve, 1), belt: slot(womanOutfit.belt!, 1), legs: slot(womanOutfit.legs, 2) }
const grandmother: Outfit = {
  ...grandmotherOutfit,
  coat: slot(grandmotherOutfit.coat, 1),
  sleeve: slot(grandmotherOutfit.sleeve, 1),
  legs: slot(grandmotherOutfit.legs, 2),
  scarf: slot(grandmotherOutfit.scarf!, 3),
}
const jogStride = runStride(3.3)
/** Linear gain on the `cloth` pixel pattern so the street officers' uniform reads as light as the chaser hero's. */
const CAMO_GAIN = 2
/** Pixel pattern marker in the per-instance dress table. */
const CAMO = 16
/**
 * Per obstacle id: coat, legs and headwear as linear colour and `cast` cell (CAMO: the pixel pattern, -1: as built),
 * so a near figure wears the far figure's colours and fabrics (crowd.ts `looks`).
 */
function dressOf(id: string, cloth: boolean) {
  const out = new Float32Array(12).fill(-1)
  const look = looks[id]
  if (!look) return out
  const color = new T.Color()
  const put = (k: number, hex: number, name: Cell | typeof CAMO) => {
    color.setHex(hex)
    out.set([color.r, color.g, color.b, name === CAMO ? (cloth ? CAMO : cellIndex('ripstop')) : cellIndex(name)], k * 4)
  }
  if (id === 'hoodie-pixel') put(0, cloth ? 0xffffff : 0x778451, CAMO)
  else put(0, look.coat[0], look.coat[1])
  put(1, look.legs[0], look.legs[1])
  if (id === 'beret') put(2, 0x8a4c5e, 'wool')
  return out
}

/** Solve the two rigid links of human() in the forward plane. The ankle retreats exactly
 * one metre per metre of travel during stance, with a smooth return in the air. A standing
 * figure rests its weight on both flat feet with soft knees and relaxed, slightly bent arms.
 * `sole` is the height of the ankle over the ground. */
function step(r: Rig, distance: number, running: boolean, carry: boolean, stoop: number, sway: number, sole = 0.05) {
  const moving = Number.isFinite(distance)
  const stride = running ? jogStride : 1.16
  const cycle = moving ? distance / stride : 0
  const duty = running ? 0.33 : 0.6
  const phase = (cycle - duty / 2) * Math.PI * 2
  const wave = moving ? Math.cos(phase) : 0
  const height = moving ? 0.869 - 0.02 * wave * wave : 0.925
  r.body.position.y = height
  r.body.rotation.z = moving ? 0 : 0.02 * sway
  r.torso.rotation.set(-0.05 - stoop, 0.06 * wave, moving ? 0 : -0.02 * sway)
  for (let i = 0; i < 2; i++) {
    const { hip, knee, ankle } = r.legs[i]
    const c = cycle + i * 0.5
    const t = c - Math.floor(c)
    const u = Math.max(0, (t - duty) / (1 - duty))
    const forward = moving ? stride * (duty / 2 - t + u * u * (3 - 2 * u)) : (i ? 0.03 : -0.03)
    const down = height - sole - (moving ? (running ? 0.22 : 0.09) * Math.sin(Math.PI * u) ** 2 : 0)
    const a = -knee.position.y, b = -ankle.position.y
    const bend = Math.acos(Math.min(1, (forward * forward + down * down - a * a - b * b) / (2 * a * b)))
    hip.rotation.x = Math.atan2(forward, down) + Math.atan2(b * Math.sin(bend), a + b * Math.cos(bend))
    hip.rotation.z = moving ? 0 : (i ? 1 : -1) * 0.025
    knee.rotation.x = -bend
    ankle.rotation.x = bend - hip.rotation.x
    ankle.rotation.z = -hip.rotation.z
    const { shoulder, elbow } = r.arms[i]
    const swing = (i ? 1 : -1) * wave
    const still = carry && i === 1
    // Standing arms hang close to the coat, a little forward, elbows soft; walking arms swing.
    if (!moving) {
      shoulder.rotation.set(still ? 0.04 : 0.07, 0, (i ? 1 : -1) * (still ? 0.09 : 0.11))
      elbow.rotation.x = still ? 0.1 : 0.24
    } else {
      shoulder.rotation.set(still ? 0.05 : (running ? 0.7 : 0.3) * swing, 0, (i ? 1 : -1) * 0.08)
      elbow.rotation.x = still ? 0.08 : (running ? 1 : 0.25) + 0.1 * swing
    }
  }
}

/** Append the face (a rigid relief head on the head bone) to a body so one draw shows the whole person. */
function withHead(body: T.BufferGeometry, face: T.BufferGeometry, bind: T.Matrix4, skin: number, photo: boolean) {
  // Vertex inputs are scarce (16 on many phones): the garment slot rides in surf.z, the glow lamps use elsewhere.
  const slots = body.getAttribute('slot'), surf = body.getAttribute('surf')
  if (slots) for (let i = 0; i < slots.count; i++) surf.setZ(i, slots.getX(i))
  body.deleteAttribute('slot')
  const head = face.index ? face.toNonIndexed() : face.clone()
  head.applyMatrix4(bind)
  const m = body.getAttribute('position').count, n = head.getAttribute('position').count
  const tone = new T.Color(photo ? 0xffffff : skin)
  const fill: Record<string, (k: number) => number> = {
    color: (k) => [tone.r, tone.g, tone.b][k],
    surf: (k) => [0.6, 0, 0, photo ? 3 : 0][k],
    skinIndex: (k) => (k ? 0 : 2),
    skinWeight: (k) => (k ? 0 : 1),
  }
  const out = new T.BufferGeometry()
  for (const [name, attribute] of Object.entries(body.attributes)) {
    const size = attribute.itemSize
    const source = head.getAttribute(name)
    const Typed = attribute.array.constructor as new (n: number) => Float32Array | Uint16Array
    const data = new Typed((m + n) * size)
    data.set(attribute.array as ArrayLike<number>)
    for (let i = 0; i < n; i++)
      for (let k = 0; k < size; k++)
        data[(m + i) * size + k] = source && ['position', 'normal', 'uv'].includes(name) ? source.getComponent(i, k) : (fill[name]?.(k) ?? 0)
    out.setAttribute(name, new T.BufferAttribute(data, size))
  }
  out.computeBoundingSphere()
  head.dispose()
  body.dispose()
  return out
}

/** Each instance selects a 13-matrix row. Keep the palette in a small texture
 * so the batch does not depend on large vertex uniform limits. Body and head are one
 * mesh per outfit; one more batch draws the soft contact patches under everyone. */
export function pedestrians(scene: T.Scene, max: boolean, tiles: Pick<ReturnType<typeof streetTiles>, 'attach'>, maps: CrowdMaps = {}) {
  // Room on Max for everyone within its longer near range: whoever is refused is drawn as a block figure, and people changed
  // back and forth between the two while only five fitted.
  const capacity = max ? 12 : 7
  /** Places per officer kind for the distant figures: more of one kind are never in sight at once (tests/far-people.test.ts). */
  const farCapacity = 8
  const photo = !!maps.cast
  const cloth = photo && !!maps.cloth
  const { people } = maps
  // With the modelled people only the background jogger is still built here.
  const outfits = people ? [joggerOutfit] : [woman, officerOutfit(cloth), grandmother, joggerOutfit]
  const group = new T.Group()
  scene.add(group)
  function batch(geometry: T.BufferGeometry, material: T.Material, actor = true, places = capacity) {
    if (actor) tiles.attach(material, 'actor')
    const mesh = new T.InstancedMesh(geometry, material, places)
    mesh.frustumCulled = false
    mesh.layers.set(1)
    mesh.count = 0
    group.add(mesh)
    return mesh
  }
  const built = outfits.map((outfit) => {
    const { root, rig, mesh: source, face, triangles } = human(outfit, photo, max ? 1 : 0, { separateHead: true })
    root.scale.setScalar(1)
    const skeleton = source.skeleton
    const size = skeleton.bones.length
    const palette = new Float32Array(capacity * size * 16)
    const texture = new T.DataTexture(palette, size * 4, capacity, T.RGBAFormat, T.FloatType)
    texture.needsUpdate = true
    const bind = new T.Matrix4().copy(skeleton.boneInverses[2]).invert()
    const geometry = withHead(source.geometry, face.geometry, bind, outfit.skin, photo && !!maps.faces)
    const dress = { coat: new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4),
      legs: new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4),
      head: new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4) }
    for (const [name, attribute] of Object.entries(dress)) geometry.setAttribute(name, attribute)
    const mesh = batch(geometry, material(texture))
    // Skinned in the shader from the bind-pose sphere: a falling or reaching pose gets a wider margin.
    cullable([mesh], [{ array: palette, stride: size * 16, touch: () => (texture.needsUpdate = true) }], 1.5)
    source.material.dispose()
    face.geometry.dispose()
    face.material.dispose()
    return { mesh, root, rig, skeleton, palette, texture, triangles, dress, scale: outfit.scale, carry: !!outfit.bag, sole: 0.05, face: outfit.face }
  })
  // The modelled people share one atlas and one palette texture: a block of rows per figure.
  const joints = 13
  const figures = people?.figures ?? [], distant = figures.filter((f) => f.far)
  const rowCount = figures.length * capacity + distant.length * farCapacity
  const shared = people && new Float32Array(rowCount * joints * 16)
  const rows = shared && new T.DataTexture(shared, joints * 4, rowCount, T.RGBAFormat, T.FloatType)
  if (rows) rows.needsUpdate = true
  /** One figure drawn from one of its triangle lists, posed from `places` palette rows starting at `first`. */
  function model(figure: Figure, range: Range, first: number, places: number) {
    const { geometry, scale, carry, pivots } = figure
    const { root, rig, skeleton } = peopleRig(figure)
    const row = joints * 16
    const palette = shared!.subarray(first * row, (first + places) * row)
    const mesh = batch(geometry, peopleMaterial(people!.map, rows!, first, content.obstacles.get(figure.id).kind === 'officer'), true, places)
    // The near and the distant mesh share the geometry: each names its list right before it is drawn (and outlined).
    mesh.onBeforeRender = () => geometry.setDrawRange(range.start, range.count)
    cullable([mesh], [{ array: palette, stride: row, touch: () => (rows!.needsUpdate = true) }], 1.5)
    return { mesh, root, rig, skeleton, palette, texture: rows!, triangles: range.count / 3, dress: undefined, scale, carry, sole: pivots[9][1], face: [0, 0] as const }
  }
  const modelled = figures.map((figure, k) => model(figure, figure.near, k * capacity, capacity))
  /** Officers and soldiers beyond the near range: the same people, clothes and poses with a tenth of the triangles. */
  const far = distant.map((figure, k) => model(figure, figure.far!, figures.length * capacity + k * farCapacity, farCapacity))
  const bodies = [...built, ...modelled, ...far]
  const byId = new Map(modelled.map((body, k) => [figures[k].id, body]))
  const farById = new Map(far.map((body, k) => [distant[k].id, body]))
  /** Lit atlas surface posed from the figure's rows of the shared palette. */
  function peopleMaterial(map: T.Texture, palette: T.DataTexture, first: number, blocks: boolean) {
    const mat = new T.MeshLambertMaterial({ map })
    mat.customProgramCacheKey = () => 'people'
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.palette = { value: palette }
      shader.uniforms.firstRow = { value: first }
      Object.assign(shader.uniforms, { threatens: { value: blocks ? 1 : 0 }, threatRim: threat.rim, threatFill: threat.fill })
      shader.fragmentShader = threatPars + shader.fragmentShader.replace('#include <opaque_fragment>', threatShade + '#include <opaque_fragment>')
      shader.vertexShader = `
        attribute vec4 skinIndex;
        attribute vec4 skinWeight;
        uniform highp sampler2D palette;
        uniform int firstRow;
        mat4 joint(int bone) {
          ivec2 at = ivec2(bone * 4, firstRow + gl_InstanceID);
          return mat4(texelFetch(palette, at, 0), texelFetch(palette, at + ivec2(1,0), 0),
                      texelFetch(palette, at + ivec2(2,0), 0), texelFetch(palette, at + ivec2(3,0), 0));
        }
      ` + shader.vertexShader.replace('#include <beginnormal_vertex>', `
        #include <beginnormal_vertex>
        mat4 poseMatrix = joint(int(skinIndex.x)) * skinWeight.x +
                          joint(int(skinIndex.y)) * skinWeight.y;
        objectNormal = mat3(poseMatrix) * objectNormal;
      `).replace('#include <begin_vertex>', 'vec3 transformed = (poseMatrix * vec4(position, 1.)).xyz;')
    }
    return seeThrough(mat)
  }
  function material(texture: T.DataTexture) {
    const mat = new T.MeshLambertMaterial({ vertexColors: true, map: maps.cast ?? null })
    if (photo && maps.faces) Object.assign(mat, { defines: { CROWD_FACES: '' } })
    mat.customProgramCacheKey = () => 'pedestrian-' + capacity
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.palette = { value: texture }
      shader.uniforms.map2 = { value: maps.cloth ?? maps.cast ?? null }
      shader.uniforms.faces = { value: maps.faces ?? null }
      shader.vertexShader = `
        attribute vec4 skinIndex;
        attribute vec4 skinWeight;
        attribute vec4 surf;
        attribute vec4 cell;
        attribute vec4 coat;
        attribute vec4 legs;
        attribute vec4 head;
        uniform highp sampler2D palette;
        varying vec4 vSurf;
        varying vec4 vCell;
        varying vec2 vFace;
        varying float vFront;
        mat4 joint(int bone) {
          ivec2 at = ivec2(bone * 4, gl_InstanceID);
          return mat4(texelFetch(palette, at, 0), texelFetch(palette, at + ivec2(1,0), 0),
                      texelFetch(palette, at + ivec2(2,0), 0), texelFetch(palette, at + ivec2(3,0), 0));
        }
      ` + shader.vertexShader.replace('#include <color_vertex>', `
        #include <color_vertex>
        vSurf = surf;
        vCell = cell;
        // head.w packs the portrait (column + 3 row) times 20 with the headwear cell plus one.
        float portrait = floor(head.w / 20.);
        vFace = vec2(mod(portrait, 3.), floor(portrait / 3.));
        vFront = smoothstep(0.12, -0.22, position.z);
        float slot = surf.z;
        vec4 dress = slot > 2.5 ? vec4(head.rgb, head.w - portrait * 20. - 1.) : slot > 1.5 ? legs : slot > 0.5 ? coat : vec4(-1.);
        if (dress.w > -0.5) {
          #ifdef USE_COLOR
            vColor.rgb = dress.rgb;
          #endif
          vSurf.w = dress.w > 15.5 ? 2. : 1.;
          vCell = dress.w > 15.5 ? vec4(${camoRect[0]}, ${camoRect[1]}, ${camoRect[2] - camoRect[0]}, ${camoRect[3] - camoRect[1]})
            : vec4(mod(dress.w, 4.) * .25, .75 - floor(dress.w / 4.) * .25, .25, .25);
        }
      `).replace('#include <beginnormal_vertex>', `
        #include <beginnormal_vertex>
        mat4 poseMatrix = joint(int(skinIndex.x)) * skinWeight.x +
                          joint(int(skinIndex.y)) * skinWeight.y;
        objectNormal = mat3(poseMatrix) * objectNormal;
      `).replace('#include <begin_vertex>', 'vec3 transformed = (poseMatrix * vec4(position, 1.)).xyz;')
      shader.fragmentShader = `
        uniform sampler2D map2;
        uniform sampler2D faces;
        varying vec4 vSurf;
        varying vec4 vCell;
        varying vec2 vFace;
        varying float vFront;
      ` + shader.fragmentShader.replace('#include <map_fragment>', `
        #ifdef USE_MAP
          if ( vSurf.w > 2.5 ) {
            #ifdef CROWD_FACES
              vec2 local = clamp( vMapUv, 0.02, 0.98 );
              vec3 photo = texture2D( faces, ( local + vFace ) / 3.0 ).rgb;
              vec3 cheek = 0.5 * ( texture2D( faces, ( vec2( 0.33, 0.42 ) + vFace ) / 3.0 ).rgb
                + texture2D( faces, ( vec2( 0.67, 0.42 ) + vFace ) / 3.0 ).rgb );
              float oval = 1.0 - smoothstep( 0.3, 0.44, length( ( vMapUv - vec2( 0.5, 0.48 ) ) * vec2( 1.35, 1.0 ) ) );
              diffuseColor.rgb *= mix( cheek, photo, oval * vFront );
            #endif
          } else if ( vSurf.w > 0.5 ) {
            vec2 q = vMapUv;
            vec2 inset = vCell.zw * 0.012;
            vec2 span = vCell.zw - 2.0 * inset;
            vec2 at = vCell.xy + inset + fract( q ) * span;
            vec2 dx = dFdx( q ) * span, dy = dFdy( q ) * span;
            // The cloth sheet's pixel pattern is photographed darker than the chaser hero's uniform: lift it to match.
            diffuseColor *= vSurf.w > 1.5 ? ${CAMO_GAIN.toFixed(2)} * textureGrad( map2, at, dx, dy ) : textureGrad( map, at, dx, dy );
          }
        #endif
      `)
    }
    return seeThrough(mat)
  }
  // Soft contact patch under each person, like the heroes' (no shadow map, no texture).
  const patch = new T.MeshBasicMaterial({ color: 0x06080d, transparent: true, depthWrite: false, opacity: 0.9 })
  patch.customProgramCacheKey = () => 'pedestrian-patch'
  patch.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec2 vPatch;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPatch = position.xz * 2.0;')
    shader.fragmentShader = 'varying vec2 vPatch;\n' + shader.fragmentShader.replace('#include <alphamap_fragment>', `
      float r = length( vPatch );
      diffuseColor.a *= r < 0.6 ? mix( 0.75, 0.3, r / 0.6 ) : mix( 0.3, 0.0, clamp( ( r - 0.6 ) / 0.4, 0.0, 1.0 ) );
    `)
  }
  const patches = batch(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), patch, false)
  patches.renderOrder = 1
  cullable([patches])
  const dresses = new Map<string, Float32Array>()
  const plain = new Float32Array(12).fill(-1)
  const size = new T.Vector3()
  const matrix = new T.Matrix4()
  const look = { yaw: 0, pitch: 0 }
  /**
   * Draw one person; false when there is no place left. `away`: the distant figure, which only officers and soldiers have
   * and which takes no near slot and no contact patch.
   */
  function put(kind: Kind, x: number, y: number, z: number, yaw: number, distance: number, toward: number,
    lean = 0, swing = 0, fall = 0, reach = 0, time = 0, seed = 0, interest = 1, id = '', shade = 1, away = false) {
    const distantBody = away ? farById.get(id) : undefined
    if (away ? !distantBody || distantBody.mesh.count >= farCapacity : patches.count >= capacity) return false
    const jogs = kind === 'runner'
    const body = distantBody ?? byId.get(id) ?? (people ? (jogs ? built[0] : modelled[0]) : built[kind === 'officer' ? 1 : kind === 'grandmother' ? 2 : jogs ? 3 : 0])
    const { mesh, rig, root, skeleton, palette, dress, scale, carry, sole } = body
    const stoop = kind === 'grandmother' ? 0.16 : jogs ? 0.12 : 0
    step(rig, distance / scale, jogs, carry, stoop, Math.sin(time * 0.9 + seed), sole)
    gaze(time, seed, toward, interest, look)
    rig.head.rotation.set(stoop * 0.6 + look.pitch, look.yaw, 0)
    rig.torso.rotation.z += -lean * 0.24 - fall * 0.55
    // Whoever turns the head far turns the shoulders after it.
    if (kind !== 'officer') rig.torso.rotation.y += interest * Math.sign(look.yaw) * Math.max(0, Math.abs(look.yaw) - 0.7) * 0.8
    rig.arms[1].shoulder.rotation.x += swing * 1.3 + reach * 0.48
    rig.arms[0].shoulder.rotation.x += reach
    root.updateMatrixWorld(true)
    skeleton.update()
    const n = mesh.count
    palette.set(skeleton.boneMatrices, n * skeleton.bones.length * 16)
    if (dress) wear(dress, n, kind, id, body.face)
    matrix.makeRotationY(yaw).scale(size.setScalar(scale)).setPosition(x, y, z)
    mesh.setMatrixAt(mesh.count++, matrix)
    if (away) return true
    // The patch grows in over the first metres inside the near range, so it does not pop in at the boundary.
    matrix.makeRotationY(yaw).scale(size.set(0.95 * scale * shade, 1, 0.85 * scale * shade)).setPosition(x, y + 0.014, z)
    patches.setMatrixAt(patches.count++, matrix)
    return true
  }
  /** Clothes and portrait of one instance of a built figure. */
  function wear(dress: NonNullable<(typeof built)[number]['dress']>, n: number, kind: Kind, id: string, own: readonly [number, number]) {
    let worn = id && kind !== 'officer' ? dresses.get(id) : plain
    if (!worn) dresses.set(id, (worn = dressOf(id, cloth)))
    for (let k = 0; k < 4; k++) {
      dress.coat.array[n * 4 + k] = worn[k]
      dress.legs.array[n * 4 + k] = worn[4 + k]
      dress.head.array[n * 4 + k] = worn[8 + k]
    }
    const face = id ? faceOf(id) : own
    dress.head.array[n * 4 + 3] += 1 + 20 * (face[0] + 3 * face[1])
  }
  function begin() {
    patches.count = 0
    for (let i = 0; i < bodies.length; i++) bodies[i].mesh.count = 0
  }
  function end() {
    patches.instanceMatrix.needsUpdate = true
    for (let i = 0; i < bodies.length; i++) {
      const body = bodies[i]
      if (!body.mesh.count) continue
      body.mesh.instanceMatrix.needsUpdate = true
      body.texture.needsUpdate = true
      if (body.dress) body.dress.coat.needsUpdate = body.dress.legs.needsUpdate = body.dress.head.needsUpdate = true
    }
  }
  function dispose() {
    group.removeFromParent()
    for (const body of bodies) {
      body.skeleton.dispose()
      body.texture.dispose()
    }
    for (const mesh of [...bodies.map(b => b.mesh), patches]) {
      mesh.geometry.dispose()
      mesh.material.dispose()
      mesh.dispose()
    }
    people?.map.dispose()
  }
  return { group, capacity, farCapacity, begin, put, end, dispose, bodies, patches, textures: [...new Set(bodies.map(b => b.texture)), ...(people ? [people.map] : [])], triangles: bodies.map(b => b.triangles),
    /** The uniform's pixel-pattern sheet, when the near officers wear it (the far figures borrow it: crowd.ts). */
    cloth: cloth ? maps.cloth : undefined,
    /** The modelled people are in: far officers take the colours of their near figures (crowd.ts). */
    modelled: !!people }
}
