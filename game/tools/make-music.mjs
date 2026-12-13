// Writes the two project-made placeholder pieces as Standard MIDI Files (format 1) into src/audio/music/.
// Usage: node tools/make-music.mjs. Deterministic: the same bytes on every run. Replace them with licensed pieces
// (see game/ASSETS.md, "Music").
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const out = join(dirname(fileURLToPath(import.meta.url)), '../src/audio/music')
const Q = 480 // ticks per quarter note

const vlq = (n) => {
  if (!(n >= 0)) throw Error('negative delta ' + n)
  const bytes = [n & 0x7f]
  while ((n >>= 7)) bytes.unshift((n & 0x7f) | 0x80)
  return bytes
}
/** A track from [tick, ...bytes] events; running status is used for repeated channel statuses. */
function track(events, end) {
  events.sort((a, b) => a[0] - b[0])
  const data = []
  let at = 0,
    status = 0
  for (const [tick, ...bytes] of events) {
    data.push(...vlq(tick - at))
    at = tick
    if (bytes[0] < 0xf0 && bytes[0] === status) bytes.shift()
    else status = bytes[0] < 0xf0 ? bytes[0] : 0
    data.push(...bytes)
  }
  data.push(...vlq(end - at), 0xff, 0x2f, 0x00)
  return [0x4d, 0x54, 0x72, 0x6b, ...u32(data.length), ...data]
}
const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]
/** Notes as [beat, length in beats, key, velocity] on a channel; note off is note on with velocity 0. */
function part(channel, program, notes) {
  const ev = [[0, 0xc0 | channel, program]]
  for (const [beat, len, key, vel] of notes) {
    ev.push([Math.round(beat * Q), 0x90 | channel, key, vel])
    ev.push([Math.round((beat + len) * Q) - 1, 0x90 | channel, key, 0])
  }
  return ev
}
function song(bpm, bars, parts) {
  const end = bars * 4 * Q
  const us = Math.round(60e6 / bpm)
  const tempo = track([[0, 0xff, 0x51, 3, us >> 16, (us >> 8) & 255, us & 255], [0, 0xff, 0x58, 4, 4, 2, 24, 8]], end)
  const tracks = [tempo, ...parts.map((p) => track(p, end))]
  return Buffer.from([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 1, 0, tracks.length, Q >> 8, Q & 255, ...tracks.flat()])
}
const range = (n) => [...Array(n).keys()]

// Chase: 150 bpm, A minor, four bars (Am, F, C, G). Bass in eighths, a short lead hook, kick/snare/hats.
const roots = [45, 41, 48, 43]
const chaseBass = roots.flatMap((r, bar) =>
  range(8).map((i) => [bar * 4 + i / 2, 0.45, [r, r, r + 12, r, r, r + 7, r + 12, r][i], i % 2 ? 80 : 104]),
)
const hook = [
  [0, 0.5, 69], [0.5, 0.5, 72], [1, 1, 76], [2.5, 0.5, 74], [3, 1, 72],
  [4, 0.5, 69], [4.5, 0.5, 72], [5, 1, 77], [6.5, 0.5, 76], [7, 1, 72],
  [8, 0.5, 67], [8.5, 0.5, 72], [9, 1, 76], [10.5, 0.5, 79], [11, 1, 76],
  [12, 0.5, 74], [12.5, 0.5, 71], [13, 1, 67], [14, 0.5, 71], [14.5, 1.5, 74],
].map(([b, l, k]) => [b, l, k, 92])
const drums = range(16).flatMap((beat) => [
  ...(beat % 2 === 0 ? [[beat, 0.25, 36, 118], [beat + 1.5, 0.25, 36, 90]] : [[beat, 0.25, 38, 110]]),
  [beat, 0.2, 42, 70],
  [beat + 0.5, 0.2, beat === 15 ? 46 : 42, beat === 15 ? 80 : 54],
])
const chase = song(150, 4, [part(0, 38, chaseBass), part(1, 81, hook), part(9, 0, drums)])

// Calm: 84 bpm, A minor, four bars (Am7, Fmaj7, C, G). A soft pad, a harp arpeggio and long bass notes.
const chords = [[57, 60, 64, 67], [53, 57, 60, 64], [55, 60, 64, 67], [55, 59, 62, 67]]
const calmPad = chords.flatMap((c, bar) => c.map((k) => [bar * 4, 4, k, 58]))
const calmArp = chords.flatMap((c, bar) =>
  range(8).map((i) => [bar * 4 + i / 2, i === 7 ? 0.5 : 0.9, [c[0] + 12, c[1] + 12, c[2] + 12, c[3] + 12, c[2] + 12, c[1] + 12, c[2] + 12, c[3] + 12][i], i % 4 ? 52 : 68]),
)
const calmBass = roots.map((r, bar) => [bar * 4, 3.8, r, 72])
const calm = song(84, 4, [part(0, 89, calmPad), part(1, 46, calmArp), part(2, 33, calmBass)])

mkdirSync(out, { recursive: true })
writeFileSync(join(out, 'chase.mid'), chase)
writeFileSync(join(out, 'calm.mid'), calm)
console.log(`chase.mid ${chase.length} bytes, calm.mid ${calm.length} bytes`)
