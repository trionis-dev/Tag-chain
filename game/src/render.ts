import { crowd } from './crowd'
import * as T from 'three'
import { flat as character } from './skins/people'
import { Route, length } from './routes'
import { frame as pathFrame, width } from './path'
import { scenery } from './scenery'
import { ceilingAt, ground, placeAt } from './places'
import { config } from './config'
import { options } from './tier'
import { lookBack } from './skins/poses'
import { debug } from './debug'
import type { Design, Model, Street, Tier } from './look'
import type { Looks } from './photo'
import type { initial, Item } from './simulation'
import type { Role } from './types'
import { heroesFor, streetFor } from './visual/tiers'
/**
 * A single scene owner for the title screen or a run. The lite tier, or a theme without a photo look,
 * draws the original flat street and characters; medium and max draw the downloaded photo looks.
 */
export function render(
  designs: Record<Role, Design>,
  route: Route,
  theme = designs.runner.theme,
  tier: Tier = 'lite',
  looks: Looks = {},
) {
  const photo = tier !== 'lite' && looks.street ? looks.street : undefined
  const opts = options(photo ? tier : 'lite', config.maxPixelRatio)
  const renderer = new T.WebGLRenderer({ antialias: opts.antialias, alpha: true, powerPreference: 'high-performance' })
  const canvas = renderer.domElement
  document.body.prepend(canvas)
  document.body.classList.toggle('photo', !!photo)
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(54, 1, 0.05, 110)
  let built: Street
  if (photo) built = photo.build(scene, renderer, theme, [], tier)
  else {
    scene.fog = new T.Fog(0xfff4db, 13, 62)
    scene.add(new T.HemisphereLight(0xfffaff, 0xffe6dc, 1.98))
    const sun = new T.DirectionalLight(0xfff3d9, 2.1)
    sun.position.set(-5, 9, 5)
    scene.add(sun)
    document.body.style.setProperty('--sky', '#' + theme.palette.sky.toString(16).padStart(6, '0'))
    built = { update() {}, dispose() {} }
  }
  const city = scenery(scene, route, tier, photo)
  const model = (role: Role): Model => {
    const look = photo && looks[role]
    return look ? look.build(scene, designs[role], tier) : character(scene, designs[role])
  }
  const models = { runner: model('runner'), chaser: model('chaser') }
  // Medium and max: the MakeHuman runner and chaser replace the photo figures once loaded (see `heroes` below).
  let disposed = false
  const heroes: { light(k: number): void; dispose(): void }[] = []
  const retired: T.Texture[] = []
  const heroParts: { dispose(): void }[] = []
  debug.stats.heroes = false
  if (heroesFor(tier, !!photo)) void bringHeroes()
  const firstBatch = scene.children.length
  const cast = crowd(scene, route, !!photo, photo?.cash, photo?.cast, photo?.faces, tier)
  const batches = photo ? scene.children.slice(firstBatch) : undefined
  let tiles: ReturnType<typeof import('./visual/tiles').streetTiles> | undefined
  let warming: Promise<void> | undefined
  let center = -1
  let previousZ = 0
  async function prepareStreet() {
    const { streetTiles } = await import('./visual/tiles')
    if (disposed) return
    const cache = streetTiles(renderer)
    tiles = cache
    city.illuminate(cache)
    for (const map of [photo?.asphalt, photo?.paving, photo?.facades, photo?.cast, photo?.faces])
      if (map) renderer.initTexture(map)
    for (const node of batches ?? []) {
      if (node instanceof T.InstancedMesh && node.material instanceof T.MeshLambertMaterial)
        cache.attach(node.material, 'actor')
    }
    scene.traverse(n => {
      if (n instanceof T.SkinnedMesh) for (const m of Array.isArray(n.material) ? n.material : [n.material])
        if (m instanceof T.MeshStandardMaterial) cache.attach(m, 'actor')
    })
    await cache.warm(scene, camera)
  }
  // Base light and fog of the tier; each frame scales them by the blended place (tunnel dark, park bright).
  const lights: [T.Light, number][] = []
  scene.traverse((n) => {
    if (n instanceof T.Light) lights.push([n, n.intensity])
  })
  const fog = scene.fog instanceof T.Fog ? { near: scene.fog.near, far: scene.fog.far, color: scene.fog.color.clone() } : undefined
  const tint = new T.Color()
  function atmosphere(z: number) {
    const place = placeAt(route, z)
    for (const [light, base] of lights) light.intensity = base * place.light
    for (let i = 0; i < heroes.length; i++) heroes[i].light(place.light)
    if (fog && scene.fog instanceof T.Fog) {
      scene.fog.near = fog.near * place.fog[0]
      scene.fog.far = fog.far * place.fog[1]
      scene.fog.color.copy(fog.color).lerp(tint.setHex(place.tint), place.mix)
    }
    return place
  }
  function resize() {
    camera.aspect = innerWidth / innerHeight
    camera.fov = camera.aspect < 0.7 ? 65 : 54
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(devicePixelRatio, opts.pixelRatio))
    renderer.setSize(innerWidth, innerHeight)
  }
  resize()
  window.addEventListener('resize', resize)
  let last = 0,
    after = 0
  function draw() {
    renderer.render(scene, camera)
    if (!debug.on) return
    const now = performance.now()
    const s = debug.stats
    s.calls = renderer.info.render.calls
    s.triangles = renderer.info.render.triangles
    s.geometries = renderer.info.memory.geometries
    s.textures = renderer.info.memory.textures
    s.tier = photo ? tier : 'lite'
    if (last) s.frames.push(now - last)
    if (s.frames.length > 240) s.frames.shift()
    last = now
  }
  function title(time: number) {
    for (const role of ['runner', 'chaser'] as const) {
      const s = role === 'runner' ? -1 : 1
      const model = models[role]
      model.root.position.set(0.82 * s, 0, 0)
      model.root.rotation.y = Math.PI + s * 0.34
      model.animate('run', time * 3 + s * 1.35, 0)
    }
    camera.position.set(0, 1.27, Math.max(4.65, 2.85 / camera.aspect))
    camera.lookAt(0, 1.18, 0)
    city.rebuild(0)
    atmosphere(0)
    built.update(0, 0, time, camera)
    draw()
  }
  function frame(state: ReturnType<typeof initial>, role: Role, angle: number, dt: number) {
    angle = (debug.angle ?? angle) % (2 * Math.PI)
    if (debug.tick !== null) state = { ...state, tick: debug.tick }
    const player = state[role],
      z = debug.distance ?? player.z
    route.focus(z)
    const index = Math.max(0, Math.floor(z / length))
    const seam = !!tiles && center >= 0 && Math.abs(center - index) === 1
    // A seek can skip the entire preparation window. Rebuild geometry for that view.
    if (!seam || Math.abs(z - previousZ) > 2) city.rebuild(z)
    previousZ = z
    tiles?.advance(index, seam)
    if (center < 0 && streetFor(tier, photo)) {
      warming = prepareStreet()
        .catch(error => console.warn('Street lighting unavailable', error))
        .finally(() => { warming = undefined })
    }
    center = index
    const path = pathFrame(route, z)
    after = state.result ? after + dt : 0
    const lane = (r: Role) =>
      (state[r].lane - Math.sign(state[r].lean) * Math.max(0, (Math.abs(state[r].lean) - 7) / 9)) * width(route, z)
    for (const r of ['runner', 'chaser'] as const) {
      const a = state[r],
        model = models[r],
        d = z + a.z - player.z
      model.update(a, state.tick * 0.23, 1, state.result)
      const p = path(lane(r), d)
      model.root.position.set(p.x, ground(route, d), p.z)
      // The runner who got away stops and turns round to look back at the chaser.
      model.root.rotation.y = p.yaw + (r === 'runner' && state.result === 'runner' ? Math.PI * lookBack(after) : 0)
      model.root.visible = r === role || (Math.abs(d - z) < 55 && (angle !== 0 || d > z - 0.25 || a.lane !== player.lane))
      if (debug.pose) model.animate(debug.pose, 1.22, debug.pose === 'rise' ? 0.5 : 0.84)
    }
    const arc = Math.sin(angle / 2),
      radius = 5.7 - 2.55 * Math.min(1, arc * 2)
    const x = lane(role)
    // Camera height follows the ground under the player and the place (lower in the tunnel), never above a
    // ceiling over the camera itself.
    const place = atmosphere(z)
    const back = z - Math.cos(angle) * radius,
      ahead = z + 3.7 * (1 - Math.min(1, arc * 3))
    const eye = path(x * 0.74 + Math.sin(angle) * radius, back)
    const aim = path(x * 0.78, ahead)
    const height = Math.min(ground(route, z) + place.eye - 1.18 * arc * (place.eye / 3.05), ceilingAt(route, back) - 0.25)
    camera.position.set(eye.x, height, eye.z)
    camera.lookAt(aim.x, ground(route, ahead) + 1.03, aim.z)
    // Bundles are the runner's: they leave the street when the runner passes them, never at the chaser.
    cast(z, state.runner.lastZ, state.tick, eye)
    debug.stats.section = route.typeAt(Math.floor(z / length)).id
    built.update(z, player.next, state.tick / config.hz, camera)
    draw()
  }
  /**
   * Load the heroes in the background (code and files are fetched only on these tiers), add them hidden from the
   * camera (layer 1), upload their textures and compile their shaders, then swap them in for the photo figures
   * between two frames. Their only extra light is a reflection map of their own; the street is not changed.
   */
  async function bringHeroes() {
    try {
      const [{ loadHeroes, prefetchHeroes }, { reflections, blobTexture }] = await Promise.all([import('./visual/hero'), import('./visual/light')])
      // Once per page, whatever happens to this render: the files land early and only once (see mh.ts `source`).
      prefetchHeroes()
      if (disposed) return
      const env = reflections(renderer),
        blob = blobTexture()
      heroParts.push(env, blob)
      const pair = await loadHeroes(tier, blob, env.texture, config.speed)
      if (disposed) return void (pair.runner.dispose(), pair.chaser.dispose())
      heroParts.push(pair.runner, pair.chaser)
      for (const role of ['runner', 'chaser'] as const) {
        const hero = pair[role]
        for (const m of hero.materials) if (m instanceof T.MeshStandardMaterial) tiles?.attach(m, 'actor')
        hero.root.traverse((n) => n.layers.set(1))
        scene.add(hero.root)
        for (const m of hero.materials)
          for (const t of [(m as T.MeshStandardMaterial).map, (m as T.MeshStandardMaterial).normalMap, ...((m.userData.textures as T.Texture[] | undefined) ?? [])]) if (t) renderer.initTexture(t)
      }
      // Like compileAsync, but only for the heroes and it stops waiting once this render is gone (compileAsync would
      // keep polling materials that dispose() already released).
      const pending = new Set<T.Material>()
      for (const role of ['runner', 'chaser'] as const) for (const m of renderer.compile(pair[role].root, camera, scene)) pending.add(m)
      await new Promise<void>((done) => {
        const check = () => {
          if (disposed) return done()
          for (const m of pending) {
            const program = (renderer.properties.get(m) as { currentProgram?: { isReady(): boolean } }).currentProgram as { isReady(): boolean } | undefined
            if (!program || program.isReady()) pending.delete(m)
          }
          if (pending.size) setTimeout(check, 10)
          else done()
        }
        check()
      })
      // Three's compileAsync polls currentProgram on each submitted material.
      // Keep the original figures alive until that poll finishes.
      if (warming) await warming
      if (disposed) return
      for (const role of ['runner', 'chaser'] as const) {
        const old = models[role]
        old.root.removeFromParent()
        release(old.root, retired)
        pair[role].root.traverse((n) => n.layers.set(0))
        models[role] = pair[role]
        heroes.push(pair[role])
      }
      debug.stats.heroes = true
    } catch (error) {
      console.warn('Heroes unavailable, keeping the photo figures', error)
    }
  }
  /**
   * Free the GPU side of everything under a node, maps included. Shared maps (the photo figures' contact shadow) are
   * kept by their modules and upload again when next drawn; a map left undisposed keeps this renderer alive, so the
   * maps of the figures the heroes replaced are released once more when this render goes.
   */
  function release(root: T.Object3D, maps?: T.Texture[]) {
    const resources = new Set<T.BufferGeometry | T.Material>()
    root.traverse((node) => {
      if (node instanceof T.InstancedMesh || node instanceof T.BatchedMesh) node.dispose()
      if (node instanceof T.Mesh) {
        resources.add(node.geometry)
        for (const m of Array.isArray(node.material) ? node.material : [node.material]) {
          m.map?.dispose()
          if (m.map) maps?.push(m.map)
          resources.add(m)
        }
      }
    })
    resources.forEach((r) => r.dispose())
  }
  function dispose() {
    if (disposed) return
    disposed = true
    window.removeEventListener('resize', resize)
    canvas.remove()
    if (warming) void warming.then(releaseScene)
    else releaseScene()
  }
  function releaseScene() {
    heroParts.forEach((p) => p.dispose())
    tiles?.dispose()
    city.dispose()
    built.dispose()
    looks.runner?.dispose()
    looks.chaser?.dispose()
    photo?.normal?.dispose()
    photo?.tiles?.dispose()
    release(scene)
    retired.forEach((map) => map.dispose())
    renderer.dispose()
    renderer.forceContextLoss()
  }
  return handle(canvas, { title, frame, dispose })
}

type Live = { title(time: number): void; frame: Frame; dispose(): void }
type Frame = (state: ReturnType<typeof initial>, role: Role, angle: number, dt: number) => void

/**
 * The handle given to the caller. The result screen keeps the finished run's handle (its retry button closes over
 * it), so the handle holds the render only until dispose: after that the run's scene, figures and heroes can be
 * collected instead of staying alive until the next run (a hidden, timing-dependent megabyte).
 */
function handle(canvas: HTMLCanvasElement, scene: Live) {
  let live: Live | null = scene
  return {
    canvas,
    title: (time: number) => live?.title(time),
    frame: ((state, role, angle, dt) => live?.frame(state, role, angle, dt)) as Frame,
    dispose() {
      const s = live
      live = null
      s?.dispose()
    },
  }
}
