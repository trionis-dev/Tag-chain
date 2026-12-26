// When the phone must stay still (src/haptics.ts): a hidden page, and a page nobody has tapped yet.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { haptics, patterns } from '../src/haptics'
import { Bus } from '../src/types'

let page: { hidden: boolean }, nav: { vibrate: ReturnType<typeof vi.fn>; userActivation?: { hasBeenActive: boolean } }
let t = 0
beforeEach(() => {
  page = { hidden: false }
  nav = { vibrate: vi.fn(() => true), userActivation: { hasBeenActive: true } }
  t = 0
  vi.stubGlobal('document', page)
  vi.stubGlobal('navigator', nav)
})
afterEach(() => void vi.unstubAllGlobals())

/** A runner's run through the browser's own `vibrate`, or through the one given. */
const run = (vibrate?: Parameters<typeof haptics>[2]) => {
  const bus = new Bus()
  haptics(bus, 'runner', vibrate, () => t)
  let wallet = 0
  const move = (hit: boolean) => bus.emit('distanceChanged', { gap: 8, previous: 8, metres: 9, wallet, price: 1000, taken: 0, hit, tick: 1 })
  move(false)
  /** Every kind of event once, a second apart, so that none is dropped for coming too soon after another. */
  return () => {
    for (const event of [
      () => bus.emit('nearMiss', 'runner'),
      () => ((wallet += 100), move(false)),
      () => (move(true), move(false)),
      () => bus.emit('bribe', 0),
      () => bus.emit('caught', undefined),
    ]) {
      t += 1000
      event()
    }
  }
}
const all = [patterns.nearMiss, patterns.cash, patterns.hit, patterns.bribe, patterns.catch]
const felt = () => nav.vibrate.mock.calls.map(([pattern]) => pattern)

it('gives a hidden page no vibration, and vibrates again once it is back', () => {
  const events = run()
  page.hidden = true
  events()
  expect(felt()).toEqual([])
  page.hidden = false
  events()
  expect(felt()).toEqual(all)
})
it('keeps a hidden page still whoever vibrates', () => {
  const got: unknown[] = []
  const events = run((pattern) => (got.push(pattern), true))
  page.hidden = true
  events()
  expect(got).toEqual([])
  page.hidden = false
  events()
  expect(got).toEqual(all)
})
it('does not ask the browser before the first tap, and does right after it', () => {
  nav.userActivation = { hasBeenActive: false }
  const events = run()
  events()
  expect(nav.vibrate).not.toHaveBeenCalled()
  // The same run, now tapped: the answer is read at every event.
  nav.userActivation.hasBeenActive = true
  events()
  expect(felt()).toEqual(all)
})
it('vibrates in a browser that does not tell whether it was tapped', () => {
  delete nav.userActivation
  run()()
  expect(felt()).toEqual(all)
})
it('drops what happened while hidden: nothing is made up for later', () => {
  const events = run()
  page.hidden = true
  events()
  page.hidden = false
  t += 1000
  expect(felt()).toEqual([])
})
