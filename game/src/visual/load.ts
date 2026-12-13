import * as T from 'three'

/**
 * Triangle load ladder of the look-dev slice (?lookdev&load=<triangles>): extra real vehicles (the tier's own
 * sedan and van geometry with the real vehicle material) as a few InstancedMeshes, until the frame draws about the
 * requested number of triangles. Lets the owner read the frame time of one triangle step at a time on a phone.
 * Nothing here runs or allocates unless `load` is in the URL.
 */

/** Requested triangles from the URL, or undefined (absent, not a number, or not above zero). */
export function loadParam(params: URLSearchParams): number | undefined {
  const raw = params.get('load')
  if (raw === null) return undefined
  const n = Math.round(Number(raw))
  return Number.isFinite(n) && n > 0 ? n : undefined
}

/** Pinned pixel ratio from ?ratio=<n> (clamped to 0.5 .. the screen's own ratio), or undefined. */
export function ratioParam(params: URLSearchParams, screen: number): number | undefined {
  const n = Number(params.get('ratio'))
  if (!params.has('ratio') || !Number.isFinite(n) || n <= 0) return undefined
  return Math.min(Math.max(0.5, n), Math.max(1, screen))
}

export interface LoadPlan {
  sedans: number
  vans: number
  /** Triangles the plan adds. */
  added: number
  /** Expected frame triangles: base plus added. */
  total: number
}

/**
 * How many sedans and vans to add so `base + added` lands as close as possible to `target`, with at most `slots`
 * vehicles. Among plans within 1% of the target the one nearest to one van in three wins (a street mix, not one
 * model). A target at or under the base adds nothing.
 */
export function planLoad(target: number, base: number, sedan: number, van: number, slots: number): LoadPlan {
  const none = { sedans: 0, vans: 0, added: 0, total: base }
  const extra = target - base
  if (!(extra > 0) || sedan <= 0 || van <= 0 || slots <= 0) return none
  const tolerance = Math.max(target * 0.01, Math.min(sedan, van) / 2)
  let best = none,
    bestErr = Math.abs(extra),
    bestMix = Infinity
  for (let v = 0; v <= slots; v++) {
    const s = Math.max(0, Math.min(slots - v, Math.round((extra - v * van) / sedan)))
    const added = s * sedan + v * van
    const err = Math.abs(extra - added)
    const mix = s + v ? Math.abs(v / (s + v) - 1 / 3) : 1
    const better = err <= tolerance && bestErr <= tolerance ? mix < bestMix : err < bestErr
    if (better) {
      best = { sedans: s, vans: v, added, total: base + added }
      bestErr = err
      bestMix = mix
    }
    if (v * van > extra + van) break
  }
  return best
}

/** Where an added vehicle stands: x across the street, d along the path (metres), yaw about y. */
export interface Slot {
  x: number
  d: number
  yaw: number
}

/**
 * Places for added vehicles around the slice's crossing (run view, camera looking along -z from about d0 - 20):
 * the two traffic lanes beside the runners' line, cars parked on both pavements, then the lanes of the cross road
 * out to either side. The cross road itself and the pair's own line stay free. Ordered nearest first by row, so an
 * even pick from the list spreads vehicles over the whole visible street.
 */
export function loadSlots(d0: number, zc: number): Slot[] {
  const rows: Slot[] = []
  const pitch = 6
  const lanes: [x: number, shift: number, yaw: number][] = [
    [2.7, 0, 0],
    [-3.05, 2, Math.PI],
    [7.35, 3, 0],
    [-7.35, 1, Math.PI],
  ]
  for (let d = d0 - 6; d < d0 + 118; d += pitch)
    for (const [x, shift, yaw] of lanes) if (Math.abs(d + shift - zc) > 6.5) rows.push({ x, d: d + shift, yaw })
  for (let x = 11; x < 48; x += pitch) for (const side of [1, -1]) rows.push({ x: side * x, d: zc - 1.9, yaw: side * (Math.PI / 2) }, { x: side * (x + 3), d: zc + 1.9, yaw: -side * (Math.PI / 2) })
  return rows
}

/** Indices of `count` slots picked evenly from `total` (count <= total). */
export function spread(count: number, total: number, i: number) {
  return Math.min(total - 1, Math.floor(((i + 0.5) * total) / count))
}

/** One kind of vehicle to instance: its meshes (body, and the see-through layer on max) and triangles per copy. */
export interface LoadKind {
  meshes: T.Mesh[]
  triangles: number
}

/**
 * Builds the added vehicles: one InstancedMesh per mesh of each kind (2 draw calls on lite and medium, 4 on max).
 * The vehicle material finds its baked street light from modelMatrix alone; instanced copies need the
 * instance transform there too, so the material hook adds it (only inside USE_INSTANCING: the existing single
 * vehicles compile exactly as before).
 */
export function addLoad(scene: T.Scene, plan: LoadPlan, slots: Slot[], sedan: LoadKind, van: LoadKind) {
  const n = plan.sedans + plan.vans
  const group = new T.Group()
  group.name = 'load'
  if (!n) return group
  // Street slots first: the cross road (partly off screen in the run view) only takes what the street cannot.
  let street = 0
  for (const s of slots) if (Math.abs(s.x) < 9) street++
  const pool = Math.min(slots.length, Math.max(n, street))
  const sedanAt: Slot[] = [],
    vanAt: Slot[] = []
  for (let i = 0; i < n; i++) {
    // Vans spread evenly between the sedans along the picked slots.
    const isVan = Math.floor(((i + 1) * plan.vans) / n) > Math.floor((i * plan.vans) / n)
    ;(isVan ? vanAt : sedanAt).push(slots[spread(n, pool, i)])
  }
  const m = new T.Matrix4(),
    q = new T.Quaternion(),
    p = new T.Vector3(),
    one = new T.Vector3(1, 1, 1),
    up = new T.Vector3(0, 1, 0)
  const patched = new Set<T.Material>()
  for (const [kind, at] of [
    [sedan, sedanAt],
    [van, vanAt],
  ] as const) {
    if (!at.length) continue
    for (const mesh of kind.meshes) {
      const material = mesh.material as T.Material
      if (!patched.has(material)) {
        patched.add(material)
        instancedShade(material)
      }
      const inst = new T.InstancedMesh(mesh.geometry, material, at.length)
      at.forEach((s, i) => inst.setMatrixAt(i, m.compose(p.set(s.x, 0, -s.d), q.setFromAxisAngle(up, s.yaw), one)))
      inst.instanceMatrix.needsUpdate = true
      inst.computeBoundingSphere()
      // Every copy counts every frame, so the frame's triangles match the plan whatever the camera does.
      inst.frustumCulled = false
      inst.castShadow = false
      inst.receiveShadow = mesh.receiveShadow
      group.add(inst)
    }
  }
  scene.add(group)
  return group
}

/** World position for the baked street light in instanced copies (see `streetShade` in street.ts). */
function instancedShade(material: T.Material) {
  const setup = material.onBeforeCompile.bind(material)
  material.onBeforeCompile = (s, r) => {
    setup(s, r)
    s.vertexShader = s.vertexShader.replace(
      'vec2 baseXZ=(modelMatrix*vec4(transformed,1.)).xz;',
      '#ifdef USE_INSTANCING\nvec2 baseXZ=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xz;\n#else\nvec2 baseXZ=(modelMatrix*vec4(transformed,1.)).xz;\n#endif',
    )
  }
}

/** Count of slow frames (over `slowMs`) in the last `size` frames: a ring buffer, no allocation per frame. */
export function slowFrames(size = 300, slowMs = 20) {
  const ring = new Uint8Array(size)
  let at = 0,
    slow = 0
  return {
    get count() {
      return slow
    },
    frame(ms: number) {
      const s = ms > slowMs ? 1 : 0
      slow += s - ring[at]
      ring[at] = s
      at = (at + 1) % size
    },
  }
}
