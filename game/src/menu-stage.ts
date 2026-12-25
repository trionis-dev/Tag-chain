import { debug } from './debug'
import { probe } from './probe'

/**
 * Illustrated menu stage: the two character cutouts are plain images animated in CSS, so no WebGL context is
 * opened here. This only drives the gentle parallax drift of the backdrop and reports the menu as loaded.
 */
export function menuStage(lobby: HTMLElement) {
  const begin = performance.now()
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
    tx = Math.max(-1, Math.min(1, e.gamma / 28))
    ty = Math.max(-1, Math.min(1, (e.beta - neutral) / 28))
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
  }
  function play() {
    cancelAnimationFrame(id)
    if (!motion.matches) id = requestAnimationFrame(frame)
    else {
      time = 0
      lobby.style.removeProperty('--dx')
      lobby.style.removeProperty('--dy')
    }
  }
  motion.addEventListener('change', play)
  window.addEventListener('pointermove', pointer)
  window.addEventListener('deviceorientation', tilt)
  play()
  const total = Math.round(performance.now() - begin)
  const report = { kind: 'menu', tier: 'art', ms: { heroes: total }, total, timedOut: false, skipped: [] }
  if (debug.on) {
    debug.loaded = report
    debug.stats.heroes = false
    debug.stats.tier = report.tier
  }
  if (probe.on) probe.loaded.menu = report
  return {
    refresh() {},
    dispose() {
      cancelAnimationFrame(id)
      motion.removeEventListener('change', play)
      window.removeEventListener('pointermove', pointer)
      window.removeEventListener('deviceorientation', tilt)
      lobby.remove()
    },
  }
}
