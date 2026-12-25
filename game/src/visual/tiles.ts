import * as T from 'three'
import { debug } from '../debug'
import { Registry } from '../registry'
import { length } from '../routes'
import { config } from '../config'
import { head, places, stairs, tail } from '../places'
import { mood } from './light'
import { dayUniforms, directShade, drySurface, facadeFill, facadeKey } from './street'
import { day } from './daytime'
import { seam } from './style'

/**
 * How a route type takes the tiles. sun: the projected shade of its buildings and trees on a white sky;
 * tunnel: dark below street level, warm lamp pools and daylight down the stairs. Types without an entry keep
 * their original light.
 */
export interface TileLight {
  id: string
  mode: 'sun' | 'tunnel'
  /** Tunnel only: light share of the bore away from lamps and stairs (default: the underpass's dark). */
  base?: number
}
export const tileLights = new Registry<TileLight>()
for (const id of ['street', 'pavement', 'crossing', 'turn', 'courtyard', 'park', 'fork', 'bridge', 'lane']) tileLights.register({ id, mode: 'sun' })
tileLights.register({ id: 'underpass', mode: 'tunnel' })
// Underground variants: the arcade and the concourse are lit through and through, the bent underpass is as dark
// as the straight one.
tileLights.register({ id: 'arcade', mode: 'tunnel', base: 0.2 })
tileLights.register({ id: 'underpass-turn', mode: 'tunnel' })
tileLights.register({ id: 'concourse', mode: 'tunnel', base: 0.2 })
// Metro (rules 8): escalator tubes and the station lit through, the transfer tunnel darker between its lamps. Daylight
// only down the escalator that reaches the street; station and tunnel never get it (no sun, no time of day there).
tileLights.register({ id: 'metro-down', mode: 'tunnel', base: 0.2 })
tileLights.register({ id: 'station', mode: 'tunnel', base: 0.24 })
tileLights.register({ id: 'metro-tunnel', mode: 'tunnel', base: 0.12 })
tileLights.register({ id: 'metro-up', mode: 'tunnel', base: 0.2 })
const lights = new Map(tileLights.all().map((t) => [t.id, t]))

/**
 * Tunnel light at and above which `tunnelLight` turns from warm lamp light to white daylight. Inside an
 * underground hall, past the foot of its stairs, no lamp pool or lit patch reaches it: no sun indoors.
 */
export const daylight = 0.8
/** Tree crown shade on the ground: value at its centre, share of the radius held dark, size per crown radius. */
export const crownShade = { centre: 0.04, core: 0.78, rim: 0.12, across: 1.9, along: 2.3 }
/** Each tile also covers this much of the section before it, so shade cast back over a border is kept. */
export const margin = 16
const half = 18
/** Places with shops on both sides. */
const shopLight = ['street', 'pavement']
/** Width of a roof line's soft edge on the ground, metres. */
export const penumbra = 1.1
/** Half-width of a tunnel below street level (the walls of its place, the same on both sides). */
const boreOf = (kind: string) => places.get(kind).walls[0]
const arc = config.route.arc,
  radius = arc / (Math.PI / 2),
  bendStart = length / 2 - arc / 2
/** Value of the dark tunnel, of a lamp pool's centre and of daylight at the stairs (direct light share). */
const dark = 0.07,
  lamp = 0.6,
  overlap = 0.3
// Ground shift of a 1 m high caster along the sun (local x and d).
const sunX = -mood.sun.x / mood.sun.y,
  sunD = mood.sun.z / mood.sun.y

// One cache per run. The same section always occupies the same slot, even after a seek.
export function streetTiles(renderer: T.WebGLRenderer) {
  const bake = new T.Scene()
  bake.background = new T.Color(0xffffff)
  const camera = new T.OrthographicCamera(-half, half, length, -margin, 0, 2)
  camera.position.z = 1
  // Shade takes the darkest value, light the brightest; the tunnel base overwrites.
  const blend = (equation: T.BlendingEquation | null) => {
    const m = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, toneMapped: false })
    if (equation !== null) Object.assign(m, { blending: T.CustomBlending, blendEquation: equation })
    return m
  }
  const inks = [blend(T.MinEquation), blend(null), blend(T.MaxEquation)]
  const uniforms: Record<string, T.IUniform> = {}
  const weights = new T.Vector3()
  const modes = new T.Vector3()
  uniforms.tileWeight = { value: weights }
  uniforms.tileMode = { value: modes }
  Object.assign(uniforms, { dayFill: day.fill, daySun: day.sun, dayLamp: day.lamp, dayEnv: day.env })
  // A sun tile is baked one of two ways: by day the shade of buildings and trees (shade layer), after sunset the
  // street lamp pools (night: a dark base and the pools). Both read zero light at sunset, when the switch is made.
  const capacity = [1500, 12, 2400]
  const slots = [0, 1, 2].map((i) => {
    const target = new T.WebGLRenderTarget(288, length * 8, { format: T.RedFormat, depthBuffer: false })
    renderer.initRenderTarget(target)
    const basis = new T.Vector4()
    const bend = new T.Vector4()
    uniforms['tileBasis' + i] = { value: basis }
    uniforms['tileBend' + i] = { value: bend }
    uniforms['tileMap' + i] = { value: target.texture }
    const layers = inks.map((ink, k) => {
      const geometry = new T.BufferGeometry()
      const position = new T.BufferAttribute(new Float32Array(capacity[k] * 3), 3)
      const color = new T.BufferAttribute(new Uint8Array(capacity[k] * 3), 3, true)
      geometry.setAttribute('position', position)
      geometry.setAttribute('color', color)
      const mesh = new T.Mesh(geometry, ink)
      mesh.frustumCulled = false
      mesh.renderOrder = k
      bake.add(mesh)
      return { geometry, position, color, mesh, count: 0, capacity: capacity[k] }
    })
    return { target, basis, bend, layers, index: -1, ready: false, sunny: false, night: false }
  })
  type Layer = (typeof slots)[number]['layers'][number]
  let active = -1
  function vertex(layer: Layer, x: number, d: number, value: number) {
    if (layer.count >= layer.capacity) return
    // A normalised attribute takes 0..1 and stores bytes.
    layer.position.setXYZ(layer.count, x, d, 0)
    layer.color.setXYZ(layer.count++, value, value, value)
  }
  function quad(layer: Layer, x0: number, d0: number, x1: number, d1: number, x2: number, d2: number, x3: number, d3: number, v0: number, v1 = v0, v2 = v1, v3 = v0) {
    if (layer.count + 6 > layer.capacity) return
    vertex(layer, x0, d0, v0)
    vertex(layer, x1, d1, v1)
    vertex(layer, x2, d2, v2)
    vertex(layer, x0, d0, v0)
    vertex(layer, x2, d2, v2)
    vertex(layer, x3, d3, v3)
  }
  /** Soft round blob: value at the centre, held over the core, easing to the rim value at the edge. */
  function blob(layer: Layer, x: number, d: number, rx: number, rd: number, centre: number, rim: number, core = 0.7, hold = 0.15) {
    const n = 8,
      mid = centre + (rim - centre) * hold
    if (layer.count + n * 9 > layer.capacity) return
    for (let k = 0; k < n; k++) {
      const a = (k / n) * 2 * Math.PI,
        b = ((k + 1) / n) * 2 * Math.PI
      const ca = Math.cos(a),
        sa = Math.sin(a),
        cb = Math.cos(b),
        sb = Math.sin(b)
      vertex(layer, x, d, centre)
      vertex(layer, x + rx * core * ca, d + rd * core * sa, mid)
      vertex(layer, x + rx * core * cb, d + rd * core * sb, mid)
      quad(layer, x + rx * core * ca, d + rd * core * sa, x + rx * ca, d + rd * sa, x + rx * cb, d + rd * sb, x + rx * core * cb, d + rd * core * sb, mid, rim, rim, mid)
    }
  }
  /** Move a tile to where its section lies in the current path frame; its picture is in path coordinates and stays. */
  function place(index: number, x: number, z: number, yaw: number, turn = 0) {
    const slot = slots[index % 3]
    if (slot.index !== index) return
    slot.basis.set(x, z, Math.cos(yaw), Math.sin(yaw))
    slot.bend.set(turn, radius, bendStart, arc)
  }
  function section(index: number, kind: string, x: number, z: number, yaw: number, turn = 0) {
    const i = index % 3
    const slot = slots[i]
    active = -1
    const light = lights.get(kind)
    if (!light) {
      slot.index = -1
      weights.setComponent(i, 0)
      return
    }
    slot.basis.set(x, z, Math.cos(yaw), Math.sin(yaw))
    slot.bend.set(turn, radius, bendStart, arc)
    // A tunnel's mode is its bore half-width (always above 0.5); 0 is the sun.
    modes.setComponent(i, light.mode === 'tunnel' ? boreOf(kind) : 0)
    if (slot.index !== index) {
      slot.index = index
      slot.ready = false
      weights.setComponent(i, 0)
    }
    for (const layer of slot.layers) layer.count = 0
    active = i
    slot.sunny = light.mode !== 'tunnel'
    // Night base of a sun tile: dark over the section (the margin before it stays neutral for the spill).
    if (slot.sunny) {
      quad(slot.layers[1], -half, 0, half, 0, half, length, -half, length, 0)
      // Light of the shop windows on the ground before them, where houses stand along the street.
      if (shopLight.includes(kind)) for (const e of [-1, 1]) quad(slot.layers[2], e * 9, 0, e * 9, length, e * 4.2, length, e * 4.2, 0, 0.42, 0.42, 0, 0)
      return
    }
    // Below street level: dark, then daylight down each flight of stairs fading into the bore.
    const [, base, glow] = slot.layers
    const w = boreOf(kind) + 0.1,
      floor = light.base ?? dark
    quad(base, -w, 0, w, 0, w, length, -w, length, floor)
    // Only an end that rises to the street lets daylight in (both ends of the underpass and its variants).
    const p = places.get(kind)
    for (const [a, b, c] of [
      [0, stairs, stairs + 9],
      [length, length - stairs, length - stairs - 9],
    ].filter((_, k) => (k ? tail(p) : head(p)) > p.floor)) {
      quad(glow, -w, a, w, a, w, b, -w, b, 1, 1, 0.9, 0.9)
      quad(glow, -w, b, w, b, w, c, -w, c, 0.9, 0.9, floor, floor)
    }
  }
  /** Shade of a wall from (x0, d0) to (x1, d1), h metres high, on the active tile. */
  function wall(x0: number, d0: number, x1: number, d1: number, height: number) {
    if (active < 0) return
    const slot = slots[active]
    const o = slot.index * length
    const ox = height * sunX,
      od = height * sunD
    // Overlap neighbours by a few texels so two filtered edges never leave a lit line between them.
    const l = Math.hypot(x1 - x0, d1 - d0) || 1,
      ex = ((x1 - x0) / l) * overlap,
      ed = ((d1 - d0) / l) * overlap
    x0 -= ex
    d0 -= ed
    x1 += ex
    d1 += ed
    const layer = slot.layers[0]
    d0 -= o
    d1 -= o
    quad(layer, x0, d0, x1, d1, x1 + ox, d1 + od, x0 + ox, d0 + od, 0)
    // Soft edge past the roof line and past both ends, widening with the height that casts it: sharp at the wall's foot.
    if (height < 3) return
    const far = Math.hypot(ox, od),
      sx = (ox / far) * penumbra,
      sd = (od / far) * penumbra
    quad(layer, x0 + ox, d0 + od, x1 + ox, d1 + od, x1 + ox + sx, d1 + od + sd, x0 + ox + sx, d0 + od + sd, 0, 0, 1, 1)
    for (const [x, d, e] of [[x0, d0, -penumbra / l], [x1, d1, penumbra / l]]) {
      const wx = (x1 - x0) * e,
        wd = (d1 - d0) * e
      quad(layer, x, d, x + ox, d + od, x + ox + wx, d + od + wd, x, d, 0, 0, 1, 1)
      quad(layer, x + ox, d + od, x + ox + sx, d + od + sd, x + ox + wx, d + od + wd, x + ox, d + od, 0, 1, 1, 0)
    }
  }
  // Extrude the actual left-hand shop fronts onto the receiver. Gaps admit full sun.
  function roof(x: number, d: number, span: number, height: number) {
    if (x >= 0) return
    wall(x, d, x, d + span, Math.ceil(height / 4) * 4)
  }
  /**
   * Soft edges of the sun let in by a low block (height `low`, from d to d + span on the left at x) between taller
   * neighbours (`high`): the hard shade lines of the neighbours and of the low block itself turn into a short
   * penumbra of `soft` metres, so the lit patch reads as sunlight on the ground and not as a rug laid on it.
   */
  function opening(x: number, d: number, span: number, low: number, high: number, soft = 2.2) {
    if (active < 0 || x >= 0) return
    const slot = slots[active],
      layer = slot.layers[0],
      o = slot.index * length
    const hx = high * sunX,
      hd = high * sunD,
      lx = x + low * sunX,
      ld = low * sunD
    // Each neighbour's shade line, darkening into the lit side (towards the opening).
    for (const [a, e] of [
      [d, 1],
      [d + span, -1],
    ]) {
      const a0 = a - o
      quad(layer, x, a0, x + hx, a0 + hd, x + hx, a0 + hd + e * soft, x, a0 + e * soft, 0, 0, 1, 1)
    }
    // The low block's own shade line, darkening into the lit side (away from the wall).
    quad(layer, lx, d - o + ld, lx, d + span - o + ld, lx + soft, d + span - o + ld, lx + soft, d - o + ld, 0, 0, 1, 1)
  }
  /** A building across the path at d, from x0 to x1. */
  function across(x0: number, x1: number, d: number, height: number) {
    wall(x0, d, x1, d, height)
  }
  /** Soft shade of a tree crown of radius r at height y. */
  function canopy(x: number, d: number, y: number, r: number) {
    if (active < 0) return
    const slot = slots[active]
    const cx = x + y * sunX,
      rx = r * crownShade.across
    // Only crowns whose shade can reach the path are drawn.
    if (Math.abs(cx) - rx > 6) return
    // A dark core about the crown's size with a short soft edge, so the shade reads at a glance (it was a wide
    // gradient from 0.12 that faded into the paving).
    const c = crownShade
    blob(slot.layers[0], cx, d - slot.index * length + y * sunD, rx, r * c.along, c.centre, 1, c.core, c.rim)
  }
  /** Warm lamp pool on the floor below a lamp (tunnel tiles); a brighter value turns it white (see tunnelLight). */
  function pool(x: number, d: number, r: number, value = lamp) {
    if (active < 0) return
    const slot = slots[active]
    blob(slot.layers[2], x, d - slot.index * length, r, r * 1.2, value, dark)
  }
  /** Pool of a street lamp whose head is over (x, d) on a sun tile (baked after sunset only). */
  function streetLamp(x: number, d: number) {
    if (active < 0 || !slots[active].sunny) return
    const slot = slots[active]
    blob(slot.layers[2], x, d - slot.index * length, 4.2, 5, 1, 0, 0.45, 0.3)
  }
  /**
   * Light over a rectangle of a tunnel tile, from x0 to x1 and d0 to d1 (a lit shop front, a band under strip
   * lights): value v0 at d0, changing evenly to v1 at d1.
   */
  function patch(x0: number, d0: number, x1: number, d1: number, v0: number, v1 = v0) {
    if (active < 0) return
    const slot = slots[active],
      o = slot.index * length
    quad(slot.layers[2], x0, d0 - o, x1, d0 - o, x1, d1 - o, x0, d1 - o, v0, v0, v1, v1)
  }
  let warmed = false
  let dead = false
  /** Compile the bake, and the lit scene unless the caller compiles it with the rest later. */
  async function warm(scene: T.Scene | undefined, view: T.Camera) {
    await Promise.all([renderer.compileAsync(bake, camera), scene && renderer.compileAsync(scene, view)])
    warmed = !dead
  }
  function advance(center: number, seam: boolean) {
    if (seam || !warmed || dead) return
    let pending = -1
    const night = day.night
    for (let j = 0; j < 3; j++) {
      const index = center + (j === 2 ? -1 : j)
      const i = index % 3
      if (index < 0 || slots[i].index !== index) {
        weights.setComponent((index + 3) % 3, 0)
        continue
      }
      // A sun tile baked for the other side of sunset is baked again, keeping its weight (both read no light then).
      const stale = slots[i].sunny && slots[i].night !== night
      if (slots[i].ready) weights.setComponent(i, Math.min(1, weights.getComponent(i) + 0.125))
      if ((!slots[i].ready || stale) && pending < 0) pending = i
    }
    if (pending < 0) return
    const start = debug.on ? performance.now() : 0
    const slot = slots[pending]
    const again = slot.ready
    for (let i = 0; i < 3; i++)
      for (let k = 0; k < 3; k++) {
        const layer = slots[i].layers[k]
        layer.mesh.visible = i === pending && layer.count > 0 && (!slot.sunny || (k === 0) !== night)
        if (i !== pending) continue
        layer.position.needsUpdate = layer.color.needsUpdate = true
        layer.geometry.setDrawRange(0, layer.count)
      }
    const previous = renderer.getRenderTarget()
    renderer.setRenderTarget(slot.target)
    renderer.render(bake, camera)
    renderer.setRenderTarget(previous)
    if (debug.on) {
      debug.stats.bakeMs = performance.now() - start
      debug.stats.bakes++
    }
    slot.ready = true
    slot.night = night
    if (!again) weights.setComponent(pending, 0.125)
  }
  const attached = new WeakSet<T.Material>()
  /**
   * actor: direct sun and, in the tunnel, all light follow the tile at each vertex. wall: facades. road and
   * paving: the street floors. place: any other surface of a place (floor or wall from its own slope).
   */
  function attach(m: T.Material, kind: 'actor' | 'wall' | 'road' | 'paving' | 'place') {
    if (attached.has(m)) return
    attached.add(m)
    const setup = m.onBeforeCompile.bind(m)
    const key = m.customProgramCacheKey() + '-tiles-' + kind
    m.customProgramCacheKey = () => key
    m.onBeforeCompile = (s, r) => {
      setup(s, r)
      Object.assign(s.uniforms, uniforms)
      const project = '#include <project_vertex>'
      if (kind === 'actor') {
        s.vertexShader = lookup + 'varying float sunAccess; varying vec3 tileTint;\n' + s.vertexShader.replace(project, project + `
          vec4 foot=vec4(transformed,1.);
          #ifdef USE_INSTANCING
            foot=instanceMatrix*foot;
          #endif
          vec3 at=(modelMatrix*foot).xyz;
          vec4 tile=streetLight(at.xzy);
          float lit=tile.w>.5 ? smoothstep(.6,1.,tile.x) : tile.x;
          sunAccess=mix(1.,lit,tile.y);
          tileTint=mix(vec3(1.),tile.w>.5 ? tunnelLight(tile.x)*1.35 : vec3(1.),tile.y);`)
        directShade(s)
        const end = '#include <lights_fragment_end>'
        // Reflections and image-based light of physical materials (heroes, vehicles) follow the sky of the time of day.
        s.fragmentShader = 'varying vec3 tileTint; uniform vec3 dayEnv;\n#define VM_DAY dayEnv\n' + s.fragmentShader.replace(end, `
          #if defined( RE_IndirectSpecular )
            radiance*=dayEnv;
            iblIrradiance*=dayEnv;
          #endif
          ` + end + `
          reflectedLight.directDiffuse*=tileTint;
          reflectedLight.directSpecular*=tileTint;
          reflectedLight.indirectDiffuse*=tileTint;
          reflectedLight.indirectSpecular*=tileTint;`)
        seam.shader?.(s)
        return
      }
      const varying = 'varying highp vec3 streetPoint;\n'
      s.vertexShader = varying + s.vertexShader.replace(project, project + `
        vec3 wp=(modelMatrix*vec4(transformed,1.)).xyz;
        streetPoint=wp.xzy;`)
      const map = '#include <map_fragment>'
      // Lit by the scene lights too (max road and paving): those lights already carry the time of day.
      const lit = !(m instanceof T.MeshBasicMaterial)
      // Marked for the comic style, which draws the street floors without their grain (visual/comic.ts).
      const floor = kind === 'road' || kind === 'paving'
      const facadeLight = `
          float facing=tile.z>0. ? ${-mood.sun.x} : 0.;
          float key=facing*${facadeKey}*mix(sun,1.,smoothstep(0.,5.,streetPoint.z));
          diffuseColor.rgb*=${facadeFill}*dayFill+(key*vec3(1.,.745,.456)*daySun+sun*dayLamp*.5*(1.-smoothstep(1.5,8.,streetPoint.z)));`
      const own =
        kind === 'wall'
          ? facadeLight
          : kind === 'place'
            ? `
          vec3 slope=cross(dFdx(streetPoint),dFdy(streetPoint));
          if(abs(slope.z)>.7*length(slope)){
            ${drySurface(false, true)}
          } else {${facadeLight}
          }`
            : `
          ${kind === 'paving' ? 'diffuseColor=original;' : ''}
          ${drySurface(kind === 'paving', true, lit)}`
      // Below street level, surfaces in daylight (the stairs to the street and their walls) keep most of their light
      // through the tunnel's dark fog: the way out reads as daylight from the far end of a hall. Street tiles: 0.
      s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', T.ShaderChunk.fog_fragment.replace('fogColor, fogFactor', 'fogColor, fogFactor*(1.-.7*daylit)'))
      s.fragmentShader = varying + lookup + (floor ? '#define streetFloor\n' : '') + s.fragmentShader.replace(map, `
        vec4 tile=streetLight(streetPoint);
        float sun=tile.x;
        float daylit=tile.w>.5 ? smoothstep(.8,1.,sun)*tile.y : 0.;
        vec4 original=diffuseColor;
        ${map}
        vec4 fallback=diffuseColor;
        ${lit ? '' : 'fallback.rgb*=mix(dayFill,daySun,.4);'}
        if(tile.w>.5) diffuseColor.rgb*=tunnelLight(sun)*(1.+.7*daylit);
        else {${own}
        }
        diffuseColor=mix(fallback,diffuseColor,tile.y);`)
      seam.shader?.(s)
    }
    m.needsUpdate = true
  }
  function dispose() {
    dead = true
    for (const slot of slots) {
      slot.target.dispose()
      for (const layer of slot.layers) layer.geometry.dispose()
    }
    for (const ink of inks) ink.dispose()
  }
  return { section, place, roof, opening, across, canopy, pool, streetLamp, patch, advance, warm, attach, dispose, weights }
}

/**
 * World point (x, z, height) to tile light: x the light (sun share, or tunnel light), y the weight against the
 * original look, z the local side, w 1 below street level in a tunnel. Over the bore but not below the street (the first
 * steps, the ceiling at the entrance) it is the shaded side of the street: half and half split them down the middle. Inverse of path.frame, bend included.
 * Explicit samplers work on WebGL2 without dynamic indexing.
 */
const lookup = `
${dayUniforms}uniform vec3 tileWeight;
uniform vec3 tileMode;
${[0, 1, 2].map((i) => `uniform vec4 tileBasis${i}; uniform vec4 tileBend${i}; uniform sampler2D tileMap${i};`).join('\n')}
vec3 tunnelLight(float l){
  return vec3(.04,.05,.08)+l*mix(vec3(1.75,1.2,.68),vec3(1.3,1.26,1.2)*dayFill,smoothstep(.62,.95,l));
}
vec4 streetLight(highp vec3 world){
  vec4 own=vec4(1.,0.,0.,0.);
  float spill=1.;
  ${[0, 1, 2]
    .map(
      (i) => `{
    vec4 axis=tileBasis${i};
    vec4 bend=tileBend${i};
    highp vec2 p=world.xy-axis.xy;
    float x=dot(p,vec2(axis.z,-axis.w));
    float d=-dot(p,axis.wz);
    if(bend.x!=0. && d>bend.z){
      vec2 rel=vec2(x-bend.x*bend.y,d-bend.z);
      float a=atan(rel.y,-bend.x*rel.x);
      if(a<bend.w/bend.y){
        x=bend.x*(bend.y-length(rel));
        d=bend.z+bend.y*a;
      } else {
        float side=x;
        x=bend.x*(bend.z+bend.y-d);
        d=bend.z+bend.w+bend.x*side-bend.y;
      }
    }
    if(tileWeight[${i}]>0. && abs(x)<${half}. && d>-${margin}. && d<${length}.){
      bool bored=tileMode[${i}]>.5 && d>=0. && abs(x)<tileMode[${i}]+.05 && world.z<-.05;
      float u=tileMode[${i}]>.5 && !bored && d>=0. ? (x<tileMode[${i}]+.05 ? -1. : 1.)*max(abs(x),tileMode[${i}]+.6) : x;
      float l=texture2D(tileMap${i},vec2(.5+u/${2 * half}.,(d+${margin}.)/${length + margin}.)).r;
      if(d>=0.) own=vec4(l,tileWeight[${i}]*smoothstep(0.,4.,${half}.-abs(x)),x,bored ? 1. : 0.);
      else spill=min(spill,mix(1.,l,tileWeight[${i}]));
    }
  }`,
    )
    .join('\n')}
  if(own.w<.5) own.x=min(own.x,spill);
  return own;
}
`
