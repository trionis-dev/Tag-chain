// Result card: a canvas picture of this run, kept on the device. No player name, no network. A lazy chunk of the
// result screen.
import { clock } from './feedback'
import type { Lang } from './strings'
import { duelWords } from './duel-strings'
import { goalStrings } from './goal-strings'
import type { Verdict } from './challenge'
import type { Role } from './types'
/** Kept here for the card's callers; the HUD takes it from feedback.ts. */
export { bestCombo } from './feedback'

/** What the card may say. There is no name field: a card never identifies a player. */
export interface CardFacts {
  role: Role
  lang: Lang
  /** Whole metres come from this; the card floors it. */
  metres: number
  ticks: number
  hz: number
  bribes: number
  /** Highest close-call combo of the run (0 when the set has none). */
  combo: number
  /** Chain depth of the saved recording. */
  depth: number
  /** Daily-run streak after this run. Absent: this was not a daily run, and the row is left off. */
  streak?: number
  /** A finished duel: the target and how it went. Absent: a solo run. */
  duel?: Verdict & { goal: number }
  /** The runner stayed free to the end: 30 minutes. */
  free?: boolean
  /** The run has a challenge link, so the card dares the reader to beat it. */
  dare?: boolean
  /** The link lets the reader chase this very run. */
  chase?: boolean
}
/** One labelled line of the card. */
export interface CardRow {
  label: string
  value: string
}
/** Everything the card writes. */
export interface CardText {
  title: string
  role: string
  metres: string
  rows: CardRow[]
  /** The outcome banner: of a duel, or of a runner nobody caught. */
  verdict?: string
  /** With a challenge link: the call to beat this run. */
  dare?: string
}
/** Painted size. Fixed, so a share preview is the same on every phone. */
export const cardPx = { w: 720, h: 960 }
/** File name of the PNG. It carries no player name. */
export const cardFileName = 'tag-chain-result.png'
const whole = (n: number) => Math.max(0, Math.floor(n))
/** The call to beat a run of this many metres: the card's last line and the shared message. */
export function dareText(lang: Lang, role: Role, metres: number, chase = false) {
  const s = duelWords(lang)
  return (chase ? s.beatCatch : role === 'runner' ? s.beatRunner : s.beatChaser).replace('{n}', String(whole(metres)))
}

/** Lines of the card, in paint order. Pure: the same facts always give the same rows. */
export function cardRows(f: CardFacts): CardText {
  const s = duelWords(f.lang)
  const rows: CardRow[] = [
    { label: s.time, value: clock(f.ticks, f.hz) },
    { label: f.role === 'runner' ? s.bribesPaid : s.bribesTaken, value: String(whole(f.bribes)) },
    { label: s.cardCombo, value: String(whole(f.combo)) },
  ]
  if (f.streak !== undefined) rows.push({ label: s.cardStreak, value: s.dailyStreak.replace('{n}', String(whole(f.streak))) })
  if (f.duel) rows.push({ label: s.cardGoal, value: f.duel.goal + ' ' + s.m })
  rows.push({ label: s.cardChain.replace('{n}', String(whole(f.depth))), value: '' })
  const text: CardText = {
    title: s.first + ' ' + s.second,
    role: f.role === 'runner' ? s.runnerRole : s.chaserRole,
    metres: whole(f.metres) + ' ' + s.m,
    rows,
  }
  if (f.duel) {
    const { outcome, margin } = f.duel
    const line = outcome === 'draw' ? s.duelDraw : outcome === 'win' ? s.duelWin : f.role === 'runner' ? s.cardLoss : s.cardLate
    text.verdict = line.replace('{n}', String(Math.abs(margin)))
  }
  if (f.free && !f.duel) text.verdict = goalStrings[f.lang].card
  if (f.dare) text.dare = dareText(f.lang, f.role, f.metres, f.chase)
  return text
}

/** The few drawing calls the card uses. A real canvas context satisfies this; a pen without the optional ones still
 * gets every word and a plain layout (tests, old browsers). */
export interface Pen {
  fillStyle: string | CanvasGradient | CanvasPattern
  font: string
  textAlign: CanvasTextAlign
  textBaseline: CanvasTextBaseline
  fillRect(x: number, y: number, w: number, h: number): void
  fillText(text: string, x: number, y: number): void
  beginPath?(): void
  moveTo?(x: number, y: number): void
  lineTo?(x: number, y: number): void
  fill?(): void
  measureText?(text: string): { width: number }
  createLinearGradient?(x0: number, y0: number, x1: number, y1: number): CanvasGradient
  drawImage?(image: CanvasImageSource, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number): void
}
/** The last picture of the run, with its size. */
export interface Snapshot {
  image: CanvasImageSource
  width: number
  height: number
}
const navy = '#101f42',
  yellow = '#ffdc2f',
  blue = '#2362ed',
  red = '#ff4553',
  green = '#22c55e',
  pale = '#d0ddff'
/** Height of the picture area at the top. */
const scene = 560

/** Fill a four-sided shape; without paths, the box around it. */
function slab(pen: Pen, color: string, p: [number, number][]) {
  pen.fillStyle = color
  if (pen.beginPath && pen.moveTo && pen.lineTo && pen.fill) {
    pen.beginPath()
    pen.moveTo(...p[0])
    for (const q of p.slice(1)) pen.lineTo(...q)
    pen.fill()
    return
  }
  const xs = p.map((q) => q[0]),
    ys = p.map((q) => q[1])
  const x = Math.min(...xs),
    y = Math.min(...ys)
  pen.fillRect(x, y, Math.max(...xs) - x, Math.max(...ys) - y)
}
/** Largest font size up to `size` at which the text fits `room` pixels. */
export function fit(pen: Pen, text: string, size: number, room: number, style = 'italic 900') {
  pen.font = `${style} ${size}px Arial, sans-serif`
  const wide = pen.measureText ? pen.measureText(text).width : text.length * size * 0.6
  const out = wide > room ? Math.floor((size * room) / wide) : size
  pen.font = `${style} ${out}px Arial, sans-serif`
  return out
}
/** The run's last picture, cropped to fill the top and faded into the card; without one, streaks of speed. */
function backdrop(pen: Pen, shot?: Snapshot) {
  const { w } = cardPx
  const usable = shot && shot.width > 0 && shot.height > 0 && pen.drawImage && pen.createLinearGradient
  if (usable) {
    // A picture taken on its side shows the runner small: take a closer part of it.
    const k = Math.max(w / shot.width, scene / shot.height) * (shot.width > shot.height ? 1.6 : 1)
    const sw = w / k,
      sh = scene / k
    // Phones are tall: keep the middle of the picture, a little low, where the runner is.
    pen.drawImage!(shot.image, (shot.width - sw) / 2, (shot.height - sh) * 0.56, sw, sh, 0, 0, w, scene)
    const shade = pen.createLinearGradient!(0, 0, 0, scene)
    shade.addColorStop(0, '#101f4280')
    shade.addColorStop(0.35, '#101f4200')
    shade.addColorStop(0.6, '#101f4240')
    shade.addColorStop(1, navy)
    pen.fillStyle = shade
    pen.fillRect(0, 0, w, scene)
    return
  }
  slab(pen, '#17306b', [[0, 150], [w, 60], [w, 470], [0, 560]])
  const streaks: [number, number, number, string][] = [[0, 178, 300, blue], [470, 150, 250, blue], [90, 250, 180, '#3f7bff'], [560, 268, 160, yellow], [0, 452, 210, yellow], [400, 470, 320, blue]]
  for (const [x, y, long, color] of streaks) slab(pen, color, [[x + 8, y], [x + long, y - long / 8], [x + long - 8, y - long / 8 + 10], [x, y + 10]])
}
/** Paint the card. Every string comes from `cardRows`; nothing else is written. */
export function paintCard(pen: Pen, f: CardFacts, shot?: Snapshot) {
  const { w, h } = cardPx
  const card = cardRows(f)
  const mid = w / 2
  const write = (text: string, x: number, y: number, size: number, room: number, color: string, edge = false) => {
    fit(pen, text, size, room)
    if (edge && pen.drawImage) {
      // A solid drop edge, as on the game's own headings: readable on any picture.
      pen.fillStyle = navy
      const d = Math.max(3, Math.round(size / 22))
      for (const [dx, dy] of [[-d, 0], [d, 0], [0, -d], [0, d], [0, d * 2]]) pen.fillText(text, x + dx, y + dy)
    }
    pen.fillStyle = color
    pen.fillText(text, x, y)
  }
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.fillStyle = navy
  pen.fillRect(0, 0, w, h)
  backdrop(pen, shot)
  slab(pen, yellow, [[0, 0], [w, 0], [w, 92], [0, 122]])
  write(card.title, mid, 54, 66, w - 60, navy)
  slab(pen, f.role === 'runner' ? blue : red, [[0, 152], [252, 140], [240, 202], [0, 210]])
  write(card.role, 122, 177, 38, 204, '#ffffff')
  write(card.metres, mid, 418, 176, w - 48, '#ffffff', true)
  // Figures in one line of tiles; the last row (the chain) has no value and closes the card.
  const tiles = card.rows.filter((r) => r.value)
  const gap = 12,
    tw = Math.floor((w - 48 - gap * (tiles.length - 1)) / tiles.length)
  const top = 604
  tiles.forEach((row, i) => {
    const x = 24 + i * (tw + gap),
      cx = Math.round(x + tw / 2)
    pen.fillStyle = '#1b3270'
    pen.fillRect(x, top, tw, 116)
    pen.fillStyle = blue
    pen.fillRect(x, top, tw, 6)
    write(row.label, cx, top + 88, 22, tw - 16, pale)
    write(row.value, cx, top + 44, 46, tw - 16, '#ffffff')
  })
  for (const row of card.rows) if (!row.value) write(row.label, mid, 930, 24, w - 60, pale)
  if (card.verdict) {
    const win = !f.duel || f.duel.outcome === 'win',
      draw = f.duel?.outcome === 'draw'
    slab(pen, win ? green : draw ? '#ffffff' : red, [[36, 506], [w - 24, 494], [w - 36, 570], [24, 582]])
    write(card.verdict, mid, 540, 46, w - 110, win || draw ? navy : '#ffffff')
  }
  if (card.dare) {
    slab(pen, yellow, [[24, 760], [w - 12, 744], [w - 24, 886], [12, 902]])
    write(card.dare, mid, 824, 74, w - 90, navy)
  }
}

/** A canvas that can encode a PNG. The page canvas does; tests pass a stub. */
export interface PngCanvas {
  width: number
  height: number
  getContext(kind: '2d'): Pen | null
  toBlob(cb: (blob: Blob | null) => void, type: string): void
}
/** Draw the card and encode it as a PNG file. Rejects when the canvas cannot encode a PNG. */
export function cardFile(canvas: PngCanvas, f: CardFacts, name = cardFileName, shot?: Snapshot): Promise<File> {
  canvas.width = cardPx.w
  canvas.height = cardPx.h
  const pen = canvas.getContext('2d')
  if (!pen) return Promise.reject(new Error('card'))
  paintCard(pen, f, shot)
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob || blob.type !== 'image/png') reject(new Error('png'))
      else resolve(new File([blob], name, { type: 'image/png' }))
    }, 'image/png')
  })
}

/** The device share sheet, when the page has one. Tests pass a stub. */
export interface ShareHost {
  share?: (data: { files: File[]; title: string; text: string }) => Promise<void>
  canShare?: (data: { files: File[] }) => boolean
}
/**
 * Hand the PNG to the device share sheet when it accepts files, otherwise hand it to `save` (a download).
 * A cancelled share sheet stays a share: the player chose not to, so nothing is also downloaded.
 * Any other share failure falls back to the download. Nothing is uploaded by this function.
 */
export async function offerCard(file: File, host: ShareHost, save: (file: File) => void, title: string): Promise<'share' | 'download'> {
  const files = [file]
  if (host.share && host.canShare?.({ files })) {
    try {
      await host.share({ files, title, text: title })
      return 'share'
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return 'share'
    }
  }
  save(file)
  return 'download'
}
/** Download fallback: a local object URL, clicked, then forgotten. No request leaves the device. */
export function downloadCard(file: File, click: (a: HTMLAnchorElement) => void = (a) => a.click()) {
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  click(a)
  URL.revokeObjectURL(url)
}
/** Decode the run's last picture (an image URL made on this device). Undefined when there is none or it cannot be read. */
export async function snapshot(url: string): Promise<Snapshot | undefined> {
  if (!url) return undefined
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    return { image, width: image.naturalWidth, height: image.naturalHeight }
  } catch {
    return undefined
  }
}
