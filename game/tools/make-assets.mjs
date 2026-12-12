// Regenerates every photo-skin texture from code: node tools/make-assets.mjs [--preview <dir>]
// Paints in headless Chromium (canvas 2D), then encodes each image as WebP and AVIF with sharp and
// keeps the smaller file. Needs Playwright with Chromium installed (not a project dependency).
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const here = dirname(fileURLToPath(import.meta.url))
const out = join(here, '../src/skins/assets')
const preview = process.argv.includes('--preview') ? process.argv[process.argv.indexOf('--preview') + 1] : null
const { chromium } = createRequire(import.meta.url)('playwright')

/** Painter name -> quality settings. Normal maps keep more quality; AVIF is only kept if it is smaller. */
const jobs = {
  asphalt: { webp: 78, avif: 52 },
  paving: { webp: 78, avif: 52 },
  facades: { webp: 80, avif: 55 },
  props: { webp: 80, avif: 55 },
  skyline: { webp: 78, avif: 50 },
  runner: { webp: 82, avif: 58 },
  chaser: { webp: 82, avif: 58 },
}
const normals = { webp: 86, avif: 70, size: 256 }
const formats = process.argv.includes('--webp-only') ? ['webp'] : ['webp', 'avif']

/**
 * Owner-generated source images (game/assets-src, see its README). Each is optional: a missing file leaves the
 * procedural painter in charge. Originals and the ref-* sheets are never shipped; only the painted atlases are.
 */
const srcDir = join(here, '../assets-src')
const has = (f) => existsSync(join(srcDir, f))
const dataUrl = async (img, type = 'jpeg') =>
  `data:image/${type};base64,` + (await (type === 'png' ? img.png() : img.jpeg({ quality: 94 })).toBuffer()).toString('base64')
/** Key out the flat magenta, despill the fringe, drop the empty top rows. */
async function keyed(file) {
  const { data, info } = await sharp(join(srcDir, file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const { width, height } = info
  let top = height
  for (let y = 0; y < height; y++) {
    let solid = 0
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]]
      const m = (Math.min(r, b) - g) / 255
      const a = Math.min(1, Math.max(0, 1 - (m - 0.2) / 0.3))
      const spill = Math.max(0, Math.min(r, b) - g) * Math.min(1, m * 2 + 0.3)
      data[i] = r - spill
      data[i + 2] = b - spill
      data[i + 3] = a < 0.55 ? 0 : Math.round(a * 255)
      if (data[i + 3] > 128) solid++
    }
    if (top === height && solid > width * 0.01) top = Math.max(0, y - 4)
  }
  return sharp(data, { raw: { width, height, channels: 4 } }).extract({ left: 0, top, width, height: height - top })
}
const sources = {}
if (has('facade-atlas.jpg')) sources.facade = await dataUrl(sharp(join(srcDir, 'facade-atlas.jpg')))
for (const k of ['hoodie', 'pixel', 'cap'])
  if (has(`fabric-${k}.jpg`)) sources[k] = await dataUrl(sharp(join(srcDir, `fabric-${k}.jpg`)).resize(512))
if (has('skyline-kyiv.jpg')) sources.skyline = await dataUrl((await keyed('skyline-kyiv.jpg')).resize(1024), 'png')
console.log('Owner sources used:', Object.keys(sources).join(', ') || 'none')

const browser = await chromium.launch()
const page = await browser.newPage()
await page.setContent('<!doctype html><meta charset="utf-8"><body>')
await page.evaluate((layout) => (window.layout = layout), JSON.parse(readFileSync(join(here, '../src/skins/layout.json'), 'utf8')))
for (const file of ['core.js', 'street.js', 'people.js']) await page.addScriptTag({ path: join(here, 'paint', file) })
await page.evaluate(async (src) => {
  window.src = {}
  for (const [k, url] of Object.entries(src)) {
    const img = new Image()
    img.src = url
    await img.decode()
    window.src[k] = img
  }
  await document.fonts.ready
}, sources)

mkdirSync(out, { recursive: true })
// Preserve the two original compressed character sheets.
for(const [file,outName] of [['pavement-shopfronts','shops'],['road-crossing','junction'],['courtyard','courtyard'],['park','park'],['underpass','underpass']])
 await sharp(join(srcDir,'gameplay-v2/'+file+'-atlas.jpg')).resize(512,512,{fit:'fill'}).webp({quality:74}).toFile(join(out,outName+'.webp'))
await sharp(join(srcDir, 'gameplay-v2/cash-sheet.jpg')).resize(512, 512, { fit: 'fill' }).webp({ quality: 88 }).toFile(join(out, 'cash.webp'))
if (preview) mkdirSync(preview, { recursive: true })
const rows = []
for (const [job, q] of Object.entries(jobs)) {
  const images = await page.evaluate((name) => {
    const result = window.paint[name]()
    return Object.fromEntries(Object.entries(result).map(([k, c]) => [k, c.toDataURL('image/png')]))
  }, job)
  for (const [name, url] of Object.entries(images)) {
    const png = Buffer.from(url.split(',')[1], 'base64')
    if (preview) writeFileSync(join(preview, name + '.png'), png)
    const quality = name.endsWith('_n') ? normals : q
    const encoded = {}
    const src = quality.size ? await sharp(png).resize(quality.size).png().toBuffer() : png
    for (const f of formats)
      encoded[f] =
        f === 'webp'
          ? await sharp(src).webp({ quality: quality.webp, effort: 6, alphaQuality: 90 }).toBuffer()
          : await sharp(src).avif({ quality: quality.avif, effort: 7 }).toBuffer()
    // WebP is always shipped; AVIF is shipped beside it when smaller, and used where the browser decodes it.
    const pick = formats.reduce((a, b) => (encoded[b].length < encoded[a].length ? b : a))
    writeFileSync(join(out, `${name}.webp`), encoded.webp)
    if (pick === 'avif') writeFileSync(join(out, `${name}.avif`), encoded.avif)
    const meta = await sharp(src).metadata()
    rows.push({ name, size: `${meta.width}x${meta.height}`, png: png.length, webp: encoded.webp?.length, avif: encoded.avif?.length, kept: pick })
  }
}
await browser.close()
console.table(rows)
// Officers' and pedestrians' atlas (owner swatches + painted patterns), written after the folder was cleared.
await (await import('./make-cast.mjs')).makeCast(out, preview)
