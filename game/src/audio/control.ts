// Music switch and cues. This small part is on the first-frame path; the parser and synth are a lazy chunk opened
// only after the first tap (autoplay policy). Music never reads or writes simulation state.
import { content } from '../content'
import type { MusicUse, Piece } from '../registry'

/** Storage key of the music setting ('off' or anything else for on). */
export const musicKey = 'tag-chain.music'
/** Read the persisted setting. Music is on unless the player switched it off. */
export function readMusic(storage: Pick<Storage, 'getItem'> | undefined) {
  try {
    return storage?.getItem(musicKey) !== 'off'
  } catch {
    return true
  }
}
/** Rotation counter per use: with several pieces for one use, each cue takes the next. */
const turns: Partial<Record<MusicUse, number>> = {}
/** The piece to play for a use, in registration order, rotating across cues. */
export function pick(pieces: Piece[], use: MusicUse, turn = 0): Piece | undefined {
  const fit = pieces.filter((p) => p.uses.includes(use))
  return fit.length ? fit[turn % fit.length] : undefined
}

type Player = import('./player').Player
let on = readMusic(globalThis.localStorage)
let ctx: AudioContext | undefined
let player: Promise<Player> | undefined
let wanted: MusicUse = 'menu'
let piece: Piece | undefined
/** The run is paused: no sound until it goes on. */
let hushed = false
const gestures = ['pointerup', 'touchend', 'keydown', 'click'] as const

/** Whether there should be sound now: switched on, no pause, and the page in sight. */
const live = () => on && !hushed && !document.hidden
/**
 * Bring the audio context in line with that. Asked again whenever something may have changed, and never trusted to have
 * worked: a phone refuses to resume during a call, and tells so only by the state it leaves. Switched off, the context
 * runs on until the music has faded (`apply`).
 */
function settle() {
  if (!ctx) return
  if (live()) void ctx.resume().catch(() => {})
  else if (hushed || document.hidden) void ctx.suspend().catch(() => {})
}
/** The context changed by itself or a gesture came: act only if it is not as it should be. */
function check() {
  if (ctx && live() !== (ctx.state === 'running')) settle()
}
/** True when sound (music and effects) is switched on. */
export function musicOn() {
  return on
}
/** The one audio context, once a tap has opened it with sound on (the effects in sfx.ts share it). */
export function audioContext() {
  return ctx
}
/** Switch music on or off and remember the choice. Called from a tap, so it may also unlock audio. */
export function setMusic(next: boolean) {
  on = next
  try {
    localStorage.setItem(musicKey, on ? 'on' : 'off')
  } catch {}
  if (on) unlock()
  apply()
}
/** Silence everything while a run is paused, whatever the setting; `false` brings the sound back if it is on. */
export function hush(still: boolean) {
  hushed = still
  settle()
}
/** Flip the setting (the sound button on the run screen) and return the new state. Same key as the menu switch. */
export function toggleMusic() {
  setMusic(!on)
  return on
}
/** Ask for the music of a screen: chase during a run, calm on the menu and result screens. */
export function cue(use: MusicUse) {
  if (use !== wanted || !piece) {
    wanted = use
    const turn = turns[use] ?? 0
    turns[use] = turn + 1
    piece = pick(content.music.all(), use, turn)
  }
  apply()
}
/**
 * Loading screen: fetch and parse the piece the next `cue(use)` will play, so the run starts with its music ready.
 * Resolves false (skipped, never an error) when music is off, audio is not unlocked yet or the file fails.
 */
export async function prepareMusic(use: MusicUse) {
  if (!on || !player) return false
  const next = use === wanted && piece ? piece : pick(content.music.all(), use, turns[use] ?? 0)
  if (!next) return false
  return (await player).preload(next)
}
function apply() {
  if (!ctx || !player) return
  const c = ctx
  if (c.state !== 'running') settle()
  void player
    .then((p) => p.play(on ? piece : undefined))
    .then(() => {
      // Switched off: let the fade finish, then stop the audio thread to save battery.
      if (!on) setTimeout(() => !on && void c.suspend().catch(() => {}), 700)
    })
    .catch((error) => console.warn('Music unavailable', error))
}
/** Create the one AudioContext inside a user gesture, then load the player chunk. */
function unlock() {
  if (!on || ctx || typeof window === 'undefined') return
  const Context = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Context) return
  try {
    ctx = new Context({ latencyHint: 'playback' })
  } catch {
    return
  }
  // Resumed inside the gesture even during a pause, which is what unlocks it on iOS; `settle` stops it again below.
  void ctx.resume().catch(() => {})
  // A one-sample silent buffer started inside the gesture unlocks output on older iOS.
  const silent = ctx.createBufferSource()
  silent.buffer = ctx.createBuffer(1, 1, 22050)
  silent.connect(ctx.destination)
  silent.start()
  const c = ctx
  player = import('./player').then((m) => {
    const p = new m.Player(c)
    if (new URLSearchParams(location.search).has('debug')) Object.assign(globalThis, { tagChainMusic: { ctx: c, synth: p.synth } })
    return p
  })
  // Retry once in a later frame: some engines leave the context suspended until the gesture has finished.
  ctx.addEventListener('statechange', () => c.state === 'running' && apply(), { once: true })
  // A call takes the sound away and gives it back without a word to the page: only the state tells.
  ctx.addEventListener('statechange', check)
  if (!live()) settle()
  apply()
}
if (typeof window !== 'undefined') {
  // The first gesture opens the context; a later one brings back what the phone did not give back by itself.
  const gesture = () => (ctx ? check() : unlock())
  for (const g of gestures) addEventListener(g, gesture, { capture: true, passive: true })
  document.addEventListener('visibilitychange', settle)
  for (const back of ['focus', 'pageshow']) addEventListener(back, check)
}
