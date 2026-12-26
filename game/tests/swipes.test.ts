// Which strokes of a thumb must steer, and which must not (docs/swipes/README.md). Angles are from the horizontal, y grows down.
import { expect, it } from 'vitest'
import { config } from '../src/config'
import { Swipe } from '../src/input'
import type { Action } from '../src/types'

type Point = [x: number, y: number, t: number]
/** What a run gets from touches given as points; `at`: the time of each action. */
function strokes(touches: Point[][], end: 'up' | 'cancel' = 'up') {
  const sent: Action[] = [],
    at: number[] = []
  let now = 0
  const swipe = new Swipe((a) => {
    sent.push(a)
    at.push(now)
  }, true)
  touches.forEach((points, id) => {
    points.forEach(([x, y, t], n) => {
      now = t
      if (!n) swipe.down(id, x, y, t)
      else swipe.move(id, x, y, t)
    })
    const [x, y, t] = points[points.length - 1]
    swipe.up(id, x, y, t, end === 'cancel')
  })
  return { sent: sent.join(''), at }
}
/** A straight stroke of `px` at `deg` from the horizontal (90: up, -90: down), a point every 8 ms. */
function straight(deg: number, px: number, ms: number, from: Point = [200, 500, 0]): Point[] {
  const n = Math.max(1, Math.round(ms / 8)),
    a = (deg * Math.PI) / 180
  return Array.from({ length: n + 1 }, (_, i) => [from[0] + (Math.cos(a) * px * i) / n, from[1] - (Math.sin(a) * px * i) / n, from[2] + (ms * i) / n])
}

it('steers on diagonal swipes, up to 45° up and 55° down, to both sides', () => {
  for (const ms of [60, 120, 400])
    for (const [up, down] of [[0, 0], [20, -20], [45, -45], [45, -55]]) {
      expect(strokes([straight(up, 80, ms)]).sent, `${up}° in ${ms} ms`).toBe('R')
      expect(strokes([straight(180 - up, 80, ms)]).sent, `${180 - up}° in ${ms} ms`).toBe('L')
      expect(strokes([straight(down, 80, ms)]).sent, `${down}° in ${ms} ms`).toBe('R')
      expect(strokes([straight(180 - down, 80, ms)]).sent, `${180 - down}° in ${ms} ms`).toBe('L')
    }
})
it('keeps an upward swipe a dash and a downward one nothing, also when they lean', () => {
  for (const ms of [60, 120, 400])
    for (const lean of [-30, -15, 0, 15, 30]) {
      expect(strokes([straight(90 + lean, 120, ms)]).sent, `up, leaning ${lean}°`).toBe('S')
      expect(strokes([straight(-90 + lean / 2, 120, ms)]).sent, `down, leaning ${lean / 2}°`).toBe('')
    }
})
it('takes the home gesture for nothing: a short way up from the bottom edge, then cancelled', () => {
  for (const lean of [-30, 0, 30]) expect(strokes([straight(90 + lean, config.swipe - 2, 40, [200, 870, 0])], 'cancel').sent).toBe('')
})
it('steers on a short flick, level or diagonal, and not on a tap that trembles', () => {
  for (const deg of [0, 20, 40, -40, -50]) {
    expect(strokes([straight(deg, 20, 90)]).sent, `${deg}°`).toBe('R')
    expect(strokes([straight(180 - deg, 20, 90)]).sent, `${180 - deg}°`).toBe('L')
  }
  for (const deg of [0, 45, 90, 180, 270]) expect(strokes([straight(deg, 9, 90)]).sent).toBe('')
  // A finger that rests and drifts.
  expect(strokes([straight(0, 18, 700)]).sent).toBe('')
})
it('answers a quick level stroke before it has gone the whole way', () => {
  const { sent, at } = strokes([straight(0, 60, 160)])
  expect(sent).toBe('R')
  // 12 px come after 32 ms, 22 px only after 64 ms.
  expect(at[0]).toBeLessThanOrEqual(40)
  expect(strokes([straight(0, 60, 1600)]).at[0]).toBeGreaterThan(500)
})
it('hears a second swipe right after the first, in either direction', () => {
  const first = straight(10, 70, 80)
  for (const [deg, all] of [[0, 'RR'], [180, 'RL'], [135, 'RL'], [90, 'RS']] as const) expect(strokes([first, straight(deg, 70, 80, [230, 505, 90])]).sent).toBe(all)
  // One touch is still one action, however far it goes or comes back.
  expect(strokes([[...straight(0, 120, 100), ...straight(180, 120, 100, [320, 500, 110])]]).sent).toBe('R')
})
it('follows a thumb that swings down before it goes sideways', () => {
  const hook = [...straight(-90, 30, 60), ...straight(0, 40, 60, [200, 530, 64])]
  expect(strokes([hook]).sent).toBe('R')
  // The tail of a long swipe down is not a flick.
  expect(strokes([[...straight(-90, 90, 100), ...straight(0, 14, 30, [200, 590, 104])]]).sent).toBe('')
})
