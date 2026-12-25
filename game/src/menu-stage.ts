import * as T from 'three'
import { debug } from './debug'
import { probe } from './probe'
import { config } from './config'
import type { Model, Tier } from './look'
import { character } from './models'
import { menuDesigns } from './menu-state'

type Figure = Pick<Model, 'root' | 'animate'> & { dispose(): void }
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
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(2, devicePixelRatio))
  renderer.domElement.setAttribute('aria-hidden', 'true')
  box.append(renderer.domElement)
  if (probe.on) probe.renderer = renderer
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 15)
  camera.position.set(0, 0.92, 6)
  const key = new T.DirectionalLight(0xffebce, 2.35)
  key.position.set(-3, 5, 4)
  const rim = new T.DirectionalLight(0xffb03d, 5)
  rim.position.set(2, 3, -4)
  scene.add(key, rim, new T.HemisphereLight(0xfff6ee, 0xb9c2ee, 1.65))
  let cast: Figure[] = [], revision = 0, closed = false
  let blob: T.Texture | undefined
  function clear() {
    for (const figure of cast) {
      scene.remove(figure.root)
      figure.dispose()
    }
    cast = []
  }
  async function refresh() {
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
    for (const [i, figure] of cast.entries()) {
      // Same chase layout as the illustrations: the runner (i 0) leads on the right, closer to the camera;
      // the chaser follows on the left, a little further back and smaller. Both keep their facing.
      const runner = i === 0
      figure.root.position.set(runner ? 0.46 : -0.46, 0, runner ? 0.5 : -0.1)
      figure.root.rotation.y = Math.PI + (runner ? 0.32 : -0.32)
      figure.root.scale.setScalar(scale * (runner ? 1 : 0.88))
      scene.add(figure.root)
    }
    draw()
    if (box.querySelector('img')) {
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
    renderer.render(scene, camera)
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
    renderer.setSize(w, h, false)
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
  renderer.domElement.addEventListener('webglcontextrestored', draw)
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
    renderer.domElement.removeEventListener('webglcontextrestored', draw)
    clear()
    blob?.dispose()
    if (probe.renderer === renderer) probe.renderer = null
    renderer.dispose()
    renderer.forceContextLoss()
    lobby.remove()
  } }
}
