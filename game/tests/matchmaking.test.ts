import { expect, it } from 'vitest'
import { create, LocalRecordingStore } from '../src/recordings'
import { current } from '../src/routes'

function local() {
  const data = new Map<string, string>()
  return new LocalRecordingStore({
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v)
    },
  })
}

it('does not match a new run against a chain on an older route set', async () => {
  const store = local()
  const old = create('runner', undefined, 9)
  old.setId = 'city-3'
  await store.save(old)
  const picked = await store.pickOpponent('chaser', 1000)
  expect(picked.setId).toBe(current)
  expect(picked.seed).not.toBe(9)
})

it('still matches a chain on the current route set', async () => {
  const store = local()
  const fresh = create('runner', undefined, 9)
  expect(fresh.setId).toBe(current)
  await store.save(fresh)
  expect((await store.pickOpponent('chaser', 1000)).seed).toBe(9)
})
