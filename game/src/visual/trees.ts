import * as T from 'three'
import { day } from './daytime'

/**
 * Park and courtyard trees and the park lawn (medium and max; lite keeps its boxes). View layer only: every number
 * comes from a seed hashed from the route seed and the tree's place, never from Math.random.
 */

/** One piece of a tree: a round trunk (rods) or a leafy clump (crowns), relative to the tree's foot. */
export type TreePart = { crown: boolean; x: number; y: number; d: number; w: number; h: number; l: number; tint: number; tilt: number; spin?: number }

/** Crown silhouettes: a round lime, a tall columnar poplar, a wide spreading maple, a sparse open crown. */
export const treeShapes = ['round', 'tall', 'wide', 'sparse'] as const
export type TreeShape = (typeof treeShapes)[number]
/** Leaf tints: deep green, fresh green, olive and a slightly yellowed one (the vertex shading lights and darkens them). */
export const leafTints = [0x3c6a2c, 0x4f8034, 0x64762e, 0x8a7e36]
const barks = [0x4a3a2c, 0x56463a, 0x3f3128]
/** Clumps per tree (every shape) and triangles per clump (`crownGeometry`) and per trunk (two `rodGeometry` pieces). */
export const clumpsPerTree = 4,
  clumpTriangles = 60,
  trunkTriangles = 36
/** Largest horizontal reach of a crown from the trunk's foot, per unit of tree scale (metres). */
export const crownReach = 3.8

/** 32-bit integer hash (lowbias32). */
function mix(a: number) {
  a = Math.imul(a ^ (a >>> 16), 0x7feb352d)
  a = Math.imul(a ^ (a >>> 15), 0x846ca68b)
  return (a ^ (a >>> 16)) >>> 0
}
/**
 * Seed of the tree standing at (x, d) on the route of `routeSeed` (path metres, rounded to 10 cm). Given the seed of
 * its neighbour in the row, a tree that would share its neighbour's silhouette and leaf tint is hashed again.
 */
export function treeSeed(routeSeed: number, x: number, d: number, neighbour?: number) {
  let seed = mix(mix(routeSeed ^ 0x51ed27) + Math.imul(Math.round(x * 10), 0x27d4eb2f) + Math.imul(Math.round(d * 10), 0x165667b1))
  for (let k = 0; k < 4 && neighbour !== undefined && treeShape(seed) === treeShape(neighbour) && leafTint(seed) === leafTint(neighbour); k++) seed = mix(seed + 1)
  return seed
}
const unit = (seed: number, n: number) => mix(seed + Math.imul(n + 1, 0x9e3779b9)) / 4294967296

/** Leaf tint of the tree of a seed (index into `leafTints`): the yellowed one on 14 % of trees, 35 % of sparse ones. */
export function leafTint(seed: number) {
  return unit(seed, 4) < (treeShape(seed) === 'sparse' ? 0.35 : 0.14) ? 3 : Math.floor(unit(seed, 5) * 3)
}
/** Shape of the tree of a seed: round 38 %, tall 15 %, wide 27 %, sparse 20 %. */
export function treeShape(seed: number): TreeShape {
  const u = unit(seed, 40)
  return u < 0.38 ? 'round' : u < 0.53 ? 'tall' : u < 0.8 ? 'wide' : 'sparse'
}

/**
 * Pieces of the medium and max tree for a seed: a round trunk in two tapering pieces with a lean, and four leafy clumps laid out by the
 * tree's shape (round, tall, wide, sparse), the lower and inner ones darker, each clump turned its own way so no
 * two show the same bumps. Trunk height and thickness, crown size, lean and leaf tint are spread by the seed.
 * 4 x 60 + 2 x 18 = 276 triangles per tree.
 */
export function treeParts(seed: number, scale = 1): TreePart[] {
  const rnd = (n: number) => unit(seed, n)
  const shape = treeShape(seed)
  const lean = (rnd(3) - 0.5) * 0.2
  const base = leafTints[leafTint(seed)]
  // Height of the crown's base above the foot, crown radius, trunk thickness.
  const [h0, hs, r0, rs, w0] = {
    round: [2.5, 0.9, 2.6, 0.75, 0.3],
    tall: [2.6, 0.8, 1.75, 0.4, 0.24],
    wide: [2.5, 0.6, 2.6, 0.4, 0.36],
    sparse: [3.0, 0.8, 2.3, 0.45, 0.26],
  }[shape]
  const h = (h0 + rnd(1) * hs) * scale,
    r = (r0 + rnd(2) * rs) * scale,
    thick = (w0 + rnd(6) * 0.1) * scale
  const at = (y: number) => -Math.sin(lean) * y
  const tint = (k: number, n: number) => {
    // Darker low and inside, a touch of hue drift between clumps of one crown.
    const c = new T.Color(base).multiplyScalar(k)
    const drift = (rnd(60 + n) - 0.5) * 0.12
    c.r *= 1 + drift
    c.b *= 1 - drift
    return c.getHex()
  }
  // The trunk reaches into the crown; a sparse crown shows more of it.
  const top = h + r * (shape === 'sparse' ? 0.25 : 0.35)
  const bark = barks[Math.floor(rnd(7) * barks.length)]
  // Two pieces taper the trunk: the foot to just past half its height, then a thinner piece up into the crown.
  const parts: TreePart[] = [
    { crown: false, x: at(top * 0.3), y: top * 0.3, d: 0, w: thick, h: top * 0.62, l: 0, tint: bark, tilt: lean },
    { crown: false, x: at(top * 0.78), y: top * 0.78, d: 0, w: thick * 0.66, h: top * 0.5, l: 0, tint: bark, tilt: lean },
  ]
  const cx = at(top)
  const clump = (n: number, ox: number, oy: number, od: number, size: number, squash: number, k: number) =>
    parts.push({
      crown: true,
      x: cx + ox,
      y: top + oy,
      d: od,
      w: size * (1 + (rnd(20 + n) - 0.5) * 0.16),
      h: size * squash,
      l: size,
      tint: tint(k, n),
      tilt: (rnd(27 + n) - 0.5) * 0.5,
      spin: rnd(31 + n) * Math.PI * 2,
    })
  const turn = rnd(11) * Math.PI * 2
  if (shape === 'tall') {
    // Columnar: four clumps stacked, narrowing to the top, the stack wandering a little.
    const ys = [0.5, 1.1, 1.66, 2.14],
      sizes = [1.22, 1.2, 1.04, 0.8]
    for (let n = 0; n < 4; n++)
      clump(n, (rnd(12 + n) - 0.5) * 0.36 * r, ys[n] * r, (rnd(16 + n) - 0.5) * 0.36 * r, sizes[n] * r, 1.2, 0.8 + n * 0.08)
  } else if (shape === 'wide') {
    // Spreading: a flat clump on top and three broad ones round it, low and wide.
    clump(0, 0, r * 0.42, 0, r * 1.05, 0.7, 1.05)
    for (let n = 1; n < 4; n++) {
      const a = turn + (n / 3) * Math.PI * 2 + (rnd(12 + n) - 0.5) * 0.7
      clump(n, Math.cos(a) * r * 0.6, r * (0.02 + rnd(16 + n) * 0.12), Math.sin(a) * r * 0.55, r * (0.78 + rnd(23 + n) * 0.12), 0.72, 0.8 + rnd(35 + n) * 0.14)
    }
  } else if (shape === 'sparse') {
    // Open: four smaller clumps far apart at different heights, sky and trunk showing between them.
    for (let n = 0; n < 4; n++) {
      const a = turn + (n / 4) * Math.PI * 2 + (rnd(12 + n) - 0.5) * 0.6
      const out = n === 3 ? 0.15 : 0.68
      clump(n, Math.cos(a) * r * out, r * (n === 3 ? 0.95 : 0.1 + rnd(16 + n) * 0.5), Math.sin(a) * r * out, r * (0.58 + rnd(23 + n) * 0.12), 0.95, 0.86 + rnd(35 + n) * 0.16)
    }
  } else {
    // Round: a big clump on top and three round it, a little lower and darker.
    clump(0, 0, r * 0.5, 0, r * 1.15, 0.92, 1.05)
    for (let n = 1; n < 4; n++) {
      const a = turn + (n / 3) * Math.PI * 2 + (rnd(12 + n) - 0.5) * 0.8
      clump(n, Math.cos(a) * r * 0.5, r * (0.05 + rnd(16 + n) * 0.2), Math.sin(a) * r * 0.45, r * (0.7 + rnd(23 + n) * 0.15), 0.86, 0.8 + rnd(35 + n) * 0.15)
    }
  }
  return parts
}

/** Radius of the unit clump's bounding sphere (the crown geometry's own sphere, which the instance culling uses). */
export const clumpRadius = 0.5 * 1.2

/**
 * Unit leafy clump (about 1 m across): a geodesic ball of 32 corners and 60 triangles (a dodecahedron with each face
 * raised to a five-sided point), pushed in and out by a fixed pattern so its outline is broken into lumps, the
 * underside flattened. Normals are those of a smooth ball, so a clump shades softly from its lit top to its dark
 * underside instead of showing flat faces; vertex colours add the shade below (cooler) and the light above (warmer).
 */
export function crownGeometry() {
  const source = new T.DodecahedronGeometry(0.5, 0)
  const p = source.getAttribute('position')
  const v = (i: number) => new T.Vector3().fromBufferAttribute(p, i)
  const tris: T.Vector3[][] = []
  // Group the dodecahedron's 36 triangles into its 12 pentagons by face normal, then fan each pentagon from its raised centre.
  const faces = new Map<string, T.Vector3[]>()
  for (let f = 0; f < p.count; f += 3) {
    const [a, b, c] = [v(f), v(f + 1), v(f + 2)]
    const n = new T.Vector3().subVectors(b, a).cross(new T.Vector3().subVectors(c, a)).normalize()
    const key = [n.x, n.y, n.z].map((x) => Math.round(x * 100)).join()
    const ring = faces.get(key) ?? []
    for (const q of [a, b, c]) if (!ring.some((r) => r.distanceToSquared(q) < 1e-8)) ring.push(q)
    faces.set(key, ring)
  }
  for (const ring of faces.values()) {
    const centre = ring.reduce((s, c) => s.add(c), new T.Vector3()).divideScalar(ring.length)
    const axis = centre.clone().normalize(),
      e1 = new T.Vector3().subVectors(ring[0], centre).normalize(),
      e2 = new T.Vector3().crossVectors(axis, e1)
    const angle = (q: T.Vector3) => {
      const o = new T.Vector3().subVectors(q, centre)
      return Math.atan2(o.dot(e2), o.dot(e1))
    }
    ring.sort((a, b) => angle(a) - angle(b))
    const top = axis.clone().multiplyScalar(0.5)
    // Counter-clockwise about the outward axis: every triangle faces out.
    for (let k = 0; k < ring.length; k++) tris.push([top, ring[k], ring[(k + 1) % ring.length]])
  }
  source.dispose()
  const ids = new Map<string, number>(),
    corners: T.Vector3[] = [],
    tips: boolean[] = [],
    index: number[] = []
  for (const t of tris)
    t.forEach((c, k) => {
      const key = [c.x, c.y, c.z].map((x) => Math.round(x * 1e4)).join()
      if (!ids.has(key)) {
        ids.set(key, corners.length)
        corners.push(c.clone().setLength(0.5))
        tips.push(k === 0)
      }
      index.push(ids.get(key)!)
    })
  const position: number[] = [],
    colour: number[] = []
  corners.forEach((c, i) => {
    const { x, y, z } = c
    const n = Math.sin(x * 11.3 + y * 7.1) * Math.cos(z * 9.7 - y * 5.3) + 0.5 * Math.sin(x * 17.9 - z * 13.1 + y * 3.7)
    // Twelve lumps (the raised face centres) out, the creases between them in: a broken, leafy outline.
    const s = (tips[i] ? 1.12 : 0.93) + 0.09 * n
    const yy = y < 0 ? y * 0.62 : y
    position.push(x * s, yy * s, z * s)
    const up = y + 0.5,
      light = (0.48 + 0.56 * up) * (tips[i] ? 1.06 : 0.86) + 0.07 * n
    // Warm, yellower light on top; cool, bluer shade underneath; darker in the creases.
    colour.push(light * (0.93 + 0.1 * up), light * (0.98 + 0.04 * up), light * (1.08 - 0.2 * up))
  })
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(colour, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  // Mostly the normals of a smooth ball (soft light from top to underside), a fifth of the lumps' own.
  const normal = g.getAttribute('normal')
  corners.forEach((c, i) => {
    const ball = new T.Vector3(c.x, c.y < 0 ? c.y * 1.4 : c.y, c.z).normalize().multiplyScalar(0.78)
    const own = new T.Vector3().fromBufferAttribute(normal, i).multiplyScalar(0.22)
    const m = ball.add(own).normalize()
    normal.setXYZ(i, m.x, m.y, m.z)
  })
  g.computeBoundingSphere()
  return g
}

/**
 * Leaf material: lit flat colours (vertex colour times the clump tint). After sunset a clump near a park lamp takes
 * its warm light on the side facing it (`crownLamp`: world direction to the lamp, strength), following `day.lamp`
 * (0 by day). A plain uniform, so no program is added when night falls.
 */
export function crownMaterial() {
  const m = new T.MeshLambertMaterial({ vertexColors: true })
  m.customProgramCacheKey = () => 'tree-crown'
  m.onBeforeCompile = (s) => {
    s.uniforms.dayLamp = day.lamp
    const normal = '#include <defaultnormal_vertex>'
    s.vertexShader =
      'attribute vec4 crownLamp;\nvarying float crownLit;\n' +
      s.vertexShader.replace(
        normal,
        normal +
          `
  #ifdef USE_INSTANCING
    vec3 crownNormal=normalize(mat3(modelMatrix)*mat3(instanceMatrix)*objectNormal);
  #else
    vec3 crownNormal=normalize(mat3(modelMatrix)*objectNormal);
  #endif
  crownLit=crownLamp.w*(.25+.75*max(dot(crownNormal,crownLamp.xyz),0.));`,
      )
    const emissive = '#include <emissivemap_fragment>'
    s.fragmentShader =
      'uniform vec3 dayLamp;\nvarying float crownLit;\n' +
      s.fragmentShader.replace(emissive, emissive + '\n  totalEmissiveRadiance+=diffuseColor.rgb*dayLamp*crownLit*1.1;')
  }
  return m
}

/** Strength (0..1) of a lamp's light on a clump whose centre is `dist` metres from the lamp head. */
export function lampReach(dist: number) {
  const t = Math.min(1, Math.max(0, (7 - dist) / 5))
  return t * t * (3 - 2 * t)
}

/**
 * Park lawn corner colour: white, darkened under tree crowns (shade on the grass) and with its blue lowered where the
 * grass is worn (along the alley's edge and round the benches). The lawn shader (`parkLawn`) reads both back and
 * puts the white back before the vertex colour is applied, so the tint itself never shows.
 * x is the distance from the alley's centre line (positive), trees and benches are [x, d, radius] on the same side.
 */
export function lawnCorner(x: number, d: number, trees: readonly (readonly [number, number, number])[], benches: readonly (readonly [number, number])[]): [number, number, number] {
  const smooth = (e0: number, e1: number, v: number) => {
    const t = Math.min(1, Math.max(0, (v - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)
  }
  let wear = 0.75 * smooth(7.6, 5.72, x)
  for (const [bx, bd] of benches) wear = Math.max(wear, 1 - smooth(0, 1, Math.hypot((x - bx) / 2.4, (d - bd) / 2.8)))
  let under = 0
  for (const [tx, td, r] of trees) under = Math.max(under, 1 - smooth(0.3, 1, Math.hypot(x - tx, d - td) / r))
  const s = 1 - 0.3 * under
  return [s, s, s * (1 - 0.4 * wear)]
}

/**
 * Park sheet (medium and max): the lawn cells (fine and rough grass) get soft patches of lusher and drier grass across
 * the park, a worn edge of bare earth along the alley and under the benches (the sheet's soil cell, ragged by a
 * pattern), sun flecks and a few fallen leaves (the leaves cell) in the shade of the crowns. Same texture, two more
 * reads of it on lawn pixels only; set before the street tiles wrap the material, so their light is kept.
 */
export function parkLawn(m: T.Material) {
  m.customProgramCacheKey = () => 'park-lawn'
  m.onBeforeCompile = (s) => {
    const project = '#include <project_vertex>'
    s.vertexShader = 'varying vec3 lawnWorld;\n' + s.vertexShader.replace(project, project + '\n  lawnWorld=(modelMatrix*vec4(transformed,1.)).xyz;')
    const colour = '#include <color_fragment>'
    s.fragmentShader =
      'varying vec3 lawnWorld;\n' +
      s.fragmentShader.replace(
        colour,
        `
  #if defined( USE_MAP ) && defined( USE_COLOR )
  if(vMapUv.x>.5 && vMapUv.y>.75){
    vec2 q=fract(vMapUv*4.),gx=dFdx(vMapUv),gy=dFdy(vMapUv);
    vec3 w=lawnWorld;
    // Light on this pixel (street tiles and time of day) as a ratio of the grass picture's brightness.
    const vec3 luma=vec3(.2126,.7152,.0722);
    float lit=dot(diffuseColor.rgb,luma)/max(dot(sampledDiffuseColor.rgb,luma),.02);
    float big=sin(w.x*.23+sin(w.z*.19)*1.6)*sin(w.z*.21+sin(w.x*.13)*1.9);
    float fine=sin(w.x*1.37+sin(w.z*1.11)*1.3)*sin(w.z*1.29-w.x*.31);
    diffuseColor.rgb*=mix(vec3(.8,.88,.78),vec3(1.14,1.1,.82),clamp(.5+.34*big+.24*fine,0.,1.));
    float wear=clamp((vColor.g-vColor.b)/max(vColor.g,.01)*2.5,0.,1.);
    diffuseColor.b*=vColor.g/max(vColor.b,.01);
    float under=clamp((1.-vColor.g)*4.2,0.,1.);
    float fleck=sin(w.x*3.1+sin(w.z*2.3)*2.)*sin(w.z*2.7+sin(w.x*1.9)*2.);
    // Bare, trodden ground: grass and the soil cell mixed and dried to a dusty tan, a few blades left.
    vec3 bare=mix(sampledDiffuseColor.rgb,textureGrad(map,vec2(.25,.5)+q*.25,gx,gy).rgb,.55);
    bare=mix(bare,vec3(dot(bare,vec3(.3,.59,.11)))*vec3(1.22,1.08,.8),.6)*1.3;
    float worn=.85*smoothstep(.45,.62,wear+.3*fine+.12*fleck);
    diffuseColor.rgb=mix(diffuseColor.rgb,bare*lit,worn);
    vec3 leaves=textureGrad(map,vec2(0.,.25)+q*.25,gx,gy).rgb;
    diffuseColor.rgb=mix(diffuseColor.rgb,leaves*lit,under*smoothstep(.35,.75,fleck)*.55);
    diffuseColor.rgb*=1.+under*.3*smoothstep(-.2,-.7,fleck);
  }
  #endif
  ${colour}`,
      )
  }
}
