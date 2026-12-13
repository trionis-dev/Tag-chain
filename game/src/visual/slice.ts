import * as T from 'three'
import { config } from '../config'
import { content, home } from '../content'
import { debug } from '../debug'
import type { StreetLook, Tier } from '../look'
import { places } from '../places'
import { Route, current, length } from '../routes'
import { crossRoads, scenery } from '../scenery'
import { texture } from '../skins/kit'
import { options } from '../tier'
import { gaze, traits } from './gait'
import { contactPatch } from './hero'
import { loadHuman, type HumanName } from './mh'
import { chaserOutfit, grandmotherOutfit, human, runnerOutfit, stroll, womanOutfit } from './human'
import { blobTexture, relight, stage, streetShade } from './light'
import { benchAA, streetBench } from './street-bench'
import { streetPacer } from './pace'
import { addLoad, loadParam, loadSlots, planLoad, ratioParam, slowFrames } from './load'
import { shapeMaterial } from './shape'
import { footprint, sedan, underShadow, van, vanDoor, vanDoorPanel, vehicleMaterial, type Vehicle } from './vehicles'

/** Camera positions of the slice: the game's own run camera first, then close looks at each subject. */
const views = ['run', 'heroes', 'car', 'van', 'crowd'] as const
type View = (typeof views)[number]
/**
 * Look-dev slice (?lookdev, with ?tier=lite|medium|max): one crossing of the current route set built by the
 * game's own scenery, relit, with the new runner, chaser, sedan, van and two crowd people. Nothing here touches
 * the simulation. Tap to change the view, drag sideways to orbit; ?aa=0 switches off multisampling,
 * ?shadow=0 drops all shade, to compare their cost on a phone. With ?debug the tools set `view`, `angle`
 * and `tick` through `window.tagChain` and read draw calls and triangles from `stats`.
 */
export async function start() {
  const params = new URLSearchParams(location.search)
  const tier = (['lite', 'medium', 'max'].includes(params.get('tier') ?? '') ? params.get('tier') : 'medium') as Tier
  const photo = tier !== 'lite'
  const detail = photo ? 1 : 0
  let look: StreetLook | undefined
  let maps: Partial<Record<'runner' | 'chaser' | 'cloth' | 'faces' | 'cast' | 'skyline', T.Texture>> = {}
  if (photo) {
    const names = ['runner', 'chaser', 'cloth', 'faces', 'cast', 'skyline'] as const
    const [street, ...loaded] = await Promise.all([content.themes.get(home.theme).photo!(), ...names.map((n) => texture(n))])
    look = street
    maps = Object.fromEntries(names.map((n, i) => [n, loaded[i]]))
    for (const n of ['runner', 'chaser', 'cloth', 'cast'] as const) maps[n]!.anisotropy = 4
  }
  const opts = options(tier, config.maxPixelRatio)
  const phone = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0
  const compare = params.get('dpr') === '1.25' && !params.has('bench')
  const cap = Math.min(devicePixelRatio, opts.pixelRatio, compare ? 1.25 : phone ? 1.5 : 2)
  const pace = streetPacer(cap, photo ? 1.25 : 1)
  // Triangle load ladder (?load=<triangles>, optional ?ratio=<n> to pin the pixel ratio): see load.ts.
  const load = loadParam(params)
  const pinned = ratioParam(params, devicePixelRatio)
  const benchMode = params.has('bench')
  // The context fixes MSAA at creation. Keep smoothing on for silhouettes unless explicitly disabled.
  const msaa = benchMode ? benchAA(params) : params.get('aa') !== '0'
  const renderer = new T.WebGLRenderer({ antialias: photo && msaa, alpha: !photo, powerPreference: 'high-performance' })
  const canvas = renderer.domElement
  document.body.prepend(canvas)
  document.body.classList.toggle('photo', photo)
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(54, 1, 0.05, 130)
  // ---- the street: the first crossing of the route, built by the game's scenery and then relit.
  const route = new Route(3, current)
  let index = 1
  for (; index < 300; index++) {
    route.focus(index * length)
    const s = route.at(index)
    if (s.type.id === 'crossing' && !s.van && crossRoads(s).some((z) => z - index * length > 30 && z - index * length < 80)) break
  }
  const zc = crossRoads(route.at(index)).find((z) => z - index * length > 30)!
  const d0 = zc - 13
  const city = scenery(scene, route, tier, look)
  const stale: T.Object3D[] = []
  scene.traverse((n) => n instanceof T.Light && stale.push(n))
  stale.forEach((n) => n.removeFromParent())
  route.focus(d0)
  city.rebuild(d0)
  const rig = stage(scene, renderer, tier, maps.skyline)
  const undo = look ? relight(scene, look) : () => {}
  if (params.get('shadow') !== '0') rig.bake(0, -(d0 + 24), 128)
  if (!photo) document.body.style.setProperty('--sky', '#' + content.themes.get(home.theme).palette.sky.toString(16).padStart(6, '0'))
  // ---- actors.
  const blob = blobTexture()
  const contact = (size: number, opacity: number) => contactPatch(blob, size, opacity)
  const place = (node: T.Object3D, x: number, d: number, yaw = 0) => {
    node.position.set(x, 0, -d)
    node.rotation.y = yaw
    scene.add(node)
    return node
  }
  /** Height of the pavement slabs above the carriageway in a crossing section (scenery.ts). */
  const walk = 0.15
  // Medium and max: the MakeHuman-based characters. Lite keeps the procedural ones.
  const person = async (name: HumanName, outfit: Parameters<typeof human>[0], atlas: T.Texture | undefined, x: number, d: number, yaw: number, y = 0) => {
    const p = photo ? await loadHuman(name, 4, tier) : human(outfit, photo, detail, { atlas, cloth: maps.cloth, faces: maps.faces })
    p.root.add(contact(0.9, photo ? 0.55 : 0.8))
    place(p.root, x, d, yaw)
    p.root.position.y = y
    return p
  }
  const [runner, chaser, granny, woman] = await Promise.all([
    person('mh-runner', runnerOutfit, maps.runner, 0, d0, 0),
    person('mh-chaser', chaserOutfit, maps.chaser, -1.15, d0 - 1.7, 0),
    person('mh-grandmother', grandmotherOutfit, maps.cast, 6.9, zc - 6.5, Math.PI, walk),
    person('mh-woman', womanOutfit, maps.cast, photo ? 7.6 : -6.7, zc - (photo ? 4.9 : 8.5), photo ? 1.9 : 0, walk),
  ])
  // Passers-by (medium and max): the grandmother walks her pavement towards the pair, the woman waits at it.
  // Each has her own seeded way of walking and standing; both look about and turn to the pair as it passes.
  const grannyWalk = traits(11, { speed: 0.95, stride: 0.9, stoop: 0.28, lean: 0.1, arms: 0.2, elbow: 0.2, width: 0.46, twist: 0.05 })
  const womanWay = traits(29)
  const target = new T.Vector3()
  /** Where a passer-by looks at time t: about, or at the runner when the pair is near and in front. */
  const regard = (who: T.Object3D, t: number, seed: number) => {
    who.updateMatrixWorld()
    who.worldToLocal(target.copy(runner.root.position))
    const yaw = Math.atan2(-target.x, -target.z),
      far = Math.hypot(target.x, target.z) * who.scale.x
    const interest = (1 - T.MathUtils.smoothstep(far, 6, 13)) * (1 - T.MathUtils.smoothstep(Math.abs(yaw), 1.4, 2))
    return gaze(t, seed, Math.max(-1.3, Math.min(1.3, yaw)), interest)
  }
  const paint = shapeMaterial({ photo, pbr: true, env: 1.3 })
  // Vehicles: medium gets the photo body (detail 1), max the finer one with interior and see-through glass (2).
  const vehicle = (shape: Vehicle, len: number, wid: number, bodyLen: number, bodyWid: number) => {
    const g = new T.Group()
    const look = photo ? shape.look : undefined
    const mat = look ? vehicleMaterial(look, tier) : paint
    const mesh = new T.Mesh(shape.build(), mat)
    let glass: T.Mesh | undefined
    mesh.castShadow = mesh.receiveShadow = photo
    g.add(mesh, underShadow(look ? footprint(look, len, wid, bodyLen, bodyWid) : blob, len, wid))
    if (look && shape.glass) {
      const see = new T.Mesh(shape.glass.build(), vehicleMaterial(look, tier, true))
      see.castShadow = see.receiveShadow = true
      g.add(see)
      glass = see
    }
    return { g, mat, mesh, see: glass, radius: look?.wheel.y ?? 1, triangles: shape.triangles + (shape.glass?.triangles ?? 0) }
  }
  const vd = tier === 'max' ? 2 : detail
  const car = vehicle(sedan(photo, 0x8f1d22, vd), 5.3, 2.5, 4.4, 1.78)
  const truck = vehicle(van(photo, vd), 6.2, 2.9, 5.15, 2.0)
  const door = new T.Mesh(vanDoorPanel(photo).build(), truck.mat)
  door.castShadow = photo
  door.receiveShadow = photo
  door.position.set(vanDoor.out, 0, vanDoor.slide)
  truck.g.add(door)
  const carSpin = car.mat.userData.spin as { value: number } | undefined
  const carRadius = car.radius
  place(car.g, 3.4, zc + 1.9, Math.PI / 2)
  place(truck.g, -6.5, zc - 1.9, -Math.PI / 2)
  if (photo) streetShade(scene)
  // ---- views and input.
  let view: View = (views as readonly string[]).includes(params.get('view') ?? '') ? (params.get('view') as View) : 'run'
  if (benchMode) {
    view = 'run'
    canvas.style.pointerEvents = 'none'
  }
  let orbit = 0
  // A div, not <small>: the game's stylesheet fades every <small> out, which hid this line and the bench table.
  const label = document.createElement('div')
  label.style.cssText = 'position:fixed;left:50%;bottom:max(14px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:3;margin:0;padding:5px 10px;font:10px ui-monospace,monospace;color:#fff;background:rgba(0,0,0,.45);border-radius:8px;white-space:nowrap;text-transform:none;opacity:.8'
  document.body.append(label)
  let drag: { x: number; moved: boolean } | undefined
  canvas.addEventListener('pointerdown', (e) => (drag = { x: e.clientX, moved: false }))
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return
    const dx = e.clientX - drag.x
    if (Math.abs(dx) > 6) drag.moved = true
    if (drag.moved) {
      orbit += (dx / innerWidth) * 4
      drag.x = e.clientX
    }
  })
  canvas.addEventListener('pointerup', () => {
    if (drag && !drag.moved) {
      view = views[(views.indexOf(view) + 1) % views.length]
      orbit = 0
    }
    drag = undefined
  })
  function resize() {
    camera.aspect = innerWidth / innerHeight
    camera.fov = camera.aspect < 0.7 ? 65 : 54
    camera.updateProjectionMatrix()
    if (!benchMode) renderer.setPixelRatio(pinned ?? pace.ratio)
    renderer.setSize(innerWidth, innerHeight)
  }
  resize()
  window.addEventListener('resize', resize)
  if (tier === 'max' && params.get('grain') !== '0') grain()
  /** The run camera of `render.ts` on a straight street; the close views circle their subject. */
  function aim(angle: number) {
    const v = views.find((name) => name === debug.view) ?? view
    const round = (cx: number, cz: number, r: number, h: number, ty: number, a0: number) => {
      camera.position.set(cx + Math.sin(a0 + angle) * r, h, cz + Math.cos(a0 + angle) * r)
      camera.lookAt(cx, ty, cz)
    }
    if (v === 'run') {
      const arc = Math.sin(angle / 2),
        radius = 5.7 - 2.55 * Math.min(1, arc * 2),
        eye = places.get('crossing').eye
      camera.position.set(Math.sin(angle) * radius, eye - 1.18 * arc * (eye / 3.05), -(at - Math.cos(angle) * radius))
      camera.lookAt(0, 1.03, -(at + 3.7 * (1 - Math.min(1, arc * 3))))
    } else if (v === 'heroes') round(-0.55, -(at - 0.85), 3.3, 1.5, 1.1, Math.PI + 0.5)
    else if (v === 'car') round(car.g.position.x, car.g.position.z, 5.2, 1.5, 0.75, 0.75)
    else if (v === 'van') round(truck.g.position.x, truck.g.position.z, 6.6, 1.8, 1.1, 0.55)
    else round(granny.root.position.x - 0.2, granny.root.position.z, 2.9, 1.45, 1.05, -0.45)
    return v
  }
  // The pair runs a stretch of the street before the crossing and starts again; ?slow=0.25 slows time down,
  // ?speed sets metres per second. Under the capture tools (a fixed tick) they run on the spot at the start.
  const speed = Number(params.get('speed')) || config.speed.runner
  const slow = Number(params.get('slow')) || 1
  const stretch = 23
  const stride = 'stride' in runner ? runner.stride(speed) : 4.7
  let at = d0
  // Protect the photo-tier silhouettes at 1.25x or higher on capable screens.
  const auto = !benchMode && !params.has('debug') && params.get('auto') !== '0' && pinned === undefined
  let last = 0,
    shown = 0,
    began = 0
  document.addEventListener('visibilitychange', () => {
    last = 0
    bench?.restart()
  })
  function frame(now: number) {
    requestAnimationFrame(frame)
    if (document.hidden) return
    began ||= now
    if (last && bench) bench.frame(now - last)
    const t = bench?.time ?? (debug.tick !== null ? debug.tick / config.hz : ((now - began) / 1000) * slow)
    // The step follows the distance covered, so a planted foot stays where it landed.
    const phase = (2 * Math.PI * speed * t) / stride
    at = debug.tick !== null ? d0 : d0 - 14 + ((speed * t) % stretch)
    runner.root.position.z = -at
    chaser.root.position.z = -(at - 1.7)
    runner.animate(debug.pose ?? 'run', phase, 0.84, speed)
    chaser.animate(debug.pose ?? 'run', phase + 1.9, 0.84, speed)
    if ('walk' in granny && 'stand' in woman) {
      const went = grannyWalk.speed * t
      granny.root.position.z = -(zc - 5 - ((went + 1.5) % 14))
      granny.root.position.x = 6.4
      granny.walk((2 * Math.PI * went) / granny.walkStride(grannyWalk.speed, grannyWalk), grannyWalk.speed, grannyWalk, regard(granny.root, t, 11))
      woman.stand(t, womanWay, regard(woman.root, t, 29))
    } else {
      stroll(granny.rig, t * 5.2, true, 0.16)
      stroll(woman.rig, t * 6.4 + 1, true)
    }
    // The car drives the far lane of the cross road and loops; the van stands with its door sliding open.
    car.g.position.x = 16 - ((((t * 5 + 12.6) % 32) + 32) % 32)
    // Its wheels roll with the unwrapped distance (no jump at the loop); the parked van's stay still.
    if (carSpin) carSpin.value = ((t * 5) / carRadius) % (2 * Math.PI)
    const open = 0.5 - 0.5 * Math.cos(Math.min(1, ((t + 2.2) % 6) / 1.2) * Math.PI)
    door.position.set(vanDoor.out * Math.min(1, open * 4), 0, vanDoor.slide * open)
    const v = aim((debug.angle ?? orbit) % (2 * Math.PI))
    rig.follow(0, 0, -(at + 6), camera)
    renderer.render(scene, camera)
    const s = debug.stats
    s.calls = renderer.info.render.calls
    s.triangles = renderer.info.render.triangles
    s.geometries = renderer.info.memory.geometries
    s.textures = renderer.info.memory.textures
    s.tier = tier
    s.section = 'lookdev'
    if (last && auto && pace.frame(now - last)) {
      renderer.setPixelRatio(pace.ratio)
    }
    if (!bench && last) s.frames.push(now - last)
    if (slowCount && last) slowCount.frame(now - last)
    if (s.frames.length > 240) s.frames.shift()
    last = now
    if (!bench && now - shown > 500) {
      shown = now
      const sorted = [...s.frames].sort((a, b) => a - b)
      const ratio = (pinned ?? pace.ratio).toFixed(2)
      label.textContent = `${tier} · ${v} · ${ratio}x · ${(sorted[sorted.length >> 1] ?? 0).toFixed(1)} ms · ${s.calls} calls · ${s.triangles} tris`
      if (ladder && slowCount)
        ladder.textContent = `load ${load} · ${tier} · ${s.triangles} tris · ${s.calls} calls\n${ratio}x${pinned ? ' pinned' : ''} · ${(sorted[sorted.length >> 1] ?? 0).toFixed(1)} ms · slow>20ms ${slowCount.count}/300`
    }
  }
  // Load ladder: measure the slice's own frame, then add vehicles up to the requested triangles (before prewarm).
  let ladder: HTMLDivElement | undefined
  let slowCount: ReturnType<typeof slowFrames> | undefined
  if (load !== undefined) {
    aim(0)
    renderer.render(scene, camera)
    const base = renderer.info.render.triangles
    const slots = loadSlots(d0, zc)
    const plan = planLoad(load, base, car.triangles, truck.triangles, slots.length)
    addLoad(scene, plan, slots, { meshes: car.see ? [car.mesh, car.see] : [car.mesh], triangles: car.triangles }, { meshes: truck.see ? [truck.mesh, truck.see] : [truck.mesh], triangles: truck.triangles })
    Object.assign(debug.stats, { load: { requested: load, base, ...plan } })
    slowCount = slowFrames(300, 20)
    ladder = document.createElement('div')
    ladder.style.cssText = label.style.cssText + ';bottom:calc(max(14px,env(safe-area-inset-bottom)) + 28px);white-space:pre;text-align:center;font-size:11px;opacity:.9'
    document.body.append(ladder)
  }
  // Compile every shader and upload every texture before the first frame, so nothing hitches when it first shows.
  aim(0)
  scene.traverse((n) => {
    const m = (n as T.Mesh).material
    for (const one of Array.isArray(m) ? m : m ? [m] : [])
      for (const key of ['map', 'normalMap'] as const) {
        const tex = (one as T.MeshStandardMaterial)[key]
        if (tex) renderer.initTexture(tex)
      }
  })
  await renderer.compileAsync(scene, camera)
  const bench = benchMode ? await streetBench(renderer, scene, camera, label, tier, cap) : undefined
  Object.assign(debug.stats, {
    parts: { runner: runner.triangles, chaser: chaser.triangles, grandmother: granny.triangles, woman: woman.triangles, sedan: car.triangles, van: truck.triangles },
  })
  window.addEventListener('pagehide', () => {
    undo()
    rig.dispose()
    city.dispose()
  })
  requestAnimationFrame(frame)
}
/** Light film grain (max tier): a small noise tile over the canvas, shifted every few frames. */
function grain() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const img = g.createImageData(128, 128)
  let seed = 7
  for (let i = 0; i < img.data.length; i += 4) {
    seed = (Math.imul(seed, 1103515245) + 12345) | 0
    const v = (seed >>> 16) & 255
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v
    img.data[i + 3] = 255
  }
  g.putImageData(img, 0, 0)
  const layer = document.createElement('div')
  layer.style.cssText = `position:fixed;inset:-64px;z-index:1;pointer-events:none;opacity:.03;background:url(${c.toDataURL()});animation:grain .5s steps(4) infinite`
  const style = document.createElement('style')
  style.textContent = '@keyframes grain{0%{transform:translate(0,0)}25%{transform:translate(-31px,17px)}50%{transform:translate(23px,-41px)}75%{transform:translate(-13px,-29px)}}'
  document.body.append(style, layer)
}
