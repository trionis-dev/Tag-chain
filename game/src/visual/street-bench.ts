import * as T from 'three'
import { ground } from './street'

const warm = 40
const samples = 240
const key = 'street-bench-2'
const base = ['whole', 'road flat', 'walls flat', 'whole']
const detail = ['whole', 'filter 1x', 'no shade', 'no grade', 'whole']
type Battery = { charging: boolean; level: number }
type Saved = { rows: string[]; unstable: boolean; low: boolean }

/** Compare paired control rows within one context, never between different MSAA settings. */
export function drift(first: number, last: number) {
  return Math.abs(first - last) > 20
}

/** The reload changes only MSAA. The first pass can run in either order. */
export function benchAA(params: URLSearchParams) {
  return (params.get('order') !== 'reverse') !== params.has(key)
}

/** The second pass reverses the diagnostic rows and includes a single-sample 1.5x comparison. */
export function benchRows(probe: boolean, second: boolean, aa: boolean) {
  const rows = [...(probe ? detail : base)]
  if (second) rows.reverse()
  if (!aa) rows.splice(rows.length - 1, 0, 'high DPR')
  return rows
}

/** Precompile all swaps, then replay identical poses at identical positions for every measured row. */
export async function streetBench(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  camera: T.Camera,
  label: HTMLElement,
  tier: string,
  cap: number,
) {
  const url = new URL(location.href)
  const params = url.searchParams
  const second = params.has(key)
  const record: Saved = { rows: [], unstable: false, low: false }
  if (second) {
    let raw: string | null = null
    try {
      raw = sessionStorage.getItem(key)
      sessionStorage.removeItem(key)
    } catch {
      record.unstable = true
    }
    if (raw) Object.assign(record, JSON.parse(raw))
    else record.unstable = true
  }
  const gl = renderer.getContext()
  const coverage = gl.getParameter(gl.SAMPLES) as number
  const plan = benchRows(params.has('probe'), second, benchAA(params))
  const battery = await (navigator as Navigator & { getBattery?: () => Promise<Battery> })
    .getBattery?.()
    .catch(() => undefined)
  const times = new Float32Array(samples)
  const variants = new Map<T.Mesh, T.Material[]>()
  const extras = new Set<T.Material>()
  const clones = new Set<T.Texture>()
  scene.traverse((n) => {
    if (!(n instanceof T.Mesh)) return
    const m = n.material as T.MeshBasicMaterial
    if (!['road', 'paving', 'facade'].includes(m.name)) return
    const wall = m.name === 'facade'
    variants.set(
      n,
      plan.map((row) => {
        let alt: T.MeshBasicMaterial
        if (row === (wall ? 'walls flat' : 'road flat'))
          alt = new T.MeshBasicMaterial({ map: m.map, vertexColors: true, side: m.side })
        else if (!wall && m.map && ['filter 1x', 'no grade', 'no shade'].includes(row)) {
          let map = m.map
          if (row === 'filter 1x') {
            map = m.map.clone()
            map.anisotropy = 1
            map.needsUpdate = true
            clones.add(map)
            renderer.initTexture(map)
          }
          alt = ground(map, m.name === 'paving', row !== 'no shade')
          alt.toneMapped = row !== 'no grade'
        } else return m
        extras.add(alt)
        return alt
      }),
    )
  })
  function swap(i: number) {
    for (const [mesh, all] of variants) mesh.material = all[i]
  }
  for (let i = 0; i < plan.length; i++) {
    swap(i)
    await renderer.compileAsync(scene, camera)
  }
  label.style.cssText =
    'position:fixed;inset:10% 5px auto;transform:none;z-index:9;margin:0;padding:10px 6px;font:600 clamp(9px,3vw,14px)/1.55 monospace;white-space:pre;text-align:left;text-transform:none;color:white;background:#000e;border-radius:10px'
  let step = 0,
    count = 0,
    ratio = 0,
    first = 0,
    calls = 0,
    programs = 0,
    done = false
  function select() {
    record.low ||= !!battery && battery.level < 0.2 && !battery.charging
    label.textContent = [
      tier + ' · 240 frames · AA · calls/cache',
      'mode       AA  DPR    ms  >25  C/P',
      ...record.rows,
      ...(record.low ? ['Battery below 20% · unplugged'] : []),
      ...(record.unstable ? ['unstable: repeat on a cool phone'] : []),
      done ? 'done · screenshot this' : (second ? '2' : '1') + '/2 · ' + plan[step] + ' · ' + (step + 1) + '/' + plan.length,
    ].join('\n')
    count = 0
    ratio = Math.min(cap, plan[step] === 'high DPR' ? 1.5 : 1.25)
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio)
    swap(done ? 0 : step)
  }
  select()
  return {
    get time() {
      return done ? null : count / 60
    },
    restart() {
      count = 0
    },
    frame(dt: number) {
      if (done) return
      const linked = renderer.info.programs?.length ?? 0
      if (++count <= warm) {
        programs = linked
        calls = 0
        return
      }
      if (linked !== programs) {
        record.unstable = true
        count = 0
        return
      }
      calls = Math.max(calls, renderer.info.render.calls)
      times[count - warm - 1] = dt
      if (count !== warm + samples) return
      times.sort()
      let slow = 0
      for (let i = 0; i < samples; i++) if (times[i] > 25) slow++
      if (step === 0) first = slow
      if (step === plan.length - 1) record.unstable ||= drift(first, slow)
      const ms = (times[samples / 2 - 1] + times[samples / 2]) / 2
      record.rows.push(
        plan[step].padEnd(10) +
          String(coverage).padStart(2) +
          ' ' +
          ratio.toFixed(2) +
          ' ' +
          ms.toFixed(1).padStart(5) +
          ' ' +
          String(slow).padStart(4) +
          ' ' +
          calls +
          '/' +
          programs,
      )
      if (++step === plan.length) {
        done = true
        if (!second) {
          try {
            sessionStorage.setItem(key, JSON.stringify(record))
          } catch {
            label.textContent += '\nStorage unavailable · repeat with storage enabled'
            return
          }
          params.set(key, '2')
          location.replace(url.href)
          return
        }
        params.delete(key)
        history.replaceState(null, '', url.href)
        for (const m of extras) m.dispose()
        for (const map of clones) map.dispose()
      }
      select()
    },
  }
}
