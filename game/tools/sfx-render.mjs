// Renders each sound effect of src/audio/sfx.ts offline (OfflineAudioContext in headless Chromium, through the
// effects' own limiter) and prints its peak level and audible length. Usage: node tools/sfx-render.mjs
import { createRequire } from 'node:module'
import { build } from 'esbuild'

const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
// The effects module alone: its switch and context come from the music control, stubbed here.
const stub = {
  name: 'stub',
  setup(b) {
    b.onResolve({ filter: /\/control$/ }, () => ({ path: 'control', namespace: 'stub' }))
    b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({ contents: 'export const audioContext = () => undefined, musicOn = () => true' }))
  },
}
const out = await build({ entryPoints: ['src/audio/sfx.ts'], bundle: true, write: false, format: 'iife', globalName: 'sfx', plugins: [stub] })
const browser = await chromium.launch()
const page = await browser.newPage()
const rows = await page.evaluate(async (code) => {
  const { effects, output, play } = new Function(code + ';return sfx')()
  const rate = 48000
  const rows = []
  // Each effect alone, then all of them started together (the worst overlap, through the soft limiter).
  for (const name of [...Object.keys(effects), 'all at once']) {
    const ctx = new OfflineAudioContext(1, rate * 2, rate)
    for (const n of name in effects ? [name] : Object.keys(effects)) play(output(ctx), n, 0)
    const data = (await ctx.startRendering()).getChannelData(0)
    let peak = 0,
      last = 0
    for (let i = 0; i < data.length; i++) {
      const a = Math.abs(data[i])
      if (a > peak) peak = a
      if (a > 0.001) last = i
    }
    rows.push({ name, peak: +peak.toFixed(3), dBFS: +(20 * Math.log10(peak)).toFixed(1), seconds: +((last + 1) / rate).toFixed(3) })
  }
  return rows
}, out.outputFiles[0].text)
await browser.close()
console.table(rows)
