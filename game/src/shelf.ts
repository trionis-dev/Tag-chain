// A browser that blocks storage throws on the first look at `localStorage`. This module is imported before any other that
// looks: it puts a stand-in there that lasts as long as the page, so the game plays and only forgets on the next visit.
/** A `localStorage` in memory. */
export function shelf(): Storage {
  const items = new Map<string, string>()
  return {
    get length() {
      return items.size
    },
    key: (i) => [...items.keys()][i] ?? null,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, String(value)),
    removeItem: (key) => void items.delete(key),
    clear: () => items.clear(),
  }
}
/** Give `scope` the stand-in if its own storage cannot be read. */
export function standIn(scope: { localStorage?: Storage }) {
  try {
    if (scope.localStorage) return
  } catch {}
  try {
    Object.defineProperty(scope, 'localStorage', { value: shelf(), configurable: true })
  } catch {}
}
if (typeof window !== 'undefined') standIn(window)
