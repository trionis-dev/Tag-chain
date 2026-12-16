// Home screen icons (docs/install/README.md). Usage: node tools/make-icons.mjs [--preview <file.png>]
// Renders one hand-written SVG motif (two interlocked chain links with speed streaks, navy and yellow) with sharp
// into game/public/: icon-192.png, icon-512.png (rounded tile on transparent), icon-maskable-512.png (full bleed,
// motif inside the 80 % safe circle), apple-touch-icon.png (180 px, opaque) and favicon-48.png. sharp writes no
// Exif, XMP or text chunks unless asked (.withMetadata() is never called). --preview writes 512, 192 and 48 px
// side by side for the docs.
import { mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const game = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(game, 'public')
const navy = '#122145'
const yellow = '#ffdc2f'
const pale = '#d0ddff'

/** The motif in a 100 x 100 box: a pale link behind, a yellow link in front, interlocked, and three speed streaks. */
const motif = `
  <g stroke-linecap="round" fill="none">
    <g stroke="${yellow}" stroke-width="6">
      <path d="M8 41 H22"/><path d="M3 54 H19"/><path d="M8 67 H22"/>
    </g>
    <g transform="translate(0 -3) rotate(-28 58 50)">
      <defs><clipPath id="over"><rect x="0" y="0" width="100" height="50"/></clipPath></defs>
      <rect x="54" y="36" width="42" height="28" rx="14" stroke="${pale}" stroke-width="9"/>
      <rect x="22" y="36" width="42" height="28" rx="14" stroke="${yellow}" stroke-width="9"/>
      <rect x="54" y="36" width="42" height="28" rx="14" stroke="${pale}" stroke-width="9" clip-path="url(#over)"/>
    </g>
  </g>`

/**
 * One icon as SVG. `bleed`: navy fills the whole square (maskable, iOS); otherwise a rounded navy tile on
 * transparent. `scale`: share of the side the 100-unit motif box takes, centred.
 */
function svg(px, { bleed, scale }) {
  const s = (px * scale) / 100
  const o = (px - px * scale) / 2
  const bg = bleed
    ? `<rect width="${px}" height="${px}" fill="${navy}"/>`
    : `<rect x="${px * 0.02}" y="${px * 0.02}" width="${px * 0.96}" height="${px * 0.96}" rx="${px * 0.2}" fill="${navy}"/>`
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 ${px} ${px}">${bg}<g transform="translate(${o} ${o}) scale(${s})">${motif}</g></svg>`
}

/** Every shipped icon: file, pixels, composition. The maskable motif box (62 %) stays inside the 80 % safe circle. */
export const icons = [
  { file: 'icon-192.png', px: 192, bleed: false, scale: 0.8 },
  { file: 'icon-512.png', px: 512, bleed: false, scale: 0.8 },
  { file: 'icon-maskable-512.png', px: 512, bleed: true, scale: 0.62 },
  { file: 'apple-touch-icon.png', px: 180, bleed: true, scale: 0.74 },
  { file: 'favicon-48.png', px: 48, bleed: false, scale: 0.86 },
]

const png = (px, o) =>
  sharp(Buffer.from(svg(px, o)))
    .png({ compressionLevel: 9, palette: true, quality: 90, effort: 10 })
    .toBuffer()

mkdirSync(out, { recursive: true })
for (const i of icons) {
  const info = await sharp(await png(i.px, i)).toFile(join(out, i.file))
  console.log(`${i.file.padEnd(24)} ${info.width}x${info.height}  ${info.size} bytes`)
}

const at = process.argv.indexOf('--preview')
if (at > 0) {
  const file = resolve(process.argv[at + 1])
  const sizes = [512, 192, 48]
  const gap = 32
  const w = sizes.reduce((a, b) => a + b, 0) + gap * (sizes.length + 1)
  const h = 512 + gap * 2
  let x = gap
  const parts = []
  for (const px of sizes) {
    parts.push({ input: await png(px, { bleed: false, scale: px === 48 ? 0.86 : 0.8 }), left: x, top: gap + 512 - px })
    x += px + gap
  }
  mkdirSync(dirname(file), { recursive: true })
  await sharp({ create: { width: w, height: h, channels: 3, background: '#e8ecf4' } })
    .composite(parts)
    .png({ compressionLevel: 9 })
    .toFile(file)
  console.log(`preview ${file}`)
}
