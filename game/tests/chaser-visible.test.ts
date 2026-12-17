// A same-lane chaser used to be hidden once they were 0.25 m behind the runner. The tag is at 1.15 m,
// so the bot vanished for the whole close approach, including the moment before it tags you.
import { expect, it } from 'vitest'
import { config } from '../src/config'
import { chaseBodyClear, chaseFollow, opponentVisible } from '../src/render'

const cameraBehind = chaseFollow

it('keeps a same-lane chaser visible just before a tag', () => {
  const justBefore = config.catchDistance + 0.05
  expect(justBefore).toBeGreaterThan(0.25)
  expect(justBefore).toBeLessThan(cameraBehind - chaseBodyClear)
  expect(opponentVisible(justBefore, true, 0, cameraBehind)).toBe(true)
  expect(opponentVisible(config.catchDistance, true, 0, cameraBehind)).toBe(true)
})

it('keeps a same-lane chaser visible while closing from a few metres back', () => {
  for (const behind of [0.2, 0.3, 1, 2, 3, 4]) expect(opponentVisible(behind, true, 0, cameraBehind)).toBe(true)
})

it('hides a same-lane opponent only once they would enter the chase camera', () => {
  const limit = cameraBehind - chaseBodyClear
  expect(opponentVisible(limit - 0.05, true, 0, cameraBehind)).toBe(true)
  expect(opponentVisible(limit, true, 0, cameraBehind)).toBe(false)
  expect(opponentVisible(config.lead, true, 0, cameraBehind)).toBe(false)
})

it('still draws another lane, someone ahead, and an orbit, and still drops anyone past 55 m', () => {
  expect(opponentVisible(3, false, 0, cameraBehind)).toBe(true)
  expect(opponentVisible(config.lead, false, 0, cameraBehind)).toBe(true)
  expect(opponentVisible(-4, true, 0, cameraBehind)).toBe(true)
  expect(opponentVisible(3, true, 0.4, cameraBehind)).toBe(true)
  expect(opponentVisible(54.9, true, 0, cameraBehind)).toBe(false)
  expect(opponentVisible(54.9, false, 0, cameraBehind)).toBe(true)
  expect(opponentVisible(55, false, 1, cameraBehind)).toBe(false)
  expect(opponentVisible(-55, true, 0, cameraBehind)).toBe(false)
})
