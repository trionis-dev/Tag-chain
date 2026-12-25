import * as T from 'three'
import { debug } from './debug'
import { probe } from './probe'
import { config } from './config'
import type { Model, Tier } from './look'
import { character } from './models'
import { menuDesigns } from './menu-state'

type Figure = Pick<Model, 'root' | 'animate'> & { dispose(): void }
/** Soft dark contact patch on the cobbles, for the simple Lite models (the detailed heroes bring their own). */
function contactShadow(blob: T.Texture) {
  const m = new T.Mesh(new T.PlaneGeometry(0.95, 0.7).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false, color: 0x0a0706, opacity: 0.8 }))
  m.position.y = 0.012
  m.renderOrder = 1
  return m
}
function blobTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  const r = g.createRadialGradient(32, 32, 2, 32, 32, 31)
  r.addColorStop(0, 'rgba(255,255,255,0.8)')
  r.addColorStop(0.55, 'rgba(255,255,255,0.32)')
  r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 64, 64)
  return new T.CanvasTexture(c)
}
function simple(scene: T.Scene, design: ReturnType<typeof menuDesigns>['runner']): Figure {
  const model = character(scene, design)
  return { ...model, dispose() {
    model.root.traverse(n => {
      if (n instanceof T.Mesh) {
        if (n instanceof T.InstancedMesh) n.dispose()
        n.geometry.dispose()
        for (const mat of [n.material].flat()) mat.dispose()
      }
    })
  } }
}

/** Transparent portrait stage. Its WebGL context belongs to this visit, never to the next run. */
export function menuStage(lobby: HTMLElement, tier: Tier) {
  const begin = performance.now()
  const box = lobby.querySelector<HTMLElement>('.cast')!
  // Without WebGL the menu still works; the stage just stays empty over the city and the cobbles.
  let renderer: T.WebGLRenderer | undefined
  try {
    renderer = new T.WebGLRenderer({ alpha: true, antialias: true })
  } catch {
    renderer = undefined
  }
  if (renderer) {
    renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.08
    renderer.domElement.setAttribute('aria-hidden', 'true')
    box.append(renderer.domElement)
  }
  if (probe.on && renderer) probe.renderer = renderer
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 15)
  camera.position.set(0, 0.92, 6)
  // Golden-hour light to match the sunset streets: a warm key from the upper left, a stronger amber rim
  // from behind, and a soft sky/ground fill so faces and clothes stay readable on a phone.
  const key = new T.DirectionalLight(0xffe2b8, 2.7)
  key.position.set(-3, 5, 4)
  const rim = new T.DirectionalLight(0xffa53a, 6.2)
  rim.position.set(2.4, 3.2, -4)
  const fill = new T.DirectionalLight(0xfff1dc, 0.55)
  fill.position.set(2, 1.2, 5)
  scene.add(key, rim, fill, new T.HemisphereLight(0xfff3e4, 0x8d7a68, 1.45))
  let cast: Figure[] = [], revision = 0, closed = false, reported = false
  let blob: T.Texture | undefined
  function clear() {
    for (const figure of cast) {
      scene.remove(figure.root)
      figure.dispose()
    }
    cast = []
  }
  async function refresh() {
    if (!renderer) return
    const version = ++revision
    const designs = menuDesigns(localStorage)
    let next: Figure[] = []
    if (tier !== 'lite') {
      try {
        const [heroes, lights] = await Promise.all([import('./visual/hero'), import('./visual/light')])
        if (closed || version !== revision) return
        blob ??= lights.blobTexture()
        const pair = await heroes.loadHeroes(tier, blob, null, config.speed, designs)
        next = [pair.runner, pair.chaser]
      } catch {
        // Missing detailed assets offline: keep the loadout with the same models as Lite.
      }
    }
    if (closed || version !== revision) {
      for (const figure of next) figure.dispose()
      return
    }
    clear()
    // Lite has taller, wider proportions including its cap. Fit the full stride in the same frame.
    const scale = next.length ? 1 : 0.74
    cast = next.length ? next : [simple(scene, designs.runner), simple(scene, designs.chaser)]
    if (!next.length) {
      blob ??= blobTexture()
      for (const figure of cast) figure.root.add(contactShadow(blob))
    }
    for (const [i, figure] of cast.entries()) {
      // Chase layout: the runner (i 0) leads on the right, closer to the camera;
      // the chaser follows on the left, a little further back and smaller. Both keep their facing.
      const runner = i === 0
      figure.root.position.set(runner ? 0.46 : -0.46, 0, runner ? 0.5 : -0.1)
      figure.root.rotation.y = Math.PI + (runner ? 0.32 : -0.32)
      figure.root.scale.setScalar(scale * (runner ? 1 : 0.88))
      scene.add(figure.root)
    }
    draw()
    if (!reported) {
      reported = true
      const total = Math.round(performance.now() - begin)
      const report = { kind: 'menu', tier: next.length ? tier : 'lite', ms: { heroes: total }, total, timedOut: false, skipped: [] }
      if (debug.on) {
        debug.loaded = report
        debug.stats.heroes = !!next.length
        debug.stats.tier = report.tier
      }
      if (probe.on) probe.loaded.menu = report
    }
  }
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  let x = 0, y = 0, tx = 0, ty = 0, time = 0, last = 0, id = 0
  function pointer(e: PointerEvent) {
    tx = e.clientX / innerWidth * 2 - 1
    ty = e.clientY / innerHeight * 2 - 1
  }
  let neutral: number | undefined
  function tilt(e: DeviceOrientationEvent) {
    if (e.beta == null || e.gamma == null) return
    neutral ??= e.beta
    tx = T.MathUtils.clamp(e.gamma / 28, -1, 1)
    ty = T.MathUtils.clamp((e.beta - neutral) / 28, -1, 1)
  }
  function draw() {
    if (!cast.length || closed) return
    cast[0].animate('run', time * 3.2 + 0.7, 0)
    cast[1].animate('run', time * 3.1 - 0.9, 0)
    renderer?.render(scene, camera)
  }
  function resize() {
    const { clientWidth: w, clientHeight: h } = box
    if (!w || !h) return
    const half = Math.max(1.05, 1.14 * h / w)
    camera.top = half
    camera.bottom = -half
    camera.right = half * w / h
    camera.left = -camera.right
    camera.updateProjectionMatrix()
    renderer?.setSize(w, h, false)
    draw()
  }
  function frame(now: number) {
    id = requestAnimationFrame(frame)
    if (now - last < 1000 / 31 || lobby.inert) return
    time += Math.min(0.06, (now - last) / 1000)
    last = now
    x += (tx - x) * 0.12
    y += (ty - y) * 0.12
    lobby.style.setProperty('--dx', (x * 5 + Math.sin(time * 0.5) * 3) + 'px')
    lobby.style.setProperty('--dy', (y * 3 + Math.cos(time * 0.6) * 2) + 'px')
    draw()
  }
  function play() {
    cancelAnimationFrame(id)
    if (!motion.matches) id = requestAnimationFrame(frame)
    else {
      time = 0
      lobby.style.removeProperty('--dx')
      lobby.style.removeProperty('--dy')
      draw()
    }
  }
  const observer = new ResizeObserver(resize)
  observer.observe(box)
  motion.addEventListener('change', play)
  window.addEventListener('pointermove', pointer)
  window.addEventListener('deviceorientation', tilt)
  renderer?.domElement.addEventListener('webglcontextrestored', draw)
  resize()
  void refresh()
  play()
  return { refresh, dispose() {
    closed = true
    cancelAnimationFrame(id)
    observer.disconnect()
    motion.removeEventListener('change', play)
    window.removeEventListener('pointermove', pointer)
    window.removeEventListener('deviceorientation', tilt)
    renderer?.domElement.removeEventListener('webglcontextrestored', draw)
    clear()
    blob?.dispose()
    if (renderer && probe.renderer === renderer) probe.renderer = null
    renderer?.dispose()
    renderer?.forceContextLoss()
    lobby.remove()
  } }
}
