// The language chosen in the menu outlives a reload (lang.ts), and blocked storage stops nothing (shelf.ts).
import { afterEach, expect, it, vi } from 'vitest'
import { langKey, readLang, writeLang } from '../src/lang'
import { shelf, standIn } from '../src/shelf'

afterEach(() => vi.unstubAllGlobals())
/** The page's shared state, as after a load: ui.ts is evaluated anew. */
async function visit(storage: Storage | undefined, browser: string) {
  vi.resetModules()
  vi.stubGlobal('document', { querySelector: () => ({}) })
  vi.stubGlobal('navigator', { language: browser })
  vi.stubGlobal('localStorage', storage)
  return import('../src/ui')
}
const throwing = { getItem: () => { throw Error('blocked') }, setItem: () => { throw Error('full') } } as unknown as Storage

it('starts in the browser language until one is chosen', () => {
  for (const [browser, lang] of [['uk', 'uk'], ['uk-UA', 'uk'], ['en-GB', 'en'], ['pl', 'en']]) expect(readLang(shelf(), browser)).toBe(lang)
})
it('keeps the chosen language on the next visit, whatever the browser says', async () => {
  const storage = shelf()
  const first = await visit(storage, 'uk-UA')
  expect(first.language()).toBe('uk')
  expect(storage.getItem(langKey)).toBeNull()
  first.toggleLanguage()
  expect((await visit(storage, 'uk-UA')).language()).toBe('en')
  const third = await visit(storage, 'en-GB')
  third.toggleLanguage()
  expect((await visit(storage, 'en-GB')).language()).toBe('uk')
})
it('falls back to the browser language on a broken, missing or blocked storage', async () => {
  const broken = shelf()
  broken.setItem(langKey, 'xx')
  expect(readLang(broken, 'uk')).toBe('uk')
  for (const storage of [undefined, throwing]) {
    writeLang(storage, 'en')
    const ui = await visit(storage, 'uk')
    expect(ui.language()).toBe('uk')
    // The switch still works for this visit.
    ui.toggleLanguage()
    expect(ui.language()).toBe('en')
  }
})
it('puts a storage in memory where the browser refuses its own', () => {
  const scope = Object.defineProperty({}, 'localStorage', { get: () => { throw Error('SecurityError') }, configurable: true }) as { localStorage: Storage }
  standIn(scope)
  scope.localStorage.setItem('a', '1')
  expect([scope.localStorage.getItem('a'), scope.localStorage.length, scope.localStorage.key(0)]).toEqual(['1', 1, 'a'])
  scope.localStorage.removeItem('a')
  expect(scope.localStorage.getItem('a')).toBeNull()
  // A storage that works is left alone.
  const own = { localStorage: shelf() },
    before = own.localStorage
  standIn(own)
  expect(own.localStorage).toBe(before)
})
