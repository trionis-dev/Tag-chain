import { afterEach, expect, it } from 'vitest'
import { content, defaults, home, readCity, writeCity } from '../src/content'
import { backdrop, menuDesigns } from '../src/menu-state'
import { wear } from '../src/wear'
import { dyeOf } from '../src/visual/hero'

function shelf() {
  const values = new Map<string, string>()
  return { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value) } }
}

const initial = home.theme
afterEach(() => { home.theme = initial })

it('switches the backdrop with the saved city and restores it on return', () => {
  const storage = shelf()
  for (const city of ['kyiv', 'lviv', 'kyiv']) {
    home.theme = city + '-day'
    writeCity(storage)
    home.theme = ''
    readCity(storage)
    expect(backdrop(home.theme)).toBe('bg-' + city + '.webp')
    expect(menuDesigns(storage).runner.theme.cityId).toBe(city)
  }
})

it('refreshes both live designs on changes and restores the default cap independently', () => {
  const storage = shelf()
  const before = menuDesigns(storage)
  wear(storage, 'runner', 'outfit', 'green')
  wear(storage, 'runner', 'cap', 'sun')
  wear(storage, 'chaser', 'outfit', 'night')
  const after = menuDesigns(storage)
  expect(dyeOf(before.runner)).toBeUndefined()
  expect(dyeOf(after.runner)).toEqual({ outfit: 0x2f9e57, cap: 0xf2c21a })
  expect(dyeOf(after.chaser)).toEqual({ outfit: 0x44557a })
  wear(storage, 'runner', 'cap')
  expect(dyeOf(menuDesigns(storage).runner)).toEqual({ outfit: 0x2f9e57 })
})

it('passes every slot through to the model, including newly registered shoes', () => {
  const storage = shelf()
  content.cosmetics.register({ id: 'test-shoes', slot: 'shoes', role: 'chaser', tint: 0 })
  wear(storage, 'chaser', 'shoes', 'test-shoes')
  const { runner, chaser } = menuDesigns(storage)
  expect(chaser.equipment.map(item => item.slot)).toEqual(Object.keys(defaults))
  expect(dyeOf(chaser)).toEqual({ shoes: 0 })
  expect(dyeOf(runner)).toBeUndefined()
})
