// The service worker (docs/visual/offline/decision.md). Built by vite.config.ts into the unhashed dist/sw.js with
// this build's file list baked in (__SW_BUILD__). Rules live in src/offline.ts and are tested there.
//   page (index.html): network first, cached copy only when offline or after `wait` ms; stored only if it loads
//     this build's entry, so the offline page and the cached files are always one build.
//   hashed files (assets/*-<hash>.*): cache first, stored when fetched and listed in this build.
//   other same-site files (manifest.webmanifest and the icons from public/): network first, cache as fallback.
//   bypass: non-GET, Range, other origins, sw.js, ?debug / ?lookdev / ?nosw pages.
// Update: a new sw.js installs and waits. It takes over (skipWaiting) only when a page running its own build asks,
// then copies still-listed files from the old caches, deletes them and claims open pages.
import { cacheName, cacheable, classify, inBuild, servesBuild, staleCaches, type Build } from '../offline'

declare const __SW_BUILD__: Build
interface Extendable {
  waitUntil(p: Promise<unknown>): void
}
interface Fetching extends Extendable {
  request: Request
  respondWith(r: Promise<Response>): void
}
interface Message extends Extendable {
  data: unknown
}
const sw = self as unknown as {
  registration: { scope: string }
  clients: { claim(): Promise<void> }
  skipWaiting(): Promise<void>
  addEventListener(type: 'install' | 'activate', f: (e: Extendable) => void): void
  addEventListener(type: 'fetch', f: (e: Fetching) => void): void
  addEventListener(type: 'message', f: (e: Message) => void): void
}
const build = __SW_BUILD__
const scope = sw.registration.scope
const name = cacheName(build.id)
/** Longest wait for the page from the network before the cached page opens (ms). */
const wait = 3000
const quiet = () => undefined

async function store(cache: Cache, key: RequestInfo, response: Response) {
  if (cacheable(response)) await cache.put(key, response).catch(quiet) // a full disk or quota error only skips caching
}
/** Keep a file this page already downloaded: from the browser's HTTP cache only, unless `network` (shell at install). */
async function keep(cache: Cache, url: string, network: boolean) {
  if (await cache.match(url)) return
  let r = await fetch(url, { cache: 'only-if-cached', mode: 'same-origin' }).catch(quiet)
  if (!r?.ok && network) r = await fetch(url).catch(quiet)
  if (r) await store(cache, url, r)
}
/** The page from the network, stored under the scope URL when it is this build's page. */
async function savePage(cache: Cache, response: Response) {
  if (!cacheable(response)) return
  const html = await response.text()
  if (servesBuild(html, build)) await cache.put(scope, new Response(html, { headers: response.headers })).catch(quiet)
}

sw.addEventListener('install', (e) =>
  e.waitUntil(
    (async () => {
      const cache = await caches.open(name)
      // Public menu images can finish before the first worker takes control.
      const art = ['bg-kyiv', 'bg-lviv', 'runner', 'chaser'].map(name => `menu/${name}.webp`)
      await Promise.all([...build.shell, ...art].map((f) => keep(cache, scope + f, true)))
      const page = await fetch(scope, { cache: 'no-cache' }).catch(quiet)
      if (page) await savePage(cache, page)
    })().catch(quiet),
  ),
)

sw.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      const old = staleCaches(await caches.keys(), name)
      const mine = await caches.open(name)
      // Files an earlier build already downloaded and this build still lists move over, so a code-only deploy
      // does not download the textures again. Nothing else survives.
      for (const k of old) {
        const cache = await caches.open(k)
        for (const req of await cache.keys())
          if (inBuild(req.url, scope, build) && !(await mine.match(req))) {
            const r = await cache.match(req)
            if (r) await store(mine, req, r)
          }
      }
      await Promise.all(old.map((k) => caches.delete(k)))
    })()
      .catch(quiet)
      .then(() => sw.clients.claim()),
  ),
)

sw.addEventListener('message', (e) => {
  const d = e.data as { entry?: unknown; seen?: unknown } | null
  if (!d || typeof d.entry !== 'string') return
  // Only a page of this very build may make it take over: an older page keeps the older worker and its files.
  if (inBuild(d.entry, scope, build) && d.entry.endsWith('/' + build.entry)) e.waitUntil(sw.skipWaiting())
  const seen = Array.isArray(d.seen) ? d.seen.filter((u): u is string => typeof u === 'string' && inBuild(u, scope, build)) : []
  if (seen.length) e.waitUntil(existingCache().then((c) => c && Promise.all(seen.map((u) => keep(c, u, false)))).catch(quiet))
})

// A worker can still serve late menu requests after ?nosw has unregistered it.
// Only installation and activation may create the cache.
async function existingCache() {
  if (await caches.has(name)) return caches.open(name)
}

async function page(e: Fetching): Promise<Response> {
  const cache = await existingCache().catch(quiet)
  // Always revalidated (cache: 'no-cache'), so a host's max-age on index.html (Pages: 600 s) cannot hide a new build.
  const net = fetch(e.request.url, { cache: 'no-cache', credentials: 'same-origin' }).then((r) => {
    if (cache) e.waitUntil(savePage(cache, r.clone()).catch(quiet))
    return r
  })
  const first = await Promise.race([net.catch(quiet), new Promise<undefined>((r) => setTimeout(r, wait))])
  if (first) return first
  return (await cache?.match(scope)) ?? net
}
async function asset(e: Fetching): Promise<Response> {
  const request = e.request
  const cache = await existingCache().catch(quiet)
  // Installation and module requests may send different Origin headers. A content-hashed
  // file listed in this build always has the same bytes, even on hosts with Vary: Origin.
  const listed = inBuild(request.url, scope, build)
  const hit = await cache?.match(request, { ignoreVary: listed })
  if (hit) return hit
  const r = await fetch(request)
  if (cache && listed) e.waitUntil(store(cache, request, r.clone()))
  return r
}
async function other(e: Fetching): Promise<Response> {
  const request = e.request
  const cache = await existingCache().catch(quiet)
  try {
    const r = await fetch(request)
    if (cache) e.waitUntil(store(cache, request, r.clone()))
    return r
  } catch (error) {
    const hit = await cache?.match(request)
    if (hit) return hit
    throw error
  }
}

sw.addEventListener('fetch', (e) => {
  const r = e.request
  const kind = classify({ url: r.url, method: r.method, mode: r.mode, range: r.headers.has('range') }, scope)
  if (kind === 'navigation') e.respondWith(page(e))
  else if (kind === 'hashed') e.respondWith(asset(e))
  else if (kind === 'unhashed') e.respondWith(other(e))
})
