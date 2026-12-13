// Run from game/ on Linux with Playwright and cpp. Count source expressions, not GPU instructions.
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { createServer } from 'vite'
const { chromium } = createRequire(import.meta.url)('playwright')
const server = await createServer({ server: { host: '127.0.0.1', port: 5192 } })
await server.listen()
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 780 } })
  page.on('pageerror', (e) => console.error(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text().slice(-800))
  })
  await page.addInitScript(() => {
    const p = WebGL2RenderingContext.prototype,
      source = p.shaderSource
    window.fragments = []
    p.shaderSource = function (shader, s) {
      if (s.includes('gl_FragColor') && /vStreet|vWet|SHADER_TYPE MeshLambertMaterial|streetFacade/.test(s)) window.fragments.push(s)
      source.call(this, shader, s)
    }
  })
  await page.goto(server.resolvedUrls.local[0] + '?lookdev&tier=medium&debug')
  await page.waitForFunction(() => window.tagChain?.stats.triangles > 0, null, { timeout: 60000 })
  for (const shader of await page.evaluate(() => window.fragments)) {
    const src = execFileSync('cpp', ['-P', '-undef', '-'], {
      input: shader.replace(/^\s*#(?:version|extension|line).*$/gm, ''),
    }).toString()

    if (!/vWet|vStreet/.test(src) && !src.includes('streetFacade') && !/texture\w*\s*\(\s*map\s*,/.test(src)) continue
    const functions = new Map()
    for (const hit of src.matchAll(/\b(\w+)\s*\([^;{}]*?\)\s*\{/g)) {
      const name = hit[1]
      if (['if', 'while', 'for'].includes(name)) continue
      const start = hit.index + hit[0].length
      let end = start,
        depth = 1
      while (depth && end < src.length) {
        if (src[end] === '{') depth++
        if (src[end] === '}') depth--
        end++
      }
      functions.set(name, src.slice(start, end - 1))
    }
    // Expand calls by occurrence, counting both arms and each loop body once.
    let reads = 0,
      math = 0
    function visit(name) {
      const body = functions.get(name)
      math += (
        body.match(
          /[+*/-]|\b(?:abs|mix|max|min|dot|cross|sin|cos|pow|exp2?|sqrt|floor|fract|normalize|clamp|smoothstep|reflect|length|saturate|inversesqrt)\s*\(/g,
        ) ?? []
      ).length
      for (const [, call] of body.matchAll(/\b(\w+)\s*\(/g)) {
        if (/^texture/.test(call)) reads++
        else if (functions.has(call)) visit(call)
      }
    }
    visit('main')
    console.log(/vWet|vStreet/.test(src) ? (src.includes('streetPaving') ? 'paving' : 'ground') : 'facade', { reads, math })
  }
} finally {
  await browser.close()
  await server.close()
}
