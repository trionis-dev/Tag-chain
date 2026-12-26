import * as T from 'three'
import type { Defined } from './comic'
import { clearAt, clearPars, clearTest } from './clear'

/** Name of the per-vertex outline direction added to hard-edged geometry. */
const direction = 'inkNormal'
/** How far behind the body the hull's depth lies, in metres. */
const set = 0.06
/** Longest outline direction: 1 on a smooth surface, the square root of 3 at the corner of a box. */
const miter = 1.8

/**
 * Outline directions of a geometry: the face normals that meet at a position, averaged and stretched so that every
 * face moves out by the full width. A hull pushed along the lighting normals would split open at hard edges.
 */
export function inkDirections(position: T.BufferAttribute | T.InterleavedBufferAttribute, normal: T.BufferAttribute | T.InterleavedBufferAttribute) {
  const n = position.count,
    out = new Float32Array(n * 3),
    corners = new Map<string, number[]>()
  for (let i = 0; i < n; i++) {
    const key = `${Math.round(position.getX(i) * 1e4)},${Math.round(position.getY(i) * 1e4)},${Math.round(position.getZ(i) * 1e4)}`
    const at = corners.get(key)
    if (at) at.push(i)
    else corners.set(key, [i])
  }
  const faces: T.Vector3[] = [],
    sum = new T.Vector3()
  for (const list of corners.values()) {
    faces.length = 0
    sum.set(0, 0, 0)
    for (const i of list) {
      const v = new T.Vector3().fromBufferAttribute(normal, i)
      // Each distinct face counts once, however many triangles of it meet here.
      if (faces.some((f) => f.dot(v) > 0.99)) continue
      faces.push(v)
      sum.add(v)
    }
    // Two sides of one thin sheet cancel out: there each vertex keeps its own normal.
    const flat = sum.length() < 0.1
    if (!flat) {
      sum.normalize()
      let least = 1
      for (const f of faces) least = Math.min(least, f.dot(sum))
      sum.multiplyScalar(Math.min(miter, 1 / Math.max(0.1, least)))
    }
    for (const i of list) (flat ? new T.Vector3().fromBufferAttribute(normal, i) : sum).toArray(out, i * 3)
  }
  return new T.BufferAttribute(out, 3)
}

/** Grid of a figure's simplified hull, as a share of its height (about 2 cm on a person). */
const grid = 0.0125
/**
 * A lighter hull for a skinned figure: triangles between the first vertex of each grid cell and bone, the ones that
 * collapse dropped. They are appended to the index the figure already has (its own groups never reach them), so the
 * hull shares every vertex. Returns the range to draw. Call before the geometry is first drawn.
 */
export function coarseHull(g: T.BufferGeometry, from: number, count: number) {
  const index = g.index!,
    p = g.getAttribute('position'),
    joint = g.getAttribute('skinIndex')
  if (!g.boundingBox) g.computeBoundingBox()
  const box = g.boundingBox!,
    cell = (box.max.y - box.min.y) * grid,
    first = new Map<string, number>(),
    same = new Int32Array(p.count).fill(-1)
  const lead = (i: number) => {
    if (same[i] < 0) {
      const key = `${Math.round(p.getX(i) / cell)},${Math.round(p.getY(i) / cell)},${Math.round(p.getZ(i) / cell)},${joint.getX(i)}`
      if (!first.has(key)) first.set(key, i)
      same[i] = first.get(key)!
    }
    return same[i]
  }
  const hull: number[] = []
  for (let i = from; i < from + count; i += 3) {
    const a = lead(index.getX(i)),
      b = lead(index.getX(i + 1)),
      c = lead(index.getX(i + 2))
    if (a !== b && b !== c && c !== a) hull.push(a, b, c)
  }
  const own = index.array as Uint16Array | Uint32Array
  const joined = new (own.constructor as Uint32ArrayConstructor)(own.length + hull.length)
  joined.set(own)
  joined.set(hull, own.length)
  g.setIndex(new T.BufferAttribute(joined, 1))
  return { start: own.length, count: hull.length }
}

const vertexHead = `
uniform vec2 inkWidth;
#ifdef INK_DIRECTIONS
attribute vec3 inkNormal;
#endif
varying float vInkDepth;
#ifdef CLEAR_VIEW
varying vec3 vInkAt;
#endif
`
// Instances are scaled boxes: the scale is multiplied back in, so a long thin pole gets the same line all round.
const vertexNormal = `vec3 objectNormal = inkNormal;
#ifdef USE_INSTANCING
  objectNormal *= vec3( length( instanceMatrix[0].xyz ), length( instanceMatrix[1].xyz ), length( instanceMatrix[2].xyz ) );
#endif`
// The width follows the distance (a constant width on screen) up to a limit in metres, so far actors keep a thin line
// and are not swallowed by it. The back side flips the normal, hence the minus.
const vertexPush = `#include <project_vertex>
  float inkAway = -mvPosition.z;
  #ifndef INK_DIRECTIONS
    vec3 inkOut = normalize( transformedNormal );
  #else
    vec3 inkOut = transformedNormal;
  #endif
  mvPosition.xyz -= inkOut * min( inkAway * inkWidth.x, inkWidth.y );
  gl_Position = projectionMatrix * mvPosition;
  // Its depth lies a few centimetres further back, so folds and seams of the body never let the hull through.
  vec2 inkBack = ( projectionMatrix * vec4( mvPosition.xy, mvPosition.z - ${set.toFixed(2)}, 1.0 ) ).zw;
  gl_Position.z = inkBack.x / inkBack.y * gl_Position.w;
  vInkDepth = inkAway;
  #ifdef CLEAR_VIEW
    vInkAt = mvPosition.xyz;
  #endif`
const fragment = `
uniform vec3 inkColour;
varying float vInkDepth;
uniform vec3 fogColor;
uniform float fogNear;
uniform float fogFar;
${clearPars}#ifdef CLEAR_VIEW
varying vec3 vInkAt;
#endif
void main() {
  ${clearTest('vInkAt')}
  gl_FragColor = vec4( mix( inkColour, fogColor, smoothstep( fogNear, fogFar, vInkDepth ) ), 1.0 );
}`

/** Width of a line: share of the distance to the camera, and the widest in metres. */
export interface InkWidth {
  share: number
  most: number
}

/**
 * Ink outlines: after an actor's mesh is drawn, the same mesh is drawn once more as a dark hull (its back faces, pushed
 * out). It reuses the mesh's geometry, instances, skeleton and culling, so no object, instance buffer or texture is
 * added and a hidden actor has no line. The hull runs the source material's own vertex code: a wheel that turns or a
 * walker posed in the shader is outlined where it is drawn. One draw call per outlined mesh.
 */
export function inkLines(renderer: T.WebGLRenderer, colour: T.Color) {
  const undo: (() => void)[] = []
  const seen = new WeakSet<T.Object3D>()
  const made = new Set<T.Material>()
  function material(source: T.Material, directed: boolean, width: InkWidth) {
    const look = source as T.MeshLambertMaterial
    const m = new T.MeshLambertMaterial({ side: T.BackSide, map: look.map ?? null, vertexColors: source.vertexColors })
    m.name = 'ink'
    ;(m as Defined).defines = { ...(source as Defined).defines, ...(directed ? { INK_DIRECTIONS: '' } : {}) }
    m.customProgramCacheKey = () => 'ink-' + source.customProgramCacheKey()
    m.onBeforeCompile = (s, r) => {
      source.onBeforeCompile(s, r)
      s.uniforms.inkWidth = { value: new T.Vector2(width.share, width.most) }
      s.uniforms.inkColour = { value: colour }
      s.uniforms.clearAt = clearAt
      s.vertexShader = vertexHead + s.vertexShader.replace('#include <project_vertex>', vertexPush)
      if (directed) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', vertexNormal)
      s.fragmentShader = fragment
    }
    made.add(m)
    return m
  }
  return {
    /** Live hull materials (tests). */
    made,
    /** True once a mesh has its line or was left without one. */
    has: (n: T.Object3D) => seen.has(n),
    /** Leave what is under `root` now without lines. */
    skip(root: T.Object3D) {
      root.traverse((n) => void seen.add(n))
    },
    /**
     * Outline every opaque actor mesh under `root` that has no line yet (skinned, instanced or batched; not decals,
     * glass or shadows), and compile the hulls against `scene`, so the first visible frame adds no program.
     */
    adopt(root: T.Object3D, scene: T.Scene, camera: T.Camera, width: InkWidth) {
      const fresh: [T.Mesh, T.Material][] = []
      root.traverse((n) => {
        if (seen.has(n) || !(n instanceof T.SkinnedMesh || n instanceof T.InstancedMesh || n instanceof T.BatchedMesh)) return
        seen.add(n)
        const mesh = n as T.Mesh
        // Skin first, then cut-out hair: only the closed skin has a hull.
        const source = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material
        if (source.transparent || source instanceof T.ShaderMaterial) return
        const g = mesh.geometry
        // Skinned and shader-posed people are smooth: their own normals make a closed hull.
        const directed = n instanceof T.InstancedMesh && !g.getAttribute('skinIndex')
        if (directed && !g.getAttribute(direction)) g.setAttribute(direction, inkDirections(g.getAttribute('position'), g.getAttribute('normal')))
        // A figure with skin and hair in groups (visual/mh.ts).
        const skin = n instanceof T.SkinnedMesh && g.index && g.groups.length ? g.groups[0] : undefined
        const hull = skin && coarseHull(g, skin.start, skin.count)
        const ink = material(source, directed, width)
        const own = Object.hasOwn(mesh, 'onAfterRender'),
          after = mesh.onAfterRender
        mesh.onAfterRender = function (r, s, view, geometry, drawn, group) {
          after.call(this, r, s, view, geometry, drawn, group)
          // Only the pass that draws the mesh as itself (not an override such as the shade bake).
          if (drawn === source) (r as T.WebGLRenderer).renderBufferDirect(view, s as T.Scene, geometry, ink, mesh, (hull ?? group) as unknown as T.Object3D)
        }
        undo.push(() => {
          if (own) mesh.onAfterRender = after
          else delete (mesh as Partial<T.Mesh>).onAfterRender
        })
        fresh.push([mesh, ink])
      })
      for (const [mesh, ink] of fresh) {
        const before = mesh.material
        mesh.material = ink
        try {
          renderer.compile(mesh, camera, scene)
        } finally {
          mesh.material = before
        }
      }
    },
    dispose() {
      for (const f of undo) f()
      undo.length = 0
      for (const m of made) m.dispose()
      made.clear()
    },
  }
}
