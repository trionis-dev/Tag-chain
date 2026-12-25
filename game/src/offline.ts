// Offline cache for repeat visits (docs/visual/offline/decision.md). The service worker itself is src/sw/worker.ts,
// built by vite.config.ts into an unhashed sw.js at the site root. This module holds its pure rules (tested in
// tests/offline.test.ts) and the page's registration, which runs once the menu is shown.

/** Every cache of this game starts with this name; caches of other sites on the same origin are never touched. */
export const prefix = 'tag-chain-'

/** What the worker knows about the build it belongs to: an id, the entry script and every file under assets/. */
export interface Build {
  /** Generated at build time from the output (see `buildId`); names this build's cache. */
  id: string
  /** Entry script, relative to the site root (for example assets/index-BNqcH2P3.js). */
  entry: string
  /** Shell kept at install: the entry and menu modules, their static imports and stylesheets. */
  shell: string[]
  /** Every hashed file this build may load, relative to the site root. Only these are cached. */
  files: string[]
}

/** How the worker treats a request: the page (network first), a hashed build file (cache first), another file of the site (network first), or not at all. */
export type Kind = 'navigation' | 'hashed' | 'unhashed' | 'bypass'

/** The parts of a request that decide its kind. `range` is true when the request carries a Range header. */
export interface Ask {
  url: string
  method: string
  mode: string
  range: boolean
}

/** URL parameters that keep a page out of the worker: test tools measure real network loads, `nosw` is the kill switch. */
const skip = ['debug', 'lookdev', 'nosw']

/** Vite's content-hashed build files: assets/<name>-<8 character hash>.<ext>. */
const hashed = /^assets\/[^/]+-[A-Za-z0-9_-]{8}\.[A-Za-z0-9]+$/

/** Path of `url` relative to the worker's scope, or undefined when it lies outside it (another origin or path). */
export function local(url: string, scope: string): string | undefined {
  let u: URL, s: URL
  try {
    u = new URL(url)
    s = new URL(scope)
  } catch {
    return undefined
  }
  if (u.origin !== s.origin || !u.pathname.startsWith(s.pathname)) return undefined
  return u.pathname.slice(s.pathname.length)
}

/** Classify a request for the worker (see `Kind`). Non-GET, Range, other origins, paths outside the scope and test pages bypass it. */
export function classify(ask: Ask, scope: string): Kind {
  if (ask.method !== 'GET' || ask.range) return 'bypass'
  const path = local(ask.url, scope)
  if (path === undefined) return 'bypass'
  if (ask.mode === 'navigate') {
    const query = new URL(ask.url).searchParams
    return skip.some((k) => query.has(k)) || !(path === '' || path === 'index.html') ? 'bypass' : 'navigation'
  }
  if (path === 'sw.js' || path.startsWith('.')) return 'bypass'
  return hashed.test(path) ? 'hashed' : 'unhashed'
}

/** Name of the cache of one build. */
export function cacheName(id: string): string {
  return prefix + id
}

/** Caches to delete when the build with cache `current` activates: every other cache of this game, none of other sites. */
export function staleCaches(keys: string[], current: string): string[] {
  return keys.filter((k) => k.startsWith(prefix) && k !== current)
}

/** Whether a response may be stored: a complete, same-origin 200 (not opaque, not partial, not an error). */
export function cacheable(response: { status: number; type: string }): boolean {
  return response.status === 200 && response.type === 'basic'
}

/** Whether `url` is one of the build's hashed files. */
export function inBuild(url: string, scope: string, build: Build): boolean {
  const path = local(url, scope)
  return path !== undefined && build.files.includes(path)
}

/** Whether an HTML page belongs to this build (it loads this build's entry script), so it may be the offline page. */
export function servesBuild(html: string, build: Build): boolean {
  return html.includes(build.entry)
}

/** Build id from the build output: the sorted file names and the page. Same output, same id; any changed file, a new id. */
export function buildId(files: string[], html: string): string {
  const text = [...files].sort().join('\n') + '\n' + html
  // Two 32-bit FNV-1a passes with different offsets: 16 hex characters, enough to tell builds apart.
  let a = 0x811c9dc5,
    b = 0x01000193 ^ 0x5bd1e995
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    a = Math.imul(a ^ c, 0x01000193)
    b = Math.imul(b ^ c, 0x01000193 + 2)
  }
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0')
}

let registered = false
/**
 * Register the worker once, after the menu is shown. Not in `vite dev`, not with `?debug` or `?lookdev` (the tools
 * measure real network loads); `?nosw` unregisters every worker of the site and deletes this game's caches instead.
 * The page tells the worker which entry it runs and which files it already loaded; the rest is in the worker.
 */
export function offline(search = location.search): void {
  const q = new URLSearchParams(search)
  const sw = 'serviceWorker' in navigator ? navigator.serviceWorker : undefined
  if (registered || !import.meta.env.PROD || !sw || q.has('debug') || q.has('lookdev')) return
  registered = true
  if (q.has('nosw')) {
    void sw.getRegistrations().then((all) => Promise.all(all.map((r) => r.unregister()))).catch(() => {})
    void caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith(prefix)).map((k) => caches.delete(k)))).catch(() => {})
    return
  }
  const entry = document.querySelector<HTMLScriptElement>('script[type=module][src]')?.src
  const say = (w?: ServiceWorker | null) => w?.postMessage({ entry, seen: performance.getEntriesByType('resource').map((e) => e.name) })
  sw.register('./sw.js', { scope: './', updateViaCache: 'none' })
    .then((r) => {
      say(r.waiting)
      r.addEventListener('updatefound', () => {
        const w = r.installing
        w?.addEventListener('statechange', () => w.state === 'installed' && say(w))
      })
      // register() does not look for a new sw.js when one is active, and Chrome may defer its own check: ask now.
      return r.update()
    })
    .catch(() => {})
  void sw.ready.then((r) => say(r.active))
  sw.addEventListener('controllerchange', () => say(sw.controller))
}
