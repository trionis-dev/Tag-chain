import * as T from 'three'

const key = 'street-bench-1'
const stages = ['whole', 'flat road', 'flat walls', 'no reflection', 'no MSAA', 'whole 1.5', 'whole 1.0']

/** Reload once to change the immutable context attribute. Carry only the measurements in the URL fragment. */
export function streetBench(renderer: T.WebGLRenderer, scene: T.Scene, label: HTMLElement, tier: string, cap: number) {
  const saved = new URLSearchParams(location.hash.slice(1)).get(key)
  const rows = saved?.split('|') ?? []
  const first = saved ? 4 : 0
  const samples = new Float32Array(240)
  const swaps = new Map<T.Mesh, { original: T.Material; flat: T.MeshBasicMaterial }>()
  scene.traverse((n) => {
    if (!(n instanceof T.Mesh)) return
    const m = n.material
    if (!['road', 'paving', 'facade'].includes(m.name)) return
    swaps.set(n, { original: m, flat: new T.MeshBasicMaterial({ map: m.map, vertexColors: true, side: m.side }) })
  })
  let step = first,
    count = 0,
    ratio = 0
  label.style.cssText =
    'position:fixed;inset:18% 6px auto;transform:none;z-index:9;margin:0;padding:12px 8px;font:600 clamp(10px,3vw,14px)/1.8 monospace;white-space:pre;text-align:left;text-transform:none;color:white;background:#000d;border-radius:10px'
  const aa = renderer.getContext().getContextAttributes()?.antialias
  function select() {
    const done = step === stages.length
    label.textContent = [
      tier + ' · ' + devicePixelRatio.toFixed(2) + 'x · run · +/- MSAA',
      'stage          DPR  med ms  >25ms',
      ...rows,
      done ? 'done · screenshot this' : 'measuring ' + (step + 1) + '/' + stages.length,
    ].join('\n')
    count = 0
    ratio = Math.min(devicePixelRatio, cap, step === 5 ? 1.5 : step === 6 ? 1 : 1.25)
    renderer.setPixelRatio(ratio)
    for (const [mesh, { original, flat }] of swaps) {
      const wall = original.name === 'facade'
      mesh.material = step === (wall ? 2 : 1) ? flat : original
      if (!wall && original.userData.reflect.value !== (step !== 3)) {
        original.userData.reflect.value = step !== 3
        original.needsUpdate = true
      }
    }
  }
  select()
  return (dt: number) => {
    if (step >= stages.length) return
    if (++count <= 40) return
    samples[count - 41] = dt
    if (count !== 280) return
    samples.sort()
    let slow = 0
    for (let i = 0; i < 240; i++) if (samples[i] > 25) slow++
    rows.push(
      stages[step].padEnd(13) +
        (aa ? '+' : '-') +
        ratio.toFixed(2) +
        ' ' +
        ((samples[119] + samples[120]) / 2).toFixed(1).padStart(6) +
        '  ' +
        String(slow).padStart(3) +
        '/240',
    )
    if (++step === 4) {
      const url = new URL(location.href)
      url.hash = new URLSearchParams({ [key]: rows.join('|') }).toString()
      url.searchParams.set('street-reload', url.searchParams.has('street-reload') ? '' : '1')
      location.replace(url.href)
      return
    }
    if (step === stages.length) {
      const url = new URL(location.href)
      url.searchParams.delete('street-reload')
      url.hash = ''
      history.replaceState(null, '', url.href)
      for (const { flat } of swaps.values()) flat.dispose()
    }
    select()
  }
}
