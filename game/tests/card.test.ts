// Result card: the picture is built from the run's numbers only. It has no player name, and it is shared
// as a file or downloaded. Nothing here opens a network request.
import { afterEach, expect, it, vi } from 'vitest'
import { bestCombo, cardFile, cardFileName, cardPx, cardRows, downloadCard, offerCard, paintCard, snapshot, type CardFacts, type Pen } from '../src/card'
import { strings } from '../src/strings'

const facts = (over: Partial<CardFacts> = {}): CardFacts => ({
  role: 'runner',
  lang: 'en',
  metres: 1280.9,
  ticks: 125 * 60,
  hz: 60,
  bribes: 2,
  combo: 4,
  depth: 7,
  ...over,
})

const textOf = (f: CardFacts) => {
  const card = cardRows(f)
  return [card.title, card.role, card.metres, ...card.rows.flatMap((r) => [r.label, r.value])].join('\n')
}

it('prints role, time, metres, bribes, combo and chain depth, and a streak only for a daily run', () => {
  const card = cardRows(facts())
  expect(card.title).toBe('TAG CHAIN')
  expect(card.role).toBe(strings.en.runnerRole)
  expect(card.metres).toBe('1280 m')
  expect(card.rows.map((r) => r.label)).toEqual(['Time', 'Bribes paid', 'Best combo', 'Chain depth 7'])
  expect(card.rows.map((r) => r.value)).toEqual(['2:05', '2', '4', ''])
  const daily = cardRows(facts({ streak: 3, role: 'chaser', lang: 'uk', bribes: 1 }))
  expect(daily.role).toBe(strings.uk.chaserRole)
  expect(daily.rows.map((r) => [r.label, r.value])).toEqual([
    ['Час', '2:05'],
    ['Хабарів отримано', '1'],
    ['Найкраще комбо', '4'],
    ['Серія', 'серія 3'],
    ['Ланцюг: 7', ''],
  ])
  // The same facts always paint the same rows.
  expect(cardRows(facts())).toEqual(card)
})

it('never carries a player name: the facts have no name, and the painted text is only the rows', () => {
  const f = facts()
  expect(Object.keys(f).sort()).toEqual(['bribes', 'combo', 'depth', 'hz', 'lang', 'metres', 'role', 'ticks'])
  const painted = textOf(f)
  expect(painted).not.toMatch(/@|player|name|email/i)
  expect(cardFileName).toBe('tag-chain-result.png')
  expect(cardFileName).not.toMatch(/@/)
})

class Rec implements Pen {
  fillStyle = ''
  font = ''
  textAlign: CanvasTextAlign = 'left'
  textBaseline: CanvasTextBaseline = 'alphabetic'
  ops: string[] = []
  fillRect(x: number, y: number, w: number, h: number) {
    this.ops.push(`rect ${x} ${y} ${w} ${h} ${this.fillStyle}`)
  }
  fillText(text: string, x: number, y: number) {
    this.ops.push(`text ${text} ${x} ${y}`)
  }
}

it('paints only the card rows, on the fixed canvas', () => {
  const pen = new Rec()
  const f = facts({ streak: 2 })
  paintCard(pen, f)
  const written = pen.ops.filter((op) => op.startsWith('text ')).map((op) => op.slice(5).replace(/ \d+ \d+$/, ''))
  expect(written).toEqual(textOf(f).split('\n').filter(Boolean))
  expect(pen.ops[0]).toBe(`rect 0 0 ${cardPx.w} ${cardPx.h} #101f42`)
})

const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0])
const canvas = () => {
  const pen = new Rec()
  return {
    pen,
    width: 0,
    height: 0,
    getContext: () => pen,
    toBlob(cb: (b: Blob | null) => void, type: string) {
      cb(type === 'image/png' ? new Blob([png], { type }) : null)
    },
  }
}

it('encodes a PNG file under the fixed name', async () => {
  const file = await cardFile(canvas(), facts())
  expect(file.type).toBe('image/png')
  expect(file.name).toBe(cardFileName)
  expect(new Uint8Array(await file.arrayBuffer()).slice(0, 8)).toEqual(png.slice(0, 8))
  await expect(cardFile({ ...canvas(), getContext: () => null }, facts())).rejects.toThrow('card')
})

it('shares the file when the device accepts files, and downloads otherwise', async () => {
  const file = new File([png], cardFileName, { type: 'image/png' })
  const saved: File[] = []
  const save = (f: File) => saved.push(f)
  const shared: File[] = []
  expect(await offerCard(file, {}, save, 'TAG CHAIN')).toBe('download')
  expect(saved).toEqual([file])
  expect(
    await offerCard(
      file,
      {
        canShare: (d) => d.files.length === 1,
        share: async (d) => {
          shared.push(...d.files)
        },
      },
      save,
      'TAG CHAIN',
    ),
  ).toBe('share')
  expect(shared).toEqual([file])
  expect(saved).toEqual([file])
  // A cancelled sheet is not also a download.
  expect(
    await offerCard(
      file,
      {
        canShare: () => true,
        share: () => Promise.reject(Object.assign(new Error('cancel'), { name: 'AbortError' })),
      },
      save,
      'TAG CHAIN',
    ),
  ).toBe('share')
  expect(saved).toEqual([file])
  // Any other share failure falls back to the download.
  expect(
    await offerCard(file, { canShare: () => true, share: () => Promise.reject(new Error('no')) }, save, 'TAG CHAIN'),
  ).toBe('download')
  expect(saved).toEqual([file, file])
})

it('keeps the best combo and ignores a missing reading', () => {
  expect(bestCombo(0, 1)).toBe(1)
  expect(bestCombo(3, 2)).toBe(3)
  expect(bestCombo(3, undefined)).toBe(3)
  expect(bestCombo(1, 0)).toBe(1)
})

/** A pen with everything a browser canvas has: records shapes, pictures and the size of every text. */
class Full extends Rec {
  texts: { text: string; x: number; y: number; size: number; color: string }[] = []
  pictures: number[][] = []
  corners: [number, number][] = []
  override fillText(text: string, x: number, y: number) {
    super.fillText(text, x, y)
    this.texts.push({ text, x, y, size: Number(/ (\d+)px/.exec(this.font)![1]), color: this.fillStyle })
  }
  beginPath() {}
  fill() {}
  moveTo(x: number, y: number) {
    this.corners.push([x, y])
  }
  lineTo(x: number, y: number) {
    this.corners.push([x, y])
  }
  measureText = (text: string) => ({ width: text.length * Number(/ (\d+)px/.exec(this.font)![1]) * 0.62 })
  createLinearGradient = () => ({ addColorStop() {} }) as unknown as CanvasGradient
  drawImage(_: CanvasImageSource, ...box: number[]) {
    this.pictures.push(box)
  }
}
const duel = (outcome: 'win' | 'loss' | 'draw', margin: number) => ({ outcome, margin, goal: 1268 })

it('adds the target, the outcome and the dare of a duel, in both roles and languages', () => {
  const win = cardRows(facts({ duel: duel('win', 12), dare: true }))
  expect(win.rows.map((r) => [r.label, r.value])).toContainEqual(['Challenge target', '1268 m'])
  expect(win.verdict).toBe('Beat the challenge by +12 m')
  expect(win.dare).toBe('Beat my 1280 m')
  expect(cardRows(facts({ duel: duel('loss', -12) })).verdict).toBe('12 m short')
  expect(cardRows(facts({ duel: duel('draw', 0) })).verdict).toBe('Dead heat')
  const chaser = cardRows(facts({ role: 'chaser', duel: duel('loss', -12), dare: true }))
  expect([chaser.verdict, chaser.dare]).toEqual(['12 m too late', 'Catch faster than my 1280 m'])
  expect(cardRows(facts({ dare: true, chase: true })).dare).toBe('Catch me! I ran 1280 m')
  const uk = cardRows(facts({ lang: 'uk', duel: duel('win', 12), dare: true }))
  expect([uk.verdict, uk.dare]).toEqual(['Виклик побито: +12 м', 'Побий мої 1280 м'])
})

it('leaves a solo card without a link free of duel lines', () => {
  const card = cardRows(facts())
  expect(card).not.toHaveProperty('verdict')
  expect(card).not.toHaveProperty('dare')
})

it('keeps every shape and text inside the card, whatever the numbers', () => {
  for (const lang of ['uk', 'en'] as const)
    for (const role of ['runner', 'chaser'] as const)
      for (const over of [{}, { streak: 365 }, { duel: duel('win', 19999), dare: true }, { duel: duel('loss', -19999), dare: true }]) {
        const pen = new Full()
        const f = facts({ lang, role, metres: 19999, ticks: 108000, bribes: 14, combo: 88, depth: 1234, ...over })
        paintCard(pen, f)
        for (const [x, y] of pen.corners) expect(x >= 0 && x <= cardPx.w && y >= 0 && y <= cardPx.h).toBe(true)
        for (const t of pen.texts) {
          const half = (t.text.length * t.size * 0.62) / 2
          expect(t.x - half, t.text).toBeGreaterThanOrEqual(0)
          expect(t.x + half, t.text).toBeLessThanOrEqual(cardPx.w)
          expect(t.size, t.text).toBeGreaterThanOrEqual(12)
        }
        // Lines never sit on top of each other: same column, at least half a line apart.
        const lines = [...new Map(pen.texts.map((t) => [t.text, t])).values()]
        for (const a of lines) for (const b of lines) if (a !== b && Math.abs(a.x - b.x) < 20) expect(Math.abs(a.y - b.y), a.text + ' / ' + b.text).toBeGreaterThan((a.size + b.size) * 0.4)
        // Nothing is written that the rows do not hold.
        const card = cardRows(f)
        const known = new Set([card.title, card.role, card.metres, card.verdict, card.dare, ...card.rows.flatMap((r) => [r.label, r.value])])
        for (const t of pen.texts) expect(known.has(t.text), t.text).toBe(true)
      }
})

it("lays the run's last picture under the words, cropped to the top, and does without one", () => {
  const image = {} as CanvasImageSource
  const pen = new Full()
  paintCard(pen, facts({ dare: true }), { image, width: 780, height: 1560 })
  expect(pen.pictures).toHaveLength(1)
  const [sx, sy, sw, sh, dx, dy, dw, dh] = pen.pictures[0]
  expect(sx).toBeCloseTo(0)
  expect(sy).toBeGreaterThan(0)
  expect(sy + sh).toBeLessThanOrEqual(1560)
  expect(sw / sh).toBeCloseTo(dw / dh)
  expect([dx, dy, dw]).toEqual([0, 0, cardPx.w])
  // Wide pictures too; an empty picture falls back to the drawn background.
  const wide = new Full()
  paintCard(wide, facts(), { image, width: 1280, height: 720 })
  const [wx, wy, ww, wh] = wide.pictures[0]
  expect(wx).toBeGreaterThan(0)
  // Closer than the full height, and still inside the picture.
  expect(wh).toBeLessThan(720 * 0.7)
  expect(wx + ww).toBeLessThanOrEqual(1280)
  expect(wy + wh).toBeLessThanOrEqual(720)
  const none = new Full()
  paintCard(none, facts(), { image, width: 0, height: 0 })
  expect(none.pictures).toEqual([])
  expect(none.texts.map((t) => t.text)).toEqual(expect.arrayContaining(['TAG CHAIN', '1280 m']))
})

it('has no picture without an image address', async () => {
  expect(await snapshot('')).toBeUndefined()
  // No image decoder here (as in a page that cannot read the picture): the card goes on without it.
  expect(await snapshot('data:image/webp;base64,AAAA')).toBeUndefined()
})
/** What downloadCard does to the page, in order; no file leaves the test. */
const downloads = () => {
  const log: string[] = []
  const made: unknown[] = []
  vi.stubGlobal('URL', {
    createObjectURL: (blob: unknown) => {
      log.push('make blob:' + made.push(blob))
      return 'blob:' + made.length
    },
    revokeObjectURL: (url: string) => log.push('revoke ' + url),
  })
  vi.stubGlobal('document', {
    createElement: (tag: string) => ({ tag, href: '', download: '', click() { log.push(`click ${this.tag} ${this.href} ${this.download}`) } }),
  })
  return { log, made }
}
afterEach(() => void vi.unstubAllGlobals())
it('downloads the card through an object URL of that very file and lets the URL go after the click', () => {
  const { log, made } = downloads()
  const file = new File(['png'], cardFileName, { type: 'image/png' })
  downloadCard(file, (a) => log.push(`given ${a.href} ${a.download}`))
  expect(made).toEqual([file])
  expect(made[0]).toBe(file)
  expect(log).toEqual(['make blob:1', `given blob:1 ${cardFileName}`, 'revoke blob:1'])
})
it('clicks the link itself when nobody else does, with an address of its own each time', () => {
  const { log } = downloads()
  for (const name of ['one.png', 'two.png']) downloadCard(new File(['png'], name))
  expect(log).toEqual(['make blob:1', 'click a blob:1 one.png', 'revoke blob:1', 'make blob:2', 'click a blob:2 two.png', 'revoke blob:2'])
})
it('is where a card ends up that the share sheet cannot take', async () => {
  const { log } = downloads()
  const file = new File(['png'], cardFileName, { type: 'image/png' })
  expect(await offerCard(file, { canShare: () => false, share: async () => {} }, downloadCard, 'TAG CHAIN')).toBe('download')
  expect(log).toEqual(['make blob:1', `click a blob:1 ${cardFileName}`, 'revoke blob:1'])
})
