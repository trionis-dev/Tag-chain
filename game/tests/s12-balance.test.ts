import { expect, it } from 'vitest'
import { dash9, edge9 } from '../src/config'
import { current, pilot9, sets } from '../src/routes'
/**
 * S12 locked the city-9 tune that met the S5 targets on `node tools/balance.mjs --curve city-9`
 * (200 seeds, runner starts at $0, autopilot runner at $1,000). Measured:
 * casual median 2.63 min; skilled 12.26; expert0 reach30 19.0 % (median 20.56); expert2 reach30 5.5 %;
 * skilled chaser median 3.48 (p10 2.60, caught 100 %, bribes 1.36); lunge share of touches 18.4-29.5 %;
 * load ratio from minute 3 skilled 0.90-1.08, casual 0.93-1.08; cash offered per minute skilled $803,
 * casual $772 (city-8 skilled $652, cap +30 % $848). These asserts fail if that tune is edited without
 * a new measurement.
 *
 * Targets (plan S5): casual 20% median 2.0-3.5 min; skilled 6% median 10-16; expert 0% reach30 10-30%
 * and median >= 12; load ratio 0.83-1.2 from minute 3; skilled chaser median 2.5-5, p10 >= 1, >= 90% caught;
 * bribes mean 1-3; lunge share of touches 15-40%; cash offered per minute <= city-8 + 30%.
 */
it('city-9 balance tune is the S12 measurement (lunge, edge, autopilot) and current is city-9', () => {
  expect(current).toBe('city-9')
  expect(sets.get('city-9').dash).toBe(dash9)
  expect(sets.get('city-9').edge).toBe(edge9)
  expect(sets.get('city-9').pilot).toBe(pilot9)
  // A lunge from the bot's 2.6 m gap must not be a sure touch (speed 4 was; share was 51-97%).
  expect(dash9.lunge.speed).toBe(2.45)
  expect(dash9.lunge.slow).toBe(0.45)
  expect(dash9.lunge.ticks).toBe(24)
  expect(dash9.lunge.cost).toBe(1000)
  expect(dash9.lunge.range).toBe(2.7)
  expect(edge9).toEqual([
    [0, 0.012],
    [2, 0.072],
    [8, 0.091],
    [20, 0.092],
  ])
  expect(pilot9).toEqual([
    [0, 0.07],
    [1, 0.12],
    [2, 0.18],
    [3, 0.24],
    [4, 0.3],
    [5, 0.38],
  ])
  // City-8 stays the frozen public table. Tuning city-9 must not move it.
  expect(sets.get('city-8').edge).not.toBe(edge9)
  expect(sets.get('city-8').pilot).not.toBe(pilot9)
  expect(sets.get('city-8').dash).toBeUndefined()
})
