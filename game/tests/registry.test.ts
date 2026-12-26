// The registry of content (src/registry.ts): ids are unique, unknown ones are refused, the order is kept.
import { expect, it } from 'vitest'
import { Registry } from '../src/registry'

const filled = (...ids: string[]) => {
  const r = new Registry<{ id: string; n: number }>()
  ids.forEach((id, n) => r.register({ id, n }))
  return r
}
it('refuses a second definition of an id by its name and keeps the first', () => {
  const r = filled('cap', 'coat')
  expect(() => r.register({ id: 'cap', n: 9 })).toThrow(/^cap$/)
  expect(r.get('cap').n).toBe(0)
  expect(r.all()).toHaveLength(2)
})
it('refuses an unknown id by its name, also when empty and for names every object has', () => {
  expect(() => filled().get('cap')).toThrow(/^cap$/)
  for (const id of ['', 'Cap', 'toString', '__proto__']) expect(() => filled('cap').get(id)).toThrow(id)
})
it('lists definitions in the order they came in, not by id', () => {
  const r = filled('b', '10', 'a', '2')
  expect(r.all().map((d) => d.id)).toEqual(['b', '10', 'a', '2'])
  r.register({ id: '1', n: 4 })
  expect(r.all().map((d) => d.id)).toEqual(['b', '10', 'a', '2', '1'])
})
it('hands out a list of its own: changing it does not change the registry', () => {
  const r = filled('a', 'b')
  r.all().pop()
  expect(r.all().map((d) => d.id)).toEqual(['a', 'b'])
  expect(filled().all()).toEqual([])
})
