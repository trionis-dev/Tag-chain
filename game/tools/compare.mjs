// Before/after contact sheet of two look reference sets (tools/shots.mjs <dir> <tiers> look).
// Usage: node tools/compare.mjs <beforeDir> <afterDir> [sheet.jpg]   (default sheet: <afterDir>/contact-sheet.jpg)
// One row per image name present in either directory: before on the left, after on the right, at half size.
// Prints the SHA-256 of every image, marks a row "same" when before and after are byte-identical and flags
// DUPLICATE when two different names in one directory have the same bytes (one state captured twice).
// The sheet is written without metadata. Exit code 1 if a directory has duplicates.
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import sharp from 'sharp'

const [beforeArg, afterArg, sheetArg] = process.argv.slice(2)
if (!beforeArg || !afterArg) {
  console.error('Usage: node tools/compare.mjs <beforeDir> <afterDir> [sheet.jpg]')
  process.exit(1)
}
const dirs = [resolve(beforeArg), resolve(afterArg)]
const sheet = resolve(sheetArg ?? join(dirs[1], 'contact-sheet.jpg'))
const images = (d) =>
  readdirSync(d)
    .filter((f) => /\.(jpe?g|png|webp)$/i.test(f) && join(d, f) !== sheet)
    .sort()
const sha = (f) => createHash('sha256').update(readFileSync(f)).digest('hex')
const hashes = dirs.map((d) => new Map(images(d).map((f) => [f, sha(join(d, f))])))
let duplicates = 0
for (const [k, map] of hashes.entries()) {
  const seen = new Map()
  for (const [f, h] of map) {
    if (seen.has(h)) {
      duplicates++
      console.log(`DUPLICATE in ${k ? 'after' : 'before'}: ${f} = ${seen.get(h)} (${h.slice(0, 16)})`)
    } else seen.set(h, f)
  }
}
const names = [...new Set([...hashes[0].keys(), ...hashes[1].keys()])].sort()
console.log('name | before sha256 | after sha256 | status')
for (const n of names) {
  const [a, b] = hashes.map((m) => m.get(n))
  const status = !a ? 'new' : !b ? 'missing' : a === b ? 'same' : 'changed'
  console.log(`${n} | ${a ?? '-'} | ${b ?? '-'} | ${status}`)
}

// Sheet: cells of 390x780 (half of a 2x phone capture), a label strip above each row.
const W = 390,
  H = 780,
  label = 28,
  gap = 8
const rowH = H + label + gap
const svgText = (text, width) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${label}"><rect width="100%" height="100%" fill="#101f42"/>` +
      `<text x="8" y="19" font-family="sans-serif" font-size="15" fill="#ffffff">${text.replace(/[<&>]/g, '')}</text></svg>`,
  )
const layers = []
for (const [r, n] of names.entries()) {
  const top = r * rowH
  const [a, b] = hashes.map((m) => m.get(n))
  layers.push({ input: svgText(`${basename(n)}  before | after  ${!a ? 'new' : !b ? 'missing' : a === b ? 'same' : 'changed'}`, 2 * W + gap), left: 0, top })
  for (const [k, d] of dirs.entries()) {
    if (!hashes[k].has(n)) continue
    const input = await sharp(join(d, n)).resize(W, H, { fit: 'contain', background: '#000000' }).toBuffer()
    layers.push({ input, left: k * (W + gap), top: top + label })
  }
}
await sharp({ create: { width: 2 * W + gap, height: Math.max(1, names.length * rowH), channels: 3, background: '#202020' } })
  .composite(layers)
  .jpeg({ quality: 75 })
  .toFile(sheet)
console.log(`sheet ${sheet} (${names.length} rows), duplicates ${duplicates}`)
if (duplicates) process.exit(1)
