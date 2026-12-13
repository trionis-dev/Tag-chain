// Web Audio synth for the music player. No sample banks: oscillator voices by General MIDI program family and
// noise/sine drums. Notes are scheduled ahead on AudioContext time by a timer (never from the frame loop).
import type { Note, Song } from './midi'

/** Look-ahead window (s) and timer period (ms). */
export const ahead = 0.1
const period = 25
/** Crossfade between pieces (s). */
export const fade = 0.5
/** Most notes sounding at once; the oldest is cut when a new one needs a voice. */
export const voices = 16

/** Reads one piece in order and loops it at its length. Pure: time comes from the caller. */
export class Sequencer {
  private i = 0
  private base: number
  constructor(
    readonly song: Song,
    start: number,
  ) {
    this.base = start
  }
  /**
   * Emit each note that starts in [from, until), with its start on the caller's clock. Notes that fell before
   * `from` (a late timer, a suspended context) are skipped, not played in a burst.
   */
  advance(from: number, until: number, emit: (note: Note, when: number) => void) {
    const { notes, length } = this.song
    if (!notes.length || !(length > 0)) return
    // Jump whole loops that were missed (a long stall) without walking each note.
    if (from - this.base > length * 2) this.base += Math.floor((from - this.base) / length - 1) * length
    for (let guard = notes.length * 4; guard > 0; guard--) {
      const note = notes[this.i]
      const when = this.base + note.time
      if (when >= until) return
      if (when >= from) emit(note, when)
      if (++this.i === notes.length) {
        this.i = 0
        this.base += length
      }
    }
  }
}

/** Sound of a General MIDI program family. */
interface Patch {
  wave: OscillatorType
  attack: number
  decay: number
  sustain: number
  release: number
  cutoff: number
  level: number
}
const lead: Patch = { wave: 'square', attack: 0.01, decay: 0.12, sustain: 0.55, release: 0.08, cutoff: 2600, level: 0.13 }
const bass: Patch = { wave: 'sawtooth', attack: 0.005, decay: 0.15, sustain: 0.6, release: 0.05, cutoff: 650, level: 0.3 }
const pad: Patch = { wave: 'sawtooth', attack: 0.3, decay: 0.4, sustain: 0.8, release: 0.5, cutoff: 1000, level: 0.07 }
const pluck: Patch = { wave: 'triangle', attack: 0.003, decay: 0.35, sustain: 0, release: 0.12, cutoff: 3200, level: 0.22 }
/** Program family: piano, chromatic percussion and guitar pluck; bass; organ, strings, ensembles and pads hold. */
export function family(program: number): 'lead' | 'bass' | 'pad' | 'pluck' {
  if (program < 16 || (program >= 24 && program < 32) || program === 45 || program === 46) return 'pluck'
  if (program < 24) return 'pad'
  if (program < 40) return 'bass'
  if (program < 56 || program >= 88) return 'pad'
  return 'lead'
}
const patches = { lead, bass, pad, pluck }
/** General MIDI drum keys: kick (bass drum, low toms), snare (snare, clap, rimshot), otherwise a hat or cymbal. */
export function drum(key: number): 'kick' | 'snare' | 'hat' | 'open' {
  if (key === 35 || key === 36 || key === 41 || key === 43 || key === 45) return 'kick'
  if (key === 37 || key === 38 || key === 39 || key === 40) return 'snare'
  if (key === 46 || key === 49 || key === 51 || key === 55 || key === 57 || key === 59) return 'open'
  return 'hat'
}

interface Voice {
  end: number
  gain: GainNode | null
  sources: AudioScheduledSourceNode[]
}
interface Layer {
  id: string
  seq: Sequencer
  gain: GainNode
  /** Context time after which this layer is silent and dropped; Infinity while it plays. */
  until: number
}

/** Plays one piece at a time, crossfading on change. */
export class Synth {
  private bus: GainNode
  private noise: AudioBuffer
  private slots: Voice[] = []
  private layers: Layer[] = []
  /** Layer the pump is filling; notes connect to its fade gain. */
  private layer: GainNode | null = null
  private timer = 0
  /** Notes handed to Web Audio so far (read by the headless check). */
  scheduled = 0
  constructor(
    readonly ctx: AudioContext,
    out: AudioNode = ctx.destination,
  ) {
    this.bus = ctx.createGain()
    const limit = ctx.createDynamicsCompressor()
    limit.threshold.value = -16
    limit.knee.value = 10
    limit.ratio.value = 6
    limit.attack.value = 0.004
    limit.release.value = 0.2
    this.bus.gain.value = 0.8
    this.bus.connect(limit).connect(out)
    // Half a second of seeded white noise shared by every drum hit.
    this.noise = ctx.createBuffer(1, ctx.sampleRate >> 1, ctx.sampleRate)
    const data = this.noise.getChannelData(0)
    for (let i = 0, s = 1; i < data.length; i++) data[i] = ((s = (s * 1103515245 + 12345) >>> 0) / 2 ** 31) - 1
    for (let i = 0; i < voices; i++) this.slots.push({ end: 0, gain: null, sources: [] })
  }
  /** Id of the piece playing (not fading out), or ''. */
  get playing() {
    return this.layers.find((l) => l.until === Infinity)?.id ?? ''
  }
  /** Crossfade to `song` (null: fade to silence). The same id keeps playing without a restart. */
  play(id: string, song: Song | null) {
    const now = this.ctx.currentTime
    if (song && this.playing === id) return
    for (const l of this.layers)
      if (l.until === Infinity) {
        l.until = now + fade
        l.gain.gain.cancelScheduledValues(now)
        l.gain.gain.setValueAtTime(l.gain.gain.value, now)
        l.gain.gain.linearRampToValueAtTime(0, now + fade)
      }
    // Keep at most one piece fading out: quick switches never pile up layers.
    while (this.layers.length > 1) this.drop(this.layers[0])
    if (song) {
      const gain = this.ctx.createGain()
      gain.gain.setValueAtTime(0, now)
      gain.gain.linearRampToValueAtTime(1, now + fade)
      gain.connect(this.bus)
      this.layers.push({ id, seq: new Sequencer(song, now + 0.05), gain, until: Infinity })
    }
    if (!this.timer && this.layers.length) this.timer = setInterval(this.pump, period) as unknown as number
    this.pump()
  }
  /** Stop everything at once and release the timer. */
  close() {
    for (const l of [...this.layers]) this.drop(l)
    clearInterval(this.timer)
    this.timer = 0
  }
  private drop(l: Layer) {
    l.gain.disconnect()
    this.layers.splice(this.layers.indexOf(l), 1)
  }
  private pump = () => {
    if (this.ctx.state !== 'running') return
    const now = this.ctx.currentTime
    for (let i = this.layers.length - 1; i >= 0; i--) {
      const l = this.layers[i]
      if (now > l.until + 0.6) this.drop(l)
      else if (now < l.until) {
        this.layer = l.gain
        l.seq.advance(now, Math.min(now + ahead, l.until), this.note)
      }
    }
    if (!this.layers.length) {
      clearInterval(this.timer)
      this.timer = 0
    }
  }
  private note = (n: Note, when: number) => {
    const ctx = this.ctx
    const out = this.layer!
    const v = (n.velocity / 127) ** 1.5
    const gain = ctx.createGain()
    gain.connect(out)
    const sources: AudioScheduledSourceNode[] = []
    let end: number
    if (n.channel === 9) {
      const kind = drum(n.key)
      if (kind === 'kick') {
        const o = ctx.createOscillator()
        o.frequency.setValueAtTime(n.key === 36 || n.key === 35 ? 140 : 200, when)
        o.frequency.exponentialRampToValueAtTime(45, when + 0.12)
        o.connect(gain)
        sources.push(o)
        end = when + 0.3
        envelope(gain.gain, when, 0.002, 0.9 * v, end)
      } else {
        const s = ctx.createBufferSource()
        s.buffer = this.noise
        const f = ctx.createBiquadFilter()
        f.type = kind === 'snare' ? 'bandpass' : 'highpass'
        f.frequency.value = kind === 'snare' ? 1800 : 7000
        s.connect(f).connect(gain)
        sources.push(s)
        end = when + (kind === 'snare' ? 0.18 : kind === 'open' ? 0.3 : 0.05)
        envelope(gain.gain, when, 0.001, (kind === 'snare' ? 0.5 : 0.18) * v, end)
        if (kind === 'snare') {
          const o = ctx.createOscillator()
          o.type = 'triangle'
          o.frequency.value = 190
          o.connect(gain)
          sources.push(o)
        }
      }
    } else {
      const p = patches[family(n.program)]
      const o = ctx.createOscillator()
      o.type = p.wave
      o.frequency.value = 440 * 2 ** ((n.key - 69) / 12)
      const f = ctx.createBiquadFilter()
      f.frequency.value = p.cutoff
      o.connect(f).connect(gain)
      sources.push(o)
      const peak = p.level * v
      const off = when + Math.max(n.length, p.attack)
      const g = gain.gain
      g.setValueAtTime(0, when)
      g.linearRampToValueAtTime(peak, when + p.attack)
      g.setTargetAtTime(peak * p.sustain, when + p.attack, p.decay / 3)
      g.setTargetAtTime(0, off, p.release / 3)
      end = off + p.release * 1.5
    }
    // Take a free voice, or cut the one that would sound longest ago.
    let slot = this.slots[0]
    for (const s of this.slots) if (s.end <= when || s.end < slot.end) slot = s
    if (slot.end > when && slot.gain) {
      slot.gain.gain.cancelScheduledValues(when)
      slot.gain.gain.setTargetAtTime(0, when, 0.005)
      for (const s of slot.sources)
        try {
          s.stop(when + 0.03)
        } catch {}
    }
    for (const s of sources) {
      s.start(when)
      s.stop(end)
    }
    this.scheduled++
    slot.end = end
    slot.gain = gain
    slot.sources = sources
  }
}

function envelope(g: AudioParam, when: number, attack: number, peak: number, end: number) {
  g.setValueAtTime(0, when)
  g.linearRampToValueAtTime(peak, when + attack)
  g.exponentialRampToValueAtTime(0.0001, end)
}
