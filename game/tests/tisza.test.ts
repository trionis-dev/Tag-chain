import { afterEach, expect, it } from 'vitest'
import { content, home, readCity, writeCity } from '../src/content'
import { create, load, validate } from '../src/recordings'
import { Route, current, length } from '../src/routes'
import { backdrop, menuDesigns } from '../src/menu-state'
import { strings } from '../src/strings'

const initial = home.theme
afterEach(() => { home.theme = initial })

it('lists Tisza alongside the two cities and restores a saved selection without a new menu asset', () => {
  expect(initial).toBe('kyiv-day')
  expect(content.themes.all().map(t => t.id)).toContain('tisza-day')
  expect(content.themes.get('tisza-day').name).toEqual({ uk: 'Тиса', en: 'Tisza' })
  expect([strings.uk.city, strings.en.city]).toEqual(['Локація', 'Location'])
  const values = new Map<string, string>()
  const storage = { getItem: (k: string) => values.get(k) ?? null, setItem: (k: string, v: string) => { values.set(k, v) } }
  home.theme = 'tisza-day'
  writeCity(storage)
  home.theme = initial
  readCity(storage)
  expect(menuDesigns(storage).runner.theme.cityId).toBe('tisza')
  expect(backdrop(home.theme)).toBe(backdrop(initial))
})

it.each(['kyiv', 'lviv', 'tisza'])('resolves a %s recording independently of the current selection', city => {
  home.theme = city + '-day'
  const saved = JSON.stringify(create('runner', undefined, 321))
  home.theme = city === 'tisza' ? initial : 'tisza-day'
  expect(load(validate(JSON.parse(saved))).theme.cityId).toBe(city)
})

it('shares the original obstacles, timing and turns across window advances', async () => {
  const town = await content.themes.get('tisza-day').city!()
  const real = new Route(321, current), baseline = new Route(321, current)
  const shown = town.view(real)
  for (let i = 0; i < 32; i++) {
    shown.focus(i * length)
    baseline.focus(i * length)
    expect(shown.at(i).items).toBe(real.at(i).items)
    expect(real.at(i)).toEqual(baseline.at(i))
    expect(shown.at(i).turn).toEqual(baseline.at(i).turn)
    expect(shown.at(i).van).toEqual(baseline.at(i).van)
  }
})
