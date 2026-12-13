// Lazy music chunk: fetches a piece's MIDI file once, parses it and hands it to the synth.
import { parse, type Song } from './midi'
import { Synth } from './synth'
import type { Piece } from '../registry'

export class Player {
  readonly synth: Synth
  private songs = new Map<string, Promise<Song | null>>()
  private target = ''
  constructor(ctx: AudioContext) {
    this.synth = new Synth(ctx)
  }
  private load(piece: Piece) {
    let song = this.songs.get(piece.id)
    if (!song) {
      song = fetch(piece.file)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(Error(String(r.status)))))
        .then((data) => {
          const parsed = parse(new Uint8Array(data))
          if (parsed.ok) return parsed.song
          console.warn('Music file unreadable', piece.id, parsed.error)
          return null
        })
        .catch((error) => {
          console.warn('Music file unavailable', piece.id, error)
          // Try again on the next cue.
          this.songs.delete(piece.id)
          return null
        })
      this.songs.set(piece.id, song)
    }
    return song
  }
  /** Fade to `piece` (undefined: silence). A piece that fails to load leaves silence, never an error. */
  async play(piece: Piece | undefined) {
    this.target = piece?.id ?? ''
    if (!piece) return this.synth.play('', null)
    const song = await this.load(piece)
    if (this.target === piece.id) this.synth.play(piece.id, song)
  }
}
