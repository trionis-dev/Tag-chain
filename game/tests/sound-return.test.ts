// Sound after a pause, a call, a locked screen and the switch, in any order (docs/sound/README.md), on a faked audio context.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const played: (string | undefined)[] = []
vi.mock('../src/audio/player', () => ({
  Player: class {
    play = async (piece?: { id: string }) => void played.push(piece?.id)
    preload = async () => true
  },
}))
/** An audio context as phones have it: it changes state a little later, and refuses to resume while `call` is on. */
class Context extends EventTarget {
  state: string = 'suspended'
  call = false
  sampleRate = 44100
  destination = {}
  constructor() {
    super()
    contexts.push(this)
  }
  become(state: string) {
    if (this.state === state) return
    this.state = state
    this.dispatchEvent(new Event('statechange'))
  }
  async resume() {
    await undefined
    if (this.call) throw Error('interrupted')
    this.become('running')
  }
  async suspend() {
    await undefined
    if (!this.call) this.become('suspended')
  }
  createBuffer = () => ({})
  createBufferSource = () => ({ connect() {}, start() {} })
}
let contexts: Context[]
let page: EventTarget & { hidden: boolean }
let win: EventTarget
beforeEach(() => {
  vi.useFakeTimers()
  vi.resetModules()
  contexts = []
  played.length = 0
  page = Object.assign(new EventTarget(), { hidden: false })
  win = new EventTarget()
  const kept = new Map<string, string>()
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) })
  vi.stubGlobal('document', page)
  vi.stubGlobal('window', Object.assign(win, { AudioContext: Context }))
  vi.stubGlobal('location', { search: '' })
  vi.stubGlobal('addEventListener', win.addEventListener.bind(win))
  vi.stubGlobal('removeEventListener', win.removeEventListener.bind(win))
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
const soon = async () => {
  await vi.dynamicImportSettled()
  await vi.advanceTimersByTimeAsync(1000)
}
const tap = async () => {
  win.dispatchEvent(new Event('pointerup'))
  await soon()
}
const look = async (hidden: boolean) => {
  page.hidden = hidden
  page.dispatchEvent(new Event('visibilitychange'))
  await soon()
}
/** A run under way; `sound`: whether the player had it on when it began. */
async function run(sound = true) {
  const audio = await import('../src/audio/control')
  if (!sound) audio.setMusic(false)
  await tap()
  audio.cue('chase')
  await soon()
  const state = () => contexts[0]?.state ?? 'none'
  expect(state()).toBe(sound ? 'running' : 'none')
  const pause = async (still: boolean) => {
    audio.hush(still)
    await soon()
  }
  const sounds = async (on: boolean) => {
    audio.setMusic(on)
    await soon()
  }
  return { audio, state, pause, sounds }
}

it('is quiet in a pause and back after it', async () => {
  const { state, pause } = await run()
  await pause(true)
  expect(state()).toBe('suspended')
  await tap()
  expect(state()).toBe('suspended')
  await pause(false)
  expect(state()).toBe('running')
  expect(contexts).toHaveLength(1)
})
it('stays quiet when the page comes back during a pause, and returns with the run', async () => {
  const { state, pause } = await run()
  await pause(true)
  await look(true)
  await look(false)
  await tap()
  expect(state()).toBe('suspended')
  await pause(false)
  expect(state()).toBe('running')
})
it('comes back after a locked screen, and stays off if it was off', async () => {
  const { state, sounds } = await run()
  await look(true)
  expect(state()).toBe('suspended')
  await look(false)
  expect(state()).toBe('running')
  await sounds(false)
  expect(state()).toBe('suspended')
  await look(true)
  await look(false)
  await tap()
  expect(state()).toBe('suspended')
})
it('starts nothing when switched off and on during a pause', async () => {
  const { state, pause, sounds } = await run()
  await pause(true)
  await sounds(false)
  await sounds(true)
  expect(state()).toBe('suspended')
  await pause(false)
  expect(state()).toBe('running')
  await pause(true)
  await sounds(false)
  await pause(false)
  expect(state()).toBe('suspended')
})
it('starts nothing when first switched on during a pause, and plays when the run goes on', async () => {
  const { state, pause, sounds } = await run(false)
  await pause(true)
  await sounds(true)
  expect(state()).toBe('suspended')
  await pause(false)
  expect(state()).toBe('running')
  expect(played.at(-1)).toBeTruthy()
})
it('follows the last of a quick pause and resume', async () => {
  const { audio, state } = await run()
  for (const still of [true, false, true, false]) audio.hush(still)
  await soon()
  expect(state()).toBe('running')
  for (const still of [false, true]) audio.hush(still)
  await soon()
  expect(state()).toBe('suspended')
})
it('comes back after a call that the page only learns of from the context', async () => {
  const { state } = await run()
  const ctx = contexts[0]
  ctx.call = true
  ctx.become('interrupted')
  await soon()
  expect(state()).toBe('interrupted')
  // The call is over: some phones say so by a change of state, others only let the next tap through.
  ctx.call = false
  ctx.become('suspended')
  await soon()
  expect(state()).toBe('running')
  ctx.call = true
  ctx.become('interrupted')
  await look(true)
  await look(false)
  ctx.call = false
  await tap()
  expect(state()).toBe('running')
})
it('stays quiet after a call during a pause until the run goes on', async () => {
  const { state, pause } = await run()
  const ctx = contexts[0]
  await pause(true)
  ctx.call = true
  ctx.become('interrupted')
  await look(true)
  ctx.call = false
  // The phone gives the sound back by itself.
  ctx.become('running')
  await look(false)
  expect(state()).toBe('suspended')
  await pause(false)
  expect(state()).toBe('running')
})
