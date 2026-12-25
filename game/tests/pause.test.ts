// The pause of a run (pause.ts): one sheet at a time, its three ways on, and keys that never reach the run's controls.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

/** Just enough of an element for the sheet: attributes are not kept, buttons are found by id. */
class Node {
  id = ''
  className = ''
  innerHTML = ''
  title = ''
  type = ''
  hidden = false
  parent?: Node
  children: Node[] = []
  onclick?: () => void
  onkeydown?: (e: { stopPropagation(): void }) => void
  private found = new Map<string, Node>()
  setAttribute() {}
  focus() {
    focused = this
  }
  /** The sheet's three buttons, in the order the player sees them. */
  querySelectorAll() {
    return ['#resume', '#again', '#leave'].map((id) => this.querySelector(id))
  }
  append(n: Node) {
    n.parent = this
    this.children.push(n)
  }
  remove() {
    this.parent?.children.splice(this.parent.children.indexOf(this), 1)
  }
  querySelector(selector: string) {
    if (!this.found.has(selector)) this.found.set(selector, new Node())
    return this.found.get(selector)!
  }
}
let focused: Node | undefined
let keys: Set<(e: unknown) => void>
beforeEach(() => {
  keys = new Set()
  focused = undefined
  vi.stubGlobal('document', {
    createElement: () => new Node(),
    get activeElement() {
      return focused
    },
  })
  vi.stubGlobal('addEventListener', (_: string, fn: (e: unknown) => void) => keys.add(fn))
  vi.stubGlobal('removeEventListener', (_: string, fn: (e: unknown) => void) => keys.delete(fn))
})
afterEach(() => vi.unstubAllGlobals())
const press = (code: string, repeat = false, shiftKey = false) => {
  const e = { code, repeat, shiftKey, preventDefault: vi.fn() }
  for (const fn of keys) fn(e)
  return e
}
async function run() {
  const { pausing } = await import('../src/pause')
  const main = new Node(),
    ways = { hold: vi.fn(), resume: vi.fn(), again: vi.fn(), leave: vi.fn() }
  const end = pausing('uk', ways, main as unknown as HTMLElement)
  return { main, ways, end, button: main.children[0], sheet: () => main.children.find((n) => n.className === 'pause') }
}

it('has the same words in both languages', async () => {
  const { pauseWords } = await import('../src/pause')
  expect(Object.keys(pauseWords.uk)).toEqual(Object.keys(pauseWords.en))
  for (const table of Object.values(pauseWords)) for (const text of Object.values(table)) expect(text.trim()).not.toBe('')
})
it('holds the run under one sheet and lets it go on', async () => {
  const { ways, button, sheet } = await run()
  button.onclick!()
  button.onclick!()
  expect(ways.hold).toHaveBeenCalledTimes(1)
  expect(button.hidden).toBe(true)
  sheet()!.querySelector('#resume').onclick!()
  expect(ways.resume).toHaveBeenCalledTimes(1)
  expect(sheet()).toBeUndefined()
  expect(button.hidden).toBe(false)
})
it('opens and closes with Escape or P, not with a held key or another one', async () => {
  const { ways, sheet } = await run()
  expect(press('KeyA').preventDefault).not.toHaveBeenCalled()
  press('Escape', true)
  expect(sheet()).toBeUndefined()
  press('Escape')
  expect(sheet()).toBeDefined()
  press('KeyP')
  expect(sheet()).toBeUndefined()
  expect([ways.hold.mock.calls.length, ways.resume.mock.calls.length]).toEqual([1, 1])
})
it('keeps the keys of the sheet from the controls of the run', async () => {
  const { button, sheet } = await run()
  button.onclick!()
  const e = { stopPropagation: vi.fn() }
  sheet()!.onkeydown!(e)
  expect(e.stopPropagation).toHaveBeenCalled()
})
it('keeps Tab on its three buttons, and leaves it alone without a sheet', async () => {
  const { button, sheet } = await run()
  expect(press('Tab').preventDefault).not.toHaveBeenCalled()
  button.onclick!()
  const at = () => ['#resume', '#again', '#leave'].findIndex((id) => sheet()!.querySelector(id) === focused)
  const order = [at()]
  for (const back of [false, false, false, true]) {
    expect(press('Tab', false, back).preventDefault).toHaveBeenCalled()
    order.push(at())
  }
  expect(order).toEqual([0, 1, 2, 0, 2])
  // A tap beside the buttons takes the focus away; Tab starts again at the first.
  focused = undefined
  press('Tab', false, true)
  expect(at()).toBe(0)
})
it('starts over or leaves on the word of the player, and takes everything away with the run', async () => {
  const { main, ways, button, sheet, end } = await run()
  button.onclick!()
  sheet()!.querySelector('#again').onclick!()
  sheet()!.querySelector('#leave').onclick!()
  expect([ways.again.mock.calls.length, ways.leave.mock.calls.length, ways.resume.mock.calls.length]).toEqual([1, 1, 0])
  end()
  expect(main.children).toEqual([])
  expect(keys.size).toBe(0)
})
