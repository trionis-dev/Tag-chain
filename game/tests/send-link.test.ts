// Sending a challenge link (src/send-link.ts): the share sheet, the clipboard, and the field to copy from by hand.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { send } from '../src/send-link'

const link = 'https://example.org/#duel', words = 'Beat my 640 m'
/** The few parts of an element that send-link.ts touches; `kids` is what the page would show, in order. */
class Node {
  kids: Node[] = []
  parentElement: Node | null = null
  id = ''
  value = ''
  readOnly = false
  focused = 0
  selected = ''
  constructor(readonly tag: string) {}
  append(kid: Node) {
    kid.parentElement = this
    this.kids.push(kid)
    return kid
  }
  after(next: Node) {
    const all = this.parentElement!.kids
    next.parentElement = this.parentElement
    all.splice(all.indexOf(this) + 1, 0, next)
  }
  remove() {
    this.parentElement!.kids = this.parentElement!.kids.filter((k) => k !== this)
  }
  querySelector(selector: string) {
    return this.kids.find((k) => '#' + k.id === selector) ?? null
  }
  focus() {
    this.focused++
  }
  select() {
    this.selected = this.value
  }
}
const named = (name: string) => Object.assign(Error(name), { name })
const refused = () => Promise.reject(named('NotAllowedError'))
let page: Node, button: Node
let writeText: ReturnType<typeof vi.fn>, share: ReturnType<typeof vi.fn>, execCommand: ReturnType<typeof vi.fn>
/** A device: a finger or a mouse, with or without a share sheet and a clipboard. */
const device = ({ finger = true, sheet = true, clipboard = true } = {}) => {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(pointer:coarse)' && finger }))
  vi.stubGlobal('navigator', { ...(sheet ? { share } : {}), ...(clipboard ? { clipboard: { writeText } } : {}) })
}
const tap = (text: () => string | Promise<string> = () => words, to = link) => send(to, text, button as unknown as Element)
const fields = () => page.kids.filter((k) => k.id === 'link')

beforeEach(() => {
  page = new Node('article')
  button = page.append(new Node('div'))
  page.append(new Node('footer'))
  writeText = vi.fn(async () => {})
  share = vi.fn(async () => {})
  execCommand = vi.fn(() => false)
  vi.stubGlobal('document', { createElement: (tag: string) => new Node(tag), execCommand })
  device()
})
afterEach(() => void vi.unstubAllGlobals())

it('goes to the share sheet of a phone with its line of text, and copies nothing', async () => {
  expect(await tap(async () => words)).toBeNull()
  expect(share.mock.calls).toEqual([[{ text: words, url: link }]])
  expect(writeText).not.toHaveBeenCalled()
  expect(fields()).toEqual([])
})
it('leaves it at that when the player closes the share sheet', async () => {
  share.mockImplementation(() => Promise.reject(named('AbortError')))
  expect(await tap()).toBeNull()
  expect(writeText).not.toHaveBeenCalled()
  expect(fields()).toEqual([])
})
it('copies the link when sharing fails, or its text does', async () => {
  share.mockImplementation(refused)
  expect(await tap()).toBe(true)
  expect(await tap(() => Promise.reject(Error('offline')))).toBe(true)
  expect(share).toHaveBeenCalledTimes(1)
  expect(writeText.mock.calls).toEqual([[link], [link]])
  expect(fields()).toEqual([])
})
it('copies the link with a mouse, and on a phone without a share sheet', async () => {
  const text = vi.fn(() => words)
  for (const kind of [{ finger: false }, { sheet: false }]) {
    device(kind)
    expect(await tap(text)).toBe(true)
  }
  expect(share).not.toHaveBeenCalled()
  // The text belongs to the share sheet only.
  expect(text).not.toHaveBeenCalled()
  expect(writeText.mock.calls).toEqual([[link], [link]])
  expect(fields()).toEqual([])
})
it('leaves the link in one selected field under the button when the clipboard refuses or is missing', async () => {
  device({ finger: false })
  writeText.mockImplementation(refused)
  expect(await tap()).toBe(false)
  const [field] = fields()
  expect(page.kids.map((k) => k.tag)).toEqual(['div', 'input', 'footer'])
  expect(field).toMatchObject({ value: link, selected: link, readOnly: true, focused: 1 })
  // Another tap, with another link: the same field.
  device({ finger: false, clipboard: false })
  expect(await tap(undefined, link + '2')).toBe(false)
  expect(fields()).toEqual([field])
  expect(field).toMatchObject({ value: link + '2', selected: link + '2', focused: 2 })
  // Browsers without the old copy command throw here.
  execCommand.mockImplementation(() => { throw Error('gone') })
  expect(await tap()).toBe(false)
  expect(fields()).toEqual([field])
})
it('takes the field away again when the old copy command works', async () => {
  device({ finger: false, clipboard: false })
  let copied = ''
  execCommand.mockImplementation((command: string) => {
    copied = command + ' ' + fields()[0].selected
    return true
  })
  expect(await tap()).toBe(true)
  expect(copied).toBe('copy ' + link)
  expect(fields()).toEqual([])
})
it('ends in the field on a phone where neither sharing nor copying works', async () => {
  share.mockImplementation(refused)
  writeText.mockImplementation(refused)
  expect(await tap()).toBe(false)
  expect(fields()).toHaveLength(1)
})
