import { crowd } from './crowd'
import * as T from 'three'
import { flat as character } from './skins/people'
import { Route, length } from './routes'
import { frame as pathFrame, width } from './path'
import { scenery } from './scenery'
import { ceilingAt, ground, placeAt } from './places'
import { config } from './config'
import { options } from './tier'
import { debug } from './debug'
import type { Design, Model, Street, Tier } from './look'
import type { Looks } from './photo'
import type { initial, Item } from './simulation'
import type { Role } from './types'
import type { Overlay } from './stats'
/** Telemetry overlay, loaded only with `?stats` in the URL; undefined (and never downloaded) otherwise. */
let telemetry: Overlay | undefined
if (typeof location !== 'undefined' && new URLSearchParams(location.search).has('stats'))
  void import('./stats').then((m) => (telemetry = m.overlay()))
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
  const cast = crowd(scene, route, !!photo, photo?.cash, photo?.cast, photo?.faces, tier)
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
  let last = 0
  function draw() {
    renderer.render(scene, camera)
    telemetry?.frame(performance.now(), renderer.info.render.calls, renderer.info.render.triangles, photo ? tier : 'lite')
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
    city.rebuild(z)
    const path = pathFrame(route, z)
    const lane = (r: Role) =>
      (state[r].lane - Math.sign(state[r].lean) * Math.max(0, (Math.abs(state[r].lean) - 7) / 9)) * width(route, z)
    for (const r of ['runner', 'chaser'] as const) {
      const a = state[r],
        model = models[r],
        d = z + a.z - player.z
      model.update(a, state.tick * 0.23, 1, state.result)
      const p = path(lane(r), d)
      model.root.position.set(p.x, ground(route, d), p.z)
      model.root.rotation.y = p.yaw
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
    cast(z, player.lastZ, state.tick, eye)
    debug.stats.section = route.typeAt(Math.floor(z / length)).id
    built.update(z, player.next, state.tick / config.hz, camera)
    draw()
  }
  function dispose() {
    window.removeEventListener('resize', resize)
    city.dispose()
    built.dispose()
    looks.runner?.dispose()
    looks.chaser?.dispose()
    photo?.normal?.dispose()
    photo?.tiles?.dispose()
    const resources = new Set<T.BufferGeometry | T.Material>()
    scene.traverse((node) => {
      if (node instanceof T.InstancedMesh || node instanceof T.BatchedMesh) node.dispose()
      if (node instanceof T.Mesh) {
        resources.add(node.geometry)
        for (const m of Array.isArray(node.material) ? node.material : [node.material]) {
          m.map?.dispose()
          resources.add(m)
        }
      }
    })
    resources.forEach((r) => r.dispose())
    renderer.dispose()
    renderer.forceContextLoss()
    canvas.remove()
  }
  return { canvas, title, frame, dispose }
}
