// Result card (S13): a canvas picture of this run, kept on the device. No player name, no network.
import { clock } from './feedback'
import { strings, type Lang } from './strings'
import type { Role } from './types'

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
}
/** One labelled line of the card. */
export interface CardRow {
  label: string
  value: string
}
/** Painted size. Fixed, so a share preview is the same on every phone. */
export const cardPx = { w: 720, h: 960 }
/** File name of the PNG. It carries no player name. */
export const cardFileName = 'tag-chain-result.png'

/** Lines of the card, in paint order. Pure: the same facts always give the same rows. */
export function cardRows(f: CardFacts): { title: string; role: string; metres: string; rows: CardRow[] } {
  const s = strings[f.lang]
  const rows: CardRow[] = [
    { label: s.time, value: clock(f.ticks, f.hz) },
    { label: f.role === 'runner' ? s.bribesPaid : s.bribesTaken, value: String(Math.max(0, Math.floor(f.bribes))) },
    { label: s.cardCombo, value: String(Math.max(0, Math.floor(f.combo))) },
  ]
  if (f.streak !== undefined) rows.push({ label: s.cardStreak, value: s.dailyStreak.replace('{n}', String(Math.max(0, Math.floor(f.streak)))) })
  rows.push({ label: s.cardChain.replace('{n}', String(Math.max(0, Math.floor(f.depth)))), value: '' })
  return {
    title: s.first + ' ' + s.second,
    role: f.role === 'runner' ? s.runnerRole : s.chaserRole,
    metres: Math.max(0, Math.floor(f.metres)) + ' ' + s.m,
    rows,
  }
}
/** Highest combo seen so far. A missing reading (sets without a combo) leaves the best alone. */
export function bestCombo(best: number, next: number | undefined) {
  return next === undefined ? best : Math.max(best, next)
}

/** The few drawing calls the card uses. A real canvas context satisfies this; tests pass a recorder. */
export interface Pen {
  fillStyle: string | CanvasGradient | CanvasPattern
  font: string
  textAlign: CanvasTextAlign
  textBaseline: CanvasTextBaseline
  fillRect(x: number, y: number, w: number, h: number): void
  fillText(text: string, x: number, y: number): void
}
/** Paint the card. Every string comes from `cardRows`; nothing else is written. */
export function paintCard(pen: Pen, f: CardFacts) {
  const { w, h } = cardPx
  const card = cardRows(f)
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.fillStyle = '#101f42'
  pen.fillRect(0, 0, w, h)
  pen.fillStyle = '#ffdc2f'
  pen.fillRect(0, 0, w, 18)
  pen.fillRect(0, h - 18, w, 18)
  pen.font = '700 64px Arial, sans-serif'
  pen.fillStyle = '#ffdc2f'
  pen.fillText(card.title, w / 2, 110)
  pen.font = '700 36px Arial, sans-serif'
  pen.fillStyle = '#ffffff'
  pen.fillText(card.role, w / 2, 190)
  pen.font = '700 92px Arial, sans-serif'
  pen.fillText(card.metres, w / 2, 320)
  pen.font = '700 32px Arial, sans-serif'
  card.rows.forEach((row, i) => {
    const y = 460 + i * 78
    pen.fillStyle = '#d0ddff'
    pen.fillText(row.value ? row.label : row.label, w / 2, row.value ? y : y + 8)
    if (row.value) {
      pen.fillStyle = '#ffffff'
      pen.fillText(row.value, w / 2, y + 40)
    }
  })
}

/** A canvas that can encode a PNG. The page canvas does; tests pass a stub. */
export interface PngCanvas {
  width: number
  height: number
  getContext(kind: '2d'): Pen | null
  toBlob(cb: (blob: Blob | null) => void, type: string): void
}
/** Draw the card and encode it as a PNG file. Rejects when the canvas cannot encode a PNG. */
export function cardFile(canvas: PngCanvas, f: CardFacts, name = cardFileName): Promise<File> {
  canvas.width = cardPx.w
  canvas.height = cardPx.h
  const pen = canvas.getContext('2d')
  if (!pen) return Promise.reject(new Error('card'))
  paintCard(pen, f)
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
