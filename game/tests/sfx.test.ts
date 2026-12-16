// Sound effects: each run event plays its effect for the local role on a fake audio context, the sound switch and a
// hidden page silence them, a burst is rate limited, and every node started is stopped and disconnected.
import { afterEach, expect, it } from 'vitest'
import { setMusic } from '../src/audio/control'
import { byRole, effects, live, maxVoices, sfx, type Sfx } from '../src/audio/sfx'
import { Bus, type Role } from '../src/types'

/** A fake AudioContext that logs each started source with its starting frequency (a noise voice: its filter's). */
function fake() {
  const nodes: Node[] = []
  const started: { freq: number; node: Node }[] = []
  let buffers = 0
  class Param {
    value = 0
    first: number | undefined
    setValueAtTime(v: number) {
      this.first ??= v
      return this
    }
    linearRampToValueAtTime() {
      return this
    }
    exponentialRampToValueAtTime(v: number) {
      if (!(v > 0)) throw RangeError('exponential ramp to ' + v)
      return this
    }
  }
  class Node {
    to: Node[] = []
    connected = 0
    started = false
    stopped = false
    onended: (() => void) | null = null
    frequency = new Param()
    gain = new Param()
    Q = new Param()
    curve: Float32Array | null = null
    type = ''
    buffer: unknown = null
    loop = false
    constructor() {
      nodes.push(this)
    }
    connect(n: Node) {
      this.to.push(n)
      this.connected++
      return n
    }
    disconnect() {
      this.connected = 0
    }
    start() {
      this.started = true
      started.push({ freq: Math.round((this.buffer ? this.to[0].frequency : this.frequency).first!), node: this })
    }
    stop() {
      this.stopped = true
    }
  }
  const ctx = {
    state: 'running',
    currentTime: 1,
    sampleRate: 48000,
    destination: new Node(),
    createGain: () => new Node(),
    createOscillator: () => new Node(),
    createBufferSource: () => new Node(),
    createBiquadFilter: () => new Node(),
    createWaveShaper: () => new Node(),
    createBuffer: (_c: number, length: number) => (buffers++, { getChannelData: () => new Float32Array(length) }),
  }
  /** Starting frequencies of the sources started since the last call. */
  let seen = 0
  const fresh = () => started.slice(seen, (seen = started.length)).map((s) => s.freq)
  /** End every source, as the audio thread would after its stop time. */
  let ended = 0
  const finish = () => started.slice(ended, (ended = started.length)).forEach((s) => s.node.onended?.())
  return { ctx: ctx as unknown as BaseAudioContext, raw: ctx, nodes, started, fresh, finish, buffers: () => buffers }
}
const sig = (name: Sfx, pitch = 1) => effects[name].map((t) => Math.round(t.f * pitch))
const tick = (bus: Bus, wallet: number, hit = false) =>
  bus.emit('distanceChanged', { gap: 5, previous: 5, metres: 1, wallet, price: 1000, taken: 0, hit, tick: 1 })
function run(role: Role) {
  const f = fake()
  const bus = new Bus()
  const clock = { t: 0 }
  sfx(bus, role, () => f.ctx, () => clock.t)
  return { ...f, bus, clock }
}
let cleanup: (() => void) | undefined
afterEach(() => {
  cleanup?.()
  cleanup = undefined
  setMusic(true)
  delete (globalThis as { document?: unknown }).document
})

it('plays each run event for the runner, cash rising in a row', () => {
  const r = run('runner')
  cleanup = r.finish
  tick(r.bus, 0)
  expect(r.fresh()).toEqual([])
  r.clock.t = 100
  tick(r.bus, 100)
  expect(r.fresh()).toEqual(sig('cash'))
  r.clock.t = 300
  tick(r.bus, 200)
  expect(r.fresh()).toEqual(sig('cash', 2 ** (1 / 12)))
  r.clock.t = 3000
  tick(r.bus, 300)
  expect(r.fresh()).toEqual(sig('cash'))
  // A near miss of the other role is silent; this role's is a whoosh. A hit sounds once at its start.
  r.bus.emit('nearMiss', 'chaser')
  expect(r.fresh()).toEqual([])
  r.bus.emit('nearMiss', 'runner')
  expect(r.fresh()).toEqual(sig('whoosh'))
  tick(r.bus, 300, true)
  tick(r.bus, 300, true)
  expect(r.fresh()).toEqual(sig('hit'))
  r.clock.t = 4000
  r.bus.emit('bribe', 1000)
  tick(r.bus, 0)
  expect(r.fresh()).toEqual(sig('pay'))
  r.finish()
  r.bus.emit('help', true)
  expect(r.fresh()).toEqual(sig('help'))
  r.clock.t = 5000
  r.bus.emit('stopped', false)
  expect(r.fresh()).toEqual(sig('help'))
  r.bus.emit('caught', undefined)
  r.bus.emit('runEnded', 'chaser')
  expect(r.fresh()).toEqual(sig('lose'))
})

it('reads the same events as the chaser: a bribe is a win, help is a block, the catch rises', () => {
  const r = run('chaser')
  cleanup = r.finish
  tick(r.bus, 0)
  tick(r.bus, 1000)
  expect(r.fresh()).toEqual([])
  r.bus.emit('bribe', 1000)
  expect(r.fresh()).toEqual(sig('take'))
  r.bus.emit('help', false)
  expect(r.fresh()).toEqual(sig('blocked'))
  r.bus.emit('caught', undefined)
  expect(r.fresh()).toEqual(sig('win'))
  expect(byRole.bribe.runner).not.toBe(byRole.bribe.chaser)
})

it('ends a 30 minute run with the fanfare for the runner and the loss for the chaser', () => {
  for (const role of ['runner', 'chaser'] as const) {
    const r = run(role)
    r.bus.emit('runEnded', 'runner')
    expect(r.fresh()).toEqual(sig(byRole.escape[role]))
    r.finish()
  }
  expect(sig('fanfare')).not.toEqual(sig('lose'))
})

it('is silent while sound is off, the page is hidden or the context is suspended', () => {
  const r = run('runner')
  cleanup = r.finish
  setMusic(false)
  r.bus.emit('caught', undefined)
  expect(r.fresh()).toEqual([])
  setMusic(true)
  ;(globalThis as { document?: unknown }).document = { hidden: true }
  r.bus.emit('runEnded', 'runner')
  expect(r.fresh()).toEqual([])
  ;(globalThis as { document?: unknown }).document = { hidden: false }
  r.raw.state = 'suspended'
  r.bus.emit('bribe', 1000)
  expect(r.fresh()).toEqual([])
  r.raw.state = 'running'
  r.bus.emit('bribe', 1000)
  expect(r.fresh()).toEqual(sig('pay'))
})

it('rate limits a burst of events and caps the voices sounding at once', () => {
  const r = run('runner')
  cleanup = r.finish
  tick(r.bus, 0)
  // Five bundles and five hit flickers within 40 ms: one cash, one hit.
  for (let i = 1; i <= 5; i++) {
    r.clock.t = i * 8
    tick(r.bus, i * 100, i % 2 === 1)
  }
  expect(r.fresh()).toEqual([...sig('hit'), ...sig('cash')])
  // Spread out, without the audio thread ending any voice: the cap holds the count.
  for (let i = 1; i <= 40; i++) {
    r.clock.t = 1000 + i * 400
    tick(r.bus, 1000 + i * 100, i % 2 === 1)
  }
  // A new effect is refused once maxVoices sound; the last one let in may add up to three voices (the bribe).
  expect(live).toBeGreaterThanOrEqual(maxVoices)
  expect(live).toBeLessThan(maxVoices + 3)
  // An ending still plays over a full set of voices.
  r.fresh()
  r.bus.emit('caught', undefined)
  expect(r.fresh()).toEqual(sig('lose'))
})

it('stops and disconnects every node it starts and makes the noise buffer once', () => {
  const r = run('runner')
  tick(r.bus, 0)
  for (const [i, name] of (['nearMiss', 'bribe', 'help', 'stopped'] as const).entries()) {
    r.clock.t = (i + 1) * 1000
    if (name === 'nearMiss') r.bus.emit(name, 'runner')
    else if (name === 'bribe') r.bus.emit(name, 1000)
    else r.bus.emit(name, true)
  }
  r.clock.t = 9000
  tick(r.bus, 100, true)
  r.bus.emit('caught', undefined)
  expect(r.started.length).toBe(['whoosh', 'pay', 'help', 'help', 'hit', 'cash', 'lose'].reduce((n, e) => n + effects[e as Sfx].length, 0))
  expect(r.buffers()).toBe(1)
  expect(r.started.every((s) => s.node.stopped)).toBe(true)
  r.finish()
  expect(live).toBe(0)
  // Every per-effect node is disconnected; only the shared limiter stays connected to the destination.
  const limiter = r.nodes.filter((n) => n.curve)
  expect(limiter.length).toBe(1)
  expect(r.nodes.filter((n) => n !== limiter[0] && n.connected > 0)).toEqual([])
})

