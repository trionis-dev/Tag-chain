// One-off check of the install files in headless Chromium (docs/install/README.md). Run from game/ after
// `BASE=<base> npx vite build`: node ../docs/install/install-check.mjs <base>   (output: docs/install/check.txt)
import { createRequire } from 'node:module'
const { preview } = await import(process.cwd() + '/node_modules/vite/dist/node/index.js')
const { chromium } = createRequire(process.cwd() + '/x.mjs')('playwright')
const basePath = process.argv[2] ?? '/'
const server = await preview({ root: process.cwd(), base: basePath, preview: { port: 4391, strictPort: true }, logLevel: 'warn' })
const origin = 'http://localhost:4391'
const url = origin + basePath
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const ctx = await browser.newContext({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-GB' })
const page = await ctx.newPage()
const errors = []
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message))
page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()))
const responses = new Map()
page.on('response', (r) => responses.set(r.url(), [r.status(), r.headers()['content-type']]))
await page.goto(url + '?tier=lite')
await page.waitForSelector('#runner', { timeout: 120000 })
const loadErrors = errors.length
const links = await page.evaluate(() =>
  [...document.querySelectorAll('link[rel=manifest],link[rel=icon],link[rel=apple-touch-icon]')].map((l) => [l.rel, l.href]),
)
const cdp = await ctx.newCDPSession(page)
const am = await cdp.send('Page.getAppManifest')
const parsed = JSON.parse(am.data)
const icons = (parsed.icons ?? []).map((i) => new URL(i.src, am.url).href)
const fetched = []
for (const u of [...links.map((l) => l[1]), ...icons]) {
  const r = await page.request.get(u)
  fetched.push([u.replace(origin, ''), r.status(), r.headers()['content-type'], (await r.body()).length])
}
let inst
try {
  inst = (await cdp.send('Page.getInstallabilityErrors')).installabilityErrors.map((e) => e.errorId)
} catch (e) {
  inst = ['n/a: ' + e.message]
}
// Start a run and let it play 5 s.
await page.evaluate(() => document.querySelector('#runner').click())
await page.waitForSelector('aside', { timeout: 120000 })
await page.waitForTimeout(5000)
// Service worker: wait until it controls a reload, then fetch the manifest through it and look in the cache.
const sw = await page.evaluate(async () => {
  const r = await navigator.serviceWorker.ready
  return r.active?.scriptURL
})
await page.reload()
await page.waitForSelector('#runner', { timeout: 120000 })
const cached = await page.evaluate(async () => {
  const controlled = !!navigator.serviceWorker.controller
  await fetch('manifest.webmanifest')
  await new Promise((r) => setTimeout(r, 500))
  const names = (await caches.keys()).filter((k) => k.startsWith('tag-chain-'))
  const hit = names.length ? !!(await (await caches.open(names[0])).match(new URL('manifest.webmanifest', location.href).href)) : false
  return { controlled, names, manifestCached: hit }
})
console.log(JSON.stringify({ base: basePath, manifestUrl: am.url.replace(origin, ''), manifestParseErrors: am.errors, display: parsed.display, start_url: parsed.start_url, scope: parsed.scope, links, fetched, installabilityErrors: inst, sw: sw?.replace(origin, ''), cached, loadErrors, runErrors: errors.length - loadErrors, errors }, null, 1))
await browser.close()
await server.close()
process.exit(0)
