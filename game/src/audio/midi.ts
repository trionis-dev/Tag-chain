// Standard MIDI File reader for the music player: formats 0 and 1, running status, tempo changes, note on/off and
// program change. Everything else (controllers, pitch bend, sysex, other meta events) is read past and ignored.
// Pure: no DOM, no clock. Malformed input gives an error value; it never throws.

/** One note, in seconds from the start of the piece. Channel 9 (MIDI channel 10) is drums: `key` names the drum. */
export interface Note {
  time: number
  length: number
  key: number
  velocity: number
  channel: number
  /** General MIDI program (0..127) in effect on the channel when the note starts. */
  program: number
}
export interface Song {
  /** Sorted by time. */
  notes: Note[]
  /** Loop length in seconds: the latest end of track (or last event), so a piece authored to a bar line loops cleanly. */
  length: number
}
export type Parsed = { ok: true; song: Song } | { ok: false; error: string }

/** Guard against hostile or broken files: more notes than any short loop needs. */
const maxNotes = 20000

interface Event {
  tick: number
  /** 0 note off, 1 note on, 2 program change. Program changes sort before notes at the same tick. */
  kind: number
  channel: number
  key: number
  velocity: number
  order: number
}

/** Parse a Standard MIDI File. */
export function parse(bytes: Uint8Array): Parsed {
  try {
    return { ok: true, song: read(bytes) }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) }
  }
}

function read(b: Uint8Array): Song {
  let p = 0
  const need = (n: number) => {
    if (p + n > b.length) throw Error('truncated')
  }
  const u8 = () => (need(1), b[p++])
  const u16 = () => (u8() << 8) | u8()
  const u32 = () => ((u16() << 16) >>> 0) + u16()
  const tag = () => String.fromCharCode(u8(), u8(), u8(), u8())
  const vlq = () => {
    let v = 0
    for (let i = 0; i < 4; i++) {
      const c = u8()
      v = (v << 7) | (c & 0x7f)
      if (!(c & 0x80)) return v
    }
    throw Error('bad length')
  }

  if (b.length < 14 || tag() !== 'MThd') throw Error('not a MIDI file')
  const headerLength = u32()
  if (headerLength < 6) throw Error('bad header')
  const format = u16()
  const declared = u16()
  const division = u16()
  p += headerLength - 6
  if (format > 1) throw Error('format ' + format + ' unsupported')
  if (division === 0) throw Error('bad division')

  const events: Event[] = []
  const tempos: [number, number][] = []
  let end = 0
  let tracks = 0
  while (p + 8 <= b.length && tracks < declared) {
    const type = tag()
    const length = u32()
    need(length)
    const stop = p + length
    if (type !== 'MTrk') {
      p = stop
      continue
    }
    tracks++
    let tick = 0
    let status = 0
    while (p < stop) {
      tick += vlq()
      let c = u8()
      if (c === 0xff) {
        status = 0
        const meta = u8()
        const n = vlq()
        need(n)
        if (meta === 0x51 && n === 3) tempos.push([tick, (b[p] << 16) | (b[p + 1] << 8) | b[p + 2]])
        p += n
        if (meta === 0x2f) break
        continue
      }
      if (c === 0xf0 || c === 0xf7) {
        status = 0
        const n = vlq()
        need(n)
        p += n
        continue
      }
      if (c & 0x80) {
        // System common and real-time bytes are not valid in a file; stop rather than guess their length.
        if (c >= 0xf0) throw Error('bad status')
        status = c
        c = u8()
      } else if (!status) throw Error('running status without a status')
      const hi = status & 0xf0
      const channel = status & 0x0f
      const two = hi !== 0xc0 && hi !== 0xd0
      const d = two ? u8() : 0
      if (hi === 0x90 || hi === 0x80) {
        const on = hi === 0x90 && d > 0
        events.push({ tick, kind: on ? 1 : 0, channel, key: c & 0x7f, velocity: d & 0x7f, order: events.length })
      } else if (hi === 0xc0) events.push({ tick, kind: 2, channel, key: c & 0x7f, velocity: 0, order: events.length })
      if (events.length > maxNotes * 2 + 256) throw Error('too many events')
    }
    p = stop
    end = Math.max(end, tick)
  }
  if (!tracks) throw Error('no tracks')

  // Tempo map: microseconds per quarter note from each tick on. SMPTE divisions use a fixed tick rate.
  tempos.sort((x, y) => x[0] - y[0])
  const smpte = division & 0x8000
  const perSecond = smpte ? (256 - (division >> 8)) * (division & 0xff) : 0
  const seconds = (t: number) => {
    if (smpte) return t / perSecond
    let s = 0,
      at = 0,
      us = 500000
    for (const [when, tempo] of tempos) {
      if (when >= t) break
      s += ((when - at) * us) / division / 1e6
      at = when
      us = tempo
    }
    return s + ((t - at) * us) / division / 1e6
  }

  events.sort((x, y) => x.tick - y.tick || (x.kind === 2 ? -1 : 0) - (y.kind === 2 ? -1 : 0) || x.order - y.order)
  const program = new Array<number>(16).fill(0)
  const open = new Map<number, { tick: number; velocity: number; program: number }[]>()
  const notes: Note[] = []
  const close = (channel: number, key: number, start: { tick: number; velocity: number; program: number }, tick: number) => {
    if (notes.length >= maxNotes) throw Error('too many notes')
    const time = seconds(start.tick)
    notes.push({ time, length: Math.max(0.01, seconds(tick) - time), key, velocity: start.velocity, channel, program: start.program })
  }
  for (const e of events) {
    if (e.kind === 2) {
      program[e.channel] = e.key
      continue
    }
    const id = e.channel * 128 + e.key
    let list = open.get(id)
    if (e.kind === 1) {
      if (!list) open.set(id, (list = []))
      list.push({ tick: e.tick, velocity: e.velocity, program: program[e.channel] })
    } else if (list?.length) close(e.channel, e.key, list.shift()!, e.tick)
  }
  // Notes still held at the end of the file end with it.
  for (const [id, list] of open) for (const start of list) close(id >> 7, id & 127, start, Math.max(end, start.tick))
  notes.sort((x, y) => x.time - y.time || x.channel - y.channel || x.key - y.key)
  return { notes, length: seconds(end) }
}
