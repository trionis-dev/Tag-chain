import { expect, it } from 'vitest'
import { actor } from '../src/simulation'
import { heroState } from '../src/visual/hero'
import { heroesFor } from '../src/visual/tiers'

it('only medium and max with the photo street draw the MakeHuman heroes; lite keeps its figures', () => {
  expect(heroesFor('lite', true)).toBe(false)
  expect(heroesFor('lite', false)).toBe(false)
  expect(heroesFor('medium', true)).toBe(true)
  expect(heroesFor('max', true)).toBe(true)
  // Photo street missing (download failed): the game draws lite, so no heroes.
  expect(heroesFor('medium', false)).toBe(false)
  expect(heroesFor('max', false)).toBe(false)
})

it('maps each simulation state of a hero to a pose, with the step phase from the distance run', () => {
  const a = (o: Partial<ReturnType<typeof actor>>) => ({ ...actor(0), ...o })
  const stride = 4.8
  expect(heroState(a({ z: 0 }), null, 'runner', stride)).toEqual({ pose: 'run', t: 0, phase: 0 })
  expect(heroState(a({ z: stride }), null, 'runner', stride).phase).toBeCloseTo(2 * Math.PI)
  expect(heroState(a({ lean: 8 }), null, 'runner', stride)).toMatchObject({ pose: 'lean', t: 0.5 })
  expect(heroState(a({ lean: -16 }), null, 'chaser', stride)).toMatchObject({ pose: 'lean', t: -1 })
  expect(heroState(a({ knock: 10 }), null, 'runner', stride)).toMatchObject({ pose: 'stumble' })
  expect(heroState(a({ knock: 30 }), null, 'runner', stride)).toMatchObject({ pose: 'rise' })
  expect(heroState(a({ knock: 50 }), null, 'chaser', stride)).toMatchObject({ pose: 'fall' })
  // The run ends: the caught runner shows it, everyone else stops.
  expect(heroState(a({}), 'chaser', 'runner', stride).pose).toBe('caught')
  expect(heroState(a({}), 'chaser', 'chaser', stride).pose).toBe('stop')
  expect(heroState(a({}), 'runner', 'runner', stride).pose).toBe('stop')
  // Same state, same pose: replays draw the same.
  expect(heroState(a({ z: 123.4, lean: 3 }), null, 'runner', stride)).toEqual(heroState(a({ z: 123.4, lean: 3 }), null, 'runner', stride))
})
