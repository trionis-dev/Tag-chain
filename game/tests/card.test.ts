// Result card (S13): the picture is built from the run's numbers only. It has no player name, and it is shared
// as a file or downloaded. Nothing here opens a network request.
import { expect, it } from 'vitest'
import { bestCombo, cardFile, cardFileName, cardPx, cardRows, offerCard, paintCard, type CardFacts, type Pen } from '../src/card'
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
