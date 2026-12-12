// Image hygiene gate. Usage: npm run check:images
// Reads every tracked .jpg/.jpeg/.png/.webp/.avif in the repository (git ls-files) and fails on:
// - metadata that can carry personal or provenance data: Exif, XMP, IPTC, C2PA/JUMBF, text/comment chunks;
// - two tracked images under docs/ with byte-identical content (one picture committed under two names).
// ICC colour profiles are allowed. Prints the size per folder and the largest files. Never modifies a file.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
const files = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' })
  .split('\0')
  .filter((f) => /\.(jpe?g|png|webp|avif)$/i.test(f))

const ascii = (b, s, n) => b.toString('latin1', s, s + n)

/** JPEG: walk the marker segments up to the start of scan. */
function jpeg(b) {
  const found = []
  let p = 2
  while (p + 4 <= b.length && b[p] === 0xff) {
    const m = b[p + 1]
    if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0x01 || m === 0xff) {
      p += m === 0xff ? 1 : 2
      continue
    }
    if (m === 0xda || m === 0xd9) break
    const len = b.readUInt16BE(p + 2)
    const body = b.subarray(p + 4, p + 2 + len)
    const head = body.toString('latin1', 0, Math.min(body.length, 40))
    if (m === 0xe1 && head.startsWith('Exif')) found.push('Exif')
    else if (m === 0xe1 && /ns\.adobe\.com\/xap|<x:xmpmeta/.test(body.toString('latin1'))) found.push('XMP')
    else if (m === 0xe1) found.push('APP1')
    else if (m === 0xeb) found.push('JUMBF/C2PA (APP11)')
    else if (m === 0xed) found.push('IPTC/Photoshop (APP13)')
    else if (m === 0xfe) found.push('comment (COM)')
    p += 2 + len
  }
  return found
}

/** PNG: chunk list. tEXt/zTXt/iTXt are text, eXIf is Exif, caBX carries C2PA. */
function png(b) {
  const found = []
  const bad = { tEXt: 'text chunk tEXt', zTXt: 'text chunk zTXt', iTXt: 'text chunk iTXt', eXIf: 'Exif', caBX: 'C2PA (caBX)' }
  for (let p = 8; p + 8 <= b.length; ) {
    const len = b.readUInt32BE(p)
    const type = ascii(b, p + 4, 4)
    if (bad[type]) found.push(bad[type])
    if (type === 'IEND') break
    p += 12 + len
  }
  return found
}

/** WebP: RIFF chunks. */
function webp(b) {
  const found = []
  for (let p = 12; p + 8 <= b.length; ) {
    const type = ascii(b, p, 4)
    const len = b.readUInt32LE(p + 4)
    if (type === 'EXIF') found.push('Exif')
    else if (type === 'XMP ') found.push('XMP')
    else if (/^(C2PA|JUMB|c2pa|jumb)$/.test(type)) found.push('C2PA/JUMBF')
    p += 8 + len + (len & 1)
  }
  return found
}

/** AVIF (ISOBMFF): top-level boxes plus the item types declared in meta/iinf. */
function avif(b) {
  const found = []
  const boxes = (s, e, fn) => {
    for (let p = s; p + 8 <= e; ) {
      let len = b.readUInt32BE(p)
      const type = ascii(b, p + 4, 4)
      let hdr = 8
      if (len === 1) (len = Number(b.readBigUInt64BE(p + 8))), (hdr = 16)
      if (len === 0) len = e - p
      if (len < hdr) break
      fn(type, p + hdr, p + len)
      p += len
    }
  }
  boxes(0, b.length, (type, s, e) => {
    if (type === 'jumb' || type === 'c2pa') found.push('C2PA/JUMBF')
    if (type === 'uuid') found.push('uuid box (possible C2PA/XMP)')
    if (type !== 'meta') return
    boxes(s + 4, e, (t, s2, e2) => {
      if (t !== 'iinf') return
      const version = b[s2]
      boxes(s2 + 4 + (version === 0 ? 2 : 4), e2, (t3, s3) => {
        if (t3 !== 'infe' || b[s3] < 2) return
        const v = b[s3]
        const itemType = ascii(b, s3 + 4 + (v >= 3 ? 4 : 2) + 2, 4)
        if (itemType === 'Exif') found.push('Exif')
        if (itemType === 'mime') found.push('XMP or other mime item')
        if (itemType === 'jumb') found.push('C2PA/JUMBF')
      })
    })
  })
  return found
}

const parsers = { jpg: jpeg, jpeg, png, webp, avif }
const failures = []
const byHash = new Map()
const sizes = new Map()
const all = []
for (const f of files) {
  const b = readFileSync(join(root, f))
  const ext = f.split('.').pop().toLowerCase()
  let found
  try {
    found = parsers[ext](b)
  } catch (e) {
    found = ['unreadable structure: ' + e.message]
  }
  if (found.length) failures.push(`${f}: ${[...new Set(found)].join(', ')}`)
  if (f.startsWith('docs/')) {
    const h = createHash('sha256').update(b).digest('hex')
    byHash.set(h, [...(byHash.get(h) ?? []), f])
  }
  const dir = dirname(f)
  sizes.set(dir, (sizes.get(dir) ?? 0) + b.length)
  all.push([f, b.length])
}
// Legacy duplicates listed for an owner decision: allowed only with exactly the listed names.
const { legacyDuplicates } = JSON.parse(readFileSync(join(root, 'game/tools/check-images.allow.json'), 'utf8'))
const legacy = []
for (const [h, names] of byHash) {
  if (names.length < 2) continue
  const known = legacyDuplicates[h]
  if (known && [...known].sort().join() === [...names].sort().join()) legacy.push(names.join(' = '))
  else failures.push(`identical content under docs/: ${names.join(' = ')}`)
}

const kb = (n) => (n / 1024).toFixed(1) + ' KB'
console.log(`${files.length} tracked images, ${kb(all.reduce((s, [, n]) => s + n, 0))} in total`)
console.table([...sizes].sort().map(([folder, bytes]) => ({ folder, size: kb(bytes) })))
console.log('Largest:')
for (const [f, n] of all.sort((a, b) => b[1] - a[1]).slice(0, 5)) console.log(`  ${kb(n).padStart(10)}  ${f}`)
if (legacy.length) console.log(`Known legacy duplicates (check-images.allow.json, owner decision pending):\n  ${legacy.join('\n  ')}`)
if (failures.length) {
  console.error(`\nImage hygiene failed (${failures.length}):\n  ` + failures.join('\n  '))
  console.error('Strip metadata (for example sharp without .withMetadata()) and remove duplicates; do not rename copies.')
  process.exit(1)
}
console.log('Image hygiene passes: no Exif, XMP, IPTC, C2PA/JUMBF or text chunks; no new duplicate images under docs/.')
