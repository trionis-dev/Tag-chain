// Short sound effects on run events, synthesised with Web Audio (oscillators and one noise buffer, no files). View
// layer only, like haptics.ts: driven by the run's bus, never by the simulation. They share the music's context and
// switch (control.ts): no context before the first tap, silent while the switch is off or the page is hidden.
import { audioContext, musicOn } from './control'
import type { Bus, Role } from '../types'

/**
 * One voice of an effect: a wave (or band-passed noise) from `f` Hz gliding to `to` Hz, starting `at` s into the
 * effect, `len` s long, rising to `peak` gain in `rise` s (default 5 ms) and decaying exponentially.
 * For noise, `f` and `to` move the band-pass centre and `q` is its width.
 */
export interface Tone {
  wave: OscillatorType | 'noise'
  f: number
  to?: number
  at: number
  len: number
  peak: number
  rise?: number
  q?: number
}
const tone = (wave: Tone['wave'], f: number, at: number, len: number, peak: number, to?: number, rise?: number, q?: number): Tone => ({
  wave,
  f,
  to,
  at,
  len,
  peak,
  rise,
  q,
})
/** The effects. Voice peaks stay low (rendered peaks about -11 to -15 dBFS) so an effect over the music does not clip. */
export const effects = {
  /** Cash bundle taken: two bright triangle blips, a fifth apart (G6, D7); raised by `cashStep` per pickup in a row. */
  cash: [tone('triangle', 1568, 0, 0.07, 0.2), tone('triangle', 2349, 0.05, 0.13, 0.2)],
  /** Hit on a person or a car: a sine thump falling 150 to 50 Hz under a low noise knock. */
  hit: [tone('sine', 150, 0, 0.22, 0.3, 50), tone('noise', 320, 0, 0.09, 0.3, 200, 0.002, 0.8)],
  /** Near miss: noise swept up through a band-pass, slow attack. */
  whoosh: [tone('noise', 500, 0, 0.24, 0.6, 2600, 0.1, 1.4)],
  /** Bribe paid by the runner (a loss): a register click, then two nasal square notes falling E6, B5. */
  pay: [tone('noise', 3200, 0, 0.04, 0.16, 3200, 0.002, 2), tone('square', 1319, 0.03, 0.12, 0.12), tone('square', 988, 0.13, 0.25, 0.12)],
  /** Bribe taken by the chaser (a win): the click, then two bell-like triangle notes rising E6, A6. */
  take: [tone('noise', 3200, 0, 0.04, 0.16, 3200, 0.002, 2), tone('triangle', 1319, 0.03, 0.1, 0.2), tone('triangle', 1760, 0.11, 0.35, 0.2)],
  /** A passer-by helps the runner: a soft sine glide up a fifth (E5 to B5). */
  help: [tone('sine', 659, 0, 0.18, 0.2, 988, 0.02)],
  /** The same passer-by blocks the chaser: a soft sine glide down (E4 to B3). */
  blocked: [tone('sine', 330, 0, 0.2, 0.22, 247, 0.02)],
  /** Lost the run: triangle G5, E5, then C5 sinking to G4. */
  lose: [tone('triangle', 784, 0, 0.16, 0.2), tone('triangle', 659, 0.16, 0.16, 0.2), tone('triangle', 523, 0.32, 0.75, 0.22, 392)],
  /** Caught the runner: triangle C5, E5, G5, C6 rising. */
  win: [tone('triangle', 523, 0, 0.12, 0.2), tone('triangle', 659, 0.1, 0.12, 0.2), tone('triangle', 784, 0.2, 0.12, 0.2), tone('triangle', 1047, 0.3, 0.6, 0.22)],
  /** Got away at minute 30: a square-and-triangle rise G4, C5, E5, G5 to a held C6. */
  fanfare: [
    tone('square', 392, 0, 0.1, 0.06),
    tone('square', 523, 0.09, 0.1, 0.06),
    tone('square', 659, 0.18, 0.1, 0.06),
    tone('square', 784, 0.27, 0.12, 0.06),
    tone('square', 1047, 0.38, 0.9, 0.07),
    tone('triangle', 1047, 0.38, 0.9, 0.18),
  ],
} satisfies Record<string, readonly Tone[]>
/** Names of the effects. */
export type Sfx = keyof typeof effects
/** Which effect an event plays for each local role, where the meaning differs by role. */
export const byRole = {
  bribe: { runner: 'pay', chaser: 'take' },
  help: { runner: 'help', chaser: 'blocked' },
  caught: { runner: 'lose', chaser: 'win' },
  escape: { runner: 'fanfare', chaser: 'lose' },
} as const satisfies Record<string, Record<Role, Sfx>>
/** Shortest gap (ms) between two plays of one effect: a burst of events gives one sound, not a stack. */
export const gap: Record<Sfx, number> = { cash: 60, hit: 250, whoosh: 150, pay: 300, take: 300, help: 300, blocked: 300, lose: 0, win: 0, fanfare: 0 }
/** Most voices sounding at once; a new effect is dropped past it (the endings always play). */
export const maxVoices = 10
/** Cash pickups within this many ms of the last one count as a row and raise the pitch. */
export const cashRow = 2000
/** Semitones added per pickup in a row, and the most. */
export const cashStep = 1
export const cashTop = 7

type Out = { ctx: BaseAudioContext; out: AudioNode; noise: AudioBuffer }
let shared: Out | undefined
/** Voices sounding now (read by the tests). */
export let live = 0
/**
 * The effects' output for a context, made once: a soft limiter (a wave shaper, straight up to 0.5, then bending to at
 * most 0.84, so overlapping effects saturate gently instead of clipping) and a quarter-second seeded noise buffer.
 */
export function output(ctx: BaseAudioContext): Out {
  if (shared?.ctx === ctx) return shared
  const out = ctx.createWaveShaper()
  const curve = new Float32Array(257)
  for (let i = 0; i < 257; i++) {
    const x = i / 128 - 1,
      a = Math.abs(x)
    curve[i] = a < 0.5 ? x : Math.sign(x) * (0.5 + 0.4 * Math.tanh((a - 0.5) / 0.4))
  }
  out.curve = curve
  out.connect(ctx.destination)
  const noise = ctx.createBuffer(1, ctx.sampleRate >> 2, ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0, s = 7; i < data.length; i++) data[i] = (s = (s * 1103515245 + 12345) >>> 0) / 2 ** 31 - 1
  return (shared = { ctx, out, noise })
}
/** Schedule one effect at context time `when`, pitch scaled by `pitch`. Every node stops and disconnects itself. */
export function play(o: Out, name: Sfx, when: number, pitch = 1) {
  const { ctx, out } = o
  for (const t of effects[name] as readonly Tone[]) {
    const start = when + t.at,
      end = start + t.len
    const g = ctx.createGain()
    g.gain.setValueAtTime(0, start)
    g.gain.linearRampToValueAtTime(t.peak, start + (t.rise ?? 0.005))
    g.gain.exponentialRampToValueAtTime(0.0005, end)
    let src: AudioScheduledSourceNode, freq: AudioParam, filter: BiquadFilterNode | undefined
    if (t.wave === 'noise') {
      const b = ctx.createBufferSource()
      b.buffer = o.noise
      b.loop = true
      filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.Q.value = t.q ?? 1
      b.connect(filter).connect(g)
      src = b
      freq = filter.frequency
    } else {
      const osc = ctx.createOscillator()
      osc.type = t.wave
      osc.connect(g)
      src = osc
      freq = osc.frequency
    }
    freq.setValueAtTime(t.f * pitch, start)
    if (t.to) freq.exponentialRampToValueAtTime(t.to * pitch, end)
    g.connect(out)
    live++
    src.onended = () => {
      live--
      src.disconnect()
      filter?.disconnect()
      g.disconnect()
    }
    src.start(start)
    src.stop(end + 0.02)
  }
}
const hidden = () => typeof document !== 'undefined' && document.hidden

/**
 * Subscribe a run's bus to sound effects for the local role, like `haptics`: cash taken (the runner's wallet grows
 * without a bribe), the start of a hit, this role's near miss, a bribe, help or a stop by a passer-by, the catch and
 * the 30 minute ending. `context` and `now` are injectable for tests. Listeners die with the bus.
 */
export function sfx(bus: Bus, role: Role, context: () => BaseAudioContext | undefined = audioContext, now = () => performance.now()) {
  const last: Partial<Record<Sfx, number>> = {}
  let wallet = -1,
    hit = false,
    ended = false,
    row = 0
  const fire = (name: Sfx, pitch = 1) => {
    const ctx = context()
    if (!ctx || ctx.state !== 'running' || !musicOn() || hidden()) return
    const t = now()
    const ending = !gap[name]
    if (t - (last[name] ?? -Infinity) < gap[name] || (live >= maxVoices && !ending)) return
    last[name] = t
    play(output(ctx), name, ctx.currentTime, pitch)
  }
  bus.on('bribe', () => fire(byRole.bribe[role]))
  bus.on('help', () => fire(byRole.help[role]))
  bus.on('stopped', () => fire(byRole.help[role]))
  bus.on('nearMiss', (who) => who === role && fire('whoosh'))
  bus.on('caught', () => {
    ended = true
    fire(byRole.caught[role])
  })
  // Only the 30 minute cap gives the runner the win; a recording that ends with the chaser's win sounds like a catch.
  bus.on('runEnded', (winner) => !ended && fire(winner === 'runner' ? byRole.escape[role] : byRole.caught[role]))
  bus.on('distanceChanged', (e) => {
    if (e.hit && !hit) fire('hit')
    hit = e.hit
    if (role === 'runner' && wallet >= 0 && e.wallet > wallet) {
      const t = now()
      row = t - (last.cash ?? -Infinity) < cashRow ? Math.min(row + cashStep, cashTop) : 0
      fire('cash', 2 ** (row / 12))
    }
    wallet = e.wallet
  })
}
