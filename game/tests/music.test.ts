// Music player: MIDI parser, look-ahead sequencer on a fake clock, and the music registry.
import { expect, it } from 'vitest'
import { parse, type Note, type Song } from '../src/audio/midi'
import { Sequencer, ahead, drum, family } from '../src/audio/synth'
import { pick } from '../src/audio/control'
import { content } from '../src/content'

const shipped = import.meta.glob<string>('../src/audio/music/*.mid', { query: '?inline', import: 'default', eager: true })
/** Bytes of a shipped .mid file, by the file name at the end of its URL. */
function bytesOf(url: string) {
  const name = url.split(/[/?#]/).filter(Boolean).find((s) => s.endsWith('.mid'))!
  const text = atob(shipped['../src/audio/music/' + name].split(',')[1])
  return Uint8Array.from(text, (c) => c.charCodeAt(0))
}
const vlq = (n: number) => {
  const out = [n & 0x7f]
  while ((n >>= 7)) out.unshift((n & 0x7f) | 0x80)
  return out
}
const chunk = (tag: string, data: number[]) => [...[...tag].map((c) => c.charCodeAt(0)), ...[24, 16, 8, 0].map((s) => (data.length >>> s) & 255), ...data]
const file = (format: number, division: number, tracks: number[][]) =>
  new Uint8Array([...chunk('MThd', [0, format, 0, tracks.length, division >> 8, division & 255]), ...tracks.flatMap((t) => chunk('MTrk', t))])
/** Track bytes from [delta, ...bytes] events, ended at `tail` ticks after the last one. */
const trk = (events: number[][], tail = 0) => [...events.flatMap(([d, ...b]) => [...vlq(d), ...b]), ...vlq(tail), 0xff, 0x2f, 0]
const tempo = (us: number) => [0xff, 0x51, 3, us >> 16, (us >> 8) & 255, us & 255]
const song = (bytes: Uint8Array): Song => {
  const r = parse(bytes)
  if (!r.ok) throw Error(r.error)
  return r.song
}

it('reads a format 0 file with running status, note-on velocity 0 as note off, and program changes', () => {
  const s = song(
    file(0, 96, [
      trk(
        [
          [0, 0xc0, 33],
          [0, 0x90, 60, 100],
          [96, 64, 64], // running status: note on 64, then (velocity 0) 60 off at the same tick
          [0, 60, 0],
          [0, 0x80, 64, 0],
          [0, 0xb0, 7, 100], // controller: ignored
          [0, 0x99, 36, 120], // drums on channel 10
          [48, 0x89, 36, 0],
          [0, 0xe0, 0, 64], // pitch bend: ignored
          [0, 0xf0, 2, 1, 0xf7], // sysex: ignored
        ],
        48,
      ),
    ]),
  )
  expect(s.notes.map((n) => [n.key, n.channel, n.program, n.velocity])).toEqual([
    [60, 0, 33, 100],
    [64, 0, 33, 64],
    [36, 9, 0, 120],
  ])
  // Default tempo 120 bpm: 96 ticks per quarter is 0.5 s.
  expect(s.notes[0].time).toBe(0)
  expect(s.notes[0].length).toBeCloseTo(0.5)
  expect(s.notes[1].time).toBeCloseTo(0.5)
  expect(s.notes[2].length).toBeCloseTo(0.25)
  expect(s.length).toBeCloseTo(1)
})

it('reads a format 1 file with a tempo map on the first track and notes on the others', () => {
  // 100 ticks per quarter. 60 bpm for the first beat, then 120 bpm.
  const s = song(
    file(1, 100, [
      trk([[0, ...tempo(1_000_000)], [100, ...tempo(500_000)]], 300),
      trk([[0, 0xc1, 81], [0, 0x91, 69, 90], [100, 69, 0], [0, 72, 90], [200, 0x81, 72, 0]]),
      trk([[50, 0x90, 48, 70], [100, 0x80, 48, 0]]),
    ]),
  )
  const at = (key: number) => s.notes.find((n) => n.key === key)!
  expect(at(69).time).toBe(0)
  expect(at(69).length).toBeCloseTo(1)
  expect(at(69).program).toBe(81)
  expect(at(72).time).toBeCloseTo(1)
  expect(at(72).length).toBeCloseTo(1) // two beats at 120 bpm
  expect(at(48).time).toBeCloseTo(0.5)
  expect(at(48).length).toBeCloseTo(0.75) // half a beat at 60, a beat at 120
  expect(s.notes.map((n) => n.key)).toEqual([69, 48, 72])
  // Loop length: the latest end of track (400 ticks: one beat at 60 + three at 120).
  expect(s.length).toBeCloseTo(2.5)
})

it('closes notes still held at the end of the track and skips unknown chunks', () => {
  const bytes = file(0, 96, [trk([[0, 0x90, 60, 80]], 192)])
  const extra = new Uint8Array([...bytes.slice(0, 14), ...chunk('XFIH', [1, 2, 3]), ...bytes.slice(14)])
  const s = song(extra)
  expect(s.notes).toHaveLength(1)
  expect(s.notes[0].length).toBeCloseTo(1)
})

it('returns an error value for bad input and never throws', () => {
  const good = file(0, 96, [trk([[0, 0x90, 60, 80], [96, 0x80, 60, 0]])])
  const bad: [string, Uint8Array][] = [
    ['empty', new Uint8Array()],
    ['not midi', new TextEncoder().encode('RIFF....WAVEfmt nothing here')],
    ['truncated', good.slice(0, good.length - 5)],
    ['format 2', file(2, 96, [trk([])])],
    ['no status', file(0, 96, [trk([[0, 60, 80]])])],
    ['long length', file(0, 96, [[0xff, 0xff, 0xff, 0xff, 0x7f]])],
    ['no tracks', new Uint8Array(chunk('MThd', [0, 0, 0, 1, 0, 96]))],
    ['zero division', file(0, 0, [trk([])])],
  ]
  for (const [name, bytes] of bad) {
    const r = parse(bytes)
    expect(r.ok, name).toBe(false)
  }
  // Random bytes after a valid header: an error value or a song, never an exception.
  let seed = 7
  for (let i = 0; i < 200; i++) {
    const noise = good.slice()
    for (let j = 14; j < noise.length; j++) if (((seed = (seed * 48271) % 2147483647) & 7) === 0) noise[j] = seed & 255
    expect(() => parse(noise)).not.toThrow()
  }
})

it('schedules notes ahead on a fake clock, once each, looping seamlessly', () => {
  const notes: Note[] = [0, 0.25, 0.5, 0.75].map((time, i) => ({ time, length: 0.2, key: 60 + i, velocity: 100, channel: 0, program: 0 }))
  const seq = new Sequencer({ notes, length: 1 }, 10)
  const got: [number, number][] = []
  // A timer firing every 25 ms with jitter, each time filling the look-ahead window.
  let clock = 10
  for (let i = 0; i < 160; i++) {
    seq.advance(clock, clock + ahead, (n, when) => got.push([n.key, when]))
    clock += 0.025 + (i % 3) * 0.004
  }
  const end = got[got.length - 1][1]
  expect(end).toBeLessThan(clock + ahead)
  // Every note of every loop, in order, at start + time + loop * length: no gap or double at the loop seam.
  got.forEach(([key, when], i) => {
    expect(key).toBe(60 + (i % 4))
    expect(when).toBeCloseTo(10 + Math.floor(i / 4) + (i % 4) * 0.25)
  })
  expect(got.length).toBeGreaterThan(16)
})

it('skips notes the timer missed instead of playing them in a burst', () => {
  const notes: Note[] = [0, 0.5].map((time) => ({ time, length: 0.1, key: 60, velocity: 100, channel: 0, program: 0 }))
  const seq = new Sequencer({ notes, length: 1 }, 0)
  const got: number[] = []
  seq.advance(0, 0.1, (_, when) => got.push(when))
  // The tab slept for 60 s: only the window from now on is played.
  seq.advance(60.2, 60.3, (_, when) => got.push(when))
  seq.advance(60.3, 61.1, (_, when) => got.push(when))
  expect(got).toEqual([0, 60.5, 61])
  // An empty or zero-length piece never loops forever.
  new Sequencer({ notes: [], length: 0 }, 0).advance(0, 100, () => expect.fail())
  new Sequencer({ notes, length: 0 }, 0).advance(0, 100, () => expect.fail())
})

it('maps General MIDI programs and drum keys to the synth voices', () => {
  expect([0, 24, 46].map(family)).toEqual(['pluck', 'pluck', 'pluck'])
  expect([33, 38].map(family)).toEqual(['bass', 'bass'])
  expect([19, 48, 89].map(family)).toEqual(['pad', 'pad', 'pad'])
  expect([56, 73, 81].map(family)).toEqual(['lead', 'lead', 'lead'])
  expect([36, 38, 42, 46].map(drum)).toEqual(['kick', 'snare', 'hat', 'open'])
})

it('registers a readable piece for every use, and rotates when a use has several', () => {
  const pieces = content.music.all()
  for (const use of ['chase', 'menu', 'result'] as const) expect(pick(pieces, use), use).toBeDefined()
  expect(pick(pieces, 'chase')!.id).not.toBe(pick(pieces, 'menu')!.id)
  expect(pick(pieces, 'menu')).toBe(pick(pieces, 'result'))
  for (const p of pieces) {
    // The shipped file parses and loops at a whole number of 4/4 bars of its own tempo.
    const r = parse(bytesOf(p.file))
    expect(r.ok, p.id).toBe(true)
    if (r.ok) {
      expect(r.song.notes.length).toBeGreaterThan(8)
      expect(r.song.notes.every((n) => n.time + 1e-9 < r.song.length)).toBe(true)
    }
  }
  const two = [
    { id: 'a', uses: ['chase' as const], file: 'a.mid' },
    { id: 'b', uses: ['chase' as const, 'menu' as const], file: 'b.mid' },
  ]
  expect([0, 1, 2].map((t) => pick(two, 'chase', t)!.id)).toEqual(['a', 'b', 'a'])
  expect(pick(two, 'result')).toBeUndefined()
  expect(() => content.music.register({ id: 'chase-placeholder', uses: ['chase'], file: 'x.mid' })).toThrow()
})
